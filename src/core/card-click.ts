/**
 * Whether a click inside a comment card should show the comment's spot in the
 * document. A click anywhere in the card does, except on something with its
 * own job (the reply box, a button, a link, a pill, the head, which already
 * reveals), when the click ends a text selection or is part of a double-click,
 * or when the card fills the whole panel for replying. Pure; no Obsidian imports.
 */

/** Elements inside a card whose clicks belong to them, not to the card. */
export const CARD_CLICK_OWN_JOB_SELECTOR = [
  "textarea",
  "input",
  "button",
  "a",
  "select",
  "[contenteditable]",
  ".clickable-icon",
  ".vf-comments-pill",
  ".vf-comments-card-head",
  ".vf-comments-compose",
].join(", ");

export interface CardClick {
  /** The click landed inside an element matching CARD_CLICK_OWN_JOB_SELECTOR. */
  onOwnJob: boolean;
  /** Text selected when the click ended (a drag to select, not a click). */
  selectedText: string;
  /** Mouse button: only the main one (0) reveals. */
  button: number;
  /** Something already handled it (preventDefault). */
  handled: boolean;
  /** The card fills the whole panel for replying. */
  wholePanel: boolean;
  /**
   * The click's count (MouseEvent.detail): 2 or more is a double-click, which
   * selects a word and never jumps. Absent counts as a single click.
   */
  detail?: number;
}

/**
 * How long a single click waits before it jumps, so that a double-click (which
 * selects a word) can cancel it. Within the system's usual double-click time.
 */
export const CARD_CLICK_DOUBLE_MS = 250;

export function cardClickReveals(click: CardClick): boolean {
  return (
    click.button === 0 &&
    !click.onOwnJob &&
    !click.handled &&
    !click.wholePanel &&
    (click.detail ?? 1) <= 1 &&
    click.selectedText.trim() === ""
  );
}
