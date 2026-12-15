import assert from "node:assert/strict";
import test from "node:test";

import { stripComments } from "../src/core/strip-comments";

const DOC = [
  "# Plan",
  "",
  "The dog was lazy[^t-k3x9p2]. It slept[^t-20261124-ab12cd] all day, said the vet[^1].",
  "",
  "Three tiers[^t-q7w2e9]: Free and Team.",
  "",
  "[^1]: An ordinary footnote.",
  "",
  '[^t-k3x9p2]: [thread: "The dog was lazy"](vfcomments/plan.md/t-k3x9p2.md)',
  '[^t-20261124-ab12cd]: [thread: "slept"](vfcomments/plan.md/t-20261124-ab12cd.md)',
  '[^t-q7w2e9]: [thread: "Three tiers"](vfcomments/plan.md/t-q7w2e9.md)',
  "",
].join("\n");

test("the whole document loses its markers and thread definitions, and keeps ordinary footnotes", () => {
  assert.equal(
    stripComments(DOC),
    [
      "# Plan",
      "",
      "The dog was lazy. It slept all day, said the vet[^1].",
      "",
      "Three tiers: Free and Team.",
      "",
      "[^1]: An ordinary footnote.",
      "",
    ].join("\n"),
  );
});

test("a footnote that only looks like a thread id stays", () => {
  const doc = "See the review[^t-review] and the note[^note].\n\n[^t-review]: Not a thread.\n[^note]: Nor this.\n";
  assert.equal(stripComments(doc), doc);
});

test("an undated id with no definition is not a thread and stays", () => {
  const doc = "A plain footnote[^t-k3x9p2] with no thread definition.\n";
  assert.equal(stripComments(doc), doc);
});

test("a selection is stripped as it sits in the document: an undated id is confirmed by a definition outside it", () => {
  const from = DOC.indexOf("The dog");
  const to = DOC.indexOf("all day") + "all day".length;
  assert.equal(stripComments(DOC, from, to), "The dog was lazy. It slept all day");
});

test("a selection holding definition lines drops them", () => {
  const from = DOC.indexOf("[^1]:");
  assert.equal(stripComments(DOC, from), "[^1]: An ordinary footnote.\n");
});

test("markers and definitions in code are example text and stay", () => {
  const doc = [
    "Real one[^t-k3x9p2].",
    "",
    "Inline `[^t-k3x9p2]` stays.",
    "",
    "```",
    "Fenced[^t-k3x9p2].",
    '[^t-k3x9p2]: [thread: "x"](vfcomments/a.md/t-k3x9p2.md)',
    "```",
    "",
    '[^t-k3x9p2]: [thread: "Real one"](vfcomments/a.md/t-k3x9p2.md)',
    "",
  ].join("\n");
  assert.equal(
    stripComments(doc),
    [
      "Real one.",
      "",
      "Inline `[^t-k3x9p2]` stays.",
      "",
      "```",
      "Fenced[^t-k3x9p2].",
      '[^t-k3x9p2]: [thread: "x"](vfcomments/a.md/t-k3x9p2.md)',
      "```",
      "",
    ].join("\n"),
  );
});

test("a selection inside a fence that starts above it is still code", () => {
  const doc = "```\nFenced[^t-20261124-ab12cd] text\n```\n";
  const from = doc.indexOf("Fenced");
  assert.equal(stripComments(doc, from, from + "Fenced[^t-20261124-ab12cd]".length), "Fenced[^t-20261124-ab12cd]");
});

test("CRLF text keeps its line breaks", () => {
  const doc = DOC.replace(/\n/g, "\r\n");
  assert.equal(
    stripComments(doc),
    "# Plan\r\n\r\nThe dog was lazy. It slept all day, said the vet[^1].\r\n\r\nThree tiers: Free and Team.\r\n\r\n[^1]: An ordinary footnote.\r\n",
  );
});

test("definitions between paragraphs leave one blank line, and none at the end", () => {
  const doc = 'One[^t-20261124-ab12cd].\n\n[^t-20261124-ab12cd]: [thread: "One"](x/t-20261124-ab12cd.md)\n\nTwo.';
  assert.equal(stripComments(doc), "One.\n\nTwo.");
});

test("a marker-character marker goes too", () => {
  const doc = 'Passage[•][t-20261124-ab12cd] here.\n\n[t-20261124-ab12cd]: vfcomments/a.md/t-20261124-ab12cd.md "thread: Passage"\n';
  assert.equal(stripComments(doc), "Passage here.\n");
});

test("text with no comments comes back unchanged", () => {
  const doc = "Nothing here.\n\n\n\nStill nothing.\n";
  assert.equal(stripComments(doc), doc);
});
