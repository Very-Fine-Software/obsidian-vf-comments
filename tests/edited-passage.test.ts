import assert from "node:assert/strict";
import test from "node:test";

import { computeSelector } from "../src/core/anchor";
import {
  EDITED_PASSAGE_HARD_CAP,
  blockStartBefore,
  editedPassageRange,
  findEditedPassage,
  firstMarkers,
} from "../src/core/edited-passage";
import { findReferences, stripMarkers } from "../src/core/footnotes";

/**
 * Build a case: `before` is the document when the comment was made, with the
 * passage in «guillemets»; `after` is the edited document, with ¦ where the
 * marker is. Returns the passage the finder picks in `after`.
 */
function edited(before: string, after: string): string | null {
  const from = before.indexOf("«");
  const to = before.indexOf("»") - 1;
  const clean = before.replace("«", "").replace("»", "");
  const selector = computeSelector(clean, from, to);
  const marker = after.indexOf("¦");
  const text = after.slice(0, marker) + after.slice(marker + 1);
  const span = editedPassageRange(text, marker, selector);
  return span ? text.slice(span.from, span.to) : null;
}

test("a word changed in the middle: the passage runs from its old beginning to the marker", () => {
  assert.equal(
    edited(
      "Intro. «The quick brown fox jumps» over the dog.",
      "Intro. The quick red fox jumps¦ over the dog.",
    ),
    "The quick red fox jumps",
  );
});

test("words added at the end are inside the passage, up to the marker", () => {
  assert.equal(
    edited(
      "Before. «Ship it on Monday» and tell the team.",
      "Before. Ship it on Monday after the review¦ and tell the team.",
    ),
    "Ship it on Monday after the review",
  );
});

test("the first word changed: the passage starts after the text that stood before it", () => {
  assert.equal(
    edited(
      "D1 recommends «Hilltop Bulletin, with Briefs» because the name fits.",
      "D1 recommends Porchlight Bulletin, with Briefs¦ because the name fits.",
    ),
    "Porchlight Bulletin, with Briefs",
  );
});

test("beginning and prefix both gone: the start of the sentence", () => {
  assert.equal(
    edited(
      "First sentence here. Old words «we said once» then more.",
      "First sentence here. Entirely new words we wrote now¦ then more.",
    ),
    "Entirely new words we wrote now",
  );
});

test("nothing recognisable and no sentence break: the start of the block", () => {
  assert.equal(
    edited(
      "# Title\n\nalpha «beta gamma» delta",
      "# Title\n\nzeta eta theta¦ delta",
    ),
    "zeta eta theta",
  );
});

test("never crosses a blank line", () => {
  assert.equal(
    edited(
      "One paragraph «that goes on» here.\n\nNext.",
      "One paragraph that goes\n\nand on now¦ here.\n\nNext.",
    ),
    "and on now",
  );
});

test("never crosses a heading line", () => {
  assert.equal(
    edited(
      "## Heading\n«Under the heading» text.",
      "## Heading\nCompletely changed¦ text.",
    ),
    "Completely changed",
  );
});

test("a list item is a block of its own, from after its bullet", () => {
  assert.equal(
    edited(
      "- first item\n- «second item text» end\n- third",
      "- first item\n- other words entirely¦ end\n- third",
    ),
    "other words entirely",
  );
  assert.equal(
    edited(
      "- [ ] first\n- [ ] «the task to do» now",
      "- [ ] first\n- [ ] a changed task¦ now",
    ),
    "a changed task",
  );
});

test("a list item's continuation line belongs to the item", () => {
  assert.equal(
    edited(
      "- item «that wraps\n  onto a second» line",
      "- item that wraps\n  onto another¦ line",
    ),
    "that wraps\n  onto another",
  );
});

test("in a table row, only the marker's cell", () => {
  assert.equal(
    edited(
      "| a | b |\n| --- | --- |\n| one | «cell text here» |",
      "| a | b |\n| --- | --- |\n| one | changed text¦ |",
    ),
    "changed text",
  );
});

test("in a blockquote, the quote marks start nothing and the quote's lines are one block", () => {
  assert.equal(
    edited(
      "> Quoted «line one\n> and line two» end",
      "> Quoted line one\n> and also two¦ end",
    ),
    "line one\n> and also two",
  );
  assert.equal(
    edited(
      "> first\n>\n> «second part» tail",
      "> first\n>\n> other words¦ tail",
    ),
    "other words",
  );
});

