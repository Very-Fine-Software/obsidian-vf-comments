import assert from "node:assert/strict";
import test from "node:test";

import {
  DRAFT_MAX_AGE_MS,
  DRAFT_STORAGE_KEY,
  clearDraft,
  draftKey,
  getDraft,
  hasDraft,
  pruneDrafts,
  putDraft,
  readDrafts,
  writeDrafts,
} from "../src/core/draft-store";

const NOW = Date.UTC(2026, 10, 24, 9, 30);
const TARGET = { index: 1, author: "alice", date: "2026-11-24 09:00" };

test("drafts are keyed by comment and box, so a reply and an edit on one comment are kept apart", () => {
  const drafts = new Map();
  assert.equal(
    putDraft(drafts, "t-20261124-abc123", "reply", "half a reply", NOW),
    true,
  );
  assert.equal(
    putDraft(drafts, "t-20261124-abc123", "edit", "an edit", NOW, TARGET),
    true,
  );
  assert.equal(drafts.size, 2);
  assert.equal(
    getDraft(drafts, "t-20261124-abc123", "reply")?.text,
    "half a reply",
  );
  assert.deepEqual(
    getDraft(drafts, "t-20261124-abc123", "edit")?.target,
    TARGET,
  );
  assert.notEqual(draftKey("t-x", "reply"), draftKey("t-x", "edit"));
  assert.equal(DRAFT_STORAGE_KEY, "vf-comments:drafts");
});

test("an emptied box clears its draft, and white space alone counts as empty", () => {
  const drafts = new Map();
  putDraft(drafts, "t-a", "reply", "text", NOW);
  assert.equal(putDraft(drafts, "t-a", "reply", "  \n ", NOW), true);
  assert.equal(hasDraft(drafts, "t-a"), false);
  assert.equal(putDraft(drafts, "t-a", "reply", "", NOW), false);
});

test("posting clears only that box's draft", () => {
  const drafts = new Map();
  putDraft(drafts, "t-a", "reply", "reply", NOW);
  putDraft(drafts, "t-a", "edit", "edit", NOW, TARGET);
  assert.equal(clearDraft(drafts, "t-a", "reply"), true);
  assert.equal(clearDraft(drafts, "t-a", "reply"), false);
  assert.equal(hasDraft(drafts, "t-a"), true);
});

test("an unchanged draft needs no write; a changed one does and takes the new time", () => {
  const drafts = new Map();
  putDraft(drafts, "t-a", "reply", "same", NOW);
  assert.equal(putDraft(drafts, "t-a", "reply", "same", NOW + 5000), false);
  assert.equal(getDraft(drafts, "t-a", "reply")?.savedAt, NOW);
  assert.equal(putDraft(drafts, "t-a", "reply", "same!", NOW + 5000), true);
  assert.equal(getDraft(drafts, "t-a", "reply")?.savedAt, NOW + 5000);
});

test("an edit draft without the entry it was opened on is not kept", () => {
  const drafts = new Map();
  assert.equal(putDraft(drafts, "t-a", "edit", "orphan edit", NOW), false);
  assert.equal(drafts.size, 0);
});

test("a stored value round-trips, and expired, empty or malformed drafts are dropped on read", () => {
  const drafts = new Map();
  putDraft(drafts, "t-keep", "reply", "keep me", NOW - 1000);
  putDraft(drafts, "t-edit", "edit", "edited", NOW, TARGET);
  putDraft(drafts, "t-old", "reply", "too old", NOW - DRAFT_MAX_AGE_MS - 1);
  const stored = {
    ...writeDrafts(drafts),
    junk: "x",
    "reply:t-empty": {
      thread: "t-empty",
      box: "reply",
      text: "   ",
      savedAt: NOW,
    },
    "reply:t-box": { thread: "t-box", box: "other", text: "x", savedAt: NOW },
    "edit:t-notarget": {
      thread: "t-notarget",
      box: "edit",
      text: "x",
      savedAt: NOW,
    },
  };
  const back = readDrafts(JSON.parse(JSON.stringify(stored)), NOW);
  assert.deepEqual([...back.keys()].sort(), ["edit:t-edit", "reply:t-keep"]);
  assert.deepEqual(back.get("edit:t-edit")?.target, TARGET);
  assert.equal(readDrafts(null, NOW).size, 0);
  assert.equal(readDrafts(["a"], NOW).size, 0);
});

test("drafts of comments that no longer exist are pruned", () => {
  const drafts = new Map();
  putDraft(drafts, "t-here", "reply", "a", NOW);
  putDraft(drafts, "t-gone", "reply", "b", NOW);
  putDraft(drafts, "t-gone", "edit", "c", NOW, TARGET);
  assert.equal(
    pruneDrafts(drafts, (id) => id === "t-here"),
    true,
  );
  assert.deepEqual([...drafts.keys()], ["reply:t-here"]);
  assert.equal(
    pruneDrafts(drafts, () => true),
    false,
  );
});
