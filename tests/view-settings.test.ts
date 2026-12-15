import assert from "node:assert/strict";
import test from "node:test";

import { COMMAND_NAMES } from "../src/core/command-names";
import {
  LOCAL_SETTING_KEYS,
  PANE_LAYOUT_NAME,
  PANE_LAYOUT_ORDER,
  type ViewSettings,
  collapseToggle,
  layoutAfterItemJump,
  hasLocalKeys,
  mergeLocalSettings,
  nextPaneLayout,
  paneLayoutButtonLabel,
  splitLocalSettings,
} from "../src/core/view-settings";

const settings = {
  author: "alice",
  threadsFolder: "vfcomments",
  markerDisplay: "glyph",
  linkLineDisplay: "folded",
  paneLayout: "flat",
  hiddenGroups: [],
  showInDocuments: true,
} satisfies ViewSettings & Record<string, unknown>;

test("the view toggles never reach data.json", () => {
  const { shared, local } = splitLocalSettings({
    ...settings,
    markerDisplay: "count",
    linkLineDisplay: "shown",
    paneLayout: "outline",
    hiddenGroups: ["resolved", "fyi"],
    showInDocuments: false,
  });
  for (const key of LOCAL_SETTING_KEYS) assert.ok(!(key in shared), key);
  assert.deepEqual(local, {
    markerDisplay: "count",
    linkLineDisplay: "shown",
    paneLayout: "outline",
    hiddenGroups: ["resolved", "fyi"],
    showInDocuments: false,
  });
  assert.equal(shared.author, "alice");
  assert.equal(shared.threadsFolder, "vfcomments");
});

test("a stored local value applies only where it is valid", () => {
  const merged = mergeLocalSettings(settings, {
    markerDisplay: "source",
    linkLineDisplay: "yes",
    author: "mallory",
  });
  assert.equal(merged.markerDisplay, "source");
  assert.equal(merged.linkLineDisplay, "folded");
  assert.equal(mergeLocalSettings(settings, { hideDefinitions: false }).linkLineDisplay, "shown");
  assert.equal(merged.author, "alice");
  assert.equal(mergeLocalSettings(settings, null), settings);
  assert.equal(mergeLocalSettings(settings, { markerDisplay: "huge" }).markerDisplay, "glyph");
  assert.equal(mergeLocalSettings(settings, { paneLayout: "full-outline" }).paneLayout, "full-outline");
  assert.equal(mergeLocalSettings(settings, { paneLayout: "sideways" }).paneLayout, "flat");
});

test("a data.json from before 0.3.4 is recognised so its toggles seed local storage once", () => {
  assert.equal(hasLocalKeys({ author: "alice", markerDisplay: "hidden" }), true);
  assert.equal(hasLocalKeys({ author: "alice" }), false);
});

test("hidden groups are local, and a stored value keeps only the groups that exist, in order", () => {
  assert.deepEqual(mergeLocalSettings(settings, { hiddenGroups: ["resolved"] }).hiddenGroups, ["resolved"]);
  assert.deepEqual(
    mergeLocalSettings(settings, { hiddenGroups: ["fyi", "everything", 3, "review", "review"] }).hiddenGroups,
    ["review", "fyi"],
  );
  // 0.19.0: problems is a badge, no longer a group; a stored "problems" is dropped.
  assert.deepEqual(
    mergeLocalSettings(settings, { hiddenGroups: ["problems", "resolved"] }).hiddenGroups,
    ["resolved"],
  );
  assert.deepEqual(mergeLocalSettings(settings, { hiddenGroups: "resolved" }).hiddenGroups, []);
});

test("the 0.6.1 hide-resolved switch carries over as the resolved group hidden", () => {
  assert.deepEqual(mergeLocalSettings(settings, { hideResolved: true }).hiddenGroups, ["resolved"]);
  assert.deepEqual(mergeLocalSettings(settings, { hideResolved: false }).hiddenGroups, []);
  assert.deepEqual(mergeLocalSettings(settings, { hideResolved: "yes" }).hiddenGroups, []);
  assert.deepEqual(
    mergeLocalSettings(settings, { hideResolved: true, hiddenGroups: [] }).hiddenGroups,
    [],
    "a value written by this version wins over the old key",
  );
});

test("every layout has one name, and the button says what a click moves to", () => {
  for (const layout of PANE_LAYOUT_ORDER)
    assert.ok(PANE_LAYOUT_NAME[layout], layout);
  assert.equal(PANE_LAYOUT_NAME.outline, "Headings with decisions/comments");
  assert.equal(nextPaneLayout("flat"), "outline");
  assert.equal(nextPaneLayout("outline"), "full-outline");
  assert.equal(nextPaneLayout("full-outline"), "flat");
  assert.equal(
    paneLayoutButtonLabel("flat"),
    "Comments only (click for Headings with decisions/comments)",
  );
  assert.equal(
    paneLayoutButtonLabel("full-outline"),
    "Full outline (click for Comments only)",
  );
  assert.equal(
    COMMAND_NAMES["cycle-pane-layout"],
    "Display: cycle pane layout (Comments only, Headings with decisions/comments, Full outline)",
  );
});

test("a jump to an open item leaves Comments only for the outline, and no other layout", () => {
  assert.equal(layoutAfterItemJump("flat"), "outline");
  assert.equal(layoutAfterItemJump("outline"), "outline");
  assert.equal(layoutAfterItemJump("full-outline"), "full-outline");
});

test("the collapse toggle collapses while anything is expanded, else expands", () => {
  assert.equal(collapseToggle(true).collapse, true);
  assert.equal(collapseToggle(true).label, "Collapse all comments");
  assert.equal(collapseToggle(false).collapse, false);
  assert.equal(collapseToggle(false).label, "Expand all comments and headings");
  assert.notEqual(collapseToggle(true).icon, collapseToggle(false).icon);
});

test("showing comments in documents is a local toggle, on unless a boolean says off", () => {
  assert.equal(mergeLocalSettings(settings, { showInDocuments: false }).showInDocuments, false);
  assert.equal(mergeLocalSettings(settings, { showInDocuments: "no" }).showInDocuments, true);
  assert.equal(mergeLocalSettings(settings, {}).showInDocuments, true);
  assert.ok(LOCAL_SETTING_KEYS.includes("showInDocuments"));
});
