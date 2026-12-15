/**
 * Unsent text in the pane's boxes, kept per vault on this device (Obsidian's
 * local storage) so a reload (Cmd-R), a restart or a crash does not lose what
 * was being typed. Never written into the vault: a draft is one person's
 * unfinished text on one machine, and a file would sync it half-written to
 * every other machine (and, in a vault kept in version control, commit it).
 *
 * One draft per comment and box: the reply box (which is also the first-entry
 * box of a comment just created) and the edit box on the reader's last entry.
 * An edit draft remembers which entry it was opened on, so the pane can tell
 * when a reply has since come in. Pure; no Obsidian imports.
 */

export const DRAFT_STORAGE_KEY = "vf-comments:drafts";

/** A draft not touched for this long is dropped on load. */
export const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** How long after the last keystroke a draft is written to storage. */
export const DRAFT_SAVE_DELAY_MS = 1000;

export type DraftBox = "reply" | "edit";

/** The entry an edit draft was opened on (as `EditTarget` in entry-edit.ts). */
export interface DraftEditTarget {
  index: number;
  author: string;
  date: string;
}

export interface Draft {
  thread: string;
  box: DraftBox;
  text: string;
  /** Milliseconds since the epoch, when the text last changed. */
  savedAt: number;
  /** Edit drafts only. */
  target?: DraftEditTarget;
}

export type Drafts = Map<string, Draft>;

export function draftKey(thread: string, box: DraftBox): string {
  return `${box}:${thread}`;
}

/** A box counts as empty when it holds only white space. */
export function isEmptyDraft(text: string): boolean {
  return text.trim() === "";
}

function readTarget(value: unknown): DraftEditTarget | null {
  if (!value || typeof value !== "object") return null;
  const t = value as Record<string, unknown>;
  if (typeof t.index !== "number" || !Number.isInteger(t.index) || t.index < 0)
    return null;
  if (typeof t.author !== "string" || typeof t.date !== "string") return null;
  return { index: t.index, author: t.author, date: t.date };
}

/**
 * The valid, unexpired part of a stored value. Anything malformed, empty, or
 * older than `DRAFT_MAX_AGE_MS` at `now` is dropped.
 */
export function readDrafts(stored: unknown, now: number): Drafts {
  const drafts: Drafts = new Map();
  if (!stored || typeof stored !== "object" || Array.isArray(stored))
    return drafts;
  for (const value of Object.values(stored as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const d = value as Record<string, unknown>;
    if (typeof d.thread !== "string" || !d.thread) continue;
    if (d.box !== "reply" && d.box !== "edit") continue;
    if (typeof d.text !== "string" || isEmptyDraft(d.text)) continue;
    if (typeof d.savedAt !== "number" || !Number.isFinite(d.savedAt)) continue;
    if (now - d.savedAt > DRAFT_MAX_AGE_MS) continue;
    const draft: Draft = {
      thread: d.thread,
      box: d.box,
      text: d.text,
      savedAt: d.savedAt,
    };
    if (d.box === "edit") {
      const target = readTarget(d.target);
      if (!target) continue;
      draft.target = target;
    }
    drafts.set(draftKey(draft.thread, draft.box), draft);
  }
  return drafts;
}

/** The value to store. */
export function writeDrafts(drafts: Drafts): Record<string, Draft> {
  const out: Record<string, Draft> = {};
  for (const [key, d] of drafts) out[key] = { ...d };
  return out;
}

export function getDraft(
  drafts: Drafts,
  thread: string,
  box: DraftBox,
): Draft | undefined {
  return drafts.get(draftKey(thread, box));
}

/**
 * Record a box's text. An empty box clears its draft. True when the stored
 * value changed (so a write is needed).
 */
export function putDraft(
  drafts: Drafts,
  thread: string,
  box: DraftBox,
  text: string,
  now: number,
  target?: DraftEditTarget,
): boolean {
  if (isEmptyDraft(text)) return clearDraft(drafts, thread, box);
  const key = draftKey(thread, box);
  const old = drafts.get(key);
  if (
    old &&
    old.text === text &&
    JSON.stringify(old.target ?? null) ===
      JSON.stringify(box === "edit" ? (target ?? null) : null)
  )
    return false;
  const draft: Draft = { thread, box, text, savedAt: now };
  if (box === "edit") {
    if (!target) return clearDraft(drafts, thread, box);
    draft.target = { ...target };
  }
  drafts.set(key, draft);
  return true;
}

/** Forget a box's draft. True when there was one. */
export function clearDraft(
  drafts: Drafts,
  thread: string,
  box: DraftBox,
): boolean {
  return drafts.delete(draftKey(thread, box));
}

/** True when the comment has unsent text in either box. */
export function hasDraft(drafts: Drafts, thread: string): boolean {
  return (
    drafts.has(draftKey(thread, "reply")) ||
    drafts.has(draftKey(thread, "edit"))
  );
}

/** Drop the drafts of comments that no longer exist. True when any went. */
export function pruneDrafts(
  drafts: Drafts,
  exists: (thread: string) => boolean,
): boolean {
  let pruned = false;
  for (const [key, d] of [...drafts])
    if (!exists(d.thread)) {
      drafts.delete(key);
      pruned = true;
    }
  return pruned;
}
