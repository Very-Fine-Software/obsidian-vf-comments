/**
 * Comments on a whole Markdown document (SPEC "Comments on any file",
 * whole-file comments). Such a thread quotes no passage (`exact: ""`, as a drawing's
 * does) and is found by its `doc:`, so an agent can comment on a document by
 * writing the thread file alone. A writer that may edit the document also
 * adds a footnote definition for it with no marker in the text: GitHub hides
 * an unreferenced definition, Obsidian shows it in source, and an agent that
 * reads only the document still sees that the comment exists. That line is
 * optional, and never a problem when its marker is "missing".
 *
 * Pure: nothing here knows Obsidian.
 */

import { isQuoteless } from "./drawing";
import {
  definitionInsertion,
  findDefinitions,
  makeDefinition,
  FOOTNOTE_STYLE,
  type Edit,
  type MarkerStyle,
} from "./footnotes";
import { reviewState } from "./review-state";
import type { Thread } from "./thread-file";

/** The label a whole-document comment's definition line carries. */
export const WHOLE_DOCUMENT_LABEL = "on the whole document";

/** True for a thread on a Markdown document that quotes no passage. */
export const isWholeDocumentThread = isQuoteless;

/** `[^id]: [thread: "on the whole document"](link)`, or its reference-link form. */
export function wholeDocumentDefinition(
  id: string,
  link: string,
  style: MarkerStyle = FOOTNOTE_STYLE,
): string {
  return makeDefinition(id, WHOLE_DOCUMENT_LABEL, link, style);
}

/**
 * The edit that adds `definition` for thread `id` with no marker in the text,
 * placed with the document's other definitions; none when the document
 * already has a definition for `id`.
 */
export function definitionOnlyEdits(
  doc: string,
  id: string,
  definition: string,
): Edit[] {
  if (findDefinitions(doc).some((d) => d.id === id)) return [];
  const ins = definitionInsertion(doc, definition);
  return [{ from: ins.offset, to: ins.offset, text: ins.text }];
}

/**
 * Split a listing's cards into the whole-document ones and the rest, each in
 * the order given. The pane lists the whole-document ones first, under their
 * own heading.
 */
export function partitionWholeDocument<T>(
  cards: readonly T[],
  isWhole: (card: T) => boolean,
): { whole: T[]; rest: T[] } {
  const whole: T[] = [];
  const rest: T[] = [];
  for (const card of cards) (isWhole(card) ? whole : rest).push(card);
  return { whole, rest };
}

/**
 * Where a comment stands in the jump walk: a whole-document comment before
 * every passage (it is about all of them), a passage comment where its passage
 * starts, and one with no place at the end.
 */
export function walkPosition(
  wholeDocument: boolean,
  passageFrom: number | null,
): number | null {
  return wholeDocument ? -1 : passageFrom;
}

/** What the strip and the status bar say about one document. */
export interface CommentSummary {
  /** Every comment on the document, resolved ones included. */
  total: number;
  /** Comments waiting for the reader's review. */
  waiting: number;
  /** Comments on the document as a whole. */
  wholeDocument: number;
  /** Of those, the ones waiting for the reader's review. */
  wholeDocumentWaiting: number;
}

export const EMPTY_SUMMARY: CommentSummary = {
  total: 0,
  waiting: 0,
  wholeDocument: 0,
  wholeDocumentWaiting: 0,
};

/** Count a document's comments, as the reader `reader` sees them. */
export function summarizeComments(
  threads: readonly {
    thread: Pick<Thread, "state" | "entries">;
    wholeDocument: boolean;
  }[],
  reader: string,
): CommentSummary {
  const summary = { ...EMPTY_SUMMARY };
  const name = reader.trim();
  for (const { thread, wholeDocument } of threads) {
    const waiting = name !== "" && reviewState(thread, name) === "review";
    summary.total++;
    if (waiting) summary.waiting++;
    if (wholeDocument) {
      summary.wholeDocument++;
      if (waiting) summary.wholeDocumentWaiting++;
    }
  }
  return summary;
}

function comments(n: number): string {
  return `${n} ${n === 1 ? "comment" : "comments"}`;
}

/**
 * The strip at the top of a document: its whole-document comments, or null
 * when it has none (the strip is not shown).
 */
export function stripText(summary: CommentSummary): string | null {
  if (summary.wholeDocument === 0) return null;
  const head = `${comments(summary.wholeDocument)} on this document`;
  return summary.wholeDocumentWaiting > 0
    ? `${head} · ${summary.wholeDocumentWaiting} waiting on you`
    : head;
}

/** The status bar's count for the active document; null when it has no comments. */
export function statusBarText(summary: CommentSummary): string | null {
  if (summary.total === 0) return null;
  return summary.waiting > 0
    ? `${comments(summary.total)} · ${summary.waiting} waiting on you`
    : comments(summary.total);
}

/**
 * A comment cannot start on a heading line (a marker there breaks links to
 * the heading), so a selection in one is offered a comment on the whole
 * document instead, its reply box started with the heading quoted. The
 * heading's words at `offset`, without its `#`s or closing `#`s; null when
 * `offset` is not on a heading line.
 */
export function headingTextAt(doc: string, offset: number): string | null {
  const start = doc.lastIndexOf("\n", offset - 1) + 1;
  const end = doc.indexOf("\n", offset);
  const line = doc.slice(start, end === -1 ? doc.length : end).replace(/\r$/, "");
  const m = /^#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(line);
  return m ? m[1] : null;
}

/** The reply box's starting text for a whole-document comment about `heading`: the heading quoted, then a blank line to type under. */
export function headingQuoteDraft(heading: string): string {
  return `> ${heading}\n\n`;
}

/** What the dialog says when a comment is started on a heading line. */
export function headingRefusalOffer(heading: string): { title: string; body: string[]; confirm: string } {
  return {
    title: "Comments can't start on a heading",
    body: [
      `A marker in “${heading}” would break links to that heading.`,
      "Comment on the whole document instead, with the heading quoted in your comment? Or cancel and select words in the section's text.",
    ],
    confirm: "Comment on the whole document",
  };
}
