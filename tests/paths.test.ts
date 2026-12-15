import assert from "node:assert/strict";
import test from "node:test";

import {
  readExcludedFilters,
  isExcludedEntry,
  agentNoteFileOr,
  unsafeAgentNoteFile,
  unsafeVaultPath,
  vaultPathOr,
  DEFAULT_PATH_SETTINGS,
  encodeLinkPath,
  relativePath,
  resolveRelative,
  threadFilePath,
  threadsDirFor,
  threadsHomeFor,
  excludedFilesEntry,
  sameExcludedEntry,
} from "../src/core/paths";
import {
  commentImagePath,
  describeAttachmentFolder,
  isPastedImagesSetting,
} from "../src/core/paths";

/** Under the nearest folder named design. The default is one folder at the vault root since settings version 8. */
const DESIGN = { ...DEFAULT_PATH_SETTINGS, threadsHome: "named-folder" as const, rootFolder: "design" };
const BESIDE = { ...DEFAULT_PATH_SETTINGS, threadsHome: "beside-document" as const };

test("the comment folder mirrors the document's path under the vault root by default", () => {
  assert.equal(DEFAULT_PATH_SETTINGS.threadsHome, "vault-root");
  assert.equal(threadsDirFor("notes/old/README.md"), "vfcomments/notes/old/README.md");
  assert.equal(threadsDirFor("notes/README.md"), "vfcomments/notes/README.md");
  assert.equal(threadsDirFor("README.md"), "vfcomments/README.md");
  assert.equal(threadsDirFor("design/stories/drafts/x.md"), "vfcomments/design/stories/drafts/x.md");
  // Two documents with one name never share a folder, and a document never
  // shares one with a folder of the same name beside it.
  assert.notEqual(threadsDirFor("a/README.md"), threadsDirFor("a/b/README.md"));
  assert.notEqual(threadsDirFor("notes/foo.md"), threadsDirFor("notes/foo/x.md").replace(/\/x\.md$/, ""));
});

test("with a named folder, the path is mirrored from that folder down", () => {
  assert.equal(
    threadsDirFor("design/stories/drafts/newsletter.md", DESIGN),
    "design/vfcomments/stories/drafts/newsletter.md",
  );
  assert.equal(threadsDirFor("design/DESIGN.md", DESIGN), "design/vfcomments/DESIGN.md");
  // The nearest design folder wins.
  assert.equal(threadsDirFor("a/design/b/design/c.md", DESIGN), "a/design/b/design/vfcomments/c.md");
  // No design folder above: the comments folder at the vault root, never beside the document.
  assert.equal(threadsDirFor("notes/ideas.md", DESIGN), "vfcomments/notes/ideas.md");
  assert.equal(threadsDirFor("diary/2026/dec.md", DESIGN), "vfcomments/diary/2026/dec.md");
  assert.equal(threadsDirFor("ideas.md", DESIGN), "vfcomments/ideas.md");
  assert.equal(threadsHomeFor("notes/ideas.md", DESIGN), "");
  // A folder that only contains the name is not it.
  assert.equal(threadsDirFor("designs/x.md", DESIGN), "vfcomments/designs/x.md");
  // A named folder left empty: every document uses the vault root.
  assert.equal(threadsDirFor("notes/ideas.md", { ...DESIGN, rootFolder: "" }), "vfcomments/notes/ideas.md");
  assert.equal(threadsHomeFor("design/stories/x.md", DESIGN), "design");
});

test("beside the document, the folder is the document's file name", () => {
  assert.equal(threadsDirFor("notes/old/README.md", BESIDE), "notes/old/vfcomments/README.md");
  assert.equal(threadsDirFor("README.md", BESIDE), "vfcomments/README.md");
  // A Root folder left over from before is ignored unless the place is the named folder.
  assert.equal(threadsDirFor("design/x.md", { ...BESIDE, rootFolder: "design" }), "design/vfcomments/x.md");
});

test("names with dots and spaces, and drawings, keep their whole file name", () => {
  assert.equal(threadsDirFor("notes/Some Note.v2.md"), "vfcomments/notes/Some Note.v2.md");
  assert.equal(threadsDirFor("design/notes/topology.excalidraw.md", DESIGN), "design/vfcomments/notes/topology.excalidraw.md");
  assert.equal(threadsDirFor("sketch.excalidraw.md", BESIDE), "vfcomments/sketch.excalidraw.md");
  assert.equal(
    encodeLinkPath(relativePath("notes/Some Note.md", threadFilePath("notes/Some Note.md", "t-k3x9p2"))),
    "../vfcomments/notes/Some%20Note.md/t-k3x9p2.md",
  );
  // A comments folder setting with a folder in it.
  assert.equal(threadsDirFor("a/b.md", { ...DEFAULT_PATH_SETTINGS, threadsFolder: "meta/comments" }), "meta/comments/a/b.md");
});

