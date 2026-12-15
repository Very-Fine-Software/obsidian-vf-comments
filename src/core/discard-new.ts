/**
 * Cancel on a comment whose first entry was never posted takes the new thread
 * away again and gives the reader back the selection they commented on. Pure;
 * no Obsidian imports.
 */

import { type TextQuoteSelector, findAnchor } from "./anchor";
import { stripMarkers } from "./footnotes";

/**
 * The selection the reader had when they started a comment: its two ends as
 * offsets (anchor where the drag began, head where it ended) and the words
 * between them. Once the thread's marker is out again, the offsets are valid
 * again, unless the document was edited before them in the meantime.
 */
export interface StartedSelection {
  anchor: number;
  head: number;
  text: string;
}

/**
 * Where to put the selection back after a new thread is removed from `doc`:
 * the recorded one when its words are still where they were, else the thread's
 * passage found afresh (a thread from an earlier session has no record), else
 * nothing (the caller just gives the editor the keyboard).
 */
export function selectionToRestore(
  doc: string,
  started: StartedSelection | null,
  passage: TextQuoteSelector | null,
): { anchor: number; head: number } | null {
  if (started) {
    const from = Math.min(started.anchor, started.head);
    const to = Math.max(started.anchor, started.head);
    if (to <= doc.length && doc.slice(from, to) === started.text)
      return { anchor: started.anchor, head: started.head };
  }
  if (passage && passage.exact) {
    const stripped = stripMarkers(doc);
    const hit = findAnchor(stripped.text, passage);
    if (hit)
      return {
        anchor: stripped.toOriginal(hit.from, "start"),
        head: stripped.toOriginal(hit.to, "end"),
      };
  }
  return null;
}

/** What the undo check needs to know about one orphaned comment file of a document. */
export interface OrphanFacts {
  id: string;
  /** Entries posted in it. */
  entries: number;
  /** True when its reply box holds unsent text. */
  hasDraft: boolean;
}

/**
 * Orphaned comment files that are new comments taken back by an undo in the
 * editor: started in this session (`started`, the ids of comments this
 * session made and has not seen posted), with no entry posted and no unsent
 * text in the box. Each is a discarded draft and goes to the trash without
 * asking, as Cancel does. Only this session's own comments count: on a
 * synced vault another device's new comment can arrive as a file before its
 * marker does, and that is someone's live draft, not an undo.
 */
export function undoneNewComments(orphans: readonly OrphanFacts[], started: ReadonlySet<string>): string[] {
  return orphans.filter((o) => started.has(o.id) && o.entries === 0 && !o.hasDraft).map((o) => o.id);
}

/**
 * Missing comment files that are new comments an undo took and a redo put
 * back: their ids are in `discarded` (what this session trashed after an
 * undo), so their files can be written back as they were.
 */
export function redoneNewComments(missingIds: readonly string[], discarded: ReadonlyMap<string, unknown>): string[] {
  return missingIds.filter((id) => discarded.has(id));
}
