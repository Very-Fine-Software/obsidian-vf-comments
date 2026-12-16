/**
 * Comments in Reading view (see src/core/reading-view.ts for the rules):
 * a Markdown post-processor swaps each comment footnote's superscript for the
 * marker glyph and hides the comment's entry in the footnote list, leaving the
 * document's own footnotes as Obsidian drew them (their numbers keep the gaps
 * the comments leave). Obsidian renders Reading view a section at a time, so
 * each call sees only its section: the superscript carries its footnote label
 * (`data-footref`), and a list entry is known by its link to the comment file.
 * With "Show comments in documents" off the processor does nothing.
 *
 * Passages are highlighted as in the editor, with the CSS Custom Highlight
 * API, so the rendered DOM is not changed: the words ending at a comment's
 * marker are matched against the passage its file quotes, within the marker's
 * block, and a passage that does not match exactly gets no highlight.
 *
 * Obsidian post-processes each section while it is still detached and then
 * moves it in and out of the document as the view scrolls, without running
 * the processor again. So a highlight is a StaticRange (a live Range would
 * collapse the first time its section is moved), it is kept while its section
 * is out of the document, and it is replaced when the same rendering of the
 * document processes the same comment again (`ctx.docId` + the label).
 */

import type { MarkdownPostProcessor } from "obsidian";
import { isThreadId, isUndatedThreadId } from "../core/ids";
import { passageStart, readingMarker, renderedPassage, threadIdFromLink } from "../core/reading-view";
import type { ReviewState as ThreadState } from "../core/review-state";
import type { MarkerDisplay } from "../core/view-settings";
import { buildGlyph } from "./editor-ext";

export interface ReadingViewOptions {
  enabled(): boolean;
  getMarkerDisplay(): MarkerDisplay;
  getHideResolved(): boolean;
  /** "Highlight commented passages". */
  getHighlight(): boolean;
  /**
   * What the plugin last learned about a thread in `sourcePath`; null before
   * the first count. `passage` is the quoted passage when it was found as
   * quoted, null for an edited or missing one (no highlight then).
   */
  threadInfo(
    sourcePath: string,
    id: string,
  ): { state: ThreadState; entries: number; passage: string | null } | null;
  onMarkerClick: (sourcePath: string, id: string) => void;
}

export const HIDDEN_FOOTNOTE_CLASS = "vf-comments-hidden-footnote";
export const READING_GLYPH_CLASS = "vf-comments-reading-glyph";

export function readingViewProcessor(opts: ReadingViewOptions): MarkdownPostProcessor {
  return (el, ctx) => {
    if (!opts.enabled()) return;
    const sourcePath = ctx.sourcePath;
    for (const sup of Array.from(el.querySelectorAll<HTMLElement>("sup.footnote-ref"))) {
      const label = sup.querySelector<HTMLElement>("a.footnote-link[data-footref]")?.dataset.footref;
      if (!label || !isThreadId(label)) continue;
      const info = opts.threadInfo(sourcePath, label);
      // A label without a date is a comment only when the document's thread list has it.
      if (!info && isUndatedThreadId(label)) continue;
      const action = readingMarker(opts.getMarkerDisplay(), info?.state ?? null, opts.getHideResolved());
      const hidden = opts.getHideResolved() && info?.state === "resolved";
      const markKey = `${ctx.docId}\u0000${label}`;
      dropReadingHighlight(markKey);
      if (opts.getHighlight() && info?.passage && !hidden)
        highlightBefore(markKey, sup, renderedPassage(info.passage), info.state);
      if (action === "leave") continue;
      if (action === "hide") {
        sup.classList.add(HIDDEN_FOOTNOTE_CLASS);
        continue;
      }
      const glyph = buildGlyph(
        label,
        action === "count" ? (info?.entries ?? null) : null,
        info?.state ?? null,
        (id) => opts.onMarkerClick(sourcePath, id),
      );
      glyph.classList.add(READING_GLYPH_CLASS);
      sup.replaceWith(glyph);
    }
    for (const li of Array.from(el.querySelectorAll<HTMLElement>("li[data-footnote-id]"))) {
      const link = li.querySelector<HTMLElement>("a.internal-link[data-href], a.internal-link[href]");
      const id = threadIdFromLink(link?.dataset.href ?? link?.getAttribute("href"));
      if (id) li.classList.add(HIDDEN_FOOTNOTE_CLASS);
    }
    for (const section of Array.from(el.querySelectorAll<HTMLElement>("section.footnotes"))) {
      const items = Array.from(section.querySelectorAll<HTMLLIElement>("li[data-footnote-id]"));
      if (items.length > 0 && items.every((li) => li.classList.contains(HIDDEN_FOOTNOTE_CLASS)))
        section.classList.add(HIDDEN_FOOTNOTE_CLASS);
      // The list numbers only what it shows; keep each real footnote's own
      // number so it still matches its superscript in the text.
      items.forEach((li, i) => (li.value = i + 1));
    }
  };
}