test("threadFilePath joins the folder, the id and .md", () => {
  assert.equal(
    threadFilePath(
      "design/stories/drafts/newsletter.md",
      "t-20261107-too-formal",
      DESIGN,
    ),
    "design/vfcomments/stories/drafts/newsletter.md/t-20261107-too-formal.md",
  );
});

test("relativePath climbs out of the document's folder and resolveRelative climbs back", () => {
  const doc = "design/stories/drafts/newsletter.md";
  const thread = "design/vfcomments/newsletter/t-20261107-too-formal.md";
  const rel = relativePath(doc, thread);
  assert.equal(rel, "../../vfcomments/newsletter/t-20261107-too-formal.md");
  assert.equal(resolveRelative(doc, rel), thread);
  assert.equal(
    relativePath("README.md", "threads/README/t-1.md"),
    "threads/README/t-1.md",
  );
  assert.equal(
    resolveRelative("README.md", "threads/README/t-1.md"),
    "threads/README/t-1.md",
  );
});

test("encodeLinkPath escapes what breaks a Markdown destination and nothing else", () => {
  assert.equal(
    encodeLinkPath("threads/Some Note/t-1.md"),
    "threads/Some%20Note/t-1.md",
  );
  assert.equal(encodeLinkPath("a(b)/c.md"), "a%28b%29/c.md");
  assert.equal(
    encodeLinkPath("../../vfcomments/x/t-1.md"),
    "../../vfcomments/x/t-1.md",
  );
});

test("describeAttachmentFolder puts Obsidian's attachment setting in words", () => {
  assert.equal(describeAttachmentFolder(undefined), "the vault's root folder");
  assert.equal(describeAttachmentFolder("/"), "the vault's root folder");
  assert.equal(describeAttachmentFolder("./"), "the same folder as the comment file");
  assert.equal(
    describeAttachmentFolder("./_attachments"),
    "a “_attachments” folder beside the comment file",
  );
  assert.equal(describeAttachmentFolder("assets/images"), "the vault folder “assets/images”");
});

test("a folder or file setting may not leave the vault", () => {
  for (const ok of ["vfcomments", "design", "", "notes/AGENTS.md", "a..b", "./vfcomments", "notes/x.y"])
    assert.equal(unsafeVaultPath(ok), null, ok);
  for (const bad of ["/etc", "\\share", "C:\\x", "..", "../x", "a/../../b", "a\\..\\b"])
    assert.ok(unsafeVaultPath(bad), bad);
  assert.equal(vaultPathOr("../outside", "vfcomments"), "vfcomments");
  assert.equal(vaultPathOr(42, "vfcomments"), "vfcomments");
  assert.equal(vaultPathOr("comments", "vfcomments"), "comments");
});

test("a pasted image goes in _attachments beside the thread file, named for the minute", () => {
  const path = commentImagePath(
    "design/vfcomments/README/t-20261123-abc123.md",
    "2026-11-23 09:56",
    "png",
    () => false,
  );
  assert.equal(path, "design/vfcomments/README/_attachments/comment-202611230956.png");
});

test("a pasted image never takes a name in use: 1, 2 … before the extension", () => {
  const taken = new Set([
    "notes/vfcomments/doc/_attachments/comment-202611231045.png",
    "notes/vfcomments/doc/_attachments/comment-202611231045 1.png",
  ]);
  const path = commentImagePath(
    "notes/vfcomments/doc/t-20261123-abc123.md",
    "202611231045",
    ".png",
    (p) => taken.has(p),
  );
  assert.equal(path, "notes/vfcomments/doc/_attachments/comment-202611231045 2.png");
});

test("a thread file at the vault root puts its images in _attachments at the root", () => {
  assert.equal(
    commentImagePath("t-20261123-abc123.md", "202611231045", "jpg", () => false),
    "_attachments/comment-202611231045.jpg",
  );
  assert.equal(isPastedImagesSetting("with-comment"), true);
  assert.equal(isPastedImagesSetting("obsidian"), true);
  assert.equal(isPastedImagesSetting("elsewhere"), false);
});

