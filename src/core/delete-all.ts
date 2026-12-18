/**
 * "Delete all comments on this document": which of a document's
 * threads go, which stay, and what the one confirmation says. Pure; no
 * Obsidian imports.
 */

import { isImageExtension } from "./image-menu";

/** The three kinds of thread a document can list, each removed its own way. */
export type DeleteAllKind = "passage" | "whole-document" | "drawing";

/**
 * The kind a card counts as. A drawing's comment with a bubble is \`drawing\`
 * (its bubble comes off the drawing); every other comment on a drawing or a
 * PDF is about the file as a whole, like a whole-document comment: it is
 * found by its file, so the keep-the-file setting cannot apply to it.
 */
export function deleteAllKind(card: {
  drawing?: { placed: boolean };
  pdf?: unknown;
  wholeDocument?: boolean;
}): DeleteAllKind {
  if (card.drawing) return card.drawing.placed ? "drawing" : "whole-document";
  if (card.pdf || card.wholeDocument) return "whole-document";
  return "passage";
}

export interface DeleteAllCandidate {
  id: string;
  kind: DeleteAllKind;
  entries: number;
  resolved: boolean;
  /**
   * The document that owns the thread when it is not this one: a duplicate
   * carried its marker here (`copy`), or other documents link to the same
   * comment file too (`shared`). Such a thread is left alone.
   */
  belongsElsewhere: string | null;
}

export interface DeleteAllPlan<T extends DeleteAllCandidate = DeleteAllCandidate> {
  /** The threads that go. */
  take: T[];
  /** The threads that stay because they belong to another document. */
  leave: T[];
  counts: Record<DeleteAllKind, number>;
  entries: number;
  resolved: number;
}

export function planDeleteAll<T extends DeleteAllCandidate>(candidates: readonly T[]): DeleteAllPlan<T> {
  const take: T[] = [];
  const leave: T[] = [];
  const counts: Record<DeleteAllKind, number> = { passage: 0, "whole-document": 0, drawing: 0 };
  let entries = 0;
  let resolved = 0;
  for (const c of candidates) {
    if (c.belongsElsewhere !== null) {
      leave.push(c);
      continue;
    }
    take.push(c);
    counts[c.kind]++;
    entries += c.entries;
    if (c.resolved) resolved++;
  }
  return { take, leave, counts, entries, resolved };
}

/** How many paths a confirmation names before "and N more". */
export const TRASH_LIST_MAX = 10;

/** The confirmation line naming the files that go to the trash, the first `TRASH_LIST_MAX` of them. */
export function trashListLine(paths: readonly string[]): string {
  const shown = paths.slice(0, TRASH_LIST_MAX);
  const more = paths.length - shown.length;
  return `To the trash: ${shown.join(", ")}${more > 0 ? `, and ${more} more` : ""}.`;
}

/** "1 entry", "3 entries": a count with its noun. */
export function countOf(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * The confirmation's lines: what goes, by kind, with the entries they hold,
 * where the files go, and what is left. `keepPassageFiles` is the
 * keep-the-file setting, which only a passage thread's file can follow (a
 * whole-document or drawing thread is found by its file, so a kept file would
 * still be the comment).
 */
