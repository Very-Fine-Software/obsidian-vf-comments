/**
 * The comment link: `obsidian://vf-comments?vault=<vault>&thread=<id>` opens
 * the document a comment is on with the comment's card focused in the pane.
 *
 * Any web page or app can fire an `obsidian://` link, so the link only ever
 * navigates: the id must be a thread id by the file format's grammar (never a
 * path), and it is looked up among the vault's own comment files by name.
 */

import { isThreadId } from "./ids";

/** The action name after `obsidian://`. */
export const THREAD_LINK_ACTION = "vf-comments";
/** The query parameter that carries the comment's id. */
export const THREAD_LINK_PARAM = "thread";

/** The comment id a link names, or null when it names none that could be one. */
export function threadLinkId(params: Readonly<Record<string, string | undefined>>): string | null {
  const raw = params[THREAD_LINK_PARAM];
  if (typeof raw !== "string") return null;
  const id = raw.trim();
  return isThreadId(id) ? id : null;
}

/** The link for a comment, in the vault named `vault` (Obsidian's name for it: the vault folder's name). */
export function threadLink(vault: string, id: string): string {
  return `obsidian://${THREAD_LINK_ACTION}?vault=${encodeURIComponent(vault)}&${THREAD_LINK_PARAM}=${encodeURIComponent(id)}`;
}

/** One comment file whose name is the id, with what is known about its document. */
export interface ThreadLinkCandidate {
  /** Vault path of the comment file. */
  threadPath: string;
  /** Vault path of the document the file says it is on (`doc:`). */
  doc: string;
  /** Whether that document is in the vault. */
  docExists: boolean;
  /**
   * Whether the document still points at the comment (a marker or a comment
   * footnote for its id). A comment with no passage (a drawing's, a PDF's,
   * one on a whole document) has no such line; it counts as pointing when the
   * document exists (documentPointsAt).
   */
  docPointsAt: boolean;
}

/**
 * Whether a document still points at a comment. A Markdown document points
 * at a comment on a passage through its marker or footnote; a comment with no
 * passage (on a drawing, which is a Markdown file too, or on a whole
 * document) has no marker to look for, so the document points at it while it
 * exists, as a PDF does.
 */
export function documentPointsAt(
  extension: string,
  passage: string,
  idsInDocument: () => ReadonlySet<string>,
  id: string,
): boolean {
  if (extension !== "md" || passage === "") return true;
  return idsInDocument().has(id);
}

export type ThreadLinkTarget =
  | { kind: "none" }
  /** The one place to go; `orphaned` when its document no longer points at it. */
  | { kind: "one"; candidate: ThreadLinkCandidate; orphaned: boolean }
  /** No document of its own left: open the comment file itself. */
  | { kind: "file"; candidate: ThreadLinkCandidate }
  /** Several equally good places (the same id on two documents): the reader picks. */
  | { kind: "several"; candidates: ThreadLinkCandidate[] };

/**
 * Where a comment link goes, from the comment files named by its id. A
 * document that points at the comment wins over one that does not; one that
 * exists wins over one that is gone. Two or more at the same rank are the
 * reader's to choose, never guessed.
 */
export function threadLinkTarget(candidates: readonly ThreadLinkCandidate[]): ThreadLinkTarget {
  if (candidates.length === 0) return { kind: "none" };
  const pointing = candidates.filter((c) => c.docExists && c.docPointsAt);
  if (pointing.length === 1) return { kind: "one", candidate: pointing[0], orphaned: false };
  if (pointing.length > 1) return { kind: "several", candidates: pointing };
  const existing = candidates.filter((c) => c.docExists);
  if (existing.length === 1) return { kind: "one", candidate: existing[0], orphaned: true };
  if (existing.length > 1) return { kind: "several", candidates: existing };
  if (candidates.length === 1) return { kind: "file", candidate: candidates[0] };
  return { kind: "several", candidates: [...candidates] };
}
