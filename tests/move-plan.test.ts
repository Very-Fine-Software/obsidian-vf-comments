import assert from "node:assert/strict";
import test from "node:test";

import {
  type PlanDocument,
  type PlanThread,
  classifyEntryLink,
  findEntryLinks,
  isEmptyOnDisk,
  mayTrashEmptiedFolder,
  moveConfirmBody,
  planCommentMoves,
  rewriteEntryLinks,
} from "../src/core/move-plan";
import { DEFAULT_PATH_SETTINGS, type PathSettings } from "../src/core/paths";

const ROOT = DEFAULT_PATH_SETTINGS;
const DESIGN: PathSettings = { ...DEFAULT_PATH_SETTINGS, threadsHome: "named-folder", rootFolder: "design" };
const BESIDE: PathSettings = { ...DEFAULT_PATH_SETTINGS, threadsHome: "beside-document" };

function thread(path: string, doc: string, links: PlanThread["links"] = []): PlanThread {
  const id = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/, "");
  return { path, id, doc, links };
}

function vault(paths: string[]): (p: string) => boolean {
  const all = new Set<string>();
  for (const p of paths) for (let f = p; f !== ""; f = f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "") all.add(f);
  return (p) => all.has(p);
}

function plan(threads: PlanThread[], documents: PlanDocument[], settings = ROOT, extra: string[] = [], options = {}) {
  const exists = vault([...threads.map((t) => t.path), ...documents.map((d) => d.path), ...threads.flatMap((t) => t.links.map((l) => l.target)), ...extra]);
  return planCommentMoves({ threads, documents, exists, settings, ...options });
}

test("the old layout's bare-name and dot-joined folders move to the mirrored paths", () => {
  const threads = [
    thread("vfcomments/README/t-aaaaa1.md", "notes/README.md"),
    thread("vfcomments/old.README/t-bbbbb2.md", "notes/old/README.md"),
  ];
  const documents = [
    { path: "notes/README.md", definitions: [{ id: "t-aaaaa1", link: "../vfcomments/README/t-aaaaa1.md" }] },
    { path: "notes/old/README.md", definitions: [{ id: "t-bbbbb2", link: "../../vfcomments/old.README/t-bbbbb2.md" }] },
  ];
  const p = plan(threads, documents);
  assert.deepEqual(
    p.documents.map((d) => d.moves),
    [
      [{ from: "vfcomments/README/t-aaaaa1.md", to: "vfcomments/notes/README.md/t-aaaaa1.md" }],
      [{ from: "vfcomments/old.README/t-bbbbb2.md", to: "vfcomments/notes/old/README.md/t-bbbbb2.md" }],
    ],
  );
  assert.deepEqual(p.relinks.get("notes/README.md"), [
    { id: "t-aaaaa1", link: "../vfcomments/notes/README.md/t-aaaaa1.md", thread: "vfcomments/README/t-aaaaa1.md" },
  ]);
  assert.deepEqual(p.relinks.get("notes/old/README.md"), [
    { id: "t-bbbbb2", link: "../../vfcomments/notes/old/README.md/t-bbbbb2.md", thread: "vfcomments/old.README/t-bbbbb2.md" },
  ]);
  assert.deepEqual(p.skipped, []);
  // Deepest first; the plugin trashes only those left empty inside a comments folder.
  assert.deepEqual(p.emptied, ["vfcomments/old.README", "vfcomments/README", "vfcomments"]);
});

