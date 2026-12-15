/**
 * "Copy without comments": a document's text, or part of it, with the comment
 * markup taken out, for pasting somewhere that knows nothing of VF Comments.
 * Thread markers (`[^t-…]`, `[•][t-…]`) and thread definition lines go;
 * ordinary footnotes (`[^1]`, `[^note]`, `[^t-review]`) and anything in code
 * stay. Pure; the plugin hands in the text and puts the result on the
 * clipboard.
 */

import { codeRanges, inCode } from "./code-spans";
import { findDefinitions, referenceRegExp, startsDefinition } from "./footnotes";
import { isUndatedThreadId } from "./ids";

/** Stands in for a removed definition line until the blank lines are tidied. */
const REMOVED_LINE = "\u0000";

/**
 * `doc` from `from` to `to` (the whole document by default) without its
 * comment markup. The whole document is read either way, so a selection is
 * judged as it sits in the document: a marker inside a fence that starts
 * above the selection is still code, and an undated id is confirmed by a
 * definition line outside the selection.
 */
export function stripComments(doc: string, from = 0, to = doc.length): string {
  const definitions = findDefinitions(doc);
  const defined = new Set(definitions.map((d) => d.id));
  const code = codeRanges(doc);
  const cuts: { from: number; to: number; line: boolean }[] = [];

  const re = referenceRegExp();
  for (let m = re.exec(doc); m; m = re.exec(doc)) {
    const start = m.index;
    const end = start + m[0].length;
    if (end <= from || start >= to) continue;
    if (startsDefinition(doc, start, end) || inCode(code, start)) continue;
    if (isUndatedThreadId(m[1]) && !defined.has(m[1])) continue;
    cuts.push({ from: Math.max(start, from), to: Math.min(end, to), line: false });
  }
  for (const d of definitions) {
    if (d.to <= from || d.from >= to) continue;
    cuts.push({ from: Math.max(d.from, from), to: Math.min(d.to, to), line: true });
  }
  cuts.sort((a, b) => a.from - b.from);

  let out = "";
  let at = from;
  for (const c of cuts) {
    if (c.from < at) continue;
    out += doc.slice(at, c.from) + (c.line ? REMOVED_LINE : "");
    at = c.to;
  }
  out += doc.slice(at, to);
  return cuts.some((c) => c.line) ? tidyRemovedLines(out) : out;
}

/**
 * Each run of blank lines and removed definition lines that holds at least one
 * removed line becomes one blank line between text, and nothing at the start
 * or end (a final line break stays when the text had one).
 */
function tidyRemovedLines(text: string): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const endsWithBreak = /\r?\n$/.test(text);
  const lines = text.split(/\r?\n/);
  if (endsWithBreak) lines.pop();
  const kept: string[] = [];
  for (let i = 0; i < lines.length; ) {
    if (lines[i].trim() !== "" && !lines[i].includes(REMOVED_LINE)) {
      kept.push(lines[i++]);
      continue;
    }
    let j = i;
    let removed = false;
    let blank = false;
    while (j < lines.length && (lines[j].trim() === "" || lines[j].includes(REMOVED_LINE))) {
      if (lines[j].includes(REMOVED_LINE)) removed = true;
      else blank = true;
      j++;
    }
    const atEdge = i === 0 || j === lines.length;
    if (!removed) kept.push(...lines.slice(i, j));
    else if (!atEdge && blank) kept.push("");
    i = j;
  }
  const body = kept.join(eol);
  return endsWithBreak && body !== "" ? body + eol : body;
}
