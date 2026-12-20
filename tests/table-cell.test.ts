import assert from "node:assert/strict";
import test from "node:test";

import { tableCellAt } from "../src/core/table-cell";

/** The cell holding the ¦ in `doc` (the ¦ itself removed). */
function at(doc: string): ReturnType<typeof tableCellAt> {
  const offset = doc.indexOf("¦");
  return tableCellAt(doc.replace("¦", ""), offset);
}

const TABLE = ["Intro text.", "", "| A | B | C |", "| --- | :-: | --: |", "| a1 | b1 | c1 |", "| a2 | b2 | c2 |", "", "After."].join("\n");

test("a body cell: drawn row (header is 0) and column", () => {
  const doc = TABLE.replace("b2", "b¦2");
  assert.deepEqual(at(doc), { row: 2, column: 1 });
  assert.deepEqual(at(TABLE.replace("a1", "¦a1")), { row: 1, column: 0 });
  assert.deepEqual(at(TABLE.replace("c2", "c2¦")), { row: 2, column: 2 });
});

test("a header cell is row 0", () => {
  assert.deepEqual(at(TABLE.replace("| C |", "| C¦ |")), { row: 0, column: 2 });
});

test("outside a table, on its delimiter row, or on a blank line: null", () => {
  assert.equal(at(TABLE.replace("Intro", "In¦tro")), null);
  assert.equal(at(TABLE.replace("After", "Af¦ter")), null);
  assert.equal(at(TABLE.replace(":-:", ":¦-:")), null);
  assert.equal(at("| not | a table |\n| a¦ | b |\n"), null);
});

test("rows without leading or trailing pipes", () => {
  const doc = ["A | B", "--- | ---", "a1 | b¦1"].join("\n");
  assert.deepEqual(at(doc), { row: 1, column: 1 });
});

test("an escaped pipe does not split a cell; an escaped backslash before a pipe does", () => {
  const doc = ["| A | B |", "| - | - |", "| x \\| y | z¦ |"].join("\n");
  assert.deepEqual(at(doc), { row: 1, column: 1 });
  const split = ["| A | B | C |", "| - | - | - |", "| x \\\\| y¦ | z |"].join("\n");
  assert.deepEqual(at(split), { row: 1, column: 1 });
});

test("a pipe inside inline code still splits a cell, as GitHub-flavoured Markdown reads it", () => {
  const doc = ["| A | B | C |", "| - | - | - |", "| `x | y` | z¦ |"].join("\n");
  assert.deepEqual(at(doc), { row: 1, column: 2 });
});

test("a table at the top of the document, and the last row with no newline", () => {
  const doc = ["| A | B |", "|---|---|", "| 1 | 2 |", "| 3 | 4¦ |"].join("\n");
  assert.deepEqual(at(doc), { row: 2, column: 1 });
});

test("a table right after a paragraph line (no blank line)", () => {
  const doc = ["Some words.", "| A | B |", "| - | - |", "| 1 | 2¦ |"].join("\n");
  assert.deepEqual(at(doc), { row: 1, column: 1 });
});

test("an offset out of range is null", () => {
  assert.equal(tableCellAt("| A |\n| - |\n| 1 |", -1), null);
  assert.equal(tableCellAt("| A |\n| - |\n| 1 |", 999), null);
});
