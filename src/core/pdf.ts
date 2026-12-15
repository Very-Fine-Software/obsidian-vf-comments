/**
 * Comments on a PDF. A PDF is a file the plugin never writes: its threads are
 * the comment files whose `doc:` is the PDF, each quoting nothing (`exact: ""`),
 * as a drawing's do. A thread placed by a click on a page also carries where:
 *
 *   at:
 *     page: 3
 *     x: 0.6012
 *     y: 0.2117
 *   pdf: "5f1d2c3b4a5968778695a4b3c2d1e0f9"
 *
 * `x` and `y` are fractions of the page's width and height from its top-left
 * corner, so a bubble stays on the same spot at any zoom. `pdf:` is the PDF's
 * fingerprint (pdf.js's) when the comment was placed: when the file at that
 * path is later a different PDF, the card says so, and the bubble is never
 * moved. A reader that knows neither key lists the thread as a comment on the
 * whole file. Pure: nothing here knows Obsidian or pdf.js.
 */

import { basename } from "./paths";
import { isDrawingPath } from "./drawing";

/** A point on a PDF page: the page (1-based) and fractions of its width and height. */
export interface PdfPoint {
  page: number;
  x: number;
  y: number;
}

/** How many decimals a stored fraction keeps: a ten-thousandth of a page is under a tenth of a millimetre on A4. */
export const PDF_FRACTION_DECIMALS = 4;

export function isPdfPath(path: string): boolean {
  return path.toLowerCase().endsWith(".pdf");
}

/**
 * True when the plugin may edit `path`'s text: a Markdown file, and nothing
 * else. Every write to a document (a marker, a definition line, a relink, a
 * removal) is refused for any other path, so a PDF, an image or any file
 * that is not ours to edit is never opened for writing.
 */
export function mayEditDocumentText(path: string): boolean {
  return path.toLowerCase().endsWith(".md");
}

/** True when `path`'s text may be read as a document (Markdown, or a drawing's saved text); never a PDF's bytes. */
export function mayReadDocumentText(path: string): boolean {
  return mayEditDocumentText(path) || isDrawingPath(path);
}

/** A fraction rounded to `PDF_FRACTION_DECIMALS` and held inside 0..1. */
export function roundFraction(value: number): number {
  const factor = 10 ** PDF_FRACTION_DECIMALS;
  const clamped = Math.min(1, Math.max(0, value));
  return Math.round(clamped * factor) / factor;
}

/**
 * The point a click at `clientX` / `clientY` stands for on page `page`, whose
 * box on screen is `box` (its bounding client rect). Null when the click is
 * outside the page.
 */
export function pointOnPage(
  page: number,
  box: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
): PdfPoint | null {
  if (!Number.isInteger(page) || page < 1) return null;
  if (box.width <= 0 || box.height <= 0) return null;
  const fx = (clientX - box.left) / box.width;
  const fy = (clientY - box.top) / box.height;
  if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
  return { page, x: roundFraction(fx), y: roundFraction(fy) };
}

/**
 * The point that frontmatter fields name, as the thread parser flattens
 * them: `at.page`, `at.x`, `at.y` from the indented block the plugin writes,
 * or `at` holding a YAML flow map (`{page: 3, x: 0.6, y: 0.21}`) as a person
 * or an agent may write it. Null when any part is missing or out of range:
 * such a thread is a comment on the whole PDF.
 */
export function pdfPointFromFields(fields: Record<string, string | undefined>): PdfPoint | null {
  const parts: Record<string, string | undefined> = {
    page: fields["at.page"],
    x: fields["at.x"],
    y: fields["at.y"],
  };
  const flow = /^\{(.*)\}$/.exec(fields.at?.trim() ?? "");
  if (flow)
    for (const pair of flow[1].split(",")) {
      const m = /^\s*(page|x|y)\s*:\s*(\S+)\s*$/.exec(pair);
      if (m) parts[m[1]] = m[2];
    }
  if ([parts.page, parts.x, parts.y].some((v) => v === undefined || v.trim() === "")) return null;
  const page = Number(parts.page);
  const x = Number(parts.x);
  const y = Number(parts.y);
  if (!Number.isInteger(page) || page < 1) return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { page, x, y };
}

/** The frontmatter lines for `at` (an indented block, as `anchor:` is written). */
export function pdfPointLines(at: PdfPoint): string[] {
  return ["at:", `  page: ${at.page}`, `  x: ${roundFraction(at.x)}`, `  y: ${roundFraction(at.y)}`];
}

/**
 * True when the PDF has changed since the comment was placed: both the stored
 * fingerprint and the open PDF's are known, and they differ. Unknown on
 * either side is not a change.
 */
export function pdfChanged(stored: string | undefined | null, current: string | null): boolean {
  return !!stored && !!current && stored !== current;
}

/** The PDF's name as a person would say it: no folder. */
export function pdfName(path: string): string {
  return basename(path);
}

/** A pin the PDF layer draws: one thread's bubble. */
export interface PdfPin {
  id: string;
  at: PdfPoint;
  resolved: boolean;
}

/** The pins on `page`, in the order given. */
export function pinsOnPage(pins: readonly PdfPin[], page: number): PdfPin[] {
  return pins.filter((p) => p.at.page === page);
}

/** CSS `left` / `top` for a pin, as percentages of its page. */
export function pinStyle(at: PdfPoint): { left: string; top: string } {
  const pct = (f: number) => `${(roundFraction(f) * 100).toFixed(2)}%`;
  return { left: pct(at.x), top: pct(at.y) };
}
