/**
 * Suggested hotkeys, bound only when the reader asks (the settings button
 * "Assign suggested hotkeys"): the plugin ships with no default key, as
 * Obsidian asks of plugins. Before a key is bound, every command that holds it
 * is looked for; a held key is skipped and named, never taken over.
 *
 * Pure planning over plain data. Reading and writing Obsidian's hotkeys goes
 * through its internal hotkey manager, in main.ts, guarded.
 */

/** Obsidian's hotkey shape: modifiers from Mod, Ctrl, Meta, Shift, Alt; one key. */
export interface Hotkey {
  modifiers: readonly string[];
  key: string;
}

export interface SuggestedHotkey {
  /** Full command id, `<plugin id>:<command id>`. */
  commandId: string;
  hotkey: Hotkey;
}

/** Command ids within the plugin, without the plugin id. */
export const SUGGESTED_HOTKEYS: ReadonlyArray<{ command: string; hotkey: Hotkey }> = [
  { command: "comment-on-selection", hotkey: { modifiers: ["Mod", "Shift"], key: "M" } },
  { command: "jump-next-needs-you", hotkey: { modifiers: ["Mod", "Shift"], key: ";" } },
  { command: "mark-seen", hotkey: { modifiers: ["Mod", "Shift"], key: "Enter" } },
];

export type HotkeyOutcome =
  /** Free: bind it. */
  | { kind: "bind"; suggestion: SuggestedHotkey }
  /** Our command already has this key: nothing to do. */
  | { kind: "already"; suggestion: SuggestedHotkey }
  /** Our command has keys of the reader's own choosing and not this one: left as it is. */
  | { kind: "kept"; suggestion: SuggestedHotkey; existing: readonly Hotkey[] }
  /** Another command holds the key: skipped. */
  | { kind: "clash"; suggestion: SuggestedHotkey; holderId: string };

/** Modifiers as the platform reads them: Mod is Cmd (Meta) on macOS and Ctrl elsewhere. */
function normalModifiers(modifiers: readonly string[], isMac: boolean): string {
  return [...new Set(modifiers.map((m) => (m === "Mod" ? (isMac ? "Meta" : "Ctrl") : m)))]
    .sort()
    .join("+");
}

/** The same key press: modifiers as a set (Mod resolved), the key ignoring case. */
export function sameHotkey(a: Hotkey, b: Hotkey, isMac: boolean): boolean {
  return (
    a.key.toLowerCase() === b.key.toLowerCase() &&
    normalModifiers(a.modifiers, isMac) === normalModifiers(b.modifiers, isMac)
  );
}

/**
 * A hotkey as people read it on this machine: macOS's own symbols there
 * (`⇧⌘M`, `⌘Enter`, modifiers in Apple's order), `Ctrl-Shift-M` elsewhere.
 */
export function formatHotkey(hotkey: Hotkey, isMac: boolean): string {
  const key = hotkey.key.length === 1 ? hotkey.key.toUpperCase() : hotkey.key;
  if (isMac) {
    const symbol: Record<string, string> = { Ctrl: "⌃", Alt: "⌥", Shift: "⇧", Mod: "⌘", Meta: "⌘" };
    const order = ["⌃", "⌥", "⇧", "⌘"];
    const held = [...new Set(hotkey.modifiers.map((m) => symbol[m] ?? m))];
    held.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    return held.join("") + key;
  }
  const name: Record<string, string> = { Mod: "Ctrl", Meta: "Win", Ctrl: "Ctrl", Alt: "Alt", Shift: "Shift" };
  return [...hotkey.modifiers.map((m) => name[m] ?? m), key].join("-");
}

/** A click with Shift held: "⇧-click" or "Shift-click". */
export function shiftClickName(isMac: boolean): string {
  return isMac ? "⇧-click" : "Shift-click";
}

/** A click with the command key and Option/Alt held: "⌘⌥-click" or "Ctrl-Alt-click". */
export function modAltClickName(isMac: boolean): string {
  return isMac ? "⌘⌥-click" : "Ctrl-Alt-click";
}

/** A click with the platform's command key held, in words: "⌘-click" or "Ctrl-click". */
export function modClickName(isMac: boolean): string {
  return isMac ? "⌘-click" : "Ctrl-click";
}

/**
 * What to do with each suggestion, given every command's effective hotkeys
 * (its custom keys when it has any, an empty list meaning "removed", else its
 * default keys). Only the commands in `effective` are looked at.
 */
export function planHotkeys(
  suggestions: readonly SuggestedHotkey[],
  effective: ReadonlyMap<string, readonly Hotkey[]>,
  isMac: boolean,
): HotkeyOutcome[] {
  return suggestions.map((suggestion) => {
    const own = effective.get(suggestion.commandId) ?? [];
    if (own.some((h) => sameHotkey(h, suggestion.hotkey, isMac)))
      return { kind: "already", suggestion };
    for (const [id, hotkeys] of effective) {
      if (id === suggestion.commandId) continue;
      if (hotkeys.some((h) => sameHotkey(h, suggestion.hotkey, isMac)))
        return { kind: "clash", suggestion, holderId: id };
    }
    if (own.length > 0) return { kind: "kept", suggestion, existing: own };
    return { kind: "bind", suggestion };
  });
}

/**
 * A command's effective hotkeys: custom keys win when the command has an
 * entry at all (an empty list is a removed default), else the defaults.
 */
export function effectiveHotkeys(
  commandIds: Iterable<string>,
  custom: Readonly<Record<string, readonly Hotkey[] | undefined>>,
  defaults: Readonly<Record<string, readonly Hotkey[] | undefined>>,
): Map<string, readonly Hotkey[]> {
  const out = new Map<string, readonly Hotkey[]>();
  for (const id of commandIds) {
    const keys = Object.prototype.hasOwnProperty.call(custom, id) ? custom[id] : defaults[id];
    out.set(id, keys ?? []);
  }
  return out;
}

