import { formatHotkey } from "./hotkeys";
import type { EntryVerb, ThreadState } from "./thread-file";
/**
 * The reply box's three sizes and their heights. Normal grows with its text
 * from two rows to a share of the pane, then scrolls; bigger is a larger
 * share, with other comments still in view; the whole panel gives the box all
 * of the pane. Pure; no Obsidian imports.
 */

export type ReplyBoxSize = "normal" | "bigger" | "panel";

export const REPLY_BOX_SIZES: readonly ReplyBoxSize[] = ["normal", "bigger", "panel"];

/** Share of the pane's height a normal box may grow to before it scrolls. */
export const NORMAL_MAX_SHARE = 0.4;
/** Share of the pane's height a bigger box takes. */
export const BIGGER_SHARE = 0.6;

export function nextReplyBoxSize(size: ReplyBoxSize): ReplyBoxSize {
  return REPLY_BOX_SIZES[(REPLY_BOX_SIZES.indexOf(size) + 1) % REPLY_BOX_SIZES.length];
}

/**
 * A resting reply box: normal size, nothing typed, and the keyboard elsewhere.
 * It shows as one line with its buttons hidden, so a comment nobody is
 * answering stays short; clicking or tabbing into it gives the full box.
 */
export function isRestingReplyBox(size: ReplyBoxSize, text: string, focused: boolean): boolean {
  return size === "normal" && text.trim() === "" && !focused;
}

/**
 * The left-hand slot of the reply box's button row: "Seen" while the box is
 * empty and the comment waits on the reader, "Cancel" once there is text to
 * throw away, else nothing. One slot, so the row keeps its width. A thread
 * with no entries yet (`unposted`: its first comment was never posted)
 * always shows Cancel, empty box or not: there Cancel takes the new thread
 * away again.
 */
export function replyLeftSlot(
  waitingOnReader: boolean,
  text: string,
  unposted = false,
): "seen" | "cancel" | null {
  if (unposted || text.trim() !== "") return "cancel";
  return waitingOnReader ? "seen" : null;
}

/**
 * The verb a post from the reply box carries. A plain reply to a resolved
 * comment reopens it: the reader is asking something again, and an agent
 * reading open comments would otherwise never see it. This also covers a
 * comment resolved by someone else while the reader was still typing. An
 * explicit verb (resolve, reopen) is kept; an FYI never reopens.
 */
export function replyVerb(
  threadState: ThreadState,
  verb: EntryVerb | undefined,
  fyi: boolean,
): EntryVerb | undefined {
  if (verb) return verb;
  return threadState === "resolved" && !fyi ? "reopened" : undefined;
}

/**
 * Whether Cancel asks first: a draft of more than one line, or a long one,
 * is work the reader would not want gone on a stray click.
 */
export function cancelNeedsConfirm(text: string): boolean {
  const t = text.trim();
  return t.includes("\n") || t.length > 80;
}

/** What the size button says it will do next. */
export const REPLY_BOX_NEXT_LABEL: Record<ReplyBoxSize, string> = {
  normal: "Make the reply box bigger",
  bigger: "Give the reply box the whole panel",
  panel: "Back to the normal reply box (Esc)",
};

/**
 * The box's height in pixels. `content` is the height its text needs
 * (scrollHeight), `min` the height of two rows, `pane` the pane's visible
 * height, and `room` (whole panel only) what the panel leaves for the box once
 * its own header and buttons are laid out.
 */
export function replyBoxHeight(
  size: ReplyBoxSize,
  sizes: { content: number; min: number; pane: number; room: number },
): number {
  const { content, min, pane, room } = sizes;
  switch (size) {
    case "normal":
      return Math.round(Math.max(min, Math.min(content, pane * NORMAL_MAX_SHARE)));
    case "bigger":
      return Math.round(Math.max(min, pane * BIGGER_SHARE));
    case "panel":
      return Math.round(Math.max(min, room));
  }
}

/** The keys of a keydown that `isPostKey` reads. */
export interface PostKeyEvent {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  /** True while an input method (IME) is composing; such an Enter picks a candidate. */
  isComposing?: boolean;
  /** 229 on a keydown an IME consumes, in browsers that do not set isComposing on it. */
  keyCode?: number;
}

/**
 * Which key posts a reply (and saves an edit): Cmd/Ctrl-Enter, with Enter a
 * new line; or Enter, with Shift-Enter a new line.
 */
export type PostKey = "mod-enter" | "enter";
export const POST_KEYS: readonly PostKey[] = ["mod-enter", "enter"];
export function isPostKeySetting(v: unknown): v is PostKey {
  return v === "mod-enter" || v === "enter";
}

/** The posting key in words, for tooltips: "⌘Enter" on macOS, "Ctrl-Enter" elsewhere, or "Enter". */
export function postKeyName(mode: PostKey, isMac: boolean): string {
  return mode === "enter" ? "Enter" : formatHotkey({ modifiers: ["Mod"], key: "Enter" }, isMac);
}

/** The setting's choices, as the settings tab shows them. */
export function postKeyLabels(isMac: boolean): Record<PostKey, string> {
  return {
    "mod-enter": `${postKeyName("mod-enter", isMac)} to post`,
    enter: "Enter to post",
  };
}

/** What the chosen key does, in a line, for the setting's description. */
export function postKeyBehaviour(mode: PostKey, isMac: boolean): string {
  const mod = postKeyName("mod-enter", isMac);
  return mode === "enter"
    ? `Enter or ${mod} posts.`
    : `${mod} posts; Enter makes a new line.`;
}

/**
 * True for the key that posts a reply box (or saves an edit box). With
 * "mod-enter", Cmd or Ctrl with Enter and nothing else held. With "enter",
 * Enter alone, and Cmd/Ctrl-Enter too, so the key that posts by default never
 * becomes a new line. Never while an input method is composing (that Enter
 * chooses a candidate), never with Shift (a new line in "enter" mode, and
 * Mod-Shift-Enter is another command's key: “Comment: mark the current comment seen” is
 * suggested there), never with Alt.
 */
export function isPostKey(e: PostKeyEvent, mode: PostKey = "mod-enter"): boolean {
  if (e.isComposing || e.keyCode === 229) return false;
  if (e.key !== "Enter" || e.shiftKey || e.altKey) return false;
  const mod = e.metaKey || e.ctrlKey;
  return mode === "enter" ? true : mod;
}
