/**
 * The order "Fork to this note" does its writes in, so a failure never leaves
 * a new comment file that nothing points at while saying it worked. The note's
 * edits are checked against its current text first (no edits, no file); the
 * comment file is written next; the note is edited last, and when that fails,
 * or finds nothing to change after all, the new file is removed again. Pure;
 * the writes are passed in.
 */

export interface ForkSteps {
  /** How many edits the note would get now (its marker and link line for the old id). */
  planEdits(): Promise<number>;
  /** Write the new comment file; throws when it cannot. */
  createThread(): Promise<void>;
  /** Edit the note; returns the number of edits applied (0 when it could not, or found none). */
  editNote(): Promise<number>;
  /** Take the new comment file away again; throws when it cannot. */
  removeThread(): Promise<void>;
}

export type ForkOutcome =
  /** The new comment file is written and the note points at it. */
  | "forked"
  /** The note no longer has the old thread's marker or link line; nothing written. */
  | "nothing-to-fork"
  /** The new comment file could not be written; nothing changed. */
  | "create-failed"
  /** The note could not be edited; the new comment file was removed again. */
  | "edit-failed"
  /** The note could not be edited, and the new comment file could not be removed either. */
  | "edit-failed-file-left";

export async function runFork(steps: ForkSteps): Promise<ForkOutcome> {
  if ((await steps.planEdits()) === 0) return "nothing-to-fork";
  try {
    await steps.createThread();
  } catch {
    return "create-failed";
  }
  let applied = 0;
  try {
    applied = await steps.editNote();
  } catch {
    applied = 0;
  }
  if (applied > 0) return "forked";
  try {
    await steps.removeThread();
    return "edit-failed";
  } catch {
    return "edit-failed-file-left";
  }
}
