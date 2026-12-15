import assert from "node:assert/strict";
import test from "node:test";

import { REPLY_BAR_TEXT, replyBarDirection, replyTarget } from "../src/core/reply-bar";

test("the comment last typed in is the one to go back to, while it is listed", () => {
  assert.equal(replyTarget({ lastFocused: "b", listed: ["a", "b"], withUnsentText: ["a"] }), "b");
  assert.equal(replyTarget({ lastFocused: "gone", listed: ["a", "b"], withUnsentText: ["b"] }), "b");
  assert.equal(replyTarget({ lastFocused: null, listed: ["a", "b"], withUnsentText: [] }), null);
  assert.equal(replyTarget({ lastFocused: null, listed: ["a", "b"], withUnsentText: ["b", "a"] }), "a");
});

test("the bar shows only while the box is wholly out of view and holds unsent text", () => {
  const view = { top: 100, bottom: 600 };
  assert.equal(replyBarDirection({ box: { top: 0, bottom: 90 }, view, unsent: true }), "up");
  assert.equal(replyBarDirection({ box: { top: 700, bottom: 760 }, view, unsent: true }), "down");
  assert.equal(replyBarDirection({ box: { top: 80, bottom: 120 }, view, unsent: true }), null);
  assert.equal(replyBarDirection({ box: { top: 590, bottom: 650 }, view, unsent: true }), null);
  assert.equal(replyBarDirection({ box: { top: 0, bottom: 90 }, view, unsent: false }), null);
  assert.equal(replyBarDirection({ box: null, view, unsent: true }), null);
  assert.match(REPLY_BAR_TEXT.up, /^↑ Back to your reply$/);
  assert.match(REPLY_BAR_TEXT.down, /^↓ Back to your reply$/);
});
