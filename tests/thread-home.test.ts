import assert from "node:assert/strict";
import test from "node:test";

import {
  linksToThread,
  pickThreadFileById,
  repairPlan,
  threadHome,
} from "../src/core/thread-home";
import { findDefinitions, relinkEdits, applyEdits } from "../src/core/footnotes";

test("a thread naming this document is its own", () => {
  assert.equal(threadHome("a.md", "a.md", { exists: true, linksToThread: true }), "own");
});

test("doc: names another document that exists and links to the thread: this one is a copy", () => {
  assert.equal(threadHome("a 1.md", "a.md", { exists: true, linksToThread: true }), "copy");
});

test("doc: names a path that is gone: the document moved", () => {
  assert.equal(threadHome("new/a.md", "old/a.md", { exists: false, linksToThread: false }), "moved");
});

test("doc: names a document that exists but no longer links: stale, not a move", () => {
  assert.equal(threadHome("b.md", "a.md", { exists: true, linksToThread: false }), "elsewhere");
});

const doc = [
  "Some text[^t-20261122-aaaaaa] here.",
  "",
  '[^t-20261122-aaaaaa]: [thread: "text"](vfcomments/a/t-20261122-aaaaaa.md)',
  "",
].join("\n");

test("linksToThread follows the definition's link to the same thread file", () => {
  assert.equal(linksToThread(doc, "t-20261122-aaaaaa", (l) => l === "vfcomments/a/t-20261122-aaaaaa.md"), true);
  // The same id pointing at another file (a document of its own with a reused id).
  assert.equal(linksToThread(doc, "t-20261122-aaaaaa", () => false), false);
  assert.equal(linksToThread(doc, "t-20261122-bbbbbb", () => true), false);
});

test("linksToThread counts a marker when the definition line is gone", () => {
  assert.equal(linksToThread("Text[^t-20261122-aaaaaa].\n", "t-20261122-aaaaaa", () => false), true);
  assert.equal(linksToThread("No marker.\n", "t-20261122-aaaaaa", () => true), false);
});

const LINK = "../vfcomments/a/t-20261101-abc123.md";

test("repair: a moved document alone with its thread takes doc: and keeps a good link", () => {
  assert.deepEqual(
    repairPlan({
      docPath: "new/a.md",
      threadDoc: "old/a.md",
      home: "moved",
      linkers: [{ doc: "new/a.md", strict: true }],
      writtenLink: LINK,
      expectedLink: LINK,
    }),
    { kind: "repair", setDoc: true, relink: null },
  );
});

test("repair: a move across folder depth rewrites both doc: and the link", () => {
  assert.deepEqual(
    repairPlan({
      docPath: "deep/er/a.md",
      threadDoc: "stories/a.md",
      home: "moved",
      linkers: [{ doc: "deep/er/a.md", strict: false }],
      writtenLink: LINK,
      expectedLink: "../../vfcomments/a/t-20261101-abc123.md",
    }),
    { kind: "repair", setDoc: true, relink: "../../vfcomments/a/t-20261101-abc123.md" },
  );
});

test("repair: doc: right but the link stale (or a bare file name) rewrites only the link", () => {
  assert.deepEqual(
    repairPlan({
      docPath: "deep/a.md",
      threadDoc: "deep/a.md",
      home: "own",
      linkers: [{ doc: "deep/a.md", strict: false }],
      writtenLink: "t-20261101-abc123.md",
      expectedLink: LINK,
    }),
    { kind: "repair", setDoc: false, relink: LINK },
  );
});

test("repair: nothing to do when doc: and the link are right", () => {
  assert.deepEqual(
    repairPlan({
      docPath: "a.md",
      threadDoc: "a.md",
      home: "own",
      linkers: [{ doc: "a.md", strict: true }],
      writtenLink: LINK,
      expectedLink: LINK,
    }),
    { kind: "none" },
  );
});

test("repair: a copy never takes the thread", () => {
  assert.deepEqual(
    repairPlan({
      docPath: "a 1.md",
      threadDoc: "a.md",
      home: "copy",
      linkers: [{ doc: "a.md", strict: true }, { doc: "a 1.md", strict: true }],
      writtenLink: LINK,
      expectedLink: LINK,
    }).kind,
    "refuse-copy",
  );
});

