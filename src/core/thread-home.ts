/**
 * Whose comment a thread is, seen from a document that links to it. A thread
 * file names its document in `doc:`; when the document that links to it is
 * some other path, one check tells the cases apart:
 *
 * - `own`: `doc:` is this document.
 * - `copy`: `doc:` names another document that exists and still links to the
 *   thread. This document is a duplicate that carried the other's markers
 *   along; the thread is the other's, and nothing done here may write to it.
 * - `moved`: `doc:` names a path that no longer exists. The document was
 *   moved or renamed where Obsidian could not follow it, and `doc:` is stale;
 *   repair points it here.
 * - `elsewhere`: `doc:` names another document that exists but no longer
 *   links to the thread (its passage was cut and pasted here, say). Stale
 *   too, and repairable, but not a move, so nothing is announced.
 */

import { findDefinitions, findReferences } from "./footnotes";

export type ThreadHome = "own" | "copy" | "moved" | "elsewhere";

export function threadHome(
  docPath: string,
  threadDoc: string,
  other: { exists: boolean; linksToThread: boolean },
): ThreadHome {
  if (threadDoc === docPath) return "own";
  if (!other.exists) return "moved";
  return other.linksToThread ? "copy" : "elsewhere";
}

/**
 * True when `docText` links to thread `id`: a definition line for the id whose
 * link `resolvesToThread` (the same comment file, read from that document's
 * folder), or, when the document has no definition line for it, a marker.
 */
export function linksToThread(
  docText: string,
  id: string,
  resolvesToThread: (link: string) => boolean,
): boolean {
  const definitions = findDefinitions(docText).filter((d) => d.id === id);
  if (definitions.length > 0)
    return definitions.some((d) => (d.link ? resolvesToThread(d.link) : true));
  return findReferences(docText).some((r) => r.id === id);
}

/**
 * One document's link to a comment file, as Repair weighs it. `strict` is true
 * when the definition's link, read as a path relative to the document's own
 * folder, is the comment file itself: the link a plain-Markdown reader would
 * follow. A link Obsidian resolves only by file name (a stale relative path
 * whose file name still matches, or a bare file name) is not strict.
 */
export interface ThreadLinker {
  doc: string;
  strict: boolean;
}

/**
 * What Repair may do to one thread, seen from `docPath`.
 *
 * - `refuse-copy`: the thread is another existing document's (`home` is
 *   `copy`); nothing here may take it.
 * - `refuse-shared`: `doc:` is stale and other documents link to the same
 *   comment file, so who owns it is not certain. The one document whose link
 *   resolves strictly is preferred; with none or several, nobody may claim it
 *   and the reader is told which documents share it (Fork in the copy settles
 *   it).
 * - `repair`: rewrite `doc:` (when `setDoc`) and the definition's link (when
 *   `relink` is a string: the link to write).
 * - `confirm-rehome`: as `repair` with `setDoc`, but `doc:` names another
 *   document that exists (`home` is `elsewhere`), so rewriting it takes the
 *   thread from that document. Never done silently: Repair asks first, and
 *   Repair all leaves it and names it.
 * - `none`: nothing to repair.
 *
 * `linkers` lists every document that links to the comment file, `docPath`
 * included. `writtenLink` is the definition's link as written (null when the
 * document has no definition line for the thread) and `expectedLink` the link
 * Repair would write: the comment file's path relative to the document's
 * folder, encoded the way new definitions are.
 */
export type RepairPlan =
  | { kind: "none" }
  | { kind: "refuse-copy" }
  | { kind: "refuse-shared"; others: string[] }
  | { kind: "repair"; setDoc: boolean; relink: string | null }
  | { kind: "confirm-rehome"; from: string; relink: string | null };

export function repairPlan(input: {
  docPath: string;
  threadDoc: string;
  home: ThreadHome;
  linkers: ThreadLinker[];
  writtenLink: string | null;
  expectedLink: string;
  /** How two links are compared (decoding percent-escapes); identity by default. */
  sameLink?: (a: string, b: string) => boolean;
}): RepairPlan {
  const { docPath, threadDoc, home, linkers, writtenLink, expectedLink } = input;
  const same = input.sameLink ?? ((a: string, b: string) => a === b);
  if (home === "copy") return { kind: "refuse-copy" };
  const setDoc = threadDoc !== docPath;
  if (setDoc) {
    const others = [
      ...new Set(linkers.filter((l) => l.doc !== docPath).map((l) => l.doc)),
    ];
    if (others.length > 0) {
      const strict = linkers.filter((l) => l.strict);
      const preferred = strict.length === 1 && strict[0].doc === docPath;
      if (!preferred) return { kind: "refuse-shared", others };
    }
  }
  const relink =
    writtenLink !== null && !same(writtenLink, expectedLink)
      ? expectedLink
      : null;
  if (!setDoc && relink === null) return { kind: "none" };
  if (setDoc && home === "elsewhere") return { kind: "confirm-rehome", from: threadDoc, relink };
  return { kind: "repair", setDoc, relink };
}

/** A file named for a thread id, with what its `doc:` says. */
export interface ThreadFileCandidate<F> {
  file: F;
  doc: string;
  /** True when the path `doc:` names exists. */
  docExists: boolean;
}

/**
 * The comment file for `id` when the document's link to it is broken or
 * missing: the one whose `doc:` is this document; failing that, the only one
 * whose `doc:` names a path that no longer exists (this document, moved where
 * Obsidian could not follow). Ids repeat across documents (older word ids), so
 * a file naming another existing document is never taken, and two moved ones
 * are not guessed between.
 */
export function pickThreadFileById<F>(
  docPath: string,
  candidates: ThreadFileCandidate<F>[],
): F | null {
  const own = candidates.find((c) => c.doc === docPath);
  if (own) return own.file;
  const moved = candidates.filter((c) => !c.docExists);
  return moved.length === 1 ? moved[0].file : null;
}
