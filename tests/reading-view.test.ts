import assert from "node:assert/strict";
import test from "node:test";

import { passageStart, readingMarker, renderedPassage, threadIdFromLink } from "../src/core/reading-view";

test("a footnote-list link names its comment by the file it points at", () => {
  assert.equal(threadIdFromLink("../vfcomments/mixed/t-20261124-aaaa11.md"), "t-20261124-aaaa11");
  assert.equal(
    threadIdFromLink("../vfcomments/2026-11-23%20Revising%20the%20DR/t-20261123-z2uxdd.md"),
    "t-20261123-z2uxdd",
  );
  assert.equal(threadIdFromLink("t-20261124-aaaa11.md#entry"), "t-20261124-aaaa11");
});

test("a link to anything else is not a comment", () => {
  assert.equal(threadIdFromLink("../notes/other.md"), null);
  assert.equal(threadIdFromLink("https://example.com/t-review.md"), null);
  assert.equal(threadIdFromLink(""), null);
  assert.equal(threadIdFromLink(null), null);
});

test("the marker follows the marker display setting", () => {
  assert.equal(readingMarker("glyph", "open", false), "glyph");
  assert.equal(readingMarker("count", "open", false), "count");
  assert.equal(readingMarker("hidden", "open", false), "hide");
  assert.equal(readingMarker("source", "open", false), "leave");
});

test("a resolved comment's marker is hidden only when resolved comments are hidden", () => {
  assert.equal(readingMarker("glyph", "resolved", true), "hide");
  assert.equal(readingMarker("glyph", "resolved", false), "glyph");
  assert.equal(readingMarker("source", "resolved", true), "leave");
  assert.equal(readingMarker("glyph", null, true), "glyph");
});

test("a passage is found when it ends just before the marker", () => {
  assert.equal(passageStart("The quick brown fox", "quick brown fox"), 4);
  assert.equal(passageStart("Nobody knows why the dog was lazy", "the dog was lazy"), 17);
  assert.equal(passageStart("note", "note"), 0);
});

test("white space runs match any white space run", () => {
  assert.equal(passageStart("a  wrapped\nline", "wrapped line"), 3);
  assert.equal(passageStart("ends in a space ", "a space"), 8);
});

test("emphasis in the source may be missing from the rendered text", () => {
  const text = "this has bold inside it";
  assert.equal(passageStart(text, renderedPassage("has **bold** inside it")), 5);
  assert.equal(passageStart("say it in code", renderedPassage("in `code`")), 7);
});

test("links render as their text", () => {
  assert.equal(renderedPassage("see [[Some note|the note]] here"), "see the note here");
  assert.equal(renderedPassage("see [[Some note]] here"), "see Some note here");
  assert.equal(renderedPassage("see [the site](https://x.y) here"), "see the site here");
  assert.equal(renderedPassage("a \\* star"), "a * star");
});

test("anything else is no match, never a near one", () => {
  assert.equal(passageStart("the dog was lazy", "the cat was lazy"), null);
  assert.equal(passageStart("was lazy", "the dog was lazy"), null);
  assert.equal(passageStart("the dog was lazy, then", "the dog was lazy"), null);
  assert.equal(passageStart("anything", ""), null);
  assert.equal(passageStart("x", renderedPassage("![[pic.png]]")), null);
});
