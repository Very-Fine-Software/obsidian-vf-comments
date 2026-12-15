import { test } from "node:test";
import assert from "node:assert/strict";
import { chipClickAction, chipHelpLines, soloGroup } from "../src/core/chip-click";

test("a plain chip click walks forward, Shift walks back", () => {
  assert.equal(chipClickAction({ mod: false, alt: false, shift: false }), "next");
  assert.equal(chipClickAction({ mod: false, alt: false, shift: true }), "previous");
  // Alt alone is not a modifier here: it still walks.
  assert.equal(chipClickAction({ mod: false, alt: true, shift: false }), "next");
});

test("Mod toggles the group; Mod+Alt hides or shows the others", () => {
  assert.equal(chipClickAction({ mod: true, alt: false, shift: false }), "toggle");
  assert.equal(chipClickAction({ mod: true, alt: false, shift: true }), "toggle");
  assert.equal(chipClickAction({ mod: true, alt: true, shift: false }), "solo");
});

test("solo hides every other group and remembers what was hidden", () => {
  const r = soloGroup(["resolved"], "review", null);
  assert.deepEqual(r.hidden, ["open", "fyi", "resolved"]);
  assert.deepEqual(r.before, ["resolved"]);
});

test("solo again on the same chip puts the earlier groups back", () => {
  const first = soloGroup(["resolved"], "review", null);
  const back = soloGroup(first.hidden, "review", first.before);
  assert.deepEqual(back.hidden, ["resolved"]);
  assert.equal(back.before, null);
});

test("solo again with nothing remembered shows every group", () => {
  assert.deepEqual(soloGroup(["open", "fyi", "resolved"], "review", null).hidden, []);
});

test("solo on another chip moves the solo and keeps the first memory", () => {
  const first = soloGroup(["resolved"], "review", null);
  const second = soloGroup(first.hidden, "open", first.before);
  assert.deepEqual(second.hidden, ["review", "fyi", "resolved"]);
  assert.deepEqual(second.before, ["resolved"]);
  assert.deepEqual(soloGroup(second.hidden, "open", second.before).hidden, ["resolved"]);
});

test("a chip's help names each click once, in the platform's keys", () => {
  assert.deepEqual(chipHelpLines("review", [], true), [
    "Click: next item",
    "⇧-click: previous item",
    "⌘-click: hide this group",
    "⌘⌥-click: hide other groups",
  ]);
  assert.equal(chipHelpLines("fyi", ["fyi"], false)[1], "Shift-click: previous item");
  assert.equal(chipHelpLines("fyi", ["fyi"], false)[2], "Ctrl-click: show this group");
  assert.equal(chipHelpLines("open", ["review", "fyi", "resolved"], true)[3], "⌘⌥-click: show other groups");
  for (const mac of [true, false])
    for (const line of chipHelpLines("resolved", [], mac))
      assert.ok(line.length <= 40, `short enough not to wrap: ${line}`);
});