test("threads beside the document, and a named-folder home, mirror the right part of the path", () => {
  const threads = [
    thread("notes/vfcomments/plan/t-ccccc3.md", "notes/plan.md"),
    thread("design/vfcomments/x/t-ddddd4.md", "design/stories/drafts/x.md"),
  ];
  const docs = ["notes/plan.md", "design/stories/drafts/x.md"];
  const p = plan(threads, [], DESIGN, docs);
  assert.deepEqual(
    p.documents.map((d) => d.moves[0].to),
    // notes/plan.md has no design folder above it: the vault root's comments folder, not beside it.
    ["design/vfcomments/stories/drafts/x.md/t-ddddd4.md", "vfcomments/notes/plan.md/t-ccccc3.md"],
  );
  const beside = plan(threads, [], BESIDE, docs);
  assert.deepEqual(
    beside.documents.map((d) => d.moves[0].to),
    ["design/stories/drafts/vfcomments/x.md/t-ddddd4.md", "notes/vfcomments/plan.md/t-ccccc3.md"],
  );
});

test("a document's threads split across folders are merged into one", () => {
  const threads = [
    thread("vfcomments/plan/t-eeeee5.md", "plan.md"),
    thread("other/vfcomments/plan/t-fffff6.md", "plan.md"),
    thread("vfcomments/plan.md/t-ggggg7.md", "plan.md"),
  ];
  const p = plan(threads, [{ path: "plan.md", definitions: [] }]);
  assert.equal(p.documents.length, 1);
  assert.deepEqual(
    p.documents[0].moves.map((m) => m.to).sort(),
    ["vfcomments/plan.md/t-eeeee5.md", "vfcomments/plan.md/t-fffff6.md"],
  );
});

test("files already in place are counted and not moved", () => {
  const p = plan([thread("vfcomments/plan.md/t-hhhhh8.md", "plan.md")], [{ path: "plan.md", definitions: [] }]);
  assert.equal(p.documents.length, 0);
  assert.equal(p.inPlace, 1);
});

test("an existing file at the target stops that document, and only that one", () => {
  const threads = [
    thread("vfcomments/a/t-iiiii9.md", "a.md"),
    thread("vfcomments/b/t-jjjjj0.md", "b.md"),
  ];
  const documents = [
    { path: "a.md", definitions: [{ id: "t-iiiii9", link: "vfcomments/a/t-iiiii9.md" }] },
    { path: "b.md", definitions: [] },
  ];
  const p = plan(threads, documents, ROOT, ["vfcomments/a.md/t-iiiii9.md"]);
  assert.deepEqual(p.documents.map((d) => d.doc), ["b.md"]);
  assert.equal(p.skipped.length, 1);
  assert.equal(p.skipped[0].doc, "a.md");
  assert.match(p.skipped[0].reason, /vfcomments\/a\.md\/t-iiiii9\.md already exists/);
  assert.equal(p.relinks.has("a.md"), false);
});

test("two threads with one id landing in one folder are a conflict", () => {
  const p = plan(
    [thread("vfcomments/a/t-kkkkk1.md", "a.md"), thread("old/vfcomments/a/t-kkkkk1.md", "a.md")],
    [{ path: "a.md", definitions: [] }],
  );
  assert.equal(p.documents.length, 0);
  assert.equal(p.skipped[0].doc, "a.md");
});

test("a folder shared by two documents is split by doc:, and a copy's links follow", () => {
  const threads = [
    thread("vfcomments/README/t-lllll2.md", "a/README.md"),
    thread("vfcomments/README/t-mmmmm3.md", "b/README.md"),
  ];
  const documents = [
    { path: "a/README.md", definitions: [{ id: "t-lllll2", link: "../vfcomments/README/t-lllll2.md" }] },
    { path: "b/README.md", definitions: [{ id: "t-mmmmm3", link: "../vfcomments/README/t-mmmmm3.md" }] },
    // A copy of a/README.md that carried its marker along.
    { path: "c/copy.md", definitions: [{ id: "t-lllll2", link: "../vfcomments/README/t-lllll2.md" }] },
  ];
  const p = plan(threads, documents);
  assert.deepEqual(
    p.documents.map((d) => d.moves[0].to),
    ["vfcomments/a/README.md/t-lllll2.md", "vfcomments/b/README.md/t-mmmmm3.md"],
  );
  assert.equal(p.relinks.get("c/copy.md")?.[0].link, "../vfcomments/a/README.md/t-lllll2.md");
  // Repair's narrower run leaves a shared folder where it is.
  const repair = plan(threads, documents, ROOT, [], { ownFoldersOnly: true, only: new Set(["a/README.md"]) });
  assert.equal(repair.documents.length, 0);
});

