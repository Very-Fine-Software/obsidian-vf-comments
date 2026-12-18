import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  attachmentsToTrash,
  attachmentsTrashLines,
  deleteAllConfirmBody,
  deleteAllKind,
  planDeleteAll,
} from "../src/core/delete-all";
import { planCommentMoves, type PlanThread } from "../src/core/move-plan";
import { threadFileOwnership } from "../src/core/ownership";
import { DEFAULT_PATH_SETTINGS, type PathSettings, threadFilePath, threadsDirFor } from "../src/core/paths";
import {
  isPdfPath,
  mayEditDocumentText,
  mayReadDocumentText,
  pdfChanged,
  pdfPointFromFields,
  pinStyle,
  pinsOnPage,
  pointOnPage,
  roundFraction,
} from "../src/core/pdf";
import {
  type Thread,
  appendEntry,
  parseThread,
  serializeThread,
  setAnchor,
  setDoc,
  setState,
  titleLine,
} from "../src/core/thread-file";
import { repairPlan, threadHome } from "../src/core/thread-home";

const PDF = "design/notes/loop.pdf";
const DESIGN: PathSettings = { ...DEFAULT_PATH_SETTINGS, threadsHome: "named-folder", rootFolder: "design" };

const placed = (): Thread => ({
  id: "t-k3x9p2",
  doc: PDF,
  anchor: { exact: "" },
  at: { page: 3, x: 0.6012, y: 0.2117 },
  pdf: "5f1d2c3b4a5968778695a4b3c2d1e0f9",
  opened: "2026-12-08 09:30",
  by: "alice",
  state: "open",
  entries: [{ author: "alice", date: "2026-12-08 09:31", body: "This figure is out of date." }],
});

test("a PDF is told by its extension, in any case", () => {
  assert.equal(isPdfPath(PDF), true);
  assert.equal(isPdfPath("Scans/Receipt.PDF"), true);
  assert.equal(isPdfPath("design/notes/pdf.md"), false);
});

test("only a Markdown file's text may be edited: never a PDF's", () => {
  assert.equal(mayEditDocumentText("design/notes/report.md"), true);
  assert.equal(mayEditDocumentText("design/notes/topology.excalidraw.md"), true);
  assert.equal(mayEditDocumentText(PDF), false);
  assert.equal(mayEditDocumentText("Scans/Receipt.PDF"), false);
  assert.equal(mayEditDocumentText("design/notes/screenshot.png"), false);
  assert.equal(mayEditDocumentText("design/notes/loop.pdf.bak"), false);
});

test("a PDF's bytes are never read as a document's text; Markdown and drawings are", () => {
  assert.equal(mayReadDocumentText("design/notes/report.md"), true);
  assert.equal(mayReadDocumentText("old/sketch.excalidraw"), true);
  assert.equal(mayReadDocumentText(PDF), false);
});

test("a click on a page is kept as the page and fractions of it, to four decimals", () => {
  const box = { left: 100, top: 50, width: 600, height: 800 };
  assert.deepEqual(pointOnPage(1, box, 460, 219.36), { page: 1, x: 0.6, y: 0.2117 });
  assert.deepEqual(pointOnPage(7, box, 100, 50), { page: 7, x: 0, y: 0 });
  assert.equal(pointOnPage(1, box, 99, 60), null, "left of the page");
  assert.equal(pointOnPage(1, box, 300, 851), null, "below the page");
  assert.equal(pointOnPage(0, box, 300, 300), null, "no page 0");
  assert.equal(roundFraction(0.123456), 0.1235);
  assert.equal(roundFraction(1.2), 1);
});

test("a bubble sits at its fractions as percentages, so it follows the zoom", () => {
  assert.deepEqual(pinStyle({ page: 1, x: 0.6, y: 0.2117 }), { left: "60.00%", top: "21.17%" });
  const pins = [
    { id: "a", at: { page: 1, x: 0.1, y: 0.1 }, resolved: false },
    { id: "b", at: { page: 3, x: 0.1, y: 0.1 }, resolved: true },
  ];
  assert.deepEqual(pinsOnPage(pins, 3).map((p) => p.id), ["b"]);
  assert.deepEqual(pinsOnPage(pins, 2), []);
});