// Passage highlights -------------------------------------------------------

const HIGHLIGHT_PREFIX = "vf-comments-reading-";
const BLOCKS = "p, li, td, th, h1, h2, h3, h4, h5, h6, dt, dd, blockquote";
/** Text that is not part of any passage: footnote superscripts and glyphs. */
const SKIP = "sup.footnote-ref, .vf-comments-glyph";

/** The set-like parts of the Highlight API this module uses (the repo's DOM lib types leave them out). */
interface RangeSet {
  add(range: AbstractRange): void;
  delete(range: AbstractRange): boolean;
  clear(): void;
  forEach(fn: (range: AbstractRange) => void): void;
}

const highlights = new Map<ThreadState, RangeSet>();
/** Each comment's highlight, by rendering of its document and label. */
// todo: a closed pane's marks stay (detached, unpainted) until a setting change or unload clears them.
const marks = new Map<string, { state: ThreadState; range: StaticRange }>();

function highlightFor(state: ThreadState): RangeSet | null {
  if (typeof CSS === "undefined" || !("highlights" in CSS) || typeof Highlight === "undefined")
    return null;
  let h = highlights.get(state);
  if (!h) {
    // Newer DOM types give Highlight these methods; the repo's leave them out.
    const created: Highlight & RangeSet = new Highlight() as Highlight & RangeSet;
    (CSS.highlights as unknown as Map<string, Highlight>).set(HIGHLIGHT_PREFIX + state, created);
    h = created;
    highlights.set(state, h);
  }
  return h;
}

/**
 * Highlight the passage that ends just before `marker`, when the text there
 * is exactly `passage`. Ranges are on the rendered nodes, so the marker is
 * measured before it is swapped for its glyph and the range survives it.
 */
function highlightBefore(
  key: string,
  marker: HTMLElement,
  passage: string,
  state: ThreadState,
): void {
  const highlight = highlightFor(state);
  const block = marker.parentElement?.closest<HTMLElement>(BLOCKS);
  if (!highlight || !block) return;
  const nodes: Text[] = [];
  const walker = block.doc.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!(marker.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_PRECEDING)) break;
    if (n.parentElement?.closest(SKIP)) continue;
    nodes.push(n as Text);
  }
  const text = nodes.map((n) => n.data).join("");
  const start = passageStart(text, passage);
  if (start === null || nodes.length === 0) return;
  let offset = start;
  let i = 0;
  while (i < nodes.length - 1 && offset >= nodes[i].data.length) offset -= nodes[i++].data.length;
  const last = nodes[nodes.length - 1];
  const range = new StaticRange({
    startContainer: nodes[i],
    startOffset: offset,
    endContainer: last,
    endOffset: last.data.length,
  });
  highlight.add(range);
  marks.set(key, { state, range });
}

/** Drop one comment's highlight before it is drawn again (or no longer drawn). */
function dropReadingHighlight(key: string): void {
  const mark = marks.get(key);
  if (!mark) return;
  highlights.get(mark.state)?.delete(mark.range);
  marks.delete(key);
}

/** Remove every Reading-view passage highlight (a setting changed, or unload). */
export function clearReadingHighlights(): void {
  for (const h of highlights.values()) h.clear();
  marks.clear();
}
