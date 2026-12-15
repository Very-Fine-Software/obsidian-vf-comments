/**
 * Decision records with answer boxes. A record is a section of a document (a
 * heading and everything under it up to the next heading at the same or a
 * higher level) that ends with two task-list lines:
 *
 *   - [ ] do as recommended
 *   - [ ] decline
 *
 * Ticking the first is how a reader agrees with the record's recommendation.
 * This module finds the box for the section the cursor is in; it never edits.
 */

export const DO_AS_RECOMMENDED = "do as recommended";
export const DECLINE = "decline";

const HEADING_RE = /^(#{1,6})[ \t]/;
const FENCE_RE = /^\s*(```|~~~)/;
const BOX_RE = /^(\s*[-*]\s+\[)([ xX])(\]\s+)(.*)$/;

export interface AnswerBox {
  /** Offset of the character inside the brackets (space when unticked). */
  boxOffset: number;
  ticked: boolean;
  /** Offsets of the words "do as recommended" on the box line. */
  textFrom: number;
  textTo: number;
  /** The section's heading text, without the hashes. */
  heading: string;
  /** True when the section's decline box is ticked. */
  declined: boolean;
}

interface Line {
  start: number;
  text: string;
}

function linesOf(doc: string): Line[] {
  const out: Line[] = [];
  let start = 0;
  for (const text of doc.split("\n")) {
    out.push({ start, text });
    start += text.length + 1;
  }
  return out;
}

function boxLabel(rest: string, label: string): boolean {
  const lower = rest.toLowerCase();
  if (!lower.startsWith(label)) return false;
  const next = lower.charAt(label.length);
  return next === "" || !/[a-z0-9]/.test(next);
}

/**
 * The answer box of the section containing `offset`, or null when that section
 * has no "do as recommended" box. Headings inside fenced code are not headings.
 */
export function findAnswerBox(doc: string, offset: number): AnswerBox | null {
  const lines = linesOf(doc);
  const headingLevel: (number | null)[] = [];
  let inFence = false;
  for (const line of lines) {
    if (FENCE_RE.test(line.text)) {
      inFence = !inFence;
      headingLevel.push(null);
      continue;
    }
    const m = inFence ? null : HEADING_RE.exec(line.text);
    headingLevel.push(m ? m[1].length : null);
  }

  let cursor = lines.length - 1;
  while (cursor > 0 && lines[cursor].start > offset) cursor--;

  // The record is the section of the nearest heading above the cursor; a
  // deeper sub-heading inside it stays inside it. No climbing to a parent
  // heading: a parent's section holds sibling records and their boxes.
  for (let h = cursor; h >= 0; h--) {
    if (headingLevel[h] !== null) return boxInSection(lines, headingLevel, h);
  }
  return null;
}

function boxInSection(
  lines: Line[],
  headingLevel: (number | null)[],
  headingAt: number,
): AnswerBox | null {
  const level = headingLevel[headingAt] as number;
  let end = lines.length;
  for (let i = headingAt + 1; i < lines.length; i++) {
    const l = headingLevel[i];
    if (l !== null && l <= level) {
      end = i;
      break;
    }
  }

  let found: AnswerBox | null = null;
  let declined = false;
  let inFence = false;
  for (let i = headingAt + 1; i < end; i++) {
    const text = lines[i].text;
    if (FENCE_RE.test(text)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = BOX_RE.exec(text);
    if (!m) continue;
    const ticked = m[2] !== " ";
    if (boxLabel(m[4], DECLINE)) {
      declined = declined || ticked;
      continue;
    }
    if (found || !boxLabel(m[4], DO_AS_RECOMMENDED)) continue;
    const boxOffset = lines[i].start + m[1].length;
    const textFrom = boxOffset + 1 + m[3].length;
    found = {
      boxOffset,
      ticked,
      textFrom,
      textTo: textFrom + DO_AS_RECOMMENDED.length,
      heading: lines[headingAt].text.replace(HEADING_RE, "").trim(),
      declined: false,
    };
  }
  if (found) found.declined = declined;
  return found;
}
