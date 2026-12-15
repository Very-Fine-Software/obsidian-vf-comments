import assert from "node:assert/strict";
import test from "node:test";

import {
  findHeadings,
  groupUnderHeadings,
  headingIndexAt,
} from "../src/core/headings";

const doc = `intro line

# Title

## Q1. First?

Answer:

\`\`\`
# not a heading
\`\`\`

## Q2. Second?[^t-20261116-x] ##

Answer:

### Detail

deep
`;

test("findHeadings reads ATX headings, skips fenced code, and cleans the text", () => {
  const headings = findHeadings(doc);
  assert.deepEqual(
    headings.map((h) => [h.level, h.text]),
    [
      [1, "Title"],
      [2, "Q1. First?"],
      [2, "Q2. Second?"],
      [3, "Detail"],
    ],
  );
  assert.equal(doc.slice(headings[1].from, headings[1].from + 5), "## Q1");
});

test("findHeadings does not read a YAML comment in frontmatter as a heading", () => {
  const withFrontmatter = "---\nauthor: x\n# a comment\n---\n\n# Real\n";
  const headings = findHeadings(withFrontmatter);
  assert.deepEqual(headings.map((h) => h.text), ["Real"]);
  assert.equal(withFrontmatter.slice(headings[0].from), "# Real\n");
});

test("headingIndexAt is the last heading at or before the offset", () => {
  const headings = findHeadings(doc);
  assert.equal(headingIndexAt(headings, 0), -1);
  assert.equal(headingIndexAt(headings, doc.indexOf("Answer:")), 1);
  assert.equal(headingIndexAt(headings, doc.lastIndexOf("Answer:")), 2);
  assert.equal(headingIndexAt(headings, doc.indexOf("deep")), 3);
});

test("groupUnderHeadings puts identical passages under their own headings, in document order", () => {
  const headings = findHeadings(doc);
  const items = [
    { id: "second", at: doc.lastIndexOf("Answer:") },
    { id: "lost", at: null },
    { id: "first", at: doc.indexOf("Answer:") },
    { id: "top", at: 0 },
  ];
  const { sections, unplaced } = groupUnderHeadings(
    headings,
    items,
    (i) => i.at,
    false,
  );
  assert.deepEqual(
    sections.map((s) => [s.heading?.text ?? null, s.items.map((i) => i.id)]),
    [
      [null, ["top"]],
      ["Title", []],
      ["Q1. First?", ["first"]],
      ["Q2. Second?", ["second"]],
    ],
  );
  assert.deepEqual(
    unplaced.map((i) => i.id),
    ["lost"],
  );
});

test("groupUnderHeadings keeps the ancestors of a commented heading and, when asked, every heading", () => {
  const headings = findHeadings(doc);
  const items = [{ at: doc.indexOf("deep") }];
  const some = groupUnderHeadings(headings, items, (i) => i.at, false);
  assert.deepEqual(
    some.sections.map((s) => s.heading?.text),
    ["Title", "Q2. Second?", "Detail"],
  );
  const all = groupUnderHeadings(headings, items, (i) => i.at, true);
  assert.deepEqual(
    all.sections.map((s) => s.heading?.text),
    ["Title", "Q1. First?", "Q2. Second?", "Detail"],
  );
});

test("the commented-headings layout also keeps headings it is told to", () => {
  const hs = findHeadings("# T\n## A\ntext\n## B\n### B1\n## C\n");
  const { sections } = groupUnderHeadings(hs, [], () => null, false, (h) => h.text === "B1");
  assert.deepEqual(sections.map((s) => s.heading?.text), ["T", "B", "B1"]);
});