test("a placed comment's thread file keeps its page, point and fingerprint", () => {
  const source = placed();
  const text = serializeThread(source);
  assert.match(text, /\nat:\n {2}page: 3\n {2}x: 0\.6012\n {2}y: 0\.2117\npdf: "5f1d2c3b4a5968778695a4b3c2d1e0f9"\n/);
  const back = parseThread(text);
  assert.ok(back);
  assert.deepEqual(back.at, source.at);
  assert.equal(back.pdf, source.pdf);
  assert.equal(back.doc, PDF);
  assert.equal(back.anchor.exact, "");
  assert.equal(titleLine(source), "# Comment on loop.pdf");
});

test("a comment on the PDF as a whole has no at: and no pdf:", () => {
  const whole: Thread = { ...placed(), at: undefined, pdf: undefined };
  const text = serializeThread(whole);
  assert.doesNotMatch(text, /^at:|^pdf:/m);
  const back = parseThread(text);
  assert.ok(back);
  assert.equal(back.at, undefined);
  assert.equal(back.pdf, undefined);
});

test("the in-place writes (state, doc, anchor, a new entry) leave at: and pdf: as they were", () => {
  const source = placed();
  let text = serializeThread(source);
  text = appendEntry(text, { author: "bob", date: "2026-12-08 10:00", body: "Fixed.", verb: "resolved" });
  text = setState(text, "open");
  text = setDoc(text, "design/archive/loop.pdf");
  text = setAnchor(text, { exact: "" });
  const back = parseThread(text);
  assert.ok(back);
  assert.deepEqual(back.at, source.at);
  assert.equal(back.pdf, source.pdf);
  assert.equal(back.doc, "design/archive/loop.pdf");
  assert.equal(back.entries.length, 2);
});

test("at: written as a YAML flow map, as a person or an agent may write it, is read too", () => {
  const text = serializeThread({ ...placed(), at: undefined }).replace(
    "opened:",
    "at: {page: 2, x: 0.5, y: 0.25}\nopened:",
  );
  assert.deepEqual(parseThread(text)?.at, { page: 2, x: 0.5, y: 0.25 });
});

test("an at: that is incomplete or off the page is a comment on the whole PDF", () => {
  assert.equal(pdfPointFromFields({ "at.page": "2", "at.x": "0.5" }), null);
  assert.equal(pdfPointFromFields({ "at.page": "0", "at.x": "0.5", "at.y": "0.5" }), null);
  assert.equal(pdfPointFromFields({ "at.page": "2", "at.x": "1.5", "at.y": "0.5" }), null);
  assert.equal(pdfPointFromFields({ "at.page": "2", "at.x": "", "at.y": "0.5" }), null);
  assert.deepEqual(pdfPointFromFields({ "at.page": "2", "at.x": "0.5", "at.y": "0.5" }), { page: 2, x: 0.5, y: 0.5 });
});

test("the PDF has changed only when both fingerprints are known and differ", () => {
  assert.equal(pdfChanged("aaa", "bbb"), true);
  assert.equal(pdfChanged("aaa", "aaa"), false);
  assert.equal(pdfChanged(undefined, "bbb"), false, "placed before fingerprints were kept");
  assert.equal(pdfChanged("aaa", null), false, "the viewer has not said yet");
});

test("a PDF's comment folder is its whole file name, under every folder setting", () => {
  assert.equal(threadsDirFor(PDF), "vfcomments/design/notes/loop.pdf");
  assert.equal(threadsDirFor(PDF, DESIGN), "design/vfcomments/notes/loop.pdf");
  assert.equal(threadsDirFor(PDF, { ...DEFAULT_PATH_SETTINGS, threadsHome: "beside-document" }), "design/notes/vfcomments/loop.pdf");
});

