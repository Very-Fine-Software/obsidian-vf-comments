/**
 * Where a document has code: fenced code blocks (``` or ~~~, three or more,
 * any info string) and inline code spans. A `[^t-…]` in code is example text
 * (a README showing what a marker looks like), never a thread: it is not a
 * marker, not a definition line, and new definitions never go after it.
 * Pure; no Obsidian imports.
 */

export interface CodeRange {
  /** Offset of the first character in code (a fence's opening line start, a span's opening backtick). */
  from: number;
  /** Offset just past the code (the closing fence line's end, or past a span's closing backtick). */
  to: number;
}

/**
 * An opening fence: up to the line's own indentation and any blockquote
 * markers, then three or more backticks or tildes. A backtick fence's info
 * string may not hold a backtick (CommonMark), or the line is inline code.
 */
const FENCE_OPEN_RE = /^[ \t]*(?:>[ \t]?)*[ \t]*(`{3,}|~{3,})(.*)$/;

interface Line {
  text: string;
  from: number;
  /** End of the line, before its newline. */
  to: number;
}

function linesOf(doc: string): Line[] {
  const out: Line[] = [];
  let from = 0;
  for (;;) {
    const nl = doc.indexOf("\n", from);
    const to = nl === -1 ? doc.length : nl;
    out.push({ text: doc.slice(from, to).replace(/\r$/, ""), from, to });
    if (nl === -1) return out;
    from = nl + 1;
  }
}

function closesFence(line: string, marker: string): boolean {
  const m = /^[ \t]*(?:>[ \t]?)*[ \t]*(`{3,}|~{3,})[ \t]*$/.exec(line);
  return !!m && m[1][0] === marker[0] && m[1].length >= marker.length;
}

/** The fenced code blocks, each from its opening line to its closing line (or the end of the document when it never closes). */
export function fencedCodeRanges(doc: string): CodeRange[] {
  const out: CodeRange[] = [];
  const lines = linesOf(doc);
  for (let n = 0; n < lines.length; n++) {
    const open = FENCE_OPEN_RE.exec(lines[n].text);
    if (!open) continue;
    const marker = open[1];
    if (marker[0] === "`" && open[2].includes("`")) continue;
    let end = lines.length - 1;
    for (let k = n + 1; k < lines.length; k++)
      if (closesFence(lines[k].text, marker)) {
        end = k;
        break;
      }
    out.push({ from: lines[n].from, to: lines[end].to });
    n = end;
  }
  return out;
}

/**
 * Inline code spans in `doc[from, to)`: a run of backticks closed by the next
 * run of exactly the same length, within one paragraph (a blank line ends the
 * search). A run with no closer is literal backticks. A backslash before a
 * backtick escapes it.
 */
function inlineCodeRanges(doc: string, from: number, to: number): CodeRange[] {
  const out: CodeRange[] = [];
  const blank = /\n[ \t]*\r?\n/g;
  let i = from;
  while (i < to) {
    const open = doc.indexOf("`", i);
    if (open === -1 || open >= to) break;
    let backslashes = 0;
    for (let b = open - 1; b >= from && doc[b] === "\\"; b--) backslashes++;
    let runEnd = open;
    while (runEnd < to && doc[runEnd] === "`") runEnd++;
    if (backslashes % 2 === 1) {
      // The first backtick is escaped; the rest of the run may still open.
      i = open + 1;
      continue;
    }
    const len = runEnd - open;
    blank.lastIndex = runEnd;
    const para = blank.exec(doc);
    const limit = Math.min(to, para && para.index < to ? para.index : to);
    let close = -1;
    let j = runEnd;
    while (j < limit) {
      const at = doc.indexOf("`", j);
      if (at === -1 || at >= limit) break;
      let end = at;
      while (end < limit && doc[end] === "`") end++;
      if (end - at === len) {
        close = end;
        break;
      }
      j = end;
    }
    if (close === -1) {
      i = runEnd;
      continue;
    }
    out.push({ from: open, to: close });
    i = close;
  }
  return out;
}

/** Every stretch of code in `doc`, fenced blocks and inline spans, ascending and not overlapping. */
export function codeRanges(doc: string): CodeRange[] {
  const fences = fencedCodeRanges(doc);
  const out: CodeRange[] = [];
  let at = 0;
  for (const fence of fences) {
    out.push(...inlineCodeRanges(doc, at, fence.from));
    out.push(fence);
    at = fence.to;
  }
  out.push(...inlineCodeRanges(doc, at, doc.length));
  return out;
}

/** True when `offset` is inside one of `ranges` (ascending, as `codeRanges` gives them). */
export function inCode(ranges: CodeRange[], offset: number): boolean {
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = ranges[mid];
    if (offset < r.from) hi = mid - 1;
    else if (offset >= r.to) lo = mid + 1;
    else return true;
  }
  return false;
}
