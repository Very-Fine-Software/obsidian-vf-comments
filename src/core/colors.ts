/**
 * The five colours the pane and the editor give comments, one per state and
 * one for problems, and the schemes that set them. "Default" is the look VF
 * Comments has always had; "Color-blind safe" is a preset whose four loud
 * colours stay apart under the three common kinds of colour blindness at the
 * strength the badges draw them, with the same muted grey as Default for FYI;
 * "Custom" is the reader's own set, the only one that can be changed, kept
 * while a preset is in use so that trying a preset never loses it.
 */

export const COLOR_STATES = ["review", "open", "fyi", "resolved", "problems"] as const;
export type ColorState = (typeof COLOR_STATES)[number];

/** A CSS colour per state; null means the colour the stylesheet falls back to (the theme's yellow and orange for review and problems). */
export type StateColors = Record<ColorState, string | null>;

export const COLOR_SCHEMES = ["default", "color-blind-safe", "custom"] as const;
export type ColorScheme = (typeof COLOR_SCHEMES)[number];

export function isColorScheme(value: unknown): value is ColorScheme {
  return (
    typeof value === "string" &&
    (COLOR_SCHEMES as readonly string[]).includes(value)
  );
}

/**
 * Today's look: open is a light purple; FYI a light green, still news the
 * reader has not read; resolved a muted mid grey, the quietest, since a
 * resolved comment needs nothing again (resolved and FYI swapped on
 * 2026-11-26; before, FYI was the grey and resolved the green). Waiting for
 * your review and problems follow the theme's own yellow and orange, as they
 * did before they could be set.
 */
export const QUIET_GREY = "#9a9a9a";
export const DEFAULT_STATE_COLORS: StateColors = {
  review: null,
  open: "#b58cf6",
  fyi: "#8fd19e",
  resolved: QUIET_GREY,
  problems: null,
};

/**
 * The Default scheme before the 2026-11-26 swap. A saved set from before then
 * that matches it was the Default as the reader saw it, so migrations compare
 * against this, and an old set missing a colour gains this one's, keeping the
 * look the reader had.
 */
export const PRE_SWAP_DEFAULT_COLORS: StateColors = {
  review: null,
  open: "#b58cf6",
  fyi: QUIET_GREY,
  resolved: "#8fd19e",
  problems: null,
};

/**
 * Chosen by simulating the badges as drawn (each colour at 32% over a white
 * and a dark background) under protanopia, deuteranopia and tritanopia
 * (Machado 2009, full severity) and keeping the set whose closest pair stays
 * furthest apart: CIEDE2000 10.6 or more in every case, where the Default
 * set, with the Minimal theme's yellow and orange, falls to 3.4 (its yellow and
 * orange run together for deuteranopia). Gold and purple keep the Default's
 * meaning; problems move from orange to a dark magenta. The green and the
 * muted grey went to resolved and FYI respectively until 2026-11-26, when the
 * two swapped as in Default: FYI takes the green, resolved the grey. The swap
 * reassigns colours already in the set, so the checked separation between
 * the four loud colours still holds; the grey is told apart by lightness and
 * by its label rather than by hue.
 */
export const COLOR_BLIND_SAFE_COLORS: StateColors = {
  review: "#ffb000",
  open: "#9b7bff",
  fyi: "#4daf7c",
  resolved: QUIET_GREY,
  problems: "#8e0152",
};

/**
 * The reader's own colours, or null when Custom has never been chosen: the
 * first pick of Custom then starts from the scheme in use just before.
 */
export type CustomColors = StateColors | null;

/** The colours a scheme draws with. Custom with nothing saved draws the Default scheme's. */
export function schemeColors(
  scheme: ColorScheme,
  custom: CustomColors,
): StateColors {
  if (scheme === "custom") return { ...(custom ?? DEFAULT_STATE_COLORS) };
  if (scheme === "color-blind-safe") return { ...COLOR_BLIND_SAFE_COLORS };
  return { ...DEFAULT_STATE_COLORS };
}

export interface ColorChoice {
  scheme: ColorScheme;
  custom: CustomColors;
}

/** Only Custom's colours can be changed; Default and Color-blind safe are fixed sets. */
export function colorsEditable(scheme: ColorScheme): boolean {
  return scheme === "custom";
}

/**
 * Change scheme. The custom set is kept whatever is chosen, so going back to
 * Custom restores it. The first time Custom is chosen, with no custom set
 * saved, it starts from the colours of the scheme in use just before.
 */
export function chooseScheme(
  choice: ColorChoice,
  next: ColorScheme,
): ColorChoice {
  if (next === "custom" && choice.custom === null)
    return { scheme: next, custom: schemeColors(choice.scheme, null) };
  return { scheme: next, custom: choice.custom };
}

/**
 * A swatch clicked under a preset (Default or Color-blind safe) starts
 * Custom from that preset, so the click can go on to change the color. True
 * when that would replace a custom set the reader made that differs from the
 * preset, which needs their say first; false when Custom was never set or
 * already holds the preset's colors.
 */
export function customizingReplacesCustom(choice: ColorChoice): boolean {
  if (choice.scheme === "custom" || choice.custom === null) return false;
  const preset = schemeColors(choice.scheme, null);
  return COLOR_STATES.some(
    (s) => normalizeColor(preset[s]) !== normalizeColor(choice.custom?.[s] ?? null),
  );
}