test("the ownership rule accepts a PDF's comment file where the folder setting puts it", () => {
  const filePath = threadFilePath(PDF, "t-k3x9p2", DESIGN);
  const thread = parseThread(serializeThread(placed()));
  assert.deepEqual(
    threadFileOwnership({ path: filePath, thread }, { id: "t-k3x9p2", doc: PDF, threadsFolder: "vfcomments" }),
    { kind: "owned" },
  );
});

test("Repair finds nothing to write in a PDF: no definition line, doc: already the PDF", () => {
  const plan = repairPlan({
    docPath: PDF,
    threadDoc: PDF,
    home: threadHome(PDF, PDF, { exists: true, linksToThread: false }),
    linkers: [],
    writtenLink: null,
    expectedLink: "../../vfcomments/design/notes/loop.pdf/t-k3x9p2.md",
  });
  assert.deepEqual(plan, { kind: "none" });
});

test("Move comment files moves a PDF's comment files, and never the PDF, even one kept in _attachments", () => {
  const old = "vfcomments/old";
  const scan = `${old}/_attachments/scan.pdf`;
  const shot = `${old}/_attachments/shot.png`;
  const threads: PlanThread[] = [
    // A note's comment embeds an image and a PDF from its _attachments folder…
    {
      path: `${old}/t-aaaaa1.md`,
      id: "t-aaaaa1",
      doc: "notes/a.md",
      links: [
        { written: "_attachments/shot.png", target: shot, form: "relative" },
        { written: "_attachments/scan.pdf", target: scan, form: "relative" },
      ],
    },
    // …and that PDF has comments of its own.
    { path: "vfcomments/stale/t-bbbbb2.md", id: "t-bbbbb2", doc: scan, links: [] },
  ];
  const all = new Set<string>();
  for (const p of ["notes/a.md", scan, shot, ...threads.map((t) => t.path)])
    for (let f = p; f !== ""; f = f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "") all.add(f);
  const plan = planCommentMoves({
    threads,
    documents: [{ path: "notes/a.md", definitions: [{ id: "t-aaaaa1", link: "../vfcomments/old/t-aaaaa1.md" }] }],
    exists: (p) => all.has(p),
    settings: DEFAULT_PATH_SETTINGS,
  });
  const moves = plan.documents.flatMap((d) => d.moves);
  // The positive control: the image does follow its comment.
  assert.ok(moves.some((m) => m.from === shot), JSON.stringify(moves));
  // The PDF's own comment file moves to the PDF's folder.
  assert.ok(moves.some((m) => m.from === "vfcomments/stale/t-bbbbb2.md"), JSON.stringify(moves));
  assert.ok(!moves.some((m) => m.from === scan || isPdfPath(m.from)), JSON.stringify(moves));
  assert.ok(!plan.relinks.has(scan));
  assert.ok(plan.sharedAttachments.includes(scan), "the PDF stays, and links to it are rewritten instead");
});

test("delete-all never trashes a file a comment is about, and its confirmation promises no edit to a PDF", () => {
  const scan = "vfcomments/old/_attachments/scan.pdf";
  const shot = "vfcomments/old/_attachments/shot.png";
  assert.deepEqual(attachmentsToTrash([shot, scan], new Set([scan])), [shot]);

  const plan = planDeleteAll([
    { id: "t-aaaaa1", kind: "whole-document" as const, entries: 2, resolved: false, belongsElsewhere: null },
    { id: "t-bbbbb2", kind: "whole-document" as const, entries: 1, resolved: true, belongsElsewhere: null },
  ]);
  const body = deleteAllConfirmBody(plan, { keepPassageFiles: false, orphans: 0, drawing: true, pdf: true }).join("\n");
  assert.match(body, /2 comments \(2 on the PDF\)/);
  assert.doesNotMatch(body, /taken out of the document/);
  // The positive control: on a Markdown document the same plan does promise that edit.
  const onDoc = deleteAllConfirmBody(plan, { keepPassageFiles: false, orphans: 0, drawing: false }).join("\n");
  assert.match(onDoc, /taken out of the document/);
});

