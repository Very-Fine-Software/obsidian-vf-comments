import assert from "node:assert/strict";
import test from "node:test";

import {
  PANE_GROUP_ORDER,
  SEEN_BODY,
  seenEntry,
  chipSentence,
  chipText,
  countGroups,
  hasProblem,
  isSeenEntry,
  isShown,
  reviewState,
  toggleGroup,
  waitsOnReader,
} from "../src/core/review-state";
import {
  type ThreadEntry,
  appendEntry,
  parseThread,
  serializeThread,
} from "../src/core/thread-file";

const entry = (author: string, body = "text", verb?: ThreadEntry["verb"]): ThreadEntry => ({
  author,
  date: "2026-11-18 10:00",
  body,
  ...(verb ? { verb } : {}),
});

test("a comment whose last entry is someone else's is waiting on the reader", () => {
  const entries = [entry("alice"), entry("reviewer-bot/acme/model-x")];
  assert.equal(reviewState({ state: "open", entries }, "alice"), "review");
  assert.equal(reviewState({ state: "open", entries }, "reviewer-bot/acme/model-x"), "open");
});

test("the reader's own last word, or no entry at all, is open", () => {
  assert.equal(reviewState({ state: "open", entries: [entry("bob"), entry("alice")] }, "alice"), "open");
  assert.equal(reviewState({ state: "open", entries: [] }, "alice"), "open");
});

test("with no name set nothing is to review", () => {
  assert.equal(reviewState({ state: "open", entries: [entry("bob")] }, ""), "open");
  assert.equal(reviewState({ state: "open", entries: [entry("bob")] }, "  "), "open");
});

test("resolved wins whoever spoke last", () => {
  const entries = [entry("alice"), entry("bob", "done", "resolved")];
  assert.equal(reviewState({ state: "resolved", entries }, "alice"), "resolved");
});

test("a reopening by someone else is to review", () => {
  const entries = [entry("alice", "done", "resolved"), entry("bob", "not quite", "reopened")];
  assert.equal(reviewState({ state: "open", entries }, "alice"), "review");
});

test("names are compared whole, apart from surrounding spaces", () => {
  assert.equal(reviewState({ state: "open", entries: [entry("alice ")] }, " alice"), "open");
  assert.equal(reviewState({ state: "open", entries: [entry("Alice")] }, "alice"), "review");
});

test("someone else's last entry marked · fyi is FYI: recorded, nothing needed", () => {
  const fyi: ThreadEntry = { ...entry("reviewer-bot/acme/model-x", "Done."), fyi: true };
  assert.equal(reviewState({ state: "open", entries: [entry("alice"), fyi] }, "alice"), "fyi");
  assert.equal(waitsOnReader("fyi"), false);
  assert.equal(waitsOnReader("review"), true);
  assert.equal(waitsOnReader("open"), false);
});

test("· fyi counts only on the last entry, and only when someone else wrote it", () => {
  const fyi: ThreadEntry = { ...entry("bob", "noted"), fyi: true };
  // The next entry without it puts the thread back to normal.
  assert.equal(reviewState({ state: "open", entries: [fyi, entry("bob", "a question")] }, "alice"), "review");
  // The reader's own FYI: they spoke last, so it is open.
  const mine: ThreadEntry = { ...entry("alice", "done"), fyi: true };
  assert.equal(reviewState({ state: "open", entries: [entry("bob"), mine] }, "alice"), "open");
  // It never resolves: a resolved thread is resolved, an open one stays open.
  assert.equal(reviewState({ state: "resolved", entries: [fyi] }, "alice"), "resolved");
  // With no name set nothing can be told apart.
  assert.equal(reviewState({ state: "open", entries: [fyi] }, ""), "open");
  // A reopening marked fyi: reopened, and nothing needed of the reader.
  const reopened: ThreadEntry = { ...entry("bob", "back open for the record", "reopened"), fyi: true };
  assert.equal(reviewState({ state: "open", entries: [reopened] }, "alice"), "fyi");
});

test("a seen entry is an ordinary entry whose whole body is the word", () => {
  assert.equal(isSeenEntry(entry("alice", SEEN_BODY)), true);
  assert.equal(isSeenEntry(entry("alice", " Seen\n")), true);
  assert.equal(isSeenEntry(entry("alice", "seen it, will reply")), false);
  assert.equal(isSeenEntry(entry("alice", SEEN_BODY, "resolved")), false);
});

