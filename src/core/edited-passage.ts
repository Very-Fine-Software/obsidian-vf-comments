/**
 * An edited passage keeps its comment. When a thread's `exact` is no longer in
 * the document but its marker still is, the passage is taken to be the text
 * that now sits before the marker: it ends at the marker and starts where the
 * old passage's beginning can still be recognised, within the marker's own
 * block (never across a blank line, a heading, a list item's start or a table
 * cell), and never longer than a cap. The comment file is not rewritten: the
 * original wording stays in `exact`, and the pane says the passage was edited.
 *
 * Pure; works on the text with the markers stripped (see `stripMarkers`), so
 * other threads' markers inside the passage do not count as text.
 */

import type { TextQuoteSelector } from "./anchor";
import type { ReferenceHit, StrippedDoc } from "./footnotes";

/** The shortest beginning of the old passage (or tail of its prefix) that counts as recognised. */
export const MIN_RECOGNISED_CHARS = 4;
/** The shortest tail of the old prefix that counts: a few characters before a passage are too common to place it. */
export const MIN_PREFIX_TAIL_CHARS = 8;
/** No edited passage is longer than this, whatever the old one was. */
export const EDITED_PASSAGE_HARD_CAP = 2000;
/** Room an edited passage may grow by beyond the old one's length (or double it, whichever is more). */
export const EDITED_PASSAGE_SLACK = 200;

export interface PassageSpan {
  from: number;
  to: number;
}

const isSpaceOrTab = (c: string | undefined) => c === " " || c === "\t";

/** The start of the line holding `offset`. */
function lineStartOf(text: string, offset: number): number {
  return text.lastIndexOf("\n", offset - 1) + 1;
}

/** `[start, end)` of the line holding `offset`, newline excluded. */
function lineAt(text: string, offset: number): { start: number; end: number } {
  const start = lineStartOf(text, offset);
  const nl = text.indexOf("\n", start);
  return { start, end: nl === -1 ? text.length : nl };
}