/** Switch to Custom with the preset in use copied in: the custom set becomes the preset's colors. */
export function customizeFromPreset(choice: ColorChoice): ColorChoice {
  if (choice.scheme === "custom") return choice;
  return { scheme: "custom", custom: schemeColors(choice.scheme, null) };
}

/** Change one colour. Only Custom changes; under a preset nothing does. */
export function editColor(
  choice: ColorChoice,
  state: ColorState,
  value: string,
): ColorChoice {
  if (!colorsEditable(choice.scheme)) return choice;
  const base = schemeColors(choice.scheme, choice.custom);
  return { scheme: choice.scheme, custom: { ...base, [state]: value } };
}

/** Put one custom colour back to the Default scheme's. Under a preset nothing changes. */
export function resetColor(
  choice: ColorChoice,
  state: ColorState,
): ColorChoice {
  if (!colorsEditable(choice.scheme)) return choice;
  const base = schemeColors(choice.scheme, choice.custom);
  return {
    scheme: choice.scheme,
    custom: { ...base, [state]: DEFAULT_STATE_COLORS[state] },
  };
}

/** Whether a swatch offers its reset: under Custom, where that colour is not the Default scheme's. */
export function showsReset(choice: ColorChoice, state: ColorState): boolean {
  if (!colorsEditable(choice.scheme)) return false;
  const drawn = schemeColors(choice.scheme, choice.custom);
  return normalizeColor(drawn[state]) !== normalizeColor(DEFAULT_STATE_COLORS[state]);
}

/** True when the custom set differs from the Default scheme (or another base) anywhere. */
export function customDiffersFromDefault(
  custom: StateColors,
  base: StateColors = DEFAULT_STATE_COLORS,
): boolean {
  return COLOR_STATES.some(
    (s) => normalizeColor(custom[s]) !== normalizeColor(base[s]),
  );
}

function normalizeColor(value: string | null): string | null {
  return value === null ? null : value.trim().toLowerCase();
}

/** A saved custom set, with anything missing or not a string filled from the Default scheme (or `base`). */
export function readStateColors(
  saved: unknown,
  base: StateColors = DEFAULT_STATE_COLORS,
): StateColors {
  const out: StateColors = { ...base };
  if (saved && typeof saved === "object")
    for (const s of COLOR_STATES) {
      const v = (saved as Record<string, unknown>)[s];
      if (typeof v === "string" && v.trim()) out[s] = v.trim();
      else if (v === null) out[s] = null;
    }
  return out;
}

/**
 * Before 0.11.0 only two colours could be set, as `markerColor` (open) and
 * `resolvedColor`. A vault that had changed either starts in Custom with them,
 * over the Default it saw then; one that had not starts in Default, with no
 * custom set.
 */
export function migrateLegacyColors(
  saved: Record<string, unknown>,
): ColorChoice {
  const custom: StateColors = { ...PRE_SWAP_DEFAULT_COLORS };
  if (typeof saved.markerColor === "string" && saved.markerColor.trim())
    custom.open = saved.markerColor.trim();
  if (typeof saved.resolvedColor === "string" && saved.resolvedColor.trim())
    custom.resolved = saved.resolvedColor.trim();
  return customDiffersFromDefault(custom, PRE_SWAP_DEFAULT_COLORS)
    ? { scheme: "custom", custom }
    : { scheme: "default", custom: null };
}

/**
 * The colour settings as saved by any release, as this one keeps them.
 * `version` is the saved settings version:
 * - before 2 (0.11.0), the two legacy colours become a scheme (see `migrateLegacyColors`);
 * - before 3 (0.18.0), every vault saved a full custom set, Default's colours
 *   included, so a custom set equal to Default's under a preset was never the
 *   reader's choice and is dropped (null), letting the first pick of Custom
 *   start from the preset. A vault in Custom keeps its set as it is.
 * - before 4 (0.19.0), a saved custom set has no FYI colour; it gains the
 *   grey the Default had then, and every other colour is kept.
 * - A custom set from any version is the reader's own and is never changed by
 *   a later change to the presets (the 2026-11-26 resolved/FYI swap included).
 * Safe to run again on its own output.
 */
export function migrateColorSettings(
  saved: Record<string, unknown>,
  version: number,
): ColorChoice {
  if (version < 2 && saved.colorScheme === undefined)
    return migrateLegacyColors(saved);
  const scheme: ColorScheme = isColorScheme(saved.colorScheme)
    ? saved.colorScheme
    : "default";
  const raw = saved.customColors;
  if (raw === null || typeof raw !== "object") return { scheme, custom: null };
  const custom = readStateColors(raw, version < 4 ? PRE_SWAP_DEFAULT_COLORS : DEFAULT_STATE_COLORS);
  if (version < 3 && scheme !== "custom" && !customDiffersFromDefault(custom, PRE_SWAP_DEFAULT_COLORS))
    return { scheme, custom: null };
  return { scheme, custom };
}

/** "#abc", "#aabbcc" or "rgb(r, g, b)" / "rgba(…)" as "#rrggbb"; null when it is none of those. */
export function toHex(css: string): string | null {
  const s = css.trim().toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s);
  if (short)
    return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  const rgb =
    /^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)/.exec(
      s,
    );
  if (!rgb) return null;
  const part = (v: string) =>
    Math.max(0, Math.min(255, Math.round(Number(v))))
      .toString(16)
      .padStart(2, "0");
  return `#${part(rgb[1])}${part(rgb[2])}${part(rgb[3])}`;
}
