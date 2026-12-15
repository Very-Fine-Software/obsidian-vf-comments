/**
 * The pane's outline as rows that fold: which headings have something under
 * them, which are hidden by a folded heading above, what a folded heading
 * hides, and which heading's section a place in the document falls in. Pure;
 * no Obsidian imports.
 */

import type { Heading, OutlineSection } from "./headings";
import type { ReviewState } from "./review-state";

/**
 * A heading's identity across edits: its level, its words, and which
 * occurrence of those words it is. Offsets move with every keystroke above the
 * heading; this does not, so a folded heading stays folded while the reader
 * types.
 */
export function headingKeys(headings: readonly Heading[]): string[] {
  const seen = new Map<string, number>();
  return headings.map((h) => {
    const base = `${h.level}|${h.text}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return `${base}|${n}`;
  });
}

export interface OutlineRow<T> {
  section: OutlineSection<T>;
  /** The heading's key (see headingKeys); null for the stretch above the first heading. */
  key: string | null;
  /** False when a folded heading above hides this row. */
  visible: boolean;
  /** True when something sits under the heading: items, or deeper headings. */
  foldable: boolean;
  folded: boolean;
  /** For a folded heading: every item it hides, its own and its subheadings'. */
  hidden: T[];
  /** For a folded heading: the subheadings it hides. */
  hiddenHeadings: Heading[];
}

/**
 * Lay the sections out as rows. `keyOf` gives a section's heading key (from
 * headingKeys over the document's full heading list); `isFolded` says which
 * keys the reader folded. A heading folds its own items and every following
 * section until the next heading of the same or a higher level.
 */
export function outlineRows<T>(
  sections: readonly OutlineSection<T>[],
  keyOf: (heading: Heading) => string,
  isFolded: (key: string) => boolean,
): OutlineRow<T>[] {
  const rows: OutlineRow<T>[] = sections.map((section, i) => {
    const heading = section.heading;
    const next = sections[i + 1]?.heading;
    const foldable =
      heading !== null &&
      (section.items.length > 0 ||
        (next !== null && next !== undefined && next.level > heading.level));
    const key = heading ? keyOf(heading) : null;
    return {
      section,
      key,
      visible: true,
      foldable,
      folded: foldable && key !== null && isFolded(key),
      hidden: [],
      hiddenHeadings: [],
    };
  });
  // Walk down with the folded headings still open above the current row.
  let foldedAt: OutlineRow<T> | null = null;
  for (const row of rows) {
    const heading = row.section.heading;
    if (
      foldedAt &&
      heading &&
      heading.level <= (foldedAt.section.heading as Heading).level
    )
      foldedAt = null;
    if (foldedAt) {
      row.visible = false;
      foldedAt.hidden.push(...row.section.items);
      if (heading) foldedAt.hiddenHeadings.push(heading);
      continue;
    }
    if (row.folded) {
      foldedAt = row;
      row.hidden.push(...row.section.items);
    }
  }
  return rows;
}

/**
 * The offset where a heading's section ends: the next heading of the same or a
 * higher level, else the end of the document (Infinity).
 */
export function sectionEnd(
  headings: readonly Heading[],
  index: number,
): number {
  const level = headings[index].level;
  for (let j = index + 1; j < headings.length; j++)
    if (headings[j].level <= level) return headings[j].from;
  return Number.POSITIVE_INFINITY;
}

/**
 * Which of the shown headings to highlight for a place in the document: the
 * deepest shown heading whose section holds `offset`. `shown` is the `from` of
 * each heading drawn in the pane (an outline that leaves headings out, or a
 * folded one, still highlights the shown heading the place sits under). Null
 * above the first heading, or when no shown heading's section holds it.
 */
export function activeHeadingFrom(
  headings: readonly Heading[],
  shown: ReadonlySet<number>,
  offset: number,
): number | null {
  let best: number | null = null;
  for (let i = 0; i < headings.length; i++) {
    const h = headings[i];
    if (h.from > offset) break;
    if (!shown.has(h.from)) continue;
    if (sectionEnd(headings, i) > offset) best = h.from;
  }
  return best;
}

/**
 * What a folded heading says it hides: the open and review items under it,
 * then the comments still waiting on someone, by state ("3 open headings ·
 * 1 review heading · 2 waiting · 1 open"); FYI and closed headings and resolved
 * comments ask nothing and are not counted. Empty when nothing it hides
 * needs anyone.
 */
export function foldSummary(
  states: readonly ReviewState[],
  openItems = 0,
  reviewItems = 0,
): string {
  const waiting = states.filter((s) => s === "review").length;
  const open = states.filter((s) => s === "open").length;
  const parts: string[] = [];
  if (openItems > 0) parts.push(`${openItems} open heading${openItems === 1 ? "" : "s"}`);
  if (reviewItems > 0) parts.push(`${reviewItems} review heading${reviewItems === 1 ? "" : "s"}`);
  if (waiting > 0) parts.push(`${waiting} waiting`);
  if (open > 0) parts.push(`${open} open`);
  return parts.join(" · ");
}
