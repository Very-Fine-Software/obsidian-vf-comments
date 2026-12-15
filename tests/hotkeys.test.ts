import assert from "node:assert/strict";
import test from "node:test";

import {
  type Hotkey,
  SUGGESTED_HOTKEYS,
  effectiveHotkeys,
  formatHotkey,
  planHotkeys,
  sameHotkey,
} from "../src/core/hotkeys";

const modShiftM: Hotkey = { modifiers: ["Mod", "Shift"], key: "M" };
const modEnter: Hotkey = { modifiers: ["Mod"], key: "Enter" };
const ours = (command: string, hotkey: Hotkey) => ({ commandId: `vf-comments:${command}`, hotkey });

test("the three suggested keys are the ones decided", () => {
  assert.deepEqual(
    SUGGESTED_HOTKEYS.map((s) => [s.command, formatHotkey(s.hotkey, true)]),
    [
      ["comment-on-selection", "⇧⌘M"],
      ["jump-next-needs-you", "⇧⌘;"],
      ["mark-seen", "⇧⌘Enter"],
    ],
  );
});

test("sameHotkey: modifiers as a set, Mod resolved per platform, key ignoring case", () => {
  assert.ok(sameHotkey(modShiftM, { modifiers: ["Shift", "Mod"], key: "m" }, true));
  assert.ok(sameHotkey(modEnter, { modifiers: ["Meta"], key: "Enter" }, true));
  assert.ok(!sameHotkey(modEnter, { modifiers: ["Meta"], key: "Enter" }, false));
  assert.ok(sameHotkey(modEnter, { modifiers: ["Ctrl"], key: "Enter" }, false));
  assert.ok(!sameHotkey(modEnter, { modifiers: ["Mod", "Shift"], key: "Enter" }, true));
});

test("effective hotkeys: custom keys win, an empty custom list removes the default", () => {
  const eff = effectiveHotkeys(
    ["a", "b", "c", "d"],
    { b: [modEnter], c: [] },
    { a: [modShiftM], c: [modEnter] },
  );
  assert.deepEqual(eff.get("a"), [modShiftM]);
  assert.deepEqual(eff.get("b"), [modEnter]);
  assert.deepEqual(eff.get("c"), [], "the default was removed");
  assert.deepEqual(eff.get("d"), []);
});

test("planHotkeys binds a free key, skips a held one naming the holder, and counts our own as done", () => {
  const effective = new Map<string, readonly Hotkey[]>([
    ["editor:open-link-in-new-leaf", [modEnter]],
    ["vf-comments:jump-next-needs-you", [{ modifiers: ["Mod", "Shift"], key: ";" }]],
    ["vf-comments:comment-on-selection", []],
    ["vf-comments:mark-seen", []],
  ]);
  const plan = planHotkeys(
    [
      ours("comment-on-selection", modShiftM),
      ours("jump-next-needs-you", { modifiers: ["Mod", "Shift"], key: ";" }),
      ours("mark-seen", modEnter),
    ],
    effective,
    true,
  );
  assert.deepEqual(
    plan.map((o) => (o.kind === "clash" ? `${o.kind}:${o.holderId}` : o.kind)),
    ["bind", "already", "clash:editor:open-link-in-new-leaf"],
  );
});

test("planHotkeys leaves a command alone that has a key of the reader's choosing", () => {
  const mine: Hotkey = { modifiers: ["Alt"], key: "S" };
  const plan = planHotkeys(
    [ours("mark-seen", modEnter)],
    new Map([["vf-comments:mark-seen", [mine]]]),
    true,
  );
  assert.equal(plan[0].kind, "kept");
});

test("a clash wins over kept: the key is reported as held, not silently skipped", () => {
  const plan = planHotkeys(
    [ours("mark-seen", modEnter)],
    new Map<string, readonly Hotkey[]>([
      ["vf-comments:mark-seen", [{ modifiers: ["Alt"], key: "S" }]],
      ["other:thing", [modEnter]],
    ]),
    true,
  );
  assert.equal(plan[0].kind, "clash");
});

test("formatHotkey reads per platform", () => {
  assert.equal(formatHotkey(modShiftM, false), "Ctrl-Shift-M");
  assert.equal(formatHotkey({ modifiers: ["Alt"], key: "s" }, true), "⌥S");
});

test("on macOS a hotkey reads with Apple's symbols, in Apple's order", () => {
  assert.equal(formatHotkey({ modifiers: ["Shift", "Mod"], key: "m" }, true), "⇧⌘M");
  assert.equal(formatHotkey({ modifiers: ["Mod", "Alt", "Ctrl"], key: "Enter" }, true), "⌃⌥⌘Enter");
});
