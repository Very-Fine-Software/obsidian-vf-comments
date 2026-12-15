/**
 * "Back to your reply": the comment a reader is writing in, and whether a
 * bar pinned to the pane's edge should offer the way back to it. Pure.
 */

export interface VerticalSpan {
  top: number;
  bottom: number;
}

/**
 * The comment a "back to your reply" acts on: the one whose box last had the
 * keyboard, while it is still listed; else the first listed one whose box
 * holds unsent text. Null when there is neither.
 */
export function replyTarget(input: {
  lastFocused: string | null;
  listed: readonly string[];
  withUnsentText: readonly string[];
}): string | null {
  const { lastFocused, listed, withUnsentText } = input;
  if (lastFocused && listed.includes(lastFocused)) return lastFocused;
  return listed.find((id) => withUnsentText.includes(id)) ?? null;
}

/**
 * Where the bar goes: "up" (pinned to the top edge) when the box is wholly
 * above the visible part of the pane, "down" when wholly below, null when any
 * of it is in view or there is nothing unsent to go back to. `box` is the
 * reply or edit box, or the card when its box is not drawn (collapsed).
 */
export function replyBarDirection(input: {
  box: VerticalSpan | null;
  view: VerticalSpan;
  unsent: boolean;
}): "up" | "down" | null {
  const { box, view, unsent } = input;
  if (!unsent || !box) return null;
  if (box.bottom <= view.top) return "up";
  if (box.top >= view.bottom) return "down";
  return null;
}

/** The bar's words for each edge. */
export const REPLY_BAR_TEXT: Record<"up" | "down", string> = {
  up: "↑ Back to your reply",
  down: "↓ Back to your reply",
};