const HEADING_RE = /^ {0,3}#{1,6}(\s|$)/;
const BLANK_RE = /^[\s>]*$/;
/** Blockquote marks, then a list item's bullet or number and an optional task box. */
const LINE_LEAD_RE =
  /^((?: {0,3}>[ \t]?)*)([ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?)?/;
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/;

/**
 * The earliest offset an edited passage ending at `end` may start at: the
 * start of its block. A block ends above at a blank line (a line of only
 * blockquote marks counts), a heading or a code fence; a list item's line is
 * a block of its own from just after its bullet; in a table row, the cell.
 */
export function blockStartBefore(text: string, end: number): number {
  let line = lineAt(text, end);
  const first = text.slice(line.start, line.end);
  // A table row: the cell the marker is in.
  if (/^\s*\|/.test(first)) {
    const bar = text.lastIndexOf("|", end - 1);
    return bar >= line.start ? bar + 1 : line.start;
  }
  let start = line.start;
  for (;;) {
    const content = text.slice(line.start, line.end);
    const lead = LINE_LEAD_RE.exec(content);
    const quote = lead?.[1] ?? "";
    const bullet = lead?.[2] ?? "";
    start = line.start + quote.length + bullet.length;
    if (bullet) return start;
    if (line.start === 0) return start;
    const prev = lineAt(text, line.start - 1);
    const prevText = text.slice(prev.start, prev.end);
    if (
      BLANK_RE.test(prevText) ||
      HEADING_RE.test(prevText) ||
      FENCE_RE.test(prevText)
    )
      return start;
    if (/^\s*\|/.test(prevText)) return start;
    line = prev;
  }
}

/** The longest k (at least `min`) for which `has(k)` holds, given it holds for every smaller k; 0 when none. */
function longest(
  max: number,
  min: number,
  has: (k: number) => boolean,
): number {
  if (max < min || !has(min)) return 0;
  let lo = min;
  let hi = max;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (has(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Every index of `needle` in `hay`. */
function occurrences(hay: string, needle: string): number[] {
  const out: number[] = [];
  for (let i = hay.indexOf(needle); i !== -1; i = hay.indexOf(needle, i + 1))
    out.push(i);
  return out;
}

/** The last sentence boundary in `text[lo, hi)`: the offset just after `. ` (or `!`, `?`, closing quotes). */
function sentenceStart(text: string, lo: number, hi: number): number | null {
  const re = /[.!?]+["'”’)\]]*[ \t\n]+/g;
  re.lastIndex = lo;
  let found: number | null = null;
  for (let m = re.exec(text); m && m.index < hi; m = re.exec(text)) {
    const after = m.index + m[0].length;
    if (after < hi) found = after;
  }
  return found;
}

/**
 * The passage of a thread whose `exact` is gone but whose marker sits at
 * `markerAt` (in the stripped text). Null when nothing but whitespace stands
 * before the marker in its block.
 */
export function editedPassageRange(
  text: string,
  markerAt: number,
  selector: TextQuoteSelector,
): PassageSpan | null {
  let to = Math.min(Math.max(markerAt, 0), text.length);
  while (to > 0 && isSpaceOrTab(text[to - 1])) to--;
  const blockStart = blockStartBefore(text, to);
  if (to <= blockStart) return null;

  // An old passage over several paragraphs: only its last can still be in
  // the marker's block, and its prefix sits before the first.
  const exact = selector.exact;
  const paragraphs = exact.split(/\n[ \t>]*\n/);
  const needle = paragraphs[paragraphs.length - 1].replace(/^\s+/, "");
  const cap = Math.min(
    EDITED_PASSAGE_HARD_CAP,
    Math.max(exact.length * 2, exact.length + EDITED_PASSAGE_SLACK),
  );
  const lowest = Math.max(blockStart, to - cap);
  const window = text.slice(lowest, to);
  const expected = to - needle.length;

  let from: number | null = null;

  // 1. The longest beginning of the old passage still in the block.
  const k = longest(
    needle.length,
    Math.min(MIN_RECOGNISED_CHARS, needle.length),
    (n) => window.includes(needle.slice(0, n)),
  );
  if (k > 0 && needle.length > 0) {
    const hits = occurrences(window, needle.slice(0, k)).map((i) => lowest + i);
    from = hits.reduce((a, b) =>
      Math.abs(b - expected) < Math.abs(a - expected) ? b : a,
    );
  }

  // 2. The text that stood just before it (the selector's prefix), when the
  // passage is a single paragraph: it starts right after that.
  const prefix = selector.prefix ?? "";
  if (from === null && paragraphs.length === 1 && prefix) {
    const searchFrom = Math.max(0, lowest - prefix.length);
    const hay = text.slice(searchFrom, to);
    const j = longest(
      prefix.length,
      Math.min(MIN_PREFIX_TAIL_CHARS, prefix.length),
      (n) => hay.includes(prefix.slice(prefix.length - n)),
    );
    if (j > 0) {
      const tail = prefix.slice(prefix.length - j);
      const ends = occurrences(hay, tail)
        .map((i) => searchFrom + i + tail.length)
        .filter((e) => e >= lowest && e < to);
      if (ends.length > 0)
        from = ends.reduce((a, b) =>
          Math.abs(b - expected) < Math.abs(a - expected) ? b : a,
        );
    }
  }

  // 3. The start of the sentence the marker ends, else of the block.
  if (from === null) from = sentenceStart(text, lowest, to) ?? lowest;

  // Cut by the cap mid-word: start at the next word.
  if (
    from === lowest &&
    lowest > blockStart &&
    !/\s/.test(text[lowest - 1] ?? " ")
  ) {
    const space = text.slice(lowest, to).search(/\s/);
    if (space !== -1) from = lowest + space;
  }
  while (from < to && /\s/.test(text[from])) from++;
  return from < to ? { from, to } : null;
}

/** Where an edited passage was found in the document as written (markers included). */
export interface EditedPassage {
  /** The passage, in the document's own offsets; null when nothing stands before the marker. */
  range: PassageSpan | null;
  /** Where the thread's marker starts. */
  markerAt: number;
}

/**
 * The edited passage of thread `id` in `doc`, from its marker (the first one
 * outside code; see `findReferences`). Null when the document has no marker
 * for it, which is what "anchor not found" means from 0.22.0 on. `stripped`
 * and `markers` are the caller's, computed once per document.
 */
export function findEditedPassage(
  stripped: StrippedDoc,
  markers: ReadonlyMap<string, number>,
  id: string,
  selector: TextQuoteSelector,
): EditedPassage | null {
  const markerAt = markers.get(id);
  if (markerAt === undefined) return null;
  const span = editedPassageRange(stripped.text, stripped.toStripped(markerAt), selector);
  return {
    markerAt,
    range: span
      ? { from: stripped.toOriginal(span.from, "start"), to: stripped.toOriginal(span.to, "end") }
      : null,
  };
}

/** Each thread id's first marker outside code, by where it starts. */
export function firstMarkers(refs: ReadonlyArray<ReferenceHit>): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of refs) if (!out.has(r.id)) out.set(r.id, r.from);
  return out;
}
