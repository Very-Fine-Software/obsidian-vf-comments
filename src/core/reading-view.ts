/**
 * Reading view: Obsidian renders a comment's footnote as a numbered
 * superscript and its link line as an entry in the footnote list, mixed with
 * the document's own footnotes. The plugin draws the marker glyph in place of
 * the superscript and leaves the comment's entry out of the list. These are
 * the decisions, over plain data; the DOM work is src/obsidian/reading-view.ts.
 */

import { isThreadId } from "./ids";
import type { ReviewState as ThreadState } from "./review-state";
import type { MarkerDisplay } from "./view-settings";

/** The thread id a footnote-list link points at (`../vfcomments/doc/t-….md`), or null. */
export function threadIdFromLink(href: string | null | undefined): string | null {
  if (!href) return null;
  let path = href.split("#")[0].split("?")[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    // keep it as written
  }
  const base = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/i, "");
  return isThreadId(base) ? base : null;
}

/** What to do with a comment's superscript in Reading view. */
export type ReadingMarker = "glyph" | "count" | "hide" | "leave";

export function readingMarker(
  display: MarkerDisplay,
  state: ThreadState | null,
  hideResolved: boolean,
): ReadingMarker {
  if (display === "source") return "leave";
  if (display === "hidden") return "hide";
  if (hideResolved && state === "resolved") return "hide";
  return display === "count" ? "count" : "glyph";
}

/**
 * A passage as Reading view shows it: the Markdown that renders as nothing
 * (link targets, wikilink brackets, escapes) taken out of the source words the
 * comment file quotes. Emphasis characters stay; the matcher below lets them
 * go unmatched, since `*` and `_` are also ordinary characters.
 */
export function renderedPassage(exact: string): string {
  return exact
    .replace(/!\[\[[^\]]*\]\]/g, "\u0000") // an embed never matches: no highlight
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2")
    .replace(/\[\[([^\]]*)\]\]/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\\([\\`*_{}[\]()#+\-.!~=|<>])/g, "$1");
}

const EMPHASIS = new Set(["*", "_", "=", "~", "`"]);
const isSpace = (c: string) => /\s/.test(c);

/**
 * Where `passage` starts in `text`, given that it must end at the end of
 * `text` (the words just before a comment's marker), or null when it does
 * not. Runs of white space match any run of white space, and emphasis
 * characters in the passage may be missing from the text (Reading view drew
 * them as bold or italics). Never a near miss: null whenever a character of
 * the text is unaccounted for.
 */
export function passageStart(text: string, passage: string): number | null {
  let j = text.length;
  while (j > 0 && isSpace(text[j - 1])) j--;
  let i = passage.length;
  while (i > 0 && isSpace(passage[i - 1])) i--;
  if (i === 0) return null;
  while (i > 0) {
    const p = passage[i - 1];
    if (isSpace(p)) {
      if (j === 0 || !isSpace(text[j - 1])) return null;
      while (i > 0 && isSpace(passage[i - 1])) i--;
      while (j > 0 && isSpace(text[j - 1])) j--;
      continue;
    }
    if (j > 0 && text[j - 1] === p) {
      i--;
      j--;
      continue;
    }
    if (EMPHASIS.has(p)) {
      i--;
      continue;
    }
    return null;
  }
  return j;
}