test("the owner's definition is relinked by id when its link was a bare file name", () => {
  const p = plan(
    [thread("vfcomments/plan/t-nnnnn4.md", "plan.md")],
    [{ path: "plan.md", definitions: [{ id: "t-nnnnn4", link: "t-nnnnn4.md" }] }],
  );
  assert.equal(p.relinks.get("plan.md")?.[0].link, "vfcomments/plan.md/t-nnnnn4.md");
});

test("a thread whose doc: names a missing document is skipped and named", () => {
  const p = planCommentMoves({
    threads: [thread("vfcomments/gone/t-ooooo5.md", "gone.md")],
    documents: [],
    exists: vault(["vfcomments/gone/t-ooooo5.md"]),
    settings: ROOT,
  });
  assert.equal(p.documents.length, 0);
  assert.equal(p.skipped[0].doc, "gone.md");
  assert.match(p.skipped[0].reason, /does not exist/);
});

test("pasted images move with their thread; links are rewritten only when they would break", () => {
  const relative = thread("vfcomments/plan/t-ppppp6.md", "notes/plan.md", [
    { written: "_attachments/comment-1.png", target: "vfcomments/plan/_attachments/comment-1.png", form: "relative" },
    { written: "vfcomments/plan/_attachments/comment-2.png", target: "vfcomments/plan/_attachments/comment-2.png", form: "absolute" },
    { written: "comment-3.png", target: "vfcomments/plan/_attachments/comment-3.png", form: "name" },
    { written: "../../notes/other.md", target: "notes/other.md", form: "relative" },
  ]);
  const p = plan([relative], [{ path: "notes/plan.md", definitions: [] }], ROOT, ["notes/other.md"]);
  const d = p.documents[0];
  assert.deepEqual(
    d.moves.map((m) => m.to).sort(),
    [
      "vfcomments/notes/plan.md/_attachments/comment-1.png",
      "vfcomments/notes/plan.md/_attachments/comment-2.png",
      "vfcomments/notes/plan.md/_attachments/comment-3.png",
      "vfcomments/notes/plan.md/t-ppppp6.md",
    ],
  );
  // The relative image link moved with its image and still reaches it; the
  // vault-path one and the relative link to a note one folder deeper do not.
  assert.deepEqual(d.entryLinks, [
    { thread: "vfcomments/notes/plan.md/t-ppppp6.md", from: "vfcomments/plan/_attachments/comment-2.png", to: "vfcomments/notes/plan.md/_attachments/comment-2.png" },
    { thread: "vfcomments/notes/plan.md/t-ppppp6.md", from: "../../notes/other.md", to: "../../../notes/other.md" },
  ]);
});

test("an image two documents' comments use stays put, and relative links to it are rewritten", () => {
  const img = "vfcomments/README/_attachments/shared.png";
  const threads = [
    thread("vfcomments/README/t-qqqqq7.md", "a/README.md", [{ written: "_attachments/shared.png", target: img, form: "relative" }]),
    thread("vfcomments/README/t-rrrrr8.md", "b/README.md", [{ written: "_attachments/shared.png", target: img, form: "relative" }]),
  ];
  const p = plan(threads, [], ROOT, ["a/README.md", "b/README.md"]);
  assert.deepEqual(p.sharedAttachments, [img]);
  assert.ok(p.documents.every((d) => d.moves.length === 1));
  assert.equal(p.documents[0].entryLinks[0].to, "../../README/_attachments/shared.png");
});

