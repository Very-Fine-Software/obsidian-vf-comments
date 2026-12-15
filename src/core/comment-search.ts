/**
 * "Search comments": finds comments by their words, reading the comment
 * files themselves rather than through Obsidian's search, so it keeps
 * working when the comments folder is in Obsidian's Excluded files.
 */
import type { Thread } from "./thread-file";

export interface CommentSearchHit {
  id: string;
  /** The document the comment is on. */
  doc: string;
  /** The commented passage, or "" for a comment on a whole document. */
  passage: string;
  /** A short piece of the text the words were found in. */
  snippet: string;
  /** The date of the last reply (`YYYY-MM-DD HH:MM`), or when the comment was opened. */
  last: string;
  resolved: boolean;
}

const SNIPPET_BEFORE = 30;
const SNIPPET_LENGTH = 110;

/** The query's words, lower-cased; quotes are not special. */
export function searchWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter((w) => w.length > 0);
}

function flat(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function snippetAround(text: string, word: string): string {
  const at = text.toLowerCase().indexOf(word);
  if (at < 0) return text.slice(0, SNIPPET_LENGTH);
  const start = Math.max(0, at - SNIPPET_BEFORE);
  const piece = text.slice(start, start + SNIPPET_LENGTH);
  return `${start > 0 ? "…" : ""}${piece}${start + SNIPPET_LENGTH < text.length ? "…" : ""}`;
}

/**
 * The comments whose passage, replies, authors or document path hold every
 * word of the query, most recently answered first. An empty query finds
 * nothing.
 */
export function searchComments(threads: Thread[], query: string, limit = 50): CommentSearchHit[] {
  const words = searchWords(query);
  if (words.length === 0) return [];
  const hits: CommentSearchHit[] = [];
  for (const t of threads) {
    const parts = [t.doc, flat(t.anchor.exact), ...t.entries.flatMap((e) => [e.author, flat(e.body)])];
    const all = parts.join("\n").toLowerCase();
    if (!words.every((w) => all.includes(w))) continue;
    const where =
      [flat(t.anchor.exact), ...t.entries.map((e) => flat(e.body))].find((p) => p.toLowerCase().includes(words[0])) ??
      flat(t.entries[t.entries.length - 1]?.body ?? t.anchor.exact);
    hits.push({
      id: t.id,
      doc: t.doc,
      passage: flat(t.anchor.exact),
      snippet: snippetAround(where, words[0]),
      last: t.entries[t.entries.length - 1]?.date ?? t.opened,
      resolved: t.state === "resolved",
    });
  }
  hits.sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : 0));
  return hits.slice(0, limit);
}
