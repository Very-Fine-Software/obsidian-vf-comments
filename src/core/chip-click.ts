/**
 * What a click on one of the pane's count chips does. A plain click walks
 * the comments in that group, the way the jump button walks what needs the
 * reader (Shift goes back, as it does there); Mod (Cmd, Ctrl) shows or hides
 * the group; Mod+Alt hides the other groups, and again brings them back.
 */

import { type PaneGroup, PANE_GROUP_ORDER } from "./review-state";
import { modAltClickName, modClickName, shiftClickName } from "./hotkeys";

export type ChipClickAction = "next" | "previous" | "toggle" | "solo";

/** `mod` is Cmd on macOS, Ctrl elsewhere. */
export function chipClickAction(keys: { mod: boolean; alt: boolean; shift: boolean }): ChipClickAction {
  if (keys.mod) return keys.alt ? "solo" : "toggle";
  return keys.shift ? "previous" : "next";
}

/**
 * The hidden groups after a Mod+Alt click on `group`. When the pane already
 * shows `group` alone, the click puts back the groups hidden before the solo
 * (`before`, or none when it is not known); otherwise every other group is
 * hidden and the current hidden set is returned as the one to restore later
 * (or, when another group was alone, the set from before that solo).
 */
export function soloGroup(
  hidden: readonly PaneGroup[],
  group: PaneGroup,
  before: readonly PaneGroup[] | null,
): { hidden: PaneGroup[]; before: PaneGroup[] | null } {
  const alone = PANE_GROUP_ORDER.filter((g) => g !== group);
  const isAlone =
    !hidden.includes(group) && alone.every((g) => hidden.includes(g));
  if (isAlone)
    return { hidden: PANE_GROUP_ORDER.filter((g) => (before ?? []).includes(g) && g !== group), before: null };
  // Moving a solo from one chip to another keeps the set from before the first.
  const anotherAlone = before !== null && hidden.length === PANE_GROUP_ORDER.length - 1;
  return { hidden: alone, before: anotherAlone ? [...before] : [...hidden] };
}

/**
 * The chip's hover lines after its count and meaning: one per kind of click.
 * `hiddenGroups` is the pane's hidden set, so each line says which way its
 * click goes now.
 */
export function chipHelpLines(
  group: PaneGroup,
  hiddenGroups: readonly PaneGroup[],
  mac: boolean,
): string[] {
  const others = PANE_GROUP_ORDER.filter((g) => g !== group);
  const alone = !hiddenGroups.includes(group) && others.every((g) => hiddenGroups.includes(g));
  // Kept short, one line each: a tooltip that wraps is hard to scan.
  return [
    "Click: next item",
    `${shiftClickName(mac)}: previous item`,
    `${modClickName(mac)}: ${hiddenGroups.includes(group) ? "show" : "hide"} this group`,
    `${modAltClickName(mac)}: ${alone ? "show" : "hide"} other groups`,
  ];
}
