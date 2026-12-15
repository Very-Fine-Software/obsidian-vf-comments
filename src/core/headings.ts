/**
 * The document's outline, read from its text: ATX headings (`# …` to
 * `###### …`) outside fenced code. The pane uses it to say which heading a
 * comment sits under and to lay comments out under the outline. Parsed from the
 * same text the anchors are found in, so offsets agree with the anchors even
 * when the editor is ahead of the file on disk. Pure; no Obsidian imports.
 */

export interface Heading {
  level: number;
  /** The heading's words, without the `#`s, a closing `#` run, or thread markers. */
  text: string;
  /** Offset of the heading line's first character. */
  from: number;
}

const HEADING_RE = /^ {0,3}(#{1,6})[ \t]+(.*)$/;
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/;
const FRONTMATTER_FENCE_RE = /^---[ \t]*\r?$/;
const CLOSING_HASHES_RE = /[ \t]+#+[ \t]*$/;
/** A footnote reference, or a thread's reference-link marker (`[◊][t-…]`). */
const FOOTNOTE_REF_RE = /\[\^[^\]]+\]|\[[^[\]\n]{1,8}\]\[t-\d{8}-[^\]\s]+\]/g;

/** A heading's words as the outline keeps them: no closing `#` run, no thread markers. */
function headingWords(raw: string): string {
  return raw.replace(CLOSING_HASHES_RE, "").replace(FOOTNOTE_REF_RE, "").trim();
}

/** One line read as an ATX heading, or null when it is not one. */
export function parseHeadingLine(line: string): { level: number; text: string } | null {
  const hit = HEADING_RE.exec(line.replace(/\r$/, ""));
  return hit ? { level: hit[1].length, text: headingWords(hit[2]) } : null;
}

/**
 * The words of a heading typed or pasted on its own: the leading `#` run is
 * stripped as `findHeadings` strips it, and a line without one is taken as
 * the words already, cleaned up the same way.
 */
export function headingTextOf(line: string): string {
  const trimmed = line.trim();
  if (/^#{1,6}$/.test(trimmed)) return "";
  return parseHeadingLine(trimmed)?.text ?? headingWords(trimmed);
}

export function findHeadings(doc: string): Heading[] {
  const out: Heading[] = [];
  let offset = 0;
  let fence: string | null = null;
  const lines = doc.split("\n");
  // A leading `---` block is YAML frontmatter, where `#` starts a comment.
  let inFrontmatter = FRONTMATTER_FENCE_RE.test(lines[0] ?? "");
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n];
    if (inFrontmatter) {
      if (n > 0 && FRONTMATTER_FENCE_RE.test(line)) inFrontmatter = false;
      offset += line.length + 1;
      continue;
    }
    const fenceHit = FENCE_RE.exec(line);
    if (fenceHit) {
      const marker = fenceHit[1];
      if (fence === null) fence = marker[0];
      else if (marker[0] === fence) fence = null;
    } else if (fence === null) {
      const hit = parseHeadingLine(line);
      if (hit) out.push({ ...hit, from: offset });
    }
    offset += line.length + 1;
  }
  return out;
}

/** The index of the last heading at or before `offset`, or -1 when `offset` is above the first heading. */
export function headingIndexAt(headings: Heading[], offset: number): number {
  let index = -1;
  for (let i = 0; i < headings.length; i++) {
    if (headings[i].from > offset) break;
    index = i;
  }
  return index;
}

export interface OutlineSection<T> {
  /** null for the stretch of document above its first heading. */
  heading: Heading | null;
  items: T[];
}

/**
 * Items laid out under the outline, in document order. `offsetOf` returns an
 * item's position, or null when it has none (those are returned as `unplaced`,
 * in their given order). With `everyHeading` false, headings with no items are
 * left out, except the ancestors of one that has, so a comment under a deep
 * heading still shows where it sits.
 */
export function groupUnderHeadings<T>(
  headings: Heading[],
  items: T[],
  offsetOf: (item: T) => number | null,
  everyHeading: boolean,
  /** Headings kept even with no items, such as open review items. */
  keepHeading: (heading: Heading) => boolean = () => false,
): { sections: OutlineSection<T>[]; unplaced: T[] } {
  const above: T[] = [];
  const byHeading: T[][] = headings.map(() => []);
  const unplaced: T[] = [];
  const placed = items
    .map((item) => ({ item, offset: offsetOf(item) }))
    .filter((p): p is { item: T; offset: number } => {
      if (p.offset === null) unplaced.push(p.item);
      return p.offset !== null;
    })
    .sort((a, b) => a.offset - b.offset);
  for (const { item, offset } of placed) {
    const index = headingIndexAt(headings, offset);
    (index === -1 ? above : byHeading[index]).push(item);
  }

  const keep = headings.map(
    (h, i) => everyHeading || byHeading[i].length > 0 || keepHeading(h),
  );
  if (!everyHeading) {
    // Walk backwards: a kept heading keeps the nearest shallower heading above it.
    for (let i = headings.length - 1; i >= 0; i--) {
      if (!keep[i]) continue;
      let level = headings[i].level;
      for (let j = i - 1; j >= 0 && level > 1; j--) {
        if (headings[j].level < level) {
          keep[j] = true;
          level = headings[j].level;
        }
      }
    }
  }

  const sections: OutlineSection<T>[] = [];
  if (above.length > 0) sections.push({ heading: null, items: above });
  headings.forEach((heading, i) => {
    if (keep[i]) sections.push({ heading, items: byHeading[i] });
  });
  return { sections, unplaced };
}
