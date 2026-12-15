import assert from "node:assert/strict";
import test from "node:test";

import {
  computeSelector,
  findAnchor,
  lineAtOffset,
  offsetOfLine,
} from "../src/core/anchor";

const doc =
  "D1 recommends Hilltop Bulletin, with Briefs as Sections, because the metaphor holds. Hilltop Bulletin, with Briefs as Sections is also the name of the chapter.";

test("computeSelector captures exact with bounded prefix and suffix", () => {
  const from = doc.indexOf("Hilltop");
  const to = from + "Hilltop Bulletin, with Briefs as Sections".length;
  const sel = computeSelector(doc, from, to, 8);
  assert.deepEqual(sel, {
    exact: "Hilltop Bulletin, with Briefs as Sections",
    prefix: "ommends ",
    suffix: ", becaus",
  });
});

test("computeSelector omits prefix at the start and suffix at the end of the document", () => {
  const sel = computeSelector("hello world", 0, 5);
  assert.equal(sel.prefix, undefined);
  assert.equal(sel.suffix, " world");
  const tail = computeSelector("hello world", 6, 11);
  assert.equal(tail.prefix, "hello ");
  assert.equal(tail.suffix, undefined);
});

test("computeSelector rejects a selection outside the document", () => {
  assert.throws(() => computeSelector("abc", 2, 9), RangeError);
});

test("findAnchor returns the only occurrence, and null when the words are gone", () => {
  const hit = findAnchor(doc, { exact: "because the metaphor" });
  assert.ok(hit);
  assert.equal(doc.slice(hit.from, hit.to), "because the metaphor");
  assert.equal(hit.ambiguous, false);
  assert.equal(findAnchor(doc, { exact: "Porchlight" }), null);
  assert.equal(findAnchor(doc, { exact: "" }), null);
});

test("findAnchor disambiguates repeated text by prefix and suffix", () => {
  const second = doc.lastIndexOf("Hilltop Bulletin, with Briefs as Sections");
  const hit = findAnchor(doc, {
    exact: "Hilltop Bulletin, with Briefs as Sections",
    prefix: "holds. ",
    suffix: " is also",
  });
  assert.ok(hit);
  assert.equal(hit.from, second);
  assert.equal(hit.ambiguous, false);
  const first = doc.indexOf("Hilltop Bulletin, with Briefs as Sections");
  const hit1 = findAnchor(doc, {
    exact: "Hilltop Bulletin, with Briefs as Sections",
    prefix: "recommends ",
    suffix: ", because",
  });
  assert.ok(hit1);
  assert.equal(hit1.from, first);
});

test("findAnchor reports ambiguity when context cannot decide", () => {
  const hit = findAnchor("x y x y", { exact: "x", prefix: "q", suffix: "q" });
  assert.ok(hit);
  assert.equal(hit.ambiguous, true);
  const decided = findAnchor("x y x z", { exact: "x", suffix: " z" });
  assert.ok(decided);
  assert.equal(decided.ambiguous, false);
  assert.equal(decided.from, 4);
});

test("lineAtOffset and offsetOfLine are 1-based and clamp past the last line", () => {
  const text = "one\ntwo\nthree";
  assert.equal(lineAtOffset(text, 0), 1);
  assert.equal(lineAtOffset(text, text.indexOf("two")), 2);
  assert.equal(lineAtOffset(text, text.length), 3);
  assert.equal(offsetOfLine(text, 1), 0);
  assert.equal(offsetOfLine(text, 3), text.indexOf("three"));
  assert.equal(offsetOfLine(text, 99), text.indexOf("three"));
});

test("findAnchor breaks a tie towards the recorded position and still reports the tie", () => {
  const text = "- note\n- note\n- note\n";
  const selector = { exact: "note", prefix: "- ", suffix: "\n" };
  assert.equal(findAnchor(text, selector)?.from, 2);
  const near = findAnchor(text, selector, offsetOfLine(text, 3));
  assert.equal(near?.from, text.lastIndexOf("note"));
  assert.equal(near?.ambiguous, true);
});

// The 2026-11-17 case: two table cells both reading "note", after a long
// padded cell, so each one's 32 characters of prefix are all padding and only
// the suffix (the next row's number) tells them apart. Then the table was
// re-padded: the last column grew from 11 to 28 and the suffixes' run of
// spaces with it. Compared character for character, both cells tie.
const pad = (cell: string) => cell.padEnd(64);
const narrow = [
  `| #   | ${pad("Notes")} | Your call |`,
  `| --- | ${"-".repeat(64)} | --------- |`,
  `| 1   | ${pad("Siri may have garbled it.")} | note      |`,
  `| 2   | ${pad("This may be half answered.")} | note      |`,
  `| 3   | ${pad("That makes this live.")} |           |`,
  "",
].join("\n");
const widened = narrow
  .replace(/ Your call \|/, " Your call                  |")
  .replace(/ --------- \|/, " -------------------------- |")
  .replace(/ note      \|/g, " note                       |")
  .replace(/ {11}\|\n$/, " ".repeat(28) + "|\n");

test("a passage in a table keeps its context when the table is re-padded", () => {
  const first = narrow.indexOf("note");
  const second = narrow.indexOf("note", first + 1);
  const forFirst = computeSelector(narrow, first, first + 4);
  const forSecond = computeSelector(narrow, second, second + 4);

  const hitFirst = findAnchor(widened, forFirst);
  const hitSecond = findAnchor(widened, forSecond);
  const wFirst = widened.indexOf("note");
  assert.deepEqual(hitFirst, { from: wFirst, to: wFirst + 4, ambiguous: false });
  assert.equal(hitSecond?.from, widened.indexOf("note", wFirst + 1));
  assert.equal(hitSecond?.ambiguous, false);
});
