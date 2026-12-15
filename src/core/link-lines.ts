/**
 * How a document's comment link lines (`[^t-…]: [thread: …](…)`) are drawn
 * in the editor. They stay in the file whatever is chosen.
 *
 * - shown: as written.
 * - folded: each run of link lines becomes one line, "N comment links", in
 *   the open colour; clicking it, or moving the cursor into the run, shows it.
 * - hidden: each line becomes a faint "⋯".
 */
export type LinkLineDisplay = "shown" | "folded" | "hidden";
export const LINK_LINE_DISPLAY_ORDER: readonly LinkLineDisplay[] = ["shown", "folded", "hidden"];
export const DEFAULT_LINK_LINE_DISPLAY: LinkLineDisplay = "folded";

export function isLinkLineDisplay(value: unknown): value is LinkLineDisplay {
  return typeof value === "string" && (LINK_LINE_DISPLAY_ORDER as readonly string[]).includes(value);
}

/** A run of link lines, by 0-based line index, inclusive, and how many link lines it holds. */
export interface LinkLineRun {
  first: number;
  last: number;
  count: number;
}

/**
 * Group link lines into runs: consecutive link lines, with blank lines
 * between two of them counted in the run (so a blank-separated list folds as
 * one). A run never starts or ends on a blank line.
 */
export function linkLineRuns(isLink: readonly boolean[], isBlank: readonly boolean[]): LinkLineRun[] {
  const runs: LinkLineRun[] = [];
  let current: LinkLineRun | null = null;
  for (let i = 0; i < isLink.length; i++) {
    if (isLink[i]) {
      if (current) {
        current.last = i;
        current.count++;
      } else current = { first: i, last: i, count: 1 };
    } else if (!(isBlank[i] && current)) {
      if (current) runs.push(current);
      current = null;
    }
  }
  if (current) runs.push(current);
  return runs;
}

/** The next display in the cycle the command steps through. */
export function nextLinkLineDisplay(d: LinkLineDisplay): LinkLineDisplay {
  return LINK_LINE_DISPLAY_ORDER[(LINK_LINE_DISPLAY_ORDER.indexOf(d) + 1) % LINK_LINE_DISPLAY_ORDER.length];
}

/** The display in words, for the command's notice. */
export const LINK_LINE_DISPLAY_WORD: Readonly<Record<LinkLineDisplay, string>> = {
  shown: "shown",
  folded: "folded to one line",
  hidden: "hidden",
};
