/**
 * Anchors are quotes, not positions: the W3C Web Annotation TextQuoteSelector
 * (`exact`, with `prefix` and `suffix` for disambiguation). A thread stays bound
 * to the words it was about, whatever later occupies that position in the
 * document; when the words are gone the thread reports "anchor not found"
 * instead of attaching to whatever is there now.
 */

export interface TextQuoteSelector {
  exact: string;
  prefix?: string;
  suffix?: string;
}

export const DEFAULT_CONTEXT_CHARS = 32;

/** The selector for `doc[from, to)`, with up to `context` characters either side. */
export function computeSelector(
  doc: string,
  from: number,
  to: number,
  context: number = DEFAULT_CONTEXT_CHARS,
): TextQuoteSelector {
  if (from < 0 || to > doc.length || from > to) {
    throw new RangeError(
      `selection [${from}, ${to}) is outside the document (length ${doc.length})`,
    );
  }
  const selector: TextQuoteSelector = { exact: doc.slice(from, to) };
  const prefix = doc.slice(Math.max(0, from - context), from);
  const suffix = doc.slice(to, Math.min(doc.length, to + context));
  if (prefix) selector.prefix = prefix;
  if (suffix) selector.suffix = suffix;
  return selector;
}

export interface AnchorMatch {
  from: number;
  to: number;
  /** True when several occurrences of `exact` scored equally on context. */
  ambiguous: boolean;
}

/**
 * Re-find a selector in `doc`. Every occurrence of `exact` is a candidate; the
 * one whose surroundings agree most with `prefix` and `suffix` wins. Returns
 * null when `exact` is empty or absent.
 */
export function findAnchor(
  doc: string,
  selector: TextQuoteSelector,
  nearOffset?: number,
): AnchorMatch | null {
  const { exact } = selector;
  if (!exact) return null;
  const hits: number[] = [];
  for (let i = doc.indexOf(exact); i !== -1; i = doc.indexOf(exact, i + 1))
    hits.push(i);
  if (hits.length === 0) return null;
  if (hits.length === 1)
    return { from: hits[0], to: hits[0] + exact.length, ambiguous: false };

  let best: number[] = [];
  let bestScore = -1;
  for (const hit of hits) {
    const score = contextScore(doc, hit, hit + exact.length, selector);
    if (score > bestScore) {
      best = [hit];
      bestScore = score;
    } else if (score === bestScore) {
      best.push(hit);
    }
  }
  // Context could not decide: take the occurrence nearest to where the thread
  // was last known to sit, and still say the match is a guess.
  let pick = best[0];
  if (best.length > 1 && nearOffset !== undefined)
    for (const hit of best)
      if (Math.abs(hit - nearOffset) < Math.abs(pick - nearOffset)) pick = hit;
  return { from: pick, to: pick + exact.length, ambiguous: best.length > 1 };
}

/** The 1-based line number of `offset` in `doc`. */
export function lineAtOffset(doc: string, offset: number): number {
  let line = 1;
  const end = Math.min(Math.max(offset, 0), doc.length);
  for (
    let i = doc.indexOf("\n");
    i !== -1 && i < end;
    i = doc.indexOf("\n", i + 1)
  )
    line++;
  return line;
}

/**
 * The offset where 1-based `line` starts; the last line's start when the
 * document has fewer lines (a recorded line number outlives edits above it only
 * roughly, so it is always clamped, never an error).
 */
export function offsetOfLine(doc: string, line: number): number {
  let offset = 0;
  for (let n = 1; n < line; n++) {
    const next = doc.indexOf("\n", offset);
    if (next === -1) break;
    offset = next + 1;
  }
  return offset;
}

const isBlank = (c: string) => c === " " || c === "\t";

/**
 * How many characters agree walking `a` from `ai` and `b` from `bi` in
 * direction `step`. A run of spaces and tabs counts as one character on either
 * side: a table's cells are re-padded whenever any cell is edited, and that
 * must not cost a passage in a table its context.
 */
function agreement(
  a: string,
  ai: number,
  b: string,
  bi: number,
  step: 1 | -1,
): number {
  let score = 0;
  const inside = (s: string, i: number) => i >= 0 && i < s.length;
  while (inside(a, ai) && inside(b, bi)) {
    if (isBlank(a[ai]) && isBlank(b[bi])) {
      while (inside(a, ai) && isBlank(a[ai])) ai += step;
      while (inside(b, bi) && isBlank(b[bi])) bi += step;
    } else if (a[ai] === b[bi]) {
      ai += step;
      bi += step;
    } else {
      break;
    }
    score++;
  }
  return score;
}

/** How much of `prefix` agrees backwards from `from` plus of `suffix` forwards from `to`. */
function contextScore(
  doc: string,
  from: number,
  to: number,
  selector: TextQuoteSelector,
): number {
  const prefix = selector.prefix ?? "";
  const suffix = selector.suffix ?? "";
  return (
    agreement(doc, from - 1, prefix, prefix.length - 1, -1) +
    agreement(doc, to, suffix, 0, 1)
  );
}