test("the Excluded files entry covers the comments folder for each home", () => {
  assert.equal(excludedFilesEntry(), "vfcomments/");
  const pattern = excludedFilesEntry(BESIDE);
  assert.equal(pattern, "/(^|\\/)vfcomments\\//");
  const re = new RegExp(pattern.slice(1, -1));
  assert.ok(re.test("notes/vfcomments/plan.md/t-k3x9p2.md"));
  assert.ok(re.test("vfcomments/plan.md/t-k3x9p2.md"));
  assert.ok(!re.test("notes/myvfcomments/x.md"));
  assert.ok(new RegExp(excludedFilesEntry({ ...DESIGN, threadsFolder: "c.d" }).slice(1, -1)).test("design/c.d/x.md/t.md"));
  assert.ok(!new RegExp(excludedFilesEntry({ ...DESIGN, threadsFolder: "c.d" }).slice(1, -1)).test("design/cxd/x.md/t.md"));
  assert.ok(sameExcludedEntry("vfcomments", "vfcomments/"));
  assert.ok(!sameExcludedEntry("vfcomments/", pattern));
});

// Ported from the security review's reproductions (F6), and the second review's settings finding.
test("a folder or file setting may not point into the config folder or any dot-folder", () => {
  for (const bad of [
    ".obsidian",
    ".obsidian/plugins/vf-comments",
    ".obsidian/plugins/evil",
    ".obsidian/snippets/vf-comments.css",
    ".git",
    ".trash",
    ".hidden",
    "./.obsidian",
    "notes/.git/hooks",
    "%2Eobsidian",
    "%2eobsidian%2Fplugins",
    ".obsidian\\plugins",
    "%2Fetc",
    "%2E%2E/outside",
  ])
    assert.ok(unsafeVaultPath(bad), bad);
  assert.match(unsafeVaultPath(".obsidian") ?? "", /starts with a dot/);
  assert.equal(vaultPathOr(".obsidian/plugins/evil", "vfcomments"), "vfcomments");
});

test("the agent instructions file is a Markdown file at the vault root", () => {
  for (const ok of ["AGENTS.md", "AI.md", "agents.MD", "", "  AGENTS.md  "]) assert.equal(unsafeAgentNoteFile(ok), null, ok);
  for (const bad of [
    ".obsidian/snippets/vf-comments.css",
    "notes/AGENTS.md",
    "notes\\AGENTS.md",
    "notes%2FAGENTS.md",
    "AGENTS.txt",
    "AGENTS",
    ".AGENTS.md",
    "../AGENTS.md",
    "/AGENTS.md",
  ])
    assert.ok(unsafeAgentNoteFile(bad), bad);
  assert.equal(agentNoteFileOr("AI.md", "AGENTS.md"), "AI.md");
  assert.equal(agentNoteFileOr(".obsidian/snippets/vf-comments.css", "AGENTS.md"), "AGENTS.md");
  assert.equal(agentNoteFileOr("notes/AGENTS.md", "AGENTS.md"), "AGENTS.md");
  assert.equal(agentNoteFileOr("", "AGENTS.md"), "AGENTS.md");
  assert.equal(agentNoteFileOr(7, "AGENTS.md"), "AGENTS.md");
});

test("a comments folder given as a path, such as design/vfcomments, sits at that path", () => {
  const settings = { threadsFolder: "design/vfcomments", threadsHome: "vault-root" as const, rootFolder: "" };
  assert.equal(threadsDirFor("notes/plan.md", settings), "design/vfcomments/notes/plan.md");
  assert.equal(threadsDirFor("README.md", settings), "design/vfcomments/README.md");
  assert.equal(excludedFilesEntry(settings), "design/vfcomments/");
});

test("Excluded files are read whole, and unreadable ones are never written over", () => {
  assert.deepEqual(readExcludedFilters(undefined), []);
  assert.deepEqual(readExcludedFilters(null), []);
  assert.deepEqual(readExcludedFilters(["a/", 3, "vfcomments/"]), ["a/", 3, "vfcomments/"]);
  assert.equal(readExcludedFilters("a/"), null);
  assert.equal(readExcludedFilters({ a: 1 }), null);
  assert.equal(isExcludedEntry("vfcomments", "vfcomments/"), true);
  assert.equal(isExcludedEntry(3, "vfcomments/"), false);
});
