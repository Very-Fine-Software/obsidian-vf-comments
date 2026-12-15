import assert from "node:assert/strict";
import test from "node:test";

import { applyEdits, definitionsWithoutReference, findDefinitions } from "../src/core/footnotes";
import type { Thread } from "../src/core/thread-file";
import {
  definitionOnlyEdits,
  headingQuoteDraft,
  headingRefusalOffer,
  headingTextAt,
  isWholeDocumentThread,
  partitionWholeDocument,
  statusBarText,
  stripText,
  summarizeComments,
  walkPosition,
  wholeDocumentDefinition,
} from "../src/core/whole-document";
import { jumpOrder } from "../src/core/jump";

const entry = (author: string, fyi = false) => ({ author, date: "2026-11-24 10:00", body: "x", ...(fyi ? { fyi: true } : {}) });
const thread = (exact: string, entries: Thread["entries"], state: Thread["state"] = "open") =>
  ({ anchor: { exact }, state, entries }) as Pick<Thread, "anchor" | "state" | "entries">;

test("a thread that quotes nothing is a whole-document comment", () => {
  assert.equal(isWholeDocumentThread(thread("", [])), true);
  assert.equal(isWholeDocumentThread(thread("three engineers", [])), false);
});

test("the definition line names the whole document and links to the file", () => {
  assert.equal(
    wholeDocumentDefinition("t-20261124-abc123", "../vfcomments/plan/t-20261124-abc123.md"),
    '[^t-20261124-abc123]: [thread: "on the whole document"](../vfcomments/plan/t-20261124-abc123.md)',
  );
});

test("adding the definition line puts no marker in the text and is not a missing marker", () => {
  const doc = "# Plan\n\nWe hire three[^t-20261101-one]: two backend.\n\n[^t-20261101-one]: [thread: \"three\"](a.md)\n";
  const def = wholeDocumentDefinition("t-20261102-two", "b.md");
  const out = applyEdits(doc, definitionOnlyEdits(doc, "t-20261102-two", def));
  assert.equal(out, doc.replace("(a.md)\n", "(a.md)\n" + def + "\n"));
  assert.deepEqual(findDefinitions(out).map((d) => d.id), ["t-20261101-one", "t-20261102-two"]);
  // Unreferenced, by design: the pane must not read this as a problem.
  assert.deepEqual(definitionsWithoutReference(out), ["t-20261102-two"]);
  assert.deepEqual(definitionOnlyEdits(out, "t-20261102-two", def), [], "added once");
});

test("a document with no definitions gets the line at the end after a blank line", () => {
  const doc = "# Plan\n\nText.\n";
  const def = wholeDocumentDefinition("t-20261102-two", "b.md");
  assert.equal(applyEdits(doc, definitionOnlyEdits(doc, "t-20261102-two", def)), `# Plan\n\nText.\n\n${def}\n`);
});

test("whole-document cards come first, each group in the order given", () => {
  const cards = [{ id: "a", w: false }, { id: "b", w: true }, { id: "c", w: false }, { id: "d", w: true }];
  const { whole, rest } = partitionWholeDocument(cards, (c) => c.w);
  assert.deepEqual(whole.map((c) => c.id), ["b", "d"]);
  assert.deepEqual(rest.map((c) => c.id), ["a", "c"]);
});

test("in the jump walk a whole-document comment comes before every passage", () => {
  const items = [
    { id: "late", review: true, position: walkPosition(false, 500) },
    { id: "whole", review: true, position: walkPosition(true, null) },
    { id: "early", review: true, position: walkPosition(false, 10) },
    { id: "lost", review: true, position: walkPosition(false, null) },
  ];
  assert.deepEqual(jumpOrder(items).map((i) => i.id), ["whole", "early", "late", "lost"]);
});

test("counts: every comment, the ones waiting on the reader, and the whole-document ones", () => {
  const s = summarizeComments(
    [
      { thread: thread("", [entry("bot")]), wholeDocument: true }, // waiting
      { thread: thread("", [entry("alice")]), wholeDocument: true }, // reader's own
      { thread: thread("p", [entry("bot")]), wholeDocument: false }, // waiting
      { thread: thread("q", [entry("bot", true)]), wholeDocument: false }, // fyi
      { thread: thread("r", [entry("bot")], "resolved"), wholeDocument: false },
    ],
    "alice",
  );
  assert.deepEqual(s, { total: 5, waiting: 2, wholeDocument: 2, wholeDocumentWaiting: 1 });
  assert.equal(stripText(s), "2 comments on this document · 1 waiting on you");
  assert.equal(statusBarText(s), "5 comments · 2 waiting on you");
});

test("with no reader name nothing counts as waiting", () => {
  const s = summarizeComments([{ thread: thread("", [entry("bot")]), wholeDocument: true }], "");
  assert.equal(stripText(s), "1 comment on this document");
  assert.equal(statusBarText(s), "1 comment");
});

test("no whole-document comments: no strip; no comments at all: no status bar count", () => {
  const passageOnly = summarizeComments([{ thread: thread("p", []), wholeDocument: false }], "alice");
  assert.equal(stripText(passageOnly), null);
  assert.equal(statusBarText(passageOnly), "1 comment");
  assert.equal(statusBarText(summarizeComments([], "alice")), null);
});

test("a selection in a heading offers a whole-document comment quoting the heading", () => {
  const doc = "# Title\n\nBody text.\n\n## Where it lives ##\nMore.";
  assert.equal(headingTextAt(doc, doc.indexOf("lives")), "Where it lives");
  assert.equal(headingTextAt(doc, 3), "Title");
  assert.equal(headingTextAt(doc, doc.indexOf("Body")), null);
  assert.equal(headingTextAt("### D3. Pick one · open", 5), "D3. Pick one · open");
  assert.equal(headingQuoteDraft("Where it lives"), "> Where it lives\n\n");
  const offer = headingRefusalOffer("Where it lives");
  assert.equal(offer.confirm, "Comment on the whole document");
  assert.match(offer.body.join(" "), /“Where it lives”/);
});
