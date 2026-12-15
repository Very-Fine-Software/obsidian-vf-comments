import { test } from "node:test";
import assert from "node:assert/strict";
import { searchComments } from "../src/core/comment-search";
import type { Thread } from "../src/core/thread-file";

function thread(id: string, doc: string, exact: string, bodies: [string, string, string][], state: "open" | "resolved" = "open"): Thread {
  return {
    id,
    doc,
    anchor: { exact },
    opened: "2026-12-01 09:00",
    by: "alice",
    state,
    entries: bodies.map(([author, date, body]) => ({ author, date, body })),
  } as Thread;
}

const threads = [
  thread("t-aaaaa1", "notes/plan.md", "the dog was lazy", [["alice", "2026-12-02 10:00", "Is it really lazy?"], ["bo", "2026-12-03 11:00", "Tired, more like."]]),
  thread("t-bbbbb2", "notes/other.md", "", [["reviewer-bot", "2026-12-05 08:00", "The budget table is out of date."]], "resolved"),
];

test("every word must appear, in any part of the comment", () => {
  assert.deepEqual(searchComments(threads, "lazy tired").map((h) => h.id), ["t-aaaaa1"]);
  assert.deepEqual(searchComments(threads, "lazy budget"), []);
  assert.deepEqual(searchComments(threads, "REVIEWER-bot").map((h) => h.id), ["t-bbbbb2"]);
});

test("an empty query finds nothing", () => {
  assert.deepEqual(searchComments(threads, "   "), []);
});

test("most recently answered first, with a snippet around the first word", () => {
  const hits = searchComments(threads, "the");
  assert.deepEqual(hits.map((h) => h.id), ["t-bbbbb2", "t-aaaaa1"]);
  assert.match(hits[0].snippet, /budget table/);
  assert.equal(hits[0].resolved, true);
  assert.equal(hits[0].passage, "");
});
