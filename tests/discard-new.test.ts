import assert from "node:assert/strict";
import test from "node:test";

import { redoneNewComments, selectionToRestore, undoneNewComments } from "../src/core/discard-new";

const doc = "# Notes\n\nThe quick brown fox jumps.\n\nThe quick brown fox sleeps.\n";
const second = doc.lastIndexOf("quick brown fox");

test("the recorded selection comes back, direction and all, while its words are where they were", () => {
  const started = { anchor: second + 15, head: second, text: "quick brown fox" };
  assert.deepEqual(selectionToRestore(doc, started, null), { anchor: second + 15, head: second });
});

test("when the words moved, the thread's passage is found afresh", () => {
  const edited = "Added line.\n" + doc;
  const started = { anchor: second, head: second + 15, text: "quick brown fox" };
  const passage = { exact: "quick brown fox", prefix: "\n\nThe ", suffix: " sleeps." };
  const got = selectionToRestore(edited, started, passage);
  assert.ok(got);
  assert.equal(edited.slice(got.anchor, got.head), "quick brown fox");
  assert.equal(got.anchor, second + "Added line.\n".length);
});

test("a thread with no record (an earlier session's) still gets its passage selected", () => {
  const got = selectionToRestore(doc, null, { exact: "jumps" });
  assert.ok(got);
  assert.equal(doc.slice(got.anchor, got.head), "jumps");
});

test("nothing to select: no record and no passage, or a passage that is gone", () => {
  assert.equal(selectionToRestore(doc, null, null), null);
  assert.equal(selectionToRestore(doc, null, { exact: "" }), null);
  assert.equal(selectionToRestore(doc, null, { exact: "not in the text" }), null);
  assert.equal(selectionToRestore("short", { anchor: 10, head: 20, text: "x" }, null), null);
});

test("an undone new comment is a discarded draft only when this session started it and nothing is in it", () => {
  const started = new Set(["t-abc123", "t-def456", "t-ghi789"]);
  const orphans = [
    { id: "t-abc123", entries: 0, hasDraft: false },
    { id: "t-def456", entries: 1, hasDraft: false },
    { id: "t-ghi789", entries: 0, hasDraft: true },
    { id: "t-zzz111", entries: 0, hasDraft: false },
  ];
  assert.deepEqual(undoneNewComments(orphans, started), ["t-abc123"]);
  assert.deepEqual(undoneNewComments(orphans, new Set()), [], "another device's new file is never trashed");
});

test("a redo gets back only the files this session's undo took", () => {
  const discarded = new Map([["t-abc123", {}]]);
  assert.deepEqual(redoneNewComments(["t-abc123", "t-other1"], discarded), ["t-abc123"]);
  assert.deepEqual(redoneNewComments(["t-other1"], discarded), []);
});
