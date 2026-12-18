import { test } from "node:test";
import assert from "node:assert/strict";
import {
  documentPointsAt,
  type ThreadLinkCandidate,
  threadLink,
  threadLinkId,
  threadLinkTarget,
} from "../src/core/thread-link";

test("a link's id is taken only when it is a thread id", () => {
  assert.equal(threadLinkId({ thread: "t-k3x9p2" }), "t-k3x9p2");
  assert.equal(threadLinkId({ thread: " t-20261124-dog-was-lazy-k3x9p2 " }), "t-20261124-dog-was-lazy-k3x9p2");
  assert.equal(threadLinkId({}), null);
  assert.equal(threadLinkId({ thread: "" }), null);
  assert.equal(threadLinkId({ thread: "t-review" }), null);
  assert.equal(threadLinkId({ thread: "../../secret" }), null);
  assert.equal(threadLinkId({ thread: "design/t-k3x9p2" }), null);
  assert.equal(threadLinkId({ thread: "t-k3x9p2.md" }), null);
  assert.equal(threadLinkId({ thread: "T-K3X9P2" }), null);
});

test("the link names the vault and the id, encoded", () => {
  assert.equal(threadLink("My Vault", "t-k3x9p2"), "obsidian://vf-comments?vault=My%20Vault&thread=t-k3x9p2");
  assert.deepEqual(threadLinkId(Object.fromEntries(new URL(threadLink("v", "t-k3x9p2")).searchParams)), "t-k3x9p2");
});

function c(threadPath: string, doc: string, docExists = true, docPointsAt = true): ThreadLinkCandidate {
  return { threadPath, doc, docExists, docPointsAt };
}

test("no comment file by that name: nowhere to go", () => {
  assert.deepEqual(threadLinkTarget([]), { kind: "none" });
});

test("one comment file whose document points at it", () => {
  const one = c("vfcomments/a.md/t-k3x9p2.md", "a.md");
  assert.deepEqual(threadLinkTarget([one]), { kind: "one", candidate: one, orphaned: false });
});

test("an orphaned comment still opens its document, marked orphaned", () => {
  const one = c("vfcomments/a.md/t-k3x9p2.md", "a.md", true, false);
  assert.deepEqual(threadLinkTarget([one]), { kind: "one", candidate: one, orphaned: true });
});

test("a comment whose document is gone opens the comment file", () => {
  const one = c("vfcomments/gone.md/t-k3x9p2.md", "gone.md", false, false);
  assert.deepEqual(threadLinkTarget([one]), { kind: "file", candidate: one });
});

test("the same id on two documents: the one that points at it wins", () => {
  const live = c("vfcomments/a.md/t-k3x9p2.md", "a.md");
  const stale = c("vfcomments/b.md/t-k3x9p2.md", "b.md", true, false);
  assert.deepEqual(threadLinkTarget([stale, live]), { kind: "one", candidate: live, orphaned: false });
});

test("the same id on two documents that both point at it: the reader picks", () => {
  const a = c("vfcomments/a.md/t-k3x9p2.md", "a.md");
  const b = c("vfcomments/b.md/t-k3x9p2.md", "b.md");
  assert.deepEqual(threadLinkTarget([a, b]), { kind: "several", candidates: [a, b] });
});

test("two orphans of existing documents: the reader picks", () => {
  const a = c("x/t-k3x9p2.md", "a.md", true, false);
  const b = c("y/t-k3x9p2.md", "b.md", true, false);
  const gone = c("z/t-k3x9p2.md", "gone.md", false, false);
  assert.deepEqual(threadLinkTarget([a, gone, b]), { kind: "several", candidates: [a, b] });
});

test("an existing document beats one that is gone", () => {
  const a = c("x/t-k3x9p2.md", "a.md", true, false);
  const gone = c("z/t-k3x9p2.md", "gone.md", false, false);
  assert.deepEqual(threadLinkTarget([gone, a]), { kind: "one", candidate: a, orphaned: true });
});

test("a comment with no passage is pointed at while its document exists", () => {
  const none = () => new Set<string>();
  // A drawing is a Markdown file with no markers; a whole-document comment has none either.
  assert.equal(documentPointsAt("md", "", none, "t-k3x9p2"), true);
  assert.equal(documentPointsAt("pdf", "", none, "t-k3x9p2"), true);
  // A comment on a passage needs its marker or footnote.
  assert.equal(documentPointsAt("md", "the dog", none, "t-k3x9p2"), false);
  assert.equal(documentPointsAt("md", "the dog", () => new Set(["t-k3x9p2"]), "t-k3x9p2"), true);
});