export function deleteAllConfirmBody(
  plan: DeleteAllPlan,
  options: {
    keepPassageFiles: boolean;
    orphans: number;
    drawing: boolean;
    /**
     * Set for a PDF (with \`drawing\` true: nothing in the file is edited):
     * its threads are counted as threads "on the PDF", placed or not, since
     * a bubble goes with its file.
     */
    pdf?: boolean;
    missing?: number;
    /** The paths of the files that go to the trash, named so a wrong one is seen before it goes. */
    trashed?: readonly string[];
  },
): string[] {
  const { counts } = plan;
  const missing = options.missing ?? 0;
  const its = missing === 1 ? "its footnote line" : "their footnote lines";
  const markers = countOf(missing, "marker whose file is missing", "markers whose files are missing");
  const missingLine = (also: boolean) =>
    also
      ? `Also ${markers}: taken out with ${its} in the same edit.`
      : `${markers}, and ${its}, are taken out of the document in one edit (one undo puts them back).`;
  if (plan.take.length === 0 && missing > 0) return [missingLine(false)];
  const kinds: string[] = [];
  if (counts.passage > 0)
    kinds.push(countOf(counts.passage, "on a passage", "on passages"));
  if (counts["whole-document"] > 0 && options.pdf)
    kinds.push(countOf(counts["whole-document"], "on the PDF", "on the PDF"));
  else if (counts["whole-document"] > 0)
    kinds.push(
      countOf(
        counts["whole-document"],
        `on the whole ${options.drawing ? "drawing" : "document"}`,
        `on the whole ${options.drawing ? "drawing" : "document"}`,
      ),
    );
  if (counts.drawing > 0)
    kinds.push(countOf(counts.drawing, "with a bubble", "with bubbles"));
  const total = plan.take.length;
  const lines = [
    `${countOf(total, "comment", "comments")} (${kinds.join(", ")}), holding ${countOf(plan.entries, "reply", "replies")} in all.`,
  ];
  if (plan.resolved > 0)
    lines.push(
      plan.resolved === total
        ? total === 1
          ? "It is resolved; it is deleted all the same."
          : "All of them are resolved; resolved comments are deleted too."
        : `Resolved comments are included (${plan.resolved} of them).`,
    );
  const removed: string[] = [];
  if (!options.drawing && (counts.passage > 0 || counts["whole-document"] > 0))
    removed.push("Their markers and link lines are taken out of the document in one edit (one undo puts them back)");
  if (counts.drawing > 0) removed.push("their bubbles are taken off the drawing");
  if (removed.length > 0) {
    const said = removed.join("; ");
    lines.push(`${said[0].toUpperCase()}${said.slice(1)}.`);
  }
  const others = counts["whole-document"] + counts.drawing;
  if (options.keepPassageFiles && counts.passage > 0)
    lines.push(
      others > 0
        ? "The files of the passage comments are kept (a setting) and listed under Orphaned comment files; the rest go to the trash, where the setting cannot apply."
        : "Their files are kept (a setting) and listed under Orphaned comment files.",
    );
  else lines.push("Their files are moved to the trash, and a comment folder left empty goes with them.");
  const trashed = options.trashed ?? [];
  if (trashed.length > 0) lines.push(trashListLine(trashed));
  if (plan.leave.length > 0)
    lines.push(
      `${countOf(plan.leave.length, "comment belongs", "comments belong")} to another document and ${plan.leave.length === 1 ? "is" : "are"} left alone.`,
    );
  if (missing > 0) lines.push(missingLine(true));
  if (options.orphans > 0)
    lines.push(
      `${countOf(options.orphans, "orphaned comment file", "orphaned comment files")} at the foot of the pane ${options.orphans === 1 ? "is" : "are"} not touched.`,
    );
  return lines;
}

/**
 * Of the files in a comment's own \`_attachments\` folder that it alone links
 * to, the ones that may go to the trash with it: only images, by their
 * extension (what a paste puts there), and never a file some comment is about
 * (a PDF kept there and commented on is a document, not an attachment).
 * Anything else in the folder was put there by hand and stays.
 */
export function attachmentsToTrash(paths: readonly string[], commentedDocuments: ReadonlySet<string>): string[] {
  return paths.filter((p) => !commentedDocuments.has(p) && isImageExtension(extensionOf(p)));
}

/** The extension of a vault path's file name, without its dot; "" when it has none. */
function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1) : "";
}

/**
 * The confirmation's line naming every image that goes to the trash with the
 * comment's file (`whose` "its") or the comments' files ("their"), so a
 * wrong one is seen before it goes; none when there are none. Never cut
 * short: only the images named here are trashed.
 */
export function attachmentsTrashLines(paths: readonly string[], whose: "its" | "their" = "its"): string[] {
  if (paths.length === 0) return [];
  const owner = whose === "its" ? "Its" : "Their";
  const which =
    paths.length === 1
      ? `${owner} image, which nothing else links to, goes`
      : `${owner} images, which nothing else links to, go`;
  return [`${which} to the trash too: ${paths.join(", ")}.`];
}