test("a PDF's comment counts as one on the whole file in delete-all, never as a passage the keep-the-file setting keeps", () => {
  const at = { page: 1, x: 0.5, y: 0.5 };
  assert.equal(deleteAllKind({ pdf: { at, changed: false, viewer: true } }), "whole-document");
  assert.equal(deleteAllKind({ pdf: { at: null, changed: false, viewer: false } }), "whole-document");
  // The positive controls: the other kinds are still told apart.
  assert.equal(deleteAllKind({}), "passage");
  assert.equal(deleteAllKind({ wholeDocument: true }), "whole-document");
  assert.equal(deleteAllKind({ drawing: { placed: true } }), "drawing");
  assert.equal(deleteAllKind({ drawing: { placed: false } }), "whole-document");
});

/**
 * main.ts cannot be loaded in a test, so its write paths are held to the
 * guard by reading its source: every edit of a document's text goes through
 * `editDocument`, whose first act is to refuse anything but Markdown. A new
 * write call makes this fail until it is looked at and counted here.
 */
test("every write to a document in main.ts passes the Markdown-only guard first", () => {
  const source = readFileSync(path.resolve(process.cwd(), "main.ts"), "utf8");
  const editDocument = source.slice(source.indexOf("private async editDocument("));
  const body = editDocument.slice(0, editDocument.indexOf("\n  }\n"));
  const guard = body.indexOf("if (!mayEditDocumentText(path))");
  assert.ok(guard > 0, "editDocument refuses a path that is not Markdown");
  assert.ok(guard < body.indexOf("markdownViewOf("), "before it looks for an editor");
  assert.ok(guard < body.indexOf("vault.process"), "before it reads or writes the file");
  assert.match(body.slice(guard, guard + 200), /return false;/);
  // The one other direct write to a document (marking an item seen) is guarded too.
  const markSeen = source.indexOf("markSeenByKey(text, key, rules)");
  assert.ok(markSeen > 0);
  assert.ok(source.lastIndexOf("if (!mayEditDocumentText(docPath)) return gone();", markSeen) > markSeen - 600);
  // Every vault.process call, by what it writes: a count that changes is a new write path to check.
  const calls = [...source.matchAll(/vault\.process\((\w+(?:\.\w+)?)/g)].map((m) => m[1]);
  assert.deepEqual(calls.sort(), [
    "card.file", // Repair: a comment file's doc:
    "card.file", // a new entry in a comment file
    "file", // the agent instructions file
    "file", // the agent instructions file, its block rewritten
    "file", // CLAUDE.md's import line
    "file", // editDocument, behind the guard
    "file", // marking an item seen, behind the guard
    "file", // a moved comment file's entry links (ownership-checked)
    "threadFile", // a renamed document's comment files: doc:
  ]);
  assert.doesNotMatch(source, /vault\.(modify|modifyBinary|append)\(|adapter\.(write|append|writeBinary)\(/);
});

test("deleting a comment trashes only images from its attachments folder, and names them", () => {
  const folder = "vfcomments/doc/_attachments/";
  const shot = `${folder}shot.PNG`;
  const photo = `${folder}photo.jpeg`;
  const note = `${folder}notes.md`;
  const script = `${folder}run.sh`;
  const bare = `${folder}README`;
  const dotfile = `${folder}.png`;
  assert.deepEqual(attachmentsToTrash([shot, note, photo, script, bare, dotfile], new Set()), [shot, photo]);

  assert.deepEqual(attachmentsTrashLines([]), []);
  assert.deepEqual(attachmentsTrashLines([shot]), [
    `Its image, which nothing else links to, goes to the trash too: ${shot}.`,
  ]);
  // Every image is named, however many: only the named ones are trashed.
  const many = Array.from({ length: 12 }, (_, i) => `${folder}${i}.png`);
  const [line] = attachmentsTrashLines(many, "their");
  assert.match(line, /^Their images, which nothing else links to, go to the trash too: /);
  for (const p of many) assert.ok(line.includes(p), p);
});