test("marking seen moves a comment from review to open, in the file and for any reader of it", () => {
  const before = serializeThread({
    id: "t-20261118-the-fox",
    doc: "notes/a.md",
    anchor: { exact: "the fox" },
    opened: "2026-11-18 09:00",
    by: "alice",
    state: "open",
    entries: [entry("alice", "why a fox?"), entry("reviewer-bot/acme/model-x", "pangram")],
  });
  const thread = parseThread(before);
  assert.ok(thread);
  assert.equal(reviewState(thread, "alice"), "review");

  const after = appendEntry(before, seenEntry("alice", "2026-11-18 11:00"));
  assert.ok(after.startsWith(before.trimEnd()), "earlier lines are untouched");
  assert.ok(after.endsWith("## alice · 2026-11-18 11:00 · fyi\nseen\n"), "an FYI entry, no verb, one word");
  const seen = parseThread(after);
  assert.ok(seen);
  assert.equal(seen.state, "open", "seen does not resolve");
  assert.equal(seen.entries.length, 3);
  assert.equal(isSeenEntry(seen.entries[2]), true);
  assert.equal(reviewState(seen, "alice"), "open");
  // Written as FYI: nothing is asked of the other side either.
  assert.equal(reviewState(seen, "reviewer-bot/acme/model-x"), "fyi");
});

test("a seen entry written before 0.21.0, without · fyi, reads as FYI for everyone else", () => {
  const old = parseThread(
    serializeThread({
      id: "t-20261118-the-fox",
      doc: "notes/a.md",
      anchor: { exact: "the fox" },
      opened: "2026-11-18 09:00",
      by: "alice",
      state: "open",
      entries: [entry("bob", "why a fox?"), entry("alice", SEEN_BODY)],
    }),
  );
  assert.ok(old);
  assert.equal(isSeenEntry(old.entries[1]), true);
  assert.equal(old.entries[1].fyi, undefined);
  assert.equal(reviewState(old, "alice"), "open");
  assert.equal(reviewState(old, "bob"), "fyi");
  // And the new form is a seen entry too, by its body.
  assert.equal(isSeenEntry(seenEntry("alice", "2026-11-18 11:00")), true);
});

test("a problem is a lost or ambiguous anchor, or a missing marker or link line", () => {
  const fine = { anchorFound: true, ambiguous: false, definitionMissing: false, markerMissing: false };
  assert.equal(hasProblem(fine), false);
  assert.equal(hasProblem({ ...fine, anchorFound: null }), false, "unread document is not a verdict");
  assert.equal(hasProblem({ ...fine, anchorFound: false }), true);
  assert.equal(hasProblem({ ...fine, ambiguous: true }), true);
  assert.equal(hasProblem({ ...fine, definitionMissing: true }), true);
  assert.equal(hasProblem({ ...fine, markerMissing: true }), true);
});

test("the four states add up to every comment; a problem is not a group", () => {
  const counts = countGroups([
    { state: "review" },
    { state: "open" },
    { state: "open" },
    { state: "fyi" },
    { state: "resolved" },
  ]);
  assert.deepEqual(counts, { review: 1, open: 2, fyi: 1, resolved: 1 });
  assert.deepEqual(PANE_GROUP_ORDER, ["review", "open", "fyi", "resolved"]);
});

test("every chip is a plain show/hide switch", () => {
  assert.equal(isShown("open", []), true);
  assert.equal(isShown("open", ["open"]), false);
  assert.equal(isShown("open", ["open"], true), true, "one being written in shows anyway");
  assert.equal(isShown("fyi", ["fyi"]), false);
  assert.equal(isShown("fyi", ["review", "open", "resolved"]), true);
  assert.equal(isShown("resolved", ["resolved"]), false);
});

test("toggling a group adds or removes it and keeps the groups in their order", () => {
  assert.deepEqual(toggleGroup([], "resolved"), ["resolved"]);
  assert.deepEqual(toggleGroup(["resolved"], "review"), ["review", "resolved"]);
  assert.deepEqual(toggleGroup(["review", "resolved"], "review"), ["resolved"]);
  assert.deepEqual(toggleGroup(["resolved", "open"], "fyi"), ["open", "fyi", "resolved"]);
});

test("a chip shows its group's shape beside the number, so colour is not the only cue", () => {
  assert.equal(chipText("review", 133), "◆ 133");
  assert.equal(chipText("open", 1), "● 1");
  assert.equal(chipText("fyi", 2), "■ 2");
  assert.equal(chipText("resolved", 67), "✓ 67");
  const words = PANE_GROUP_ORDER.map((g) => chipText(g, 1));
  assert.equal(new Set(words).size, words.length, "every group's chip reads differently");
});

test("a chip's hover label opens with one short line: count, meaning, whether hidden", () => {
  // The group's own name, as the settings and the card pills call it.
  assert.equal(chipSentence("open", 1, false, true), "1 open");
  assert.equal(chipSentence("review", 3, false, true), "3 review");
  assert.equal(chipSentence("resolved", 2, true, true), "2 resolved · hidden");
  assert.equal(chipSentence("fyi", 2, false, true), "2 FYI");
  assert.equal(
    chipSentence("open", 2, false, false),
    "2 open (set your name to see which wait on you)",
  );
});

test("with no signing name the open chip does not claim the reader wrote last", () => {
  const said = chipSentence("open", 4, false, false);
  assert.doesNotMatch(said, /you commented last/);
  assert.match(said, /^4 open \(set your name/);
});