test("after a rename the document's folder follows; beside-document folders that moved with it stay", () => {
  // Renamed notes/plan.md to archive/plan-2026.md; doc: already rewritten.
  const renamed = plan(
    [thread("vfcomments/notes/plan.md/t-sssss9.md", "archive/plan-2026.md")],
    [{ path: "archive/plan-2026.md", definitions: [{ id: "t-sssss9", link: "../vfcomments/notes/plan.md/t-sssss9.md" }] }],
    ROOT,
    [],
    { only: new Set(["archive/plan-2026.md"]) },
  );
  assert.equal(renamed.documents[0].moves[0].to, "vfcomments/archive/plan-2026.md/t-sssss9.md");
  assert.deepEqual(renamed.emptied, ["vfcomments/notes/plan.md", "vfcomments/notes", "vfcomments"]);
  // A folder renamed in Obsidian carried notes/vfcomments/ along with it.
  const carried = plan(
    [thread("notes-2/vfcomments/plan.md/t-ttttt0.md", "notes-2/plan.md")],
    [],
    BESIDE,
    ["notes-2/plan.md"],
    { only: new Set(["notes-2/plan.md"]) },
  );
  assert.equal(carried.documents.length, 0);
  assert.equal(carried.inPlace, 1);
});

test("entry links are found in the entries only, and rewritten exactly", () => {
  const text = [
    "---",
    "thread: t-k3x9p2",
    "---",
    '# "see [[notes/a.png]]"',
    "",
    "## alice · 2026-12-06 10:00",
    "Look: ![[vfcomments/x/_attachments/comment-1.png]] and ![shot](<_attachments/comment 2.png>)",
    "and [site](https://example.com) and [[other note|alias]].",
    "",
  ].join("\n");
  const found = findEntryLinks(text).map((l) => l.written);
  assert.deepEqual(found, ["vfcomments/x/_attachments/comment-1.png", "_attachments/comment 2.png", "other note"]);
  const out = rewriteEntryLinks(text, [{ from: "vfcomments/x/_attachments/comment-1.png", to: "vfcomments/x.md/_attachments/comment-1.png" }]);
  assert.ok(out.includes("![[vfcomments/x.md/_attachments/comment-1.png]]"));
  assert.ok(out.includes('# "see [[notes/a.png]]"'));
  assert.equal(out.length, text.length + 3);
});

test("classifyEntryLink tells relative, vault-path and by-name links apart", () => {
  const exists = vault(["vfcomments/x/_attachments/a.png"]);
  const byName = (n: string) => (n === "a.png" ? "vfcomments/x/_attachments/a.png" : null);
  const t = "vfcomments/x/t-k3x9p2.md";
  assert.equal(classifyEntryLink(t, "_attachments/a.png", false, exists, byName)?.form, "relative");
  assert.equal(classifyEntryLink(t, "vfcomments/x/_attachments/a.png", true, exists, byName)?.form, "absolute");
  assert.equal(classifyEntryLink(t, "a.png", true, exists, byName)?.form, "name");
  assert.equal(classifyEntryLink(t, "nowhere/b.png", false, exists, byName), null);
});

