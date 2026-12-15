import assert from "node:assert/strict";
import test from "node:test";

import {
  isPostKey,
  isPostKeySetting,
  nextReplyBoxSize,
  isRestingReplyBox,
  cancelNeedsConfirm,
  replyLeftSlot,
  replyBoxHeight,
  type PostKeyEvent,
} from "../src/core/reply-box";

test("the size button cycles normal, bigger, whole panel, then normal", () => {
  assert.equal(nextReplyBoxSize("normal"), "bigger");
  assert.equal(nextReplyBoxSize("bigger"), "panel");
  assert.equal(nextReplyBoxSize("panel"), "normal");
});

test("a normal box grows with its text from two rows to 40% of the pane", () => {
  const at = (content: number) =>
    replyBoxHeight("normal", { content, min: 48, pane: 1000, room: 900 });
  assert.equal(at(20), 48);
  assert.equal(at(200), 200);
  assert.equal(at(2000), 400);
});

test("bigger takes 60% of the pane and the whole panel takes the room left", () => {
  const sizes = { content: 50, min: 48, pane: 1000, room: 870 };
  assert.equal(replyBoxHeight("bigger", sizes), 600);
  assert.equal(replyBoxHeight("panel", sizes), 870);
  assert.equal(replyBoxHeight("panel", { ...sizes, room: 10 }), 48);
});

test("only Mod-Enter with nothing else held posts from a reply box", () => {
  const key = (over: Partial<PostKeyEvent>): PostKeyEvent => ({
    key: "Enter",
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    ...over,
  });
  assert.equal(isPostKey(key({ metaKey: true })), true);
  assert.equal(isPostKey(key({ ctrlKey: true })), true);
  assert.equal(isPostKey(key({ metaKey: true, shiftKey: true })), false);
  assert.equal(isPostKey(key({ ctrlKey: true, shiftKey: true })), false);
  assert.equal(isPostKey(key({ metaKey: true, altKey: true })), false);
  assert.equal(isPostKey(key({})), false);
  assert.equal(isPostKey(key({ shiftKey: true })), false);
  assert.equal(isPostKey(key({ metaKey: true, key: "a" })), false);
});

const keydown = (over: Partial<PostKeyEvent>): PostKeyEvent => ({
  key: "Enter",
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...over,
});

test("the default setting is Cmd/Ctrl-Enter: plain Enter is a new line", () => {
  assert.equal(isPostKey(keydown({}), "mod-enter"), false);
  assert.equal(isPostKey(keydown({ metaKey: true }), "mod-enter"), true);
  assert.equal(isPostKey(keydown({ ctrlKey: true }), "mod-enter"), true);
});

test("with Enter set, Enter posts, Shift-Enter is a new line, Cmd/Ctrl-Enter still posts", () => {
  assert.equal(isPostKey(keydown({}), "enter"), true);
  assert.equal(isPostKey(keydown({ shiftKey: true }), "enter"), false);
  assert.equal(isPostKey(keydown({ metaKey: true }), "enter"), true);
  assert.equal(isPostKey(keydown({ ctrlKey: true }), "enter"), true);
  assert.equal(isPostKey(keydown({ altKey: true }), "enter"), false);
  assert.equal(isPostKey(keydown({ key: "a" }), "enter"), false);
});

test("Cmd/Ctrl-Shift-Enter never posts, whichever key is set", () => {
  for (const mode of ["mod-enter", "enter"] as const) {
    assert.equal(isPostKey(keydown({ metaKey: true, shiftKey: true }), mode), false);
    assert.equal(isPostKey(keydown({ ctrlKey: true, shiftKey: true }), mode), false);
  }
});

test("an Enter that an input method is composing with never posts", () => {
  for (const mode of ["mod-enter", "enter"] as const) {
    assert.equal(isPostKey(keydown({ isComposing: true, metaKey: true }), mode), false);
    assert.equal(isPostKey(keydown({ isComposing: true }), mode), false);
    assert.equal(isPostKey(keydown({ keyCode: 229 }), mode), false);
    assert.equal(isPostKey(keydown({ keyCode: 229, ctrlKey: true }), mode), false);
  }
});

test("only the two known post-key settings are accepted", () => {
  assert.equal(isPostKeySetting("enter"), true);
  assert.equal(isPostKeySetting("mod-enter"), true);
  assert.equal(isPostKeySetting("shift-enter"), false);
  assert.equal(isPostKeySetting(undefined), false);
});

test("a reply box rests (one line, buttons still shown) only when normal, empty and unfocused", () => {
  assert.equal(isRestingReplyBox("normal", "", false), true);
  assert.equal(isRestingReplyBox("normal", "  \n", false), true);
  assert.equal(isRestingReplyBox("normal", "", true), false);
  assert.equal(isRestingReplyBox("normal", "draft", false), false);
  assert.equal(isRestingReplyBox("bigger", "", false), false);
  assert.equal(isRestingReplyBox("panel", "", false), false);
});

test("the left slot shows Seen on an empty box waiting on the reader, Cancel once there is text", () => {
  assert.equal(replyLeftSlot(true, ""), "seen");
  assert.equal(replyLeftSlot(true, "  \n"), "seen");
  assert.equal(replyLeftSlot(false, ""), null);
  assert.equal(replyLeftSlot(true, "draft"), "cancel");
  assert.equal(replyLeftSlot(false, "draft"), "cancel");
});

test("a thread with no entries yet shows Cancel even with the box empty", () => {
  assert.equal(replyLeftSlot(false, "", true), "cancel");
  assert.equal(replyLeftSlot(true, "", true), "cancel");
  assert.equal(replyLeftSlot(false, "draft", true), "cancel");
  assert.equal(replyLeftSlot(false, "", false), null);
});

test("Cancel asks first only for a draft of more than one line or a long one", () => {
  assert.equal(cancelNeedsConfirm("ok"), false);
  assert.equal(cancelNeedsConfirm("line one\nline two"), true);
  assert.equal(cancelNeedsConfirm("x".repeat(81)), true);
  assert.equal(cancelNeedsConfirm("  short  \n"), false);
});
