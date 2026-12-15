/**
 * The settings tab's words that change with a setting or the platform: kept
 * here, away from the Obsidian calls, so each variant can be tested and the
 * names on screen stay the ones the rest of the plugin uses (one name per
 * thing: a comment, a comment, a comment footnote; never an entry, a
 * link line or an anchor).
 */

import type { ThreadsHome } from "./paths";

/** The "Comment files go" choices, each named as a place, in the order the dropdown shows them. */
export const THREADS_HOME_LABEL: Record<ThreadsHome, string> = {
  "vault-root": "In a specific folder",
  "beside-document": "Beside each document",
  "named-folder": "Under a named parent folder",
};

/**
 * The choices the dropdown offers when the vault's setting is `current`.
 * "Under a named parent folder" is deprecated: no longer offered to a vault
 * that is not using it (decided 2026-12-10), and still listed, and still
 * working as before, for one that is, so its setting reads true and no
 * comment file has to move.
 */
export function threadsHomeOptions(current: ThreadsHome): Partial<Record<ThreadsHome, string>> {
  const { "named-folder": named, ...offered } = THREADS_HOME_LABEL;
  return current === "named-folder" ? { ...offered, "named-folder": named } : offered;
}

export const THREADS_HOME_DESC: Record<ThreadsHome, string> = {
  "vault-root": "All comment files go in one folder, a folder inside it per document. Give its path from the vault root, such as Notes/vfcomments.",
  "beside-document": "Each document's comment files go in a folder next to it. (Every folder with a commented document gets one.)",
  "named-folder": "For a vault that holds several projects: each document's comment files go in the folder on the right, inside the nearest folder above it named as on the left, so each project keeps its own. A document with no such folder above it uses the folder on the right at the top of the vault.",
};

/**
 * The Folder row: the path a document's comments folder sits at, with the
 * parts the setting fixes shown as text and the parts you choose as fields.
 * Each part is fixed text or a field ("rootFolder" or "threadsFolder").
 */
export type FolderPathPart = { text: string } | { field: "rootFolder" | "threadsFolder" };

export const FOLDER_PATH_PARTS: Record<ThreadsHome, FolderPathPart[]> = {
  "vault-root": [{ text: "‹vault root›" }, { text: "/" }, { field: "threadsFolder" }],
  "beside-document": [{ text: "‹document's folder›" }, { text: "/" }, { field: "threadsFolder" }],
  "named-folder": [{ field: "rootFolder" }, { text: "/" }, { field: "threadsFolder" }],
};

export const FOLDER_ROW_NAME = "Folder";

/** The switch that puts a section on its defaults or on the reader's own values. */
export const USE_CUSTOM_SETTINGS_NAME = "Use custom settings";

/** "Use custom settings", as the switch stands (Comment files and IDs, and Document highlighting). */
export function customSettingsSwitchDesc(custom: boolean): string {
  return custom
    ? "Using your own settings, below. Turn off to go back to the defaults (the custom settings are saved if you want to re-enable them)."
    : "Using the defaults, shown below. Turn on to change them.";
}

/** "Hide comment files from search", as Obsidian's Excluded files stand. */
export function hideFromSearchDesc(excluded: boolean, threadsFolder: string): string {
  return excluded
    ? `Comment files stay out of search, the quick switcher and the graph: the “${threadsFolder}” folders are in Obsidian's Excluded files. They stay in the file explorer, and “Search comments” still finds them.`
    : `Keep comment files out of search, the quick switcher and the graph, by adding the “${threadsFolder}” folders to Obsidian's Excluded files. They stay in the file explorer, and “Search comments” still finds them.`;
}

/** "Hide comment files from Claude Code", as this vault's .claude/settings.local.json stands. */
export function claudeHelperDesc(on: boolean): string {
  return on
    ? "Claude Code's @ file picker leaves comment files out when it runs in this vault: .claude/settings.local.json runs .claude/vf-comments-file-suggest.py (needs python3)."
    : "Leave comment files out of Claude Code's @ file picker when it runs in this vault, by writing a small file-suggestion script into .claude/ and naming it in .claude/settings.local.json. Nothing outside the vault changes. Needs python3.";
}

/** The shift-click, written the way the platform writes it. */
export function shiftClick(isMac: boolean): string {
  return isMac ? "⇧-click" : "Shift-click";
}

export function needsAttentionDesc(isMac: boolean): string {
  return `Where the pane's Needs you arrow stops. (${shiftClick(isMac)} goes back.)`;
}

/** "Show all comment status colors in documents", as the switch stands. */
export function allStatusColorsDesc(on: boolean): string {
  return on
    ? "In documents, Review and FYI comments show in their own colors."
    : "In documents, every unresolved comment shows in the Open color. Turn on to give Review and FYI comments their own colors.";
}

export const AGENT_AUTHORS_DESC =
  "Comments signed with a name that matches this are shown as an agent's, as are names in the form handle/family/model. (A regular expression.)";

export const SHOW_MODELS_DESC = "Show the model after an agent's name, as in “reviewer-bot/acme/model-x”.";