test("a passage over several paragraphs: only the marker's paragraph", () => {
  assert.equal(
    edited(
      "Intro.\n\n«Para one text.\n\nPara two goes here» after.",
      "Intro.\n\nPara one text.\n\nPara two went elsewhere¦ after.",
    ),
    "Para two went elsewhere",
  );
});

test("a marker at the start of its block has no passage", () => {
  assert.equal(edited("Text «here» now.\n\nNext", "Text\n\n¦here now."), null);
  assert.equal(edited("Text «here» now.", "   ¦ now."), null);
});

test("spaces before the marker are left out of the passage", () => {
  assert.equal(
    edited("Lead. «Some words here» tail", "Lead. Some words there   ¦ tail"),
    "Some words there",
  );
});

test("of several matches of the beginning, the one where the passage would start", () => {
  // "Note that" appears twice; the old passage was the second sentence.
  assert.equal(
    edited(
      "Note that A holds. «Note that B holds» for now.",
      "Note that A holds. Note that B mostly holds¦ for now.",
    ),
    "Note that B mostly holds",
  );
});

test("the cap: a long block is cut, and the cut starts at a word", () => {
  const filler = "word ".repeat(1000);
  const before = `${filler}Zed «xyzzy plugh» end`;
  const after = `${filler}Qed qq rr ss¦ end`;
  const got = edited(before, after);
  assert.ok(got !== null);
  assert.ok(got.length <= 211, `got ${got.length} chars`);
  assert.match(got, /^word /);
  assert.ok(got.endsWith("qq rr ss"));
  assert.ok(EDITED_PASSAGE_HARD_CAP >= 211);
});

test("a short passage that kept its first letters only by chance still ends at the marker", () => {
  assert.equal(edited("See «BRAT» here.", "See BRAWL¦ here."), "BRAWL");
});

test("blockStartBefore stops at a fence line above", () => {
  const text = "```\ncode\n```\nafter the fence";
  assert.equal(blockStartBefore(text, text.length), text.indexOf("after"));
});

/** The document-level finder: real markers, stripped as the pane strips them. */
function inDocument(doc: string, id: string, exact: string, prefix?: string): string | null | undefined {
  const stripped = stripMarkers(doc);
  const found = findEditedPassage(stripped, firstMarkers(findReferences(doc)), id, { exact, prefix });
  if (!found) return undefined;
  return found.range ? doc.slice(found.range.from, found.range.to) : null;
}

test("in a document: the passage ends right before its own marker", () => {
  const doc = "Lead. Ship it on Tuesday[^t-20261123-aaaaaa] now.\n\n[^t-20261123-aaaaaa]: [thread: \"x\"](x.md)\n";
  assert.equal(inDocument(doc, "t-20261123-aaaaaa", "Ship it on Monday"), "Ship it on Tuesday");
});

test("in a document: another thread's marker inside the passage stays inside it", () => {
  const doc = "Lead. Ship it[^t-20261123-bbbbbb] on Tuesday[^t-20261123-aaaaaa] now.";
  assert.equal(
    inDocument(doc, "t-20261123-aaaaaa", "Ship it on Monday"),
    "Ship it[^t-20261123-bbbbbb] on Tuesday",
  );
});

test("in a document: two markers side by side each end their own passage", () => {
  const doc = "Lead. Ship it on Tuesday[^t-20261123-aaaaaa][^t-20261123-bbbbbb] now.";
  assert.equal(inDocument(doc, "t-20261123-aaaaaa", "Ship it on Monday"), "Ship it on Tuesday");
  assert.equal(inDocument(doc, "t-20261123-bbbbbb", "Ship it on Monday"), "Ship it on Tuesday");
});

test("in a document: a marker only in code is no marker, so the comment is not found", () => {
  const doc = "Lead text.\n\n```\nShip it[^t-20261123-aaaaaa]\n```\n\nAnd `Ship it[^t-20261123-aaaaaa]` inline.";
  assert.equal(inDocument(doc, "t-20261123-aaaaaa", "Ship it on Monday"), undefined);
});

test("in a document: no marker, no passage", () => {
  assert.equal(inDocument("Nothing here.", "t-20261123-aaaaaa", "Nothing"), undefined);
});

test("in a document: a marker at the start of a paragraph is found but has no passage", () => {
  const doc = "Lead.\n\n[^t-20261123-aaaaaa] after.";
  assert.equal(inDocument(doc, "t-20261123-aaaaaa", "Ship it"), null);
});
