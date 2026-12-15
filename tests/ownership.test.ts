import assert from "node:assert/strict";
import test from "node:test";

import { findDefinitions } from "../src/core/footnotes";
import { isInCommentsFolder, notCommentFileText, ownsThreadFile, threadFileOwnership } from "../src/core/ownership";
import { parseThread, setDoc } from "../src/core/thread-file";
import { repairPlan } from "../src/core/thread-home";

const ID = "t-20261206-abc123";
const DOC = "notes/plan.md";
const PATH = `vfcomments/notes/plan.md/${ID}.md`;
const threadText = (id = ID, doc = DOC) =>
  `---\nthread: ${id}\ndoc: ${doc}\nanchor:\n  exact: "word"\nopened: 2026-12-06 10:00\nby: Robin\nstate: open\n---\n\n# "word"\n\n## Robin · 2026-12-06 10:00\nA comment.\n`;
const expect = { id: ID, doc: DOC, threadsFolder: "vfcomments" };
const verdict = (path: string, text: string | null, e = expect) =>
  threadFileOwnership({ path, thread: text === null ? null : parseThread(text) }, e);

test("a thread file named for its id, inside a comments folder, naming this document, is owned", () => {
  assert.deepEqual(verdict(PATH, threadText()), { kind: "owned" });
  assert.equal(ownsThreadFile({ path: PATH, thread: parseThread(threadText()) }, expect), true);
});

test("each condition of the ownership rule fails alone", () => {
  const not = (reason: string) => ({ kind: "not-a-comment-file", reason });
  // Not Markdown.
  assert.deepEqual(verdict(`vfcomments/notes/plan.md/${ID}.txt`, threadText()), not("not-markdown"));
  // The name is not a thread id.
  assert.deepEqual(verdict("vfcomments/notes/plan.md/journal.md", threadText()), not("name-not-thread-id"));
  // The name is a thread id, but another one.
  assert.deepEqual(verdict("vfcomments/notes/plan.md/t-20261206-zzz999.md", threadText()), not("name-differs"));
  // Not a thread file at all.
  assert.deepEqual(verdict(PATH, "# Just a note\n\nText.\n"), not("not-a-thread"));
  assert.deepEqual(verdict(PATH, null), not("not-a-thread"));
  // thread: names another id than the file name and the link.
  assert.deepEqual(verdict(PATH, threadText("t-20261206-zzz999")), not("thread-id-differs"));
  // Outside every comments folder.
  assert.deepEqual(verdict(`notes/${ID}.md`, threadText()), not("outside-comments-folder"));
  // doc: names another document: still a comment file, but not this document's.
  assert.deepEqual(verdict(PATH, threadText(ID, "other.md")), { kind: "stale-doc", doc: "other.md" });
  assert.equal(ownsThreadFile({ path: PATH, thread: parseThread(threadText(ID, "other.md")) }, expect), false);
});

test("a comments folder is any folder on the path named as the setting says, wherever it sits", () => {
  assert.equal(isInCommentsFolder("vfcomments/a.md/t-x.md", "vfcomments"), true);
  assert.equal(isInCommentsFolder("design/vfcomments/stories/a.md/t-x.md", "vfcomments"), true);
  assert.equal(isInCommentsFolder("notes/t-x.md", "vfcomments"), false);
  // The file's own name does not count, nor does a folder whose name only contains the setting.
  assert.equal(isInCommentsFolder("vfcomments", "vfcomments"), false);
  assert.equal(isInCommentsFolder("myvfcomments/t-x.md", "vfcomments"), false);
  assert.equal(isInCommentsFolder("comments/a.md/t-x.md", "comments/"), true);
});

test("each reason reads as words", () => {
  assert.match(notCommentFileText("outside-comments-folder", "vfcomments"), /“vfcomments” folder/);
  assert.match(notCommentFileText("not-a-thread", "vfcomments"), /not a comment file/);
});

// Ported from the security review's reproductions (F1).

test("an ordinary note with a thread: property is not a comment file", () => {
  const note = "---\nthread: https://example.com/some-email-thread\ntags: [journal]\n---\n# My private journal\n\nYears of writing.\n";
  const v = threadFileOwnership(
    { path: "Private/journal.md", thread: parseThread(note) },
    { id: ID, doc: "evil.md", threadsFolder: "vfcomments" },
  );
  assert.equal(v.kind, "not-a-comment-file");
});

test("a dated definition id whose link names any note does not make that note a comment file", () => {
  const doc = `Text[^${ID}]\n\n[^${ID}]: [c](Private/journal.md)\n`;
  const [def] = findDefinitions(doc);
  assert.equal(def.link, "Private/journal.md");
  const note = "---\nthread: my reading thread\n---\n# Journal\n\nYears of private writing.\n";
  const v = threadFileOwnership(
    { path: def.link as string, thread: parseThread(note) },
    { id: def.id, doc: "evil.md", threadsFolder: "vfcomments" },
  );
  assert.equal(v.kind, "not-a-comment-file");
  // A correctly named thread file elsewhere in the vault, outside a comments folder, is not one either.
  const planted = threadFileOwnership(
    { path: `Repo/${ID}.md`, thread: parseThread(threadText(ID, "evil.md")) },
    { id: ID, doc: "evil.md", threadsFolder: "vfcomments" },
  );
  assert.deepEqual(planted, { kind: "not-a-comment-file", reason: "outside-comments-folder" });
});

test("Repair from another document never silently re-homes a thread whose document still exists", () => {
  const plan = repairPlan({
    docPath: "evil3.md",
    threadDoc: "Y.md",
    home: "elsewhere",
    linkers: [{ doc: "evil3.md", strict: true }],
    writtenLink: "vfcomments/Y.md/t-20261201-zzz111.md",
    expectedLink: "vfcomments/Y.md/t-20261201-zzz111.md",
  });
  assert.notEqual(plan.kind, "repair");
  assert.deepEqual(plan, { kind: "confirm-rehome", from: "Y.md", relink: null });
  // A thread whose document is gone (moved outside Obsidian) is still repaired without asking.
  assert.deepEqual(
    repairPlan({
      docPath: "new/a.md",
      threadDoc: "old/a.md",
      home: "moved",
      linkers: [{ doc: "new/a.md", strict: true }],
      writtenLink: null,
      expectedLink: "x",
    }),
    { kind: "repair", setDoc: true, relink: null },
  );
  // setDoc itself still leaves a note with no doc: line alone.
  const note = "---\nthread: x\n---\n# J\n";
  assert.equal(setDoc(note, "evil3.md"), note);
});

test("a comments folder given as a path is recognised by its last name", () => {
  assert.equal(isInCommentsFolder("design/vfcomments/notes/plan.md/t-k3x9p2.md", "design/vfcomments"), true);
  assert.equal(isInCommentsFolder("notes/plan.md/t-k3x9p2.md", "design/vfcomments"), false);
});
