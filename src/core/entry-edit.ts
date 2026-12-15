/**
 * Editing a comment: only the reader's own last entry, and only while no one
 * has replied after it, so that older comments stay as written. A resolve, a
 * reopen or a `seen` is not editable: its job is its verb or its word. The
 * edit rewrites that entry's body in place, the one rewrite beside the
 * frontmatter's that the grammar allows, and leaves an edited mark (see
 * thread-file) as the body's last line. Pure; no Obsidian imports.
 */

import { isSeenEntry } from "./review-state";
import {
  EDITED_MARK_PREFIX,
  type Thread,
  editedMark,
  entryHeading,
  escapeEntryHeadings,
  parseThread,
  toLf,
} from "./thread-file";

export { EDITED_MARK_PREFIX };

/** Which entry an edit was opened on, re-checked when it is saved. */
export interface EditTarget {
  index: number;
  author: string;
  date: string;
}

/** The reader's last entry when it may be edited, else null. */
export function editableLastEntry(
  thread: Pick<Thread, "entries">,
  reader: string,
): EditTarget | null {
  const me = reader.trim();
  const index = thread.entries.length - 1;
  const last = thread.entries[index];
  if (!me || !last) return null;
  if (last.author.trim() !== me || last.verb || isSeenEntry(last)) return null;
  return { index, author: last.author, date: last.date };
}

export type EditResult =
  | { ok: true; text: string }
  | { ok: false; reason: "replied" | "changed" | "empty" | "unreadable" };

/**
 * The comment file's text with the target entry's body replaced by `body` and
 * marked edited at `editedAt`. Refused when someone has replied since the
 * edit was opened, when the last entry is no longer the one opened, or when
 * the new body is empty (deleting a comment is its own command).
 */
export function editLastEntry(
  text: string,
  target: EditTarget,
  body: string,
  editedAt: string,
): EditResult {
  if (text.includes("\r")) {
    const lf = editLastEntryLf(toLf(text), target, body, editedAt);
    return lf.ok ? { ok: true, text: lf.text.replace(/\n/g, "\r\n") } : lf;
  }
  return editLastEntryLf(text, target, body, editedAt);
}

function editLastEntryLf(
  text: string,
  target: EditTarget,
  body: string,
  editedAt: string,
): EditResult {
  const newBody = escapeEntryHeadings(body.replace(/\s+$/, ""));
  if (!newBody.trim()) return { ok: false, reason: "empty" };
  const thread = parseThread(text);
  if (!thread) return { ok: false, reason: "unreadable" };
  if (thread.entries.length > target.index + 1)
    return { ok: false, reason: "replied" };
  const last = thread.entries[target.index];
  if (
    !last ||
    thread.entries.length !== target.index + 1 ||
    last.author !== target.author ||
    last.date !== target.date ||
    last.verb
  )
    return { ok: false, reason: "changed" };
  // The last entry's heading line, " · fyi" and all: everything after it is
  // its body, and the heading itself is never rewritten.
  const heading = entryHeading(last);
  const lines = text.split("\n");
  let at = -1;
  for (let i = lines.length - 1; i >= 0; i--)
    if (lines[i].replace(/\s+$/, "") === heading) {
      at = i;
      break;
    }
  if (at === -1) return { ok: false, reason: "changed" };
  const head = lines.slice(0, at + 1).join("\n");
  return { ok: true, text: `${head}\n${newBody}\n${editedMark(editedAt)}\n` };
}
