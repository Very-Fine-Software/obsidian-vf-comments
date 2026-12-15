import assert from "node:assert/strict";
import test from "node:test";

import { type Heading, groupUnderHeadings } from "../src/core/headings";
import {
  activeHeadingFrom,
  foldSummary,
  headingKeys,
  outlineRows,
  sectionEnd,
} from "../src/core/outline";

const headings: Heading[] = [
  { level: 1, text: "Title", from: 0 },
  { level: 2, text: "Decisions", from: 100 },
  { level: 3, text: "D1", from: 200 },
  { level: 3, text: "D2", from: 300 },
  { level: 2, text: "Notes", from: 400 },
  { level: 3, text: "D1", from: 500 },
];

test("heading keys tell apart headings with the same words", () => {
  assert.deepEqual(headingKeys(headings), [
    "1|Title|0",
    "2|Decisions|0",
    "3|D1|0",
    "3|D2|0",
    "2|Notes|0",
    "3|D1|1",
  ]);
});

function rowsFor(items: { id: string; at: number }[], folded: string[]) {
  const keys = headingKeys(headings);
  const keyOf = (h: Heading) => keys[headings.indexOf(h)];
  const { sections } = groupUnderHeadings(headings, items, (i) => i.at, true);
  return outlineRows(sections, keyOf, (k) => folded.includes(k));
}

test("a folded heading hides its subheadings and gathers every item under them", () => {
  const rows = rowsFor(
    [
      { id: "a", at: 150 },
      { id: "b", at: 250 },
      { id: "c", at: 350 },
      { id: "d", at: 450 },
    ],
    ["2|Decisions|0"],
  );
  const shown = rows
    .filter((r) => r.visible)
    .map((r) => r.section.heading?.text);
  assert.deepEqual(shown, ["Title", "Decisions", "Notes", "D1"]);
  const decisions = rows.find((r) => r.key === "2|Decisions|0");
  assert.ok(decisions?.folded);
  assert.deepEqual(
    decisions?.hidden.map((i) => i.id),
    ["a", "b", "c"],
  );
});

test("a heading with nothing under it cannot fold", () => {
  const rows = rowsFor([], ["3|D2|0"]);
  const d2 = rows.find((r) => r.key === "3|D2|0");
  assert.equal(d2?.foldable, false);
  assert.equal(d2?.folded, false);
  assert.equal(rows.find((r) => r.key === "2|Decisions|0")?.foldable, true);
});

test("a folded heading inside a folded one stays hidden", () => {
  const rows = rowsFor([{ id: "b", at: 250 }], ["1|Title|0", "3|D1|0"]);
  assert.deepEqual(
    rows.filter((r) => r.visible).map((r) => r.key),
    ["1|Title|0"],
  );
  assert.deepEqual(
    rows[0].hidden.map((i) => i.id),
    ["b"],
  );
});

test("a section ends at the next heading of the same or a higher level", () => {
  assert.equal(sectionEnd(headings, 1), 400);
  assert.equal(sectionEnd(headings, 2), 300);
  assert.equal(sectionEnd(headings, 0), Number.POSITIVE_INFINITY);
});

test("the highlighted heading is the deepest shown one whose section holds the place", () => {
  const all = new Set(headings.map((h) => h.from));
  assert.equal(activeHeadingFrom(headings, all, 250), 200);
  assert.equal(activeHeadingFrom(headings, all, 120), 100);
  // D1 is folded away: its parent is highlighted.
  assert.equal(activeHeadingFrom(headings, new Set([0, 100, 400]), 250), 100);
  // Only Notes is shown; a place under Decisions is not in its section.
  assert.equal(activeHeadingFrom(headings, new Set([400]), 250), null);
  assert.equal(activeHeadingFrom(headings, all, -1), null);
});

test("a fold counts what still waits on someone and leaves out the settled", () => {
  assert.equal(foldSummary(["review", "open", "review", "resolved"]), "2 waiting · 1 open");
  assert.equal(foldSummary(["resolved"]), "");
});

test("a fold counts the open items it hides first", () => {
  assert.equal(foldSummary(["review"], 3), "3 open headings · 1 waiting");
  assert.equal(foldSummary([], 1), "1 open heading");
});

test("a folded heading lists the subheadings it hides", () => {
  const rows = rowsFor([], ["2|Decisions|0"]);
  const decisions = rows.find((r) => r.key === "2|Decisions|0");
  assert.deepEqual(decisions?.hiddenHeadings.map((h) => h.text), ["D1", "D2"]);
});
