import { type LinkLineDisplay, isLinkLineDisplay } from "./link-lines";
/**
 * The view toggles: how markers show, whether footnote definitions are hidden,
 * how the pane is laid out and which of its groups are switched off. They are
 * kept per vault on this device (Obsidian's local storage) and never written
 * to data.json, so syncing data.json between vaults or machines does not carry
 * one vault's view to all of them, and two vaults toggled differently are not
 * a permanent conflict. Pure; no Obsidian imports, so the split is testable.
 */

import { type PaneGroup, PANE_GROUP_ORDER, isPaneGroup } from "./review-state";

/**
 * How `[^t-…]` references show in Live Preview when the cursor is elsewhere:
 * a glyph, the glyph with the entry count, nothing, or the source text.
 */
export type MarkerDisplay = "glyph" | "count" | "hidden" | "source";

export const MARKER_DISPLAY_ORDER: MarkerDisplay[] = [
  "glyph",
  "count",
  "hidden",
  "source",
];

/**
 * How the pane lays its cards out: the comments alone (waiting on the reader
 * first, oldest first), or in document order under the headings they sit
 * beneath, with either only the headings that lead to a decision or comment,
 * or the full outline.
 */
export type PaneLayout = "flat" | "outline" | "full-outline";

export const PANE_LAYOUT_ORDER: PaneLayout[] = [
  "flat",
  "outline",
  "full-outline",
];

/** The one name each layout goes by, wherever a layout is described. */
export const PANE_LAYOUT_NAME: Record<PaneLayout, string> = {
  flat: "Comments only",
  outline: "Headings with decisions/comments",
  "full-outline": "Full outline",
};

/** The layout after this one, as the layout button and command step through them. */
export function nextPaneLayout(layout: PaneLayout): PaneLayout {
  const i = PANE_LAYOUT_ORDER.indexOf(layout);
  return PANE_LAYOUT_ORDER[(i + 1) % PANE_LAYOUT_ORDER.length];
}

/**
 * The layout a jump to an open item leaves the pane in. Comments only shows no
 * headings, so a document whose open items are all decision records (headings
 * with no comments) would look empty there: the jump moves it to Headings with
 * decisions/comments, where the item's heading row is. The two outline layouts
 * already show it and stay as they are.
 */
export function layoutAfterItemJump(layout: PaneLayout): PaneLayout {
  return layout === "flat" ? "outline" : layout;
}

/** The layout button's tooltip: the layout on, and the one a click moves to. */
export function paneLayoutButtonLabel(layout: PaneLayout): string {
  return `${PANE_LAYOUT_NAME[layout]} (click for ${PANE_LAYOUT_NAME[nextPaneLayout(layout)]})`;
}



export interface ViewSettings {
  markerDisplay: MarkerDisplay;
  /** How comment link lines are drawn in the editor (src/core/link-lines.ts). */
  linkLineDisplay: LinkLineDisplay;
  paneLayout: PaneLayout;
  /**
   * The groups the pane's count chips have switched off. Comments in a hidden
   * group are left out of the pane; hidden resolved comments also have their
   * markers and passage marks not drawn.
   */
  hiddenGroups: PaneGroup[];
  /**
   * Off: the plugin draws nothing in the document (no markers, passage marks
   * or folded definitions), so it reads as it would without the plugin. The
   * pane and the commands keep working.
   */
  showInDocuments: boolean;
}

export const LOCAL_SETTING_KEYS = [
  "markerDisplay",
  "linkLineDisplay",
  "paneLayout",
  "hiddenGroups",
  "showInDocuments",
] as const;
export type LocalSettingKey = (typeof LOCAL_SETTING_KEYS)[number];
export const LOCAL_STORAGE_KEY = "vf-comments:view";
/** The local toggle that `hiddenGroups` replaced in 0.7.0; read once, never written. */
const LEGACY_HIDE_RESOLVED_KEY = "hideResolved";

/** The settings split into what data.json holds and what local storage holds. */
export function splitLocalSettings<T extends ViewSettings>(
  settings: T,
): { shared: Omit<T, LocalSettingKey>; local: ViewSettings } {
  const {
    markerDisplay,
    linkLineDisplay,
    paneLayout,
    hiddenGroups,
    showInDocuments,
    ...shared
  } = settings;
  return {
    shared,
    local: { markerDisplay, linkLineDisplay, paneLayout, hiddenGroups, showInDocuments },
  };
}

/** `settings` with the valid parts of a stored local value applied; anything else is ignored. */
export function mergeLocalSettings<T extends ViewSettings>(
  settings: T,
  stored: unknown,
): T {
  if (!stored || typeof stored !== "object") return settings;
  const s = stored as Record<string, unknown>;
  const out = { ...settings };
  if (
    typeof s.markerDisplay === "string" &&
    (MARKER_DISPLAY_ORDER as string[]).includes(s.markerDisplay)
  )
    out.markerDisplay = s.markerDisplay as MarkerDisplay;
  if (isLinkLineDisplay(s.linkLineDisplay)) out.linkLineDisplay = s.linkLineDisplay;
  // Before the three-way setting, a switch: on folded the lines, off showed them.
  else if (typeof s.hideDefinitions === "boolean")
    out.linkLineDisplay = s.hideDefinitions ? "folded" : "shown";
  if (typeof s.showInDocuments === "boolean")
    out.showInDocuments = s.showInDocuments;
  if (
    typeof s.paneLayout === "string" &&
    (PANE_LAYOUT_ORDER as string[]).includes(s.paneLayout)
  )
    out.paneLayout = s.paneLayout as PaneLayout;
  if (Array.isArray(s.hiddenGroups)) {
    const stored: unknown[] = s.hiddenGroups;
    out.hiddenGroups = PANE_GROUP_ORDER.filter((group) =>
      stored.some((value) => isPaneGroup(value) && value === group),
    );
  } else if (s[LEGACY_HIDE_RESOLVED_KEY] === true) {
    // Written by 0.6.1, which had one switch: resolved comments hidden or not.
    out.hiddenGroups = ["resolved"];
  }
  return out;
}

/** True when a saved data.json still carries a view toggle (written before 0.3.4). */
export function hasLocalKeys(saved: Record<string, unknown>): boolean {
  return LOCAL_SETTING_KEYS.some((k) => k in saved);
}

/**
 * The pane's one collapse/expand button: it collapses every card when any
 * shown card is expanded, and expands every card (and unfolds every heading)
 * otherwise. Its icon and label say what the next click does.
 */
export function collapseToggle(anyExpanded: boolean): {
  collapse: boolean;
  icon: string;
  label: string;
} {
  return anyExpanded
    ? { collapse: true, icon: "chevrons-down-up", label: "Collapse all comments" }
    : { collapse: false, icon: "chevrons-up-down", label: "Expand all comments and headings" };
}