export const AGENT_WHEN_DONE_DESC = "What the agent instructions below tell agents to do.";

/** The instructions-file row: what the file is and what Show offers. */
export function instructionsFileDesc(fileName: string): string {
  return `The file at the vault root that tells agents how to read and write comments in this vault. Show the instructions to copy them, or to write them into ${fileName} (only between its VF Comments markers).`;
}

export const ITEM_LEGEND_SHORT = "Words are separated by commas; patterns are regular expressions, one per line.";

/**
 * The section for headings that need the reader (the code's "items"): its
 * name, in one place so it can change, and its switch. Off for a new vault;
 * a vault set up before the switch existed keeps it on (settings version 9).
 */
export const DOCUMENT_HIGHLIGHTING_HEADING = "Tracked headings";
export const HIGHLIGHT_TOGGLE_NAME = "Show tracked headings";
export const HIGHLIGHT_TOGGLE_DESC =
  "Highlights headings that ask you for a decision or report work, counts them in the pane, and tells agents how to write them.";
/** The top box's status line while the switch is off. */
export const HIGHLIGHTING_OFF_TEXT = `${DOCUMENT_HIGHLIGHTING_HEADING} are off`;
/** The word in the section's intro that links to where the convention is described. */
export const HIGHLIGHTING_DOC_LINK_TEXT = "DECISIONS";
/** The label on the pane's line of tracked-heading counts. */
export const TRACKED_HEADINGS_PANE_LABEL = DOCUMENT_HIGHLIGHTING_HEADING;
/** The tooltip on that line. */
export const TRACKED_HEADINGS_PANE_TOOLTIP =
  "Tracked headings are headings in the document that ask something of you. Open: needs your decision. Review: done, and worth your look. FYI: done, nothing needed. The jumps stop on open and review headings.";

/** Advanced: the development label beside the document name in the pane. */
export const SHOW_BUILD_IN_PANE_NAME = "Show the version in the pane";
export const SHOW_BUILD_IN_PANE_DESC =
  "A small label beside the document name with the installed version, so you can tell whether Obsidian has loaded a new build (hover for the build number, time and commit; click for these settings). For development; off by default.";

/**
 * The intro under the section heading, in two parts around the link word
 * (HIGHLIGHTING_DOC_LINK_TEXT), which opens ITEMS_DOC_URL.
 */
export const ITEMS_INTRO_BEFORE_LINK =
  "Tracked headings highlights headings with specified formats and shows them in the VF Comments pane. This allows for “Needs you” headings in documents. See ";
export const ITEMS_INTRO_AFTER_LINK = " for our usage of this.";

/** Where the whole convention is described, linked after the intro. */
export const ITEMS_DOC_URL =
  "https://github.com/Very-Fine-Software/obsidian-vf-comments/blob/main/DECISIONS.md#tracked-headings-open-review-fyi-closed";

export const TICKED_BOX_DESC =
  "Any ticked box under the heading closes it, such as “do as recommended” or “seen”. Example:";

export const TRY_HEADING_DESC = "Type or paste a heading to see how it is read, and why. Not saved.";

export const TICKED_BOX_NAME = "A ticked box closes the heading";

/** The setting that picks what the Needs you arrow walks. */
export const NEEDS_YOU_SCOPE_NAME = "“Needs you” scope";

export const REPAIR_DESC =
  "After documents move outside Obsidian, points every comment file back at the document that links to it, and moves the document's comment folder to match.";

/** The Problem swatch: the one state shown in the pane only, so it has no sample. */
export const PROBLEM_COLOR_TEXT =
  "Comments with a problem, shown in the pane only. (The passage is gone or appears twice, or a marker, comment footnote or file is missing.)";

/** Every fixed string above, for the test that keeps old names off the screen. */
export const FIXED_SETTINGS_TEXT: readonly string[] = [
  ...Object.values(THREADS_HOME_LABEL),
  ...Object.values(THREADS_HOME_DESC),
  FOLDER_ROW_NAME,
  AGENT_AUTHORS_DESC,
  SHOW_MODELS_DESC,
  AGENT_WHEN_DONE_DESC,
  ITEM_LEGEND_SHORT,
  DOCUMENT_HIGHLIGHTING_HEADING,
  HIGHLIGHT_TOGGLE_NAME,
  HIGHLIGHT_TOGGLE_DESC,
  HIGHLIGHTING_OFF_TEXT,
  TRACKED_HEADINGS_PANE_LABEL,
  TRACKED_HEADINGS_PANE_TOOLTIP,
  SHOW_BUILD_IN_PANE_NAME,
  SHOW_BUILD_IN_PANE_DESC,
  ITEMS_INTRO_BEFORE_LINK,
  ITEMS_INTRO_AFTER_LINK,
  NEEDS_YOU_SCOPE_NAME,
  TICKED_BOX_NAME,
  USE_CUSTOM_SETTINGS_NAME,
  TICKED_BOX_DESC,
  TRY_HEADING_DESC,
  REPAIR_DESC,
  PROBLEM_COLOR_TEXT,
];
