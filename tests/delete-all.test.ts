import assert from "node:assert/strict";
import test from "node:test";

import {
  TRASH_LIST_MAX,
  countOf,
  deleteAllConfirmBody,
  planDeleteAll,
  trashListLine,
  type DeleteAllCandidate,
} from "../src/core/delete-all";

const thread = (over: Partial<DeleteAllCandidate>): DeleteAllCandidate => ({
  id: "t-20261206-aaaaaa",
  kind: "passage",
  entries: 1,
  resolved: false,
  belongsElsewhere: null,
  ...over,
});

test("planDeleteAll takes the document's own threads and leaves another document's", () => {
  const plan = planDeleteAll([
    thread({ id: "a", entries: 2 }),
    thread({ id: "b", entries: 3, resolved: true }),
    thread({ id: "c", kind: "whole-document", entries: 1 }),
    thread({ id: "d", entries: 4, belongsElsewhere: "notes/original.md" }),
  ]);
  assert.deepEqual(plan.take.map((t) => t.id), ["a", "b", "c"]);
  assert.deepEqual(plan.leave.map((t) => t.id), ["d"]);
  assert.deepEqual(plan.counts, { passage: 2, "whole-document": 1, drawing: 0 });
  assert.equal(plan.entries, 6);
  assert.equal(plan.resolved, 1);
});

test("the confirmation counts by kind and entries, says resolved ones go, and where the files go", () => {
  const plan = planDeleteAll([
    thread({ id: "a", entries: 2 }),
    thread({ id: "b", entries: 3, resolved: true }),
    thread({ id: "e", entries: 0 }),
    thread({ id: "c", kind: "whole-document", entries: 1 }),
    thread({ id: "d", belongsElsewhere: "notes/original.md" }),
  ]);
  const body = deleteAllConfirmBody(plan, { keepPassageFiles: false, orphans: 2, drawing: false });
  assert.equal(
    body[0],
    "4 comments (3 on passages, 1 on the whole document), holding 6 replies in all.",
  );
  assert.ok(body.includes("Resolved comments are included (1 of them)."));
  assert.ok(body.some((l) => l.includes("one undo")));
  assert.ok(body.some((l) => l.startsWith("Their files are moved to the trash")));
  assert.ok(body.includes("1 comment belongs to another document and is left alone."));
  assert.ok(body.includes("2 orphaned comment files at the foot of the pane are not touched."));
});

test("with the keep-the-file setting only passage files are kept", () => {
  const mixed = planDeleteAll([thread({ id: "a" }), thread({ id: "c", kind: "whole-document" })]);
  const body = deleteAllConfirmBody(mixed, { keepPassageFiles: true, orphans: 0, drawing: false });
  assert.ok(body.some((l) => l.startsWith("The files of the passage comments are kept")));
  const passages = planDeleteAll([thread({ id: "a" })]);
  assert.ok(
    deleteAllConfirmBody(passages, { keepPassageFiles: true, orphans: 0, drawing: false }).some((l) =>
      l.startsWith("Their files are kept"),
    ),
  );
});

test("on a drawing the confirmation speaks of bubbles, never of link lines", () => {
  const plan = planDeleteAll([
    thread({ id: "a", kind: "drawing" }),
    thread({ id: "b", kind: "drawing", resolved: true }),
    thread({ id: "c", kind: "whole-document" }),
  ]);
  const body = deleteAllConfirmBody(plan, { keepPassageFiles: true, orphans: 0, drawing: true });
  assert.equal(
    body[0],
    "3 comments (1 on the whole drawing, 2 with bubbles), holding 3 replies in all.",
  );
  assert.ok(!body.some((l) => l.includes("link lines")));
  assert.ok(body.includes("Their bubbles are taken off the drawing."));
  assert.ok(body.some((l) => l.startsWith("Their files are moved to the trash")));
});

test("countOf picks the noun", () => {
  assert.equal(countOf(1, "entry", "entries"), "1 entry");
  assert.equal(countOf(0, "entry", "entries"), "0 entries");
});

test("markers whose files are missing are counted, alone or with threads", () => {
  const none = planDeleteAll<DeleteAllCandidate>([]);
  assert.deepEqual(deleteAllConfirmBody(none, { keepPassageFiles: false, orphans: 0, drawing: false, missing: 2 }), [
    "2 markers whose files are missing, and their footnote lines, are taken out of the document in one edit (one undo puts them back).",
  ]);
  const one = planDeleteAll<DeleteAllCandidate>([
    { id: "t-a", kind: "passage", entries: 1, resolved: false, belongsElsewhere: null },
  ]);
  const body = deleteAllConfirmBody(one, { keepPassageFiles: false, orphans: 0, drawing: false, missing: 1 });
  assert.ok(body.includes("Also 1 marker whose file is missing: taken out with its footnote line in the same edit."));
});

test("the confirmation names the files that go to the trash, so a wrong one is seen first", () => {
  const plan = planDeleteAll([thread({ id: "a" }), thread({ id: "b" })]);
  const files = ["vfcomments/x.md/t-20261206-aaaaaa.md", "vfcomments/x.md/t-20261206-bbbbbb.md"];
  const body = deleteAllConfirmBody(plan, { keepPassageFiles: false, orphans: 0, drawing: false, trashed: files });
  assert.ok(body.includes(`To the trash: ${files.join(", ")}.`), body.join("\n"));
  // Without paths, no line.
  assert.ok(!deleteAllConfirmBody(plan, { keepPassageFiles: false, orphans: 0, drawing: false }).some((l) => l.startsWith("To the trash")));
  const many = Array.from({ length: TRASH_LIST_MAX + 3 }, (_, i) => `f${i}.md`);
  assert.match(trashListLine(many), /, and 3 more\.$/);
  assert.ok(!trashListLine(many).includes(`f${TRASH_LIST_MAX}.md`));
});
