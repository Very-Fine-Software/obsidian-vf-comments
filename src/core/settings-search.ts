/**
 * What Obsidian's settings search (1.13 and later) finds in the VF Comments
 * tab: each row's name under its section, with a few other words people may
 * search for. The tab draws itself (display()), so this list is only the
 * search index; tests/settings-search.test.ts checks each name is still a row
 * the tab draws.
 */
import {
  FOLDER_ROW_NAME,
  HIGHLIGHT_TOGGLE_NAME,
  NEEDS_YOU_SCOPE_NAME,
  SHOW_BUILD_IN_PANE_NAME,
  TICKED_BOX_NAME,
  USE_CUSTOM_SETTINGS_NAME,
} from "./settings-text";

export interface SearchableSetting {
  section: string;
  name: string;
  aliases?: string[];
}

export const SEARCHABLE_SETTINGS: readonly SearchableSetting[] = [
  { section: "", name: "Your name", aliases: ["author", "signature"] },
  { section: "", name: "Hotkeys", aliases: ["keyboard", "shortcut"] },
  { section: "", name: "Post a comment or reply with", aliases: ["enter", "send"] },
  { section: "", name: NEEDS_YOU_SCOPE_NAME, aliases: ["jump", "arrow"] },
  { section: "Display", name: "Marker display", aliases: ["bubble", "glyph"] },
  { section: "Display", name: "Colors", aliases: ["colour", "color scheme"] },
  { section: "Display", name: "Show all comment status colors in documents" },
  { section: "Display", name: "Highlight commented passages" },
  { section: "Display", name: "Comment footnotes" },
  { section: "Display", name: "Collapse resolved comments", aliases: ["fold"] },
  { section: "Comment files and IDs", name: USE_CUSTOM_SETTINGS_NAME },
  { section: "Comment files and IDs", name: "Comment files go", aliases: ["folder", "location"] },
  { section: "Comment files and IDs", name: FOLDER_ROW_NAME },
  { section: "Comment files and IDs", name: "Save images", aliases: ["attachments", "paste"] },
  { section: "Comment files and IDs", name: "Move comment files to match these settings" },
  { section: "Comment files and IDs", name: "Hide comment files from search", aliases: ["excluded files", "quick switcher", "graph"] },
  { section: "Comment files and IDs", name: "Hide comment files from Claude Code", aliases: ["file suggestion", "agent"] },
  { section: "Comment files and IDs", name: "Keep the file of a deleted comment", aliases: ["trash", "delete"] },
  { section: "Tracked headings", name: HIGHLIGHT_TOGGLE_NAME, aliases: ["decision", "review", "fyi"] },
  { section: "Tracked headings", name: TICKED_BOX_NAME, aliases: ["checkbox"] },
  { section: "Tracked headings", name: "Try a heading" },
  { section: "Agents", name: "Agent authors", aliases: ["bot"] },
  { section: "Agents", name: "Show agents' models" },
  { section: "Agents", name: "When an agent has done what a comment asked", aliases: ["resolve"] },
  { section: "Agents", name: "Instructions file", aliases: ["AGENTS.md", "CLAUDE.md"] },
  { section: "Advanced", name: "Show VF Comments in documents" },
  { section: "Advanced", name: SHOW_BUILD_IN_PANE_NAME, aliases: ["build"] },
  { section: "Advanced", name: "Repair comment links in the whole vault" },
  { section: "Advanced", name: "Reset to defaults" },
];
