import { test } from "node:test";
import assert from "node:assert/strict";
import { replyVerb } from "../src/core/reply-box";
import { collapsedByDefault } from "../src/core/review-state";

test("a plain reply to a resolved comment reopens it", () => {
  assert.equal(replyVerb("resolved", undefined, false), "reopened");
});

test("a plain reply to an open comment carries no verb", () => {
  assert.equal(replyVerb("open", undefined, false), undefined);
});

test("an FYI never reopens", () => {
  assert.equal(replyVerb("resolved", undefined, true), undefined);
});

test("an explicit verb is kept", () => {
  assert.equal(replyVerb("open", "resolved", false), "resolved");
  assert.equal(replyVerb("resolved", "reopened", false), "reopened");
});

test("a resolved card collapses by default only when nobody is writing in it", () => {
  assert.equal(collapsedByDefault("resolved", true, false), true);
  assert.equal(collapsedByDefault("resolved", true, true), false);
  assert.equal(collapsedByDefault("resolved", false, false), false);
  assert.equal(collapsedByDefault("open", true, false), false);
});