test("the vault-wide confirmation gives the counts, an example and what is left alone", () => {
  const p = plan(
    [thread("vfcomments/README/t-uuuuu1.md", "notes/README.md"), thread("vfcomments/plan.md/t-vvvvv2.md", "plan.md")],
    [{ path: "notes/README.md", definitions: [{ id: "t-uuuuu1", link: "../vfcomments/README/t-uuuuu1.md" }] }, { path: "plan.md", definitions: [] }],
  );
  const body = moveConfirmBody(p, ROOT);
  assert.match(body[0], /^1 comment file of 1 document move/);
  assert.match(body[1], /notes\/README\.md's comment files go to vfcomments\/notes\/README\.md\//);
  assert.ok(body.some((l) => /comment links in 1 document/.test(l)));
  assert.ok(body.some((l) => /1 document's comment files are already in place/.test(l)));
});

test("only the comments folder and folders inside it may be trashed when a move empties them", () => {
  assert.equal(mayTrashEmptiedFolder("vfcomments", "vfcomments"), true);
  assert.equal(mayTrashEmptiedFolder("vfcomments/notes/plan.md", "vfcomments"), true);
  assert.equal(mayTrashEmptiedFolder("notes/vfcomments", "vfcomments"), true);
  assert.equal(mayTrashEmptiedFolder("notes/vfcomments/README.md/_attachments", "vfcomments"), true);
  assert.equal(mayTrashEmptiedFolder("elsewhere", "vfcomments"), false);
  assert.equal(mayTrashEmptiedFolder("notes", "vfcomments"), false);
  assert.equal(mayTrashEmptiedFolder("notes/myvfcomments", "vfcomments"), false);
  assert.equal(mayTrashEmptiedFolder("meta/comments/a.md", "meta/comments"), true);
  assert.equal(mayTrashEmptiedFolder("meta", "meta/comments"), false);
});

test("a folder is empty only when its listing on disk holds nothing, hidden files included", () => {
  assert.equal(isEmptyOnDisk({ files: [], folders: [] }), true);
  // Obsidian's index leaves these out; the disk does not.
  assert.equal(isEmptyOnDisk({ files: ["Repo/.env.local"], folders: [] }), false);
  assert.equal(isEmptyOnDisk({ files: [], folders: ["Repo/.git"] }), false);
  assert.equal(isEmptyOnDisk({ files: ["vfcomments/a.md/.DS_Store"], folders: [] }), false);
  // A listing that failed is never empty.
  assert.equal(isEmptyOnDisk(null), false);
});

test("a folder of the vault's own, outside every comments folder, never goes to the trash", () => {
  // The security review's case: a nested repository whose index-visible files went.
  assert.equal(mayTrashEmptiedFolder("Repo", "vfcomments"), false);
  assert.equal(mayTrashEmptiedFolder("Private", "vfcomments"), false);
  assert.equal(mayTrashEmptiedFolder("notes/vfcomments/plan.md/_attachments", "vfcomments"), true);
});

// Ported from the security review's reproductions (F4).
test("Move leaves an image in place when a note that is not a thread embeds it", () => {
  const exists = (p: string) =>
    [
      "Projects",
      "Projects/plan.md",
      "Projects/_attachments",
      "Projects/_attachments/diagram.png",
      "Projects/t-20261206-abc123.md",
      "Projects/notes.md",
    ].includes(p);
  const link = classifyEntryLink("Projects/t-20261206-abc123.md", "_attachments/diagram.png", false, exists, () => null);
  assert.ok(link);
  // Not a literal, so the same test compiles against a planner that predates usedOutsideThreads.
  const input = {
    threads: [{ path: "Projects/t-20261206-abc123.md", id: "t-20261206-abc123", doc: "Projects/plan.md", links: [link!] }],
    documents: [{ path: "Projects/plan.md", definitions: [] }],
    exists,
    settings: DEFAULT_PATH_SETTINGS,
    only: new Set(["Projects/plan.md"]),
    // Projects/notes.md, a note of the vault's own, embeds the image.
    usedOutsideThreads: (p: string) => p === "Projects/_attachments/diagram.png",
  };
  const plan = planCommentMoves(input);
  const moves = plan.documents.flatMap((d) => d.moves);
  assert.ok(!moves.some((m) => m.from === "Projects/_attachments/diagram.png"), JSON.stringify(moves));
  assert.deepEqual(plan.sharedAttachments, ["Projects/_attachments/diagram.png"]);
  // The thread's own link to it is rewritten to keep reaching it from the new folder.
  const rewrites = plan.documents.flatMap((d) => d.entryLinks);
  assert.deepEqual(rewrites, [
    { thread: "vfcomments/Projects/plan.md/t-20261206-abc123.md", from: "_attachments/diagram.png", to: "../../../Projects/_attachments/diagram.png" },
  ]);
});