test("repair after a duplicate and an outside move: the one strict link wins, the other is refused", () => {
  const linkers = [
    { doc: "stories/renamed.md", strict: true },
    { doc: "other/copy.md", strict: false },
  ];
  const fromReal = repairPlan({
    docPath: "stories/renamed.md",
    threadDoc: "stories/a.md",
    home: "moved",
    linkers,
    writtenLink: LINK,
    expectedLink: LINK,
  });
  assert.deepEqual(fromReal, { kind: "repair", setDoc: true, relink: null });
  const fromCopy = repairPlan({
    docPath: "other/copy.md",
    threadDoc: "stories/a.md",
    home: "moved",
    linkers,
    writtenLink: LINK,
    expectedLink: "../../stories/vfcomments/a/t-20261101-abc123.md",
  });
  assert.deepEqual(fromCopy, { kind: "refuse-shared", others: ["stories/renamed.md"] });
});

test("repair after a duplicate in the same folder and an outside move: both strict, nobody claims", () => {
  const linkers = [
    { doc: "renamed.md", strict: true },
    { doc: "a 1.md", strict: true },
  ];
  for (const docPath of ["renamed.md", "a 1.md"]) {
    const plan = repairPlan({
      docPath,
      threadDoc: "a.md",
      home: "moved",
      linkers,
      writtenLink: LINK,
      expectedLink: LINK,
    });
    assert.equal(plan.kind, "refuse-shared");
    assert.deepEqual(
      plan.kind === "refuse-shared" ? plan.others : null,
      linkers.map((l) => l.doc).filter((d) => d !== docPath),
    );
  }
});

test("repair: once doc: is right, a shared link is still this document's to fix", () => {
  assert.deepEqual(
    repairPlan({
      docPath: "a.md",
      threadDoc: "a.md",
      home: "own",
      linkers: [{ doc: "a.md", strict: false }, { doc: "a 1.md", strict: true }],
      writtenLink: "t-20261101-abc123.md",
      expectedLink: LINK,
    }),
    { kind: "repair", setDoc: false, relink: LINK },
  );
});

test("repair compares links as decoded paths when told how", () => {
  const plan = repairPlan({
    docPath: "a.md",
    threadDoc: "a.md",
    home: "own",
    linkers: [{ doc: "a.md", strict: true }],
    writtenLink: "../my notes/t.md",
    expectedLink: "../my%20notes/t.md",
    sameLink: (x, y) => decodeURIComponent(x) === decodeURIComponent(y),
  });
  assert.deepEqual(plan, { kind: "none" });
});

test("a broken link finds its thread file by id: this document's, else the one moved", () => {
  const own = { file: "f1", doc: "new/a.md", docExists: true };
  const other = { file: "f2", doc: "b.md", docExists: true };
  const moved = { file: "f3", doc: "old/a.md", docExists: false };
  const moved2 = { file: "f4", doc: "older/a.md", docExists: false };
  assert.equal(pickThreadFileById("new/a.md", [other, own, moved]), "f1");
  assert.equal(pickThreadFileById("new/a.md", [other, moved]), "f3");
  assert.equal(pickThreadFileById("new/a.md", [other]), null);
  assert.equal(pickThreadFileById("new/a.md", [moved, moved2]), null);
});

test("relinkEdits points a definition at a new link and keeps its label", () => {
  const doc = `Text[^t-20261101-abc123].\n\n[^t-20261101-abc123]: [thread: "Text"](t-20261101-abc123.md)\n`;
  const out = applyEdits(doc, relinkEdits(doc, "t-20261101-abc123", LINK));
  assert.equal(
    out,
    `Text[^t-20261101-abc123].\n\n[^t-20261101-abc123]: [thread: "Text"](${LINK})\n`,
  );
  assert.equal(findDefinitions(out)[0].link, LINK);
  assert.deepEqual(relinkEdits(out, "t-20261101-abc123", LINK), []);
});
