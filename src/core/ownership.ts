/**
 * Which files the plugin may act on as a document's comments. A
 * document's definition link, a comment file's `thread:` and `doc:`, and the
 * settings all come from files anyone (a sync, an agent, a shared note) can
 * write, so none of them alone decides which file is written to, moved or
 * trashed. A file is document D's thread X only when all of these hold:
 *
 * - it is a Markdown file (`.md`);
 * - its name, without `.md`, is a thread id, and that id is X (the id of the
 *   definition line or marker that led to it);
 * - it parses as a comment file, and its `thread:` is X;
 * - it sits inside a comments folder: some folder on its path is named as the
 *   comments folder setting says;
 * - its `doc:` is D.
 *
 * A file that passes everything but the last is `stale-doc`: still a comment
 * file, but another document's by what it says (a copy's, or one whose
 * document moved). It is listed, and Repair may hand it to D (asking first
 * when the document it names still exists); nothing else writes to it. Any
 * other failure makes it `not-a-comment-file`: never a card, never written.
 * Pure; no Obsidian imports.
 */

import { isThreadId } from "./ids";
import { mayTrashEmptiedFolder } from "./move-plan";
import { basename, dirname } from "./paths";
import type { Thread } from "./thread-file";

/** Why a file is not a comment file the plugin may act on. */
export type NotCommentFileReason =
  | "not-markdown"
  | "name-not-thread-id"
  | "name-differs"
  | "not-a-thread"
  | "thread-id-differs"
  | "outside-comments-folder";

export type ThreadOwnership =
  | { kind: "owned" }
  | { kind: "stale-doc"; doc: string }
  | { kind: "not-a-comment-file"; reason: NotCommentFileReason };

/** A file as the rule needs it: its vault path and what `parseThread` made of its text (null when nothing). */
export interface ThreadFileFacts {
  path: string;
  thread: Thread | null;
}

/** What the file must be: the thread id that led to it, the document it must belong to, and the comments folder name. */
export interface ThreadExpectation {
  id: string;
  doc: string;
  threadsFolder: string;
}

/** True when `path` is a file inside a comments folder (one of the folders above it carries the comments folder's name). */
export function isInCommentsFolder(path: string, threadsFolder: string): boolean {
  const folder = dirname(path);
  return folder !== "" && mayTrashEmptiedFolder(folder, threadsFolder);
}

/** The ownership rule (see the module comment). */
export function threadFileOwnership(file: ThreadFileFacts, expect: ThreadExpectation): ThreadOwnership {
  const not = (reason: NotCommentFileReason): ThreadOwnership => ({ kind: "not-a-comment-file", reason });
  const name = basename(file.path);
  if (!name.endsWith(".md")) return not("not-markdown");
  const stem = name.slice(0, -".md".length);
  if (!isThreadId(stem)) return not("name-not-thread-id");
  if (stem !== expect.id) return not("name-differs");
  if (file.thread === null) return not("not-a-thread");
  if (file.thread.id !== expect.id) return not("thread-id-differs");
  if (!isInCommentsFolder(file.path, expect.threadsFolder)) return not("outside-comments-folder");
  if (file.thread.doc !== expect.doc) return { kind: "stale-doc", doc: file.thread.doc };
  return { kind: "owned" };
}

/** True when the plugin may write to, move or trash `file` as `expect.doc`'s thread `expect.id`. */
export function ownsThreadFile(file: ThreadFileFacts, expect: ThreadExpectation): boolean {
  return threadFileOwnership(file, expect).kind === "owned";
}

/** Why a file is not a comment file, in words for the pane and notices. */
export function notCommentFileText(reason: NotCommentFileReason, threadsFolder: string): string {
  switch (reason) {
    case "not-markdown":
      return "it is not a Markdown file";
    case "name-not-thread-id":
      return "its name is not a comment id";
    case "name-differs":
      return "its name is not this comment's id";
    case "not-a-thread":
      return "it is not a comment file";
    case "thread-id-differs":
      return "its thread: line names another comment";
    case "outside-comments-folder":
      return `it is not inside a “${basename(threadsFolder.replace(/\/+$/, ""))}” folder`;
  }
}
