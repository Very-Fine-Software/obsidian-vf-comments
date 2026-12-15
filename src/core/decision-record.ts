/**
 * A new decision record in the shape DECISIONS.md describes: the next "Dn"
 * number in a document, the template text of an open record, and where in the
 * document it goes so it stands as its own block. Pure; no Obsidian imports.
 */

import { DECLINE, DO_AS_RECOMMENDED } from "./answer-box";
import { findHeadings } from "./headings";

/** The word a new record's heading carries for its title, selected after insertion. */
export const TITLE_PLACEHOLDER = "Title";

const DECISION_NUMBER_RE = /^D(\d+)[.:]/i;

/** One more than the highest "Dn." or "Dn:" heading in the document (headings in fenced code do not count); 1 when there is none. */
export function nextDecisionNumber(doc: string): number {
  let highest = 0;
  for (const heading of findHeadings(doc)) {
    const hit = DECISION_NUMBER_RE.exec(heading.text);
    if (hit) highest = Math.max(highest, Number(hit[1]));
  }
  return highest + 1;
}

/** The text of an open record numbered `n`, ending at its two answer boxes, with no trailing newline. */
export function decisionRecordTemplate(n: number): string {
  return [
    `### D${n}. ${TITLE_PLACEHOLDER} · open`,
    "",
    "**Question:** One sentence that a reader without the context can follow.",
    "",
    "**Options:**",
    "",
    "1. **First option** — what it is; what it costs.",
    "2. **Second option** — what it is; what it costs.",
    "",
    "**Recommended:** option 1, because one sentence. Rejected: 2 because why not.",
    "",
    `- [ ] ${DO_AS_RECOMMENDED}`,
    `- [ ] ${DECLINE}`,
  ].join("\n");
}

export interface DecisionRecordInsertion {
  /** The range of the document to replace (empty, or a blank line's whitespace). */
  from: number;
  to: number;
  text: string;
  /** Document offsets of the title placeholder after the replacement. */
  selectFrom: number;
  selectTo: number;
}

const BLANK_RE = /^[ \t\r]*$/;

function trailingNewlines(text: string): number {
  const hit = /\n*$/.exec(text);
  return hit ? hit[0].length : 0;
}

function leadingNewlines(text: string): number {
  const hit = /^\n*/.exec(text);
  return hit ? hit[0].length : 0;
}

/**
 * Where a new record goes for a cursor at `offset`, and the text to put
 * there. On a blank line it takes that line; on a line with text it goes
 * after the paragraph the line belongs to, so a paragraph is never split.
 * Newlines are added on either side as needed for a blank line between the
 * record and its neighbours.
 */
export function insertDecisionRecord(
  doc: string,
  offset: number,
): DecisionRecordInsertion {
  const at = Math.max(0, Math.min(offset, doc.length));
  const lineStart = doc.lastIndexOf("\n", at - 1) + 1;
  const nextBreak = doc.indexOf("\n", at);
  const lineEnd = nextBreak === -1 ? doc.length : nextBreak;

  let from: number;
  let to: number;
  if (BLANK_RE.test(doc.slice(lineStart, lineEnd))) {
    from = lineStart;
    to = lineEnd;
  } else {
    // Walk to the last line of this paragraph.
    let end = lineEnd;
    while (end < doc.length) {
      const following = doc.indexOf("\n", end + 1);
      const followingEnd = following === -1 ? doc.length : following;
      if (BLANK_RE.test(doc.slice(end + 1, followingEnd))) break;
      end = followingEnd;
    }
    from = end;
    to = end;
  }

  const before = doc.slice(0, from);
  const after = doc.slice(to);
  const prefix =
    before.trim() === ""
      ? ""
      : "\n".repeat(Math.max(0, 2 - trailingNewlines(before)));
  const suffix =
    after.trim() === ""
      ? after.startsWith("\n")
        ? ""
        : "\n"
      : "\n".repeat(Math.max(0, 2 - leadingNewlines(after)));

  const record = decisionRecordTemplate(nextDecisionNumber(doc));
  const text = prefix + record + suffix;
  const selectFrom = from + prefix.length + record.indexOf(TITLE_PLACEHOLDER);
  return {
    from,
    to,
    text,
    selectFrom,
    selectTo: selectFrom + TITLE_PLACEHOLDER.length,
  };
}
