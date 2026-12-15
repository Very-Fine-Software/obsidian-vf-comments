/**
 * The command palette's names for the plugin's commands, by command id. The
 * palette sorts by name and a plugin cannot set the order, so commands are
 * grouped by their first word: "Jump:", "Comment:", "Display:" and
 * "Excalidraw:". Ids never change (a bound key is kept by id); names may.
 * This table is the one place a command's name is written.
 */

import { PANE_LAYOUT_NAME, PANE_LAYOUT_ORDER } from "./view-settings";

export const COMMAND_GROUPS = ["Jump:", "Comment:", "Display:", "Excalidraw:"] as const;

export const COMMAND_NAMES = {
  "open-pane": "Comment: open the comments pane",
  "comment-on-selection": "Comment: new comment on the selection",
  "search-comments": "Comment: search comments in the vault",
  "comment-on-document": "Comment: new comment on this document",
  "copy-without-comments": "Comment: copy without comments (the selection, else the whole document)",
  "delete-all-comments": "Comment: delete all comments on this document",
  "move-comment-files": "Comment: move this document's comment files to match the settings",
  "move-all-comment-files": "Comment: move all comment files in the vault to match the settings",
  "re-anchor-to-selection": "Comment: move a comment to the selection (re-anchor)",
  "mark-seen": "Comment: mark the current comment seen",
  "post-entry": "Comment: post the reply being written in the pane",
  "agree-with-recommendation": "Comment: agree with recommendation (tick do as recommended)",
  "insert-decision-record": "Comment: insert decision record",
  "test-agent-instructions": "Comment: test the agent instructions",
  "mark-item-seen": "Comment: mark the review or FYI heading at the cursor seen (tick its box)",
  "cycle-reply-box-size": "Comment: cycle the size of the reply box (normal, bigger, whole panel)",
  "convert-markers-to-footnotes": "Comment: convert this document's comment markers to footnotes ([^t-…])",
  "place-pdf-comment-bubble": "Comment: place a comment bubble by clicking on a PDF page",
  "place-comment-bubble": "Excalidraw: place a comment bubble by clicking on the drawing",
  "drop-comment-bubble":
    "Excalidraw: drop a comment bubble at once (on the selection, else at the pointer)",
  "cycle-marker-display":
    "Display: cycle comment markers in the text (bubble, count, hidden, source)",
  "toggle-anchor-highlights": "Display: highlighting of commented passages on or off",
  "cycle-pane-layout": `Display: cycle pane layout (${PANE_LAYOUT_ORDER.map((l) => PANE_LAYOUT_NAME[l]).join(", ")})`,
  "toggle-resolved": "Display: show or hide resolved comments",
  "toggle-definitions": "Display: cycle comment footnotes (shown, folded to one line, hidden)",
  "toggle-in-documents": "Display: Toggle plugin document processing (show normal rendering)",
  "collapse-all-threads": "Display: collapse all comments in the pane",
  "expand-all-threads": "Display: expand all comments and headings in the pane",
  "jump-next-needs-you": "Jump: to the next thing that needs you (follows the “Needs you” scope)",
  "jump-previous-needs-you": "Jump: to the previous thing that needs you (follows the “Needs you” scope)",
  "toggle-needs-attention-scope":
    "Jump: switch the “Needs you” scope (everything that needs you, or comments only)",
  "jump-to-reply": "Jump: to the comment I'm replying in",
} as const;

export type CommandId = keyof typeof COMMAND_NAMES;

/** The editor's right-click menu item that starts a comment on the selection. */
export const CONTEXT_MENU_NEW_COMMENT = "Comment on selection";
/** The editor's right-click item: the selection, else the whole document. */
export const CONTEXT_MENU_COPY_WITHOUT_COMMENTS = "Copy without comments";
/** The pane's "…" menu item. */
export const PANE_MENU_COPY_WITHOUT_COMMENTS = "Copy document without comments";
/** The pane's menu item that opens this plugin's settings tab. */
export const PANE_MENU_OPEN_SETTINGS = "Open VF Comments settings";
export const COPIED_WITHOUT_COMMENTS_NOTICE = "Copied without comments";

/** A command's name as a sentence quotes it: without its group word, as the palette search finds it. */
export function commandNameInText(id: CommandId): string {
  const name: string = COMMAND_NAMES[id];
  const group = COMMAND_GROUPS.find((g) => name.startsWith(`${g} `));
  return group ? name.slice(group.length + 1) : name;
}

/**
 * What an empty pane says on how to make a first comment: select words, then
 * the key bound to the command when there is one (`key`, as this machine
 * writes it), else the right-click menu and the command palette. `offerHotkeys`
 * is true when no key is bound, so the pane can link to the Hotkeys tab.
 */
export function firstCommentHint(key: string | null): { text: string; offerHotkeys: boolean } {
  const command = commandNameInText("comment-on-selection");
  return key
    ? { text: `Select some words, then press ${key} (or right-click → ${CONTEXT_MENU_NEW_COMMENT}).`, offerHotkeys: false }
    : {
        text: `Select some words, then right-click → ${CONTEXT_MENU_NEW_COMMENT}, or run “${command}” from the command palette.`,
        offerHotkeys: true,
      };
}
