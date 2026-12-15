/**
 * The defaults / custom switch in Document highlighting, modelled on the one
 * in Comment files and IDs (files-mode.ts). On the defaults, the heading table
 * and the ticked-box switch are the plugin's, so a later change to a default
 * reaches the vault; the reader's own table waits behind the switch, never
 * lost, and comes back when it is turned on again.
 */

import { ITEM_STATES, type ItemState, defaultItemRows } from "./review-items";

export type ItemRowsValue = Record<ItemState, { patterns: string[]; words: string[] }>;

export interface HighlightValues {
  itemRows: ItemRowsValue;
  tickedBoxCloses: boolean;
}

export function defaultHighlightValues(): HighlightValues {
  return { itemRows: defaultItemRows(), tickedBoxCloses: true };
}

function stringList(value: unknown): string[] | null {
  return Array.isArray(value) && value.every((v) => typeof v === "string") ? [...value] : null;
}

/**
 * The section's values out of a settings object, as copies: a row that is
 * missing or malformed is taken from the defaults, as is a ticked-box switch
 * that is not a boolean.
 */
export function pickHighlight(values: Record<string, unknown>): HighlightValues {
  const defaults = defaultHighlightValues();
  const rows = values.itemRows && typeof values.itemRows === "object" ? (values.itemRows as Record<string, unknown>) : {};
  const itemRows = {} as ItemRowsValue;
  for (const state of ITEM_STATES) {
    const row = rows[state] && typeof rows[state] === "object" ? (rows[state] as Record<string, unknown>) : {};
    const patterns = stringList(row.patterns);
    const words = stringList(row.words);
    itemRows[state] =
      patterns && words ? { patterns, words } : { patterns: [...defaults.itemRows[state].patterns], words: [...defaults.itemRows[state].words] };
  }
  return {
    itemRows,
    tickedBoxCloses: typeof values.tickedBoxCloses === "boolean" ? values.tickedBoxCloses : defaults.tickedBoxCloses,
  };
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function sameHighlight(a: HighlightValues, b: HighlightValues): boolean {
  return (
    a.tickedBoxCloses === b.tickedBoxCloses &&
    ITEM_STATES.every(
      (s) => sameList(a.itemRows[s].patterns, b.itemRows[s].patterns) && sameList(a.itemRows[s].words, b.itemRows[s].words),
    )
  );
}

function copyValues(v: HighlightValues): HighlightValues {
  return pickHighlight(v as unknown as Record<string, unknown>);
}

/**
 * Settle the switch on a settings object at load, in place. A vault saved
 * before the switch existed starts on Custom when its table or ticked-box
 * switch differs from the defaults, keeping them, so what it highlights does
 * not change; one on the defaults starts on the defaults. On Custom the values
 * in use are the reader's (as the load's own upgrades left them) and
 * `highlightCustom` mirrors them. On the defaults the values in use are the
 * defaults, so a later change to a default reaches the vault, and the
 * reader's own, if any, wait in `highlightCustom`.
 */
export function applyHighlightMode(out: Record<string, unknown>): void {
  const defaults = defaultHighlightValues();
  const current = pickHighlight(out);
  if (typeof out.highlightUseCustom !== "boolean") {
    out.highlightUseCustom = !sameHighlight(current, defaults);
    out.highlightCustom = null;
  }
  const kept =
    out.highlightCustom && typeof out.highlightCustom === "object"
      ? pickHighlight(out.highlightCustom as Record<string, unknown>)
      : null;
  if (out.highlightUseCustom) {
    useValues(out, current);
    out.highlightCustom = copyValues(current);
  } else {
    useValues(out, defaults);
    out.highlightCustom = kept;
  }
}

function useValues(out: Record<string, unknown>, v: HighlightValues): void {
  const c = copyValues(v);
  out.itemRows = c.itemRows;
  out.tickedBoxCloses = c.tickedBoxCloses;
}

/** Turn Custom on or off, in place, losing neither the reader's values nor the defaults. */
export function setHighlightMode(out: Record<string, unknown>, custom: boolean): void {
  const kept =
    out.highlightCustom && typeof out.highlightCustom === "object"
      ? pickHighlight(out.highlightCustom as Record<string, unknown>)
      : null;
  if (custom) {
    // The reader's own set comes back; with none kept, Custom starts from the values in use.
    useValues(out, kept ?? pickHighlight(out));
    out.highlightUseCustom = true;
    out.highlightCustom = copyValues(pickHighlight(out));
    return;
  }
  const mine = pickHighlight(out);
  // Keep only a set that differs from the defaults: never write the defaults over a kept set.
  if (!sameHighlight(mine, defaultHighlightValues())) out.highlightCustom = copyValues(mine);
  out.highlightUseCustom = false;
  useValues(out, defaultHighlightValues());
}

/** After a change on Custom, the kept copy follows the values in use. */
export function syncHighlightCustom(out: Record<string, unknown>): void {
  if (out.highlightUseCustom) out.highlightCustom = copyValues(pickHighlight(out));
}
