import {
  DEFAULT_CLOSED_PATTERNS,
  DEFAULT_CLOSING_WORDS,
  DEFAULT_ITEM_PATTERNS,
  DEFAULT_ITEM_ROWS,
  DEFAULT_OPEN_WORDS,
  type ReviewItemRules,
} from "../src/core/review-items";

/** The item settings as they were before the four-state table: four flat lists and the box switch. */
export interface LegacyRules {
  itemPatterns?: readonly string[];
  closedPatterns?: readonly string[];
  openWords?: readonly string[];
  closingWords?: readonly string[];
  tickedBoxCloses?: boolean;
}

/**
 * Rules written the old way, as the table reads them: the item patterns and
 * open words are the Open row, the closed patterns and closing words the
 * Closed row, and Review and FYI are the defaults.
 */
export function legacy(old: LegacyRules = {}): ReviewItemRules {
  return {
    rows: {
      ...DEFAULT_ITEM_ROWS,
      open: {
        patterns: old.itemPatterns ?? DEFAULT_ITEM_PATTERNS,
        words: old.openWords ?? DEFAULT_OPEN_WORDS,
      },
      closed: {
        patterns: old.closedPatterns ?? DEFAULT_CLOSED_PATTERNS,
        words: old.closingWords ?? DEFAULT_CLOSING_WORDS,
      },
    },
    tickedBoxCloses: old.tickedBoxCloses ?? true,
  };
}
