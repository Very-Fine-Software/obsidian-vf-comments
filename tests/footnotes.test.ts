import assert from "node:assert/strict";
import test from "node:test";

import {
  applyEdits,
  applyInsertion,
  applyThreadInsertions,
  definitionsWithoutReference,
  forkEdits,
  mergeEdits,
  reattachEdits,
  definitionInsertion,
  findDefinitions,
  findReferences,
  isInHeading,
  makeDefinition,
  referenceInsertion,
  referencesWithoutDefinition,
  removalEdits,
  removalEditsForThreads,
  stripMarkers,
  threadIdsIn,
  threadInsertions,
} from "../src/core/footnotes";
import { definitionOnlyEdits, wholeDocumentDefinition } from "../src/core/whole-document";

const doc = `# Title

D1 recommends Hilltop Bulletin, with Briefs as Sections[^t-20261107-too-formal], because the metaphor holds.[^1]

Another paragraph.

[^1]: an ordinary footnote
[^t-20261107-too-formal]: [thread: "Hilltop Bulletin, with Briefs as Sections"](../../vfcomments/newsletter/t-20261107-too-formal.md)
`;

test("findReferences finds thread references and ignores ordinary footnotes and definitions", () => {
  const refs = findReferences(doc);
  assert.equal(refs.length, 1);
  assert.equal(refs[0].id, "t-20261107-too-formal");
  assert.equal(
    doc.slice(refs[0].from, refs[0].to),
    "[^t-20261107-too-formal]",
  );
});

test("a reference followed by a colon mid-line is still a reference", () => {
  const doc =
    "We launch with three tiers[^t-20261101-pricing-tiers]: Free, Team and Enterprise.\n\n[^t-20261101-pricing-tiers]: [thread: \"three tiers\"](../threads/x/t-20261101-pricing-tiers.md)\n";
  const refs = findReferences(doc);
  assert.equal(refs.length, 1);
  assert.equal(refs[0].from, doc.indexOf("[^t-"));
  assert.equal(findDefinitions(doc).length, 1);
  assert.equal(
    stripMarkers(doc).text.startsWith("We launch with three tiers: Free"),
    true,
  );
});

test("findDefinitions parses the label and link of thread definitions only", () => {
  const defs = findDefinitions(doc);
  assert.equal(defs.length, 1);
  assert.equal(defs[0].id, "t-20261107-too-formal");
  assert.equal(defs[0].label, 'thread: "Hilltop Bulletin, with Briefs as Sections"');
  assert.equal(
    defs[0].link,
    "../../vfcomments/newsletter/t-20261107-too-formal.md",
  );
  assert.ok(doc.slice(defs[0].from).startsWith("[^t-20261107-too-formal]: "));
  assert.equal(doc[defs[0].to], "\n");
});

test("threadIdsIn unions references and definitions", () => {
  const ids = threadIdsIn(doc + "\n[^t-20261108-orphan]: x\n");
  assert.deepEqual([...ids].sort(), [
    "t-20261107-too-formal",
    "t-20261108-orphan",
  ]);
});

test("makeDefinition labels with the shortened anchor and escapes brackets", () => {
  assert.equal(
    makeDefinition(
      "t-1-x",
      "Hilltop Bulletin, with Briefs as Sections",
      "../../threads/x/t-1-x.md",
    ),
    '[^t-1-x]: [thread: "Hilltop Bulletin, with Briefs as Sections"](../../threads/x/t-1-x.md)',
  );
  const long = makeDefinition("t-1-x", "a".repeat(100), "l.md");
  assert.ok(long.includes("…"));
  assert.ok(long.length < 100);
  assert.equal(
    makeDefinition("t-1-x", "see [this]", "l.md"),
    '[^t-1-x]: [thread: "see \\[this\\]"](l.md)',
  );
});

test("referenceInsertion hugs the passage, skipping trailing whitespace, and never changes it", () => {
  const text = "some words here  and more";
  const to = "some words here  ".length;
  const ins = referenceInsertion(text, to, "t-20261109-words");
  assert.equal(ins.offset, "some words here".length);
  assert.equal(
    applyInsertion(text, ins),
    "some words here[^t-20261109-words]  and more",
  );
});

test("definitionInsertion appends after the last thread definition when one exists", () => {
  const ins = definitionInsertion(
    doc,
    '[^t-20261109-new]: [thread: "x"](../../threads/e/t-20261109-new.md)',
  );
  const out = applyInsertion(doc, ins);
  const lines = out.trimEnd().split("\n");
  assert.equal(
    lines[lines.length - 1],
    '[^t-20261109-new]: [thread: "x"](../../threads/e/t-20261109-new.md)',
  );
  assert.ok(lines[lines.length - 2].startsWith("[^t-20261107-too-formal]:"));
  assert.equal(findDefinitions(out).length, 2);
});

test("definitionInsertion starts a definitions block at the end of a document without one", () => {
  const plain = "# T\n\nBody text.";
  const out = applyInsertion(
    plain,
    definitionInsertion(plain, '[^t-1-a]: [thread: "x"](t.md)'),
  );
  assert.equal(out, '# T\n\nBody text.\n\n[^t-1-a]: [thread: "x"](t.md)\n');
  const withNewline = "# T\n\nBody text.\n";
  const out2 = applyInsertion(
    withNewline,
    definitionInsertion(withNewline, "[^t-1-a]: x"),
  );
  assert.equal(out2, "# T\n\nBody text.\n\n[^t-1-a]: x\n");
  assert.equal(
    applyInsertion("", definitionInsertion("", "[^t-1-a]: x")),
    "[^t-1-a]: x\n",
  );
});

test("isInHeading is true on ATX heading lines only", () => {
  const text = "# Heading\n\nbody\n## Sub heading\nmore";
  assert.equal(isInHeading(text, 3), true);
  assert.equal(isInHeading(text, text.indexOf("body") + 2), false);
  assert.equal(isInHeading(text, text.indexOf("Sub")), true);
  assert.equal(isInHeading(text, text.indexOf("more")), false);
  assert.equal(isInHeading("#hashtag line", 3), false);
});

test("stripMarkers removes references and maps offsets both ways", () => {
  const text = "ab[^t-20261107-x]cd[^t-20261107-y]ef";
  const s = stripMarkers(text);
  assert.equal(s.text, "abcdef");
  assert.equal(s.toStripped(0), 0);
  assert.equal(s.toStripped(2), 2);
  assert.equal(s.toStripped(text.indexOf("cd")), 2);
  assert.equal(s.toStripped(text.indexOf("ef")), 4);
  assert.equal(s.toStripped(text.length), 6);
  assert.equal(s.toOriginal(2, "end"), 2);
  assert.equal(s.toOriginal(2, "start"), text.indexOf("cd"));
  assert.equal(s.toOriginal(3), text.indexOf("cd") + 1);
  assert.equal(s.toOriginal(4, "start"), text.indexOf("ef"));
  assert.equal(s.toOriginal(4, "end"), text.indexOf("cd") + 2);
  assert.equal(s.toOriginal(6), text.length);
  // round trip through an anchor spanning a marker: "cd" + "ef" in stripped text is one range
  const anchorFrom = s.toOriginal(2, "start");
  const anchorTo = s.toOriginal(6, "end");
  assert.equal(text.slice(anchorFrom, anchorTo), "cd[^t-20261107-y]ef");
  const plain = stripMarkers("no markers");
  assert.equal(plain.text, "no markers");
  assert.equal(plain.toOriginal(4), 4);
});

test("stripMarkers also removes definition lines, whose labels quote the anchors", () => {
  const doc =
    "Body kept.\n\n[^t-20261104-gone-passage]: [thread: \"a soft launch in December\"](../t.md)\n";
  const s = stripMarkers(doc);
  assert.equal(s.text, "Body kept.\n\n");
  assert.equal(s.text.includes("soft launch"), false);
  assert.equal(s.toOriginal(s.text.length, "end"), "Body kept.\n\n".length);
});

test("threadInsertions gives the marker and the definition as one edit of the same document", () => {
  const before = `Q1\n\nAnswer:[^t-20261116-answer]\n\nQ2\n\nAnswer:\n\n[^t-20261116-answer]: [thread: "Answer:"](a.md)\n`;
  const to = before.indexOf("Answer:\n\n[^") + "Answer:".length;
  const edits = threadInsertions(
    before,
    to,
    "t-20261116-answer-2",
    makeDefinition("t-20261116-answer-2", "Answer:", "b.md"),
  );
  const after = applyThreadInsertions(before, edits);
  assert.equal(
    after,
    `Q1\n\nAnswer:[^t-20261116-answer]\n\nQ2\n\nAnswer:[^t-20261116-answer-2]\n\n[^t-20261116-answer]: [thread: "Answer:"](a.md)\n[^t-20261116-answer-2]: [thread: "Answer:"](b.md)\n`,
  );
  assert.deepEqual(referencesWithoutDefinition(after), []);
});

test("threadInsertions on a document with no definitions and a selection at its very end", () => {
  const before = "Only line";
  const edits = threadInsertions(before, before.length, "t-20261116-only", "[^t-20261116-only]: [thread: \"Only line\"](o.md)");
  assert.equal(
    applyThreadInsertions(before, edits),
    'Only line[^t-20261116-only]\n\n[^t-20261116-only]: [thread: "Only line"](o.md)\n',
  );
});

test("referencesWithoutDefinition names a marker whose definition line is gone", () => {
  const broken = `Answer:[^t-20261116-answer]\n\nAnswer:[^t-20261116-answer-2] and again[^t-20261116-answer]\n\n[^t-20261116-answer-2]: [thread: "Answer:"](b.md)\n`;
  assert.deepEqual(referencesWithoutDefinition(broken), ["t-20261116-answer"]);
});

const DEF_A = '[^t-20261117-a]: [thread: "alpha"](x/t-20261117-a.md)';

test("definitionsWithoutReference names a definition whose marker is gone", () => {
  const whole = `alpha[^t-20261117-a] beta\n\n${DEF_A}\n`;
  assert.deepEqual(definitionsWithoutReference(whole), []);
  assert.deepEqual(
    definitionsWithoutReference(whole.replace("[^t-20261117-a] ", " ")),
    ["t-20261117-a"],
  );
});

test("mergeEdits folds touching edits into one and keeps the order they were given", () => {
  assert.deepEqual(
    mergeEdits([
      { from: 9, to: 9, text: "D" },
      { from: 2, to: 5, text: "" },
      { from: 5, to: 5, text: "R" },
      { from: 9, to: 9, text: "E" },
    ]),
    [
      { from: 2, to: 5, text: "R" },
      { from: 9, to: 9, text: "DE" },
    ],
  );
  assert.equal(applyEdits("0123456789", [{ from: 2, to: 5, text: "" }, { from: 8, to: 8, text: "x" }]), "01567x89");
});

test("reattachEdits moves a marker forwards or backwards as one set of edits", () => {
  const before = `alpha[^t-20261117-a] beta gamma\n\n${DEF_A}\n`;
  const forwards = reattachEdits(before, before.indexOf(" gamma"), "t-20261117-a", DEF_A);
  const moved = applyEdits(before, forwards.edits);
  assert.equal(moved, `alpha beta[^t-20261117-a] gamma\n\n${DEF_A}\n`);
  assert.equal(moved.slice(0, forwards.cursor), "alpha beta[^t-20261117-a]");

  const back = reattachEdits(moved, moved.indexOf(" beta"), "t-20261117-a", DEF_A);
  assert.equal(applyEdits(moved, back.edits), before);
  assert.equal(before.slice(0, back.cursor), "alpha[^t-20261117-a]");
});

test("reattachEdits on the passage the marker already follows changes nothing", () => {
  const before = `alpha[^t-20261117-a] beta\n\n${DEF_A}\n`;
  for (const to of [before.indexOf("[^"), before.indexOf(" beta")]) {
    const { edits, cursor } = reattachEdits(before, to, "t-20261117-a", DEF_A);
    assert.equal(applyEdits(before, edits), before);
    assert.equal(before.slice(0, cursor), "alpha[^t-20261117-a]");
  }
});

test("reattachEdits adds the definition line when the document has none, and only then", () => {
  const orphaned = "alpha beta\n";
  const { edits } = reattachEdits(orphaned, 5, "t-20261117-a", DEF_A);
  assert.equal(applyEdits(orphaned, edits), `alpha[^t-20261117-a] beta\n\n${DEF_A}\n`);

  const unmarked = `alpha beta\n\n${DEF_A}\n`;
  const again = reattachEdits(unmarked, 5, "t-20261117-a", DEF_A);
  assert.equal(applyEdits(unmarked, again.edits), `alpha[^t-20261117-a] beta\n\n${DEF_A}\n`);

  // Marker and definition both land at the very end of the document.
  const atEnd = reattachEdits("alpha", 5, "t-20261117-a", DEF_A);
  assert.equal(applyEdits("alpha", atEnd.edits), `alpha[^t-20261117-a]\n\n${DEF_A}\n`);
});

test("reattachEdits puts a marker inside a table cell without touching the row", () => {
  const table = `| 1 | note      |\n| 2 | note      |\n\n${DEF_A}\n`;
  const to = table.indexOf("note", table.indexOf("| 2")) + 4;
  const { edits } = reattachEdits(table, to, "t-20261117-a", DEF_A);
  assert.equal(
    applyEdits(table, edits),
    `| 1 | note      |\n| 2 | note[^t-20261117-a]      |\n\n${DEF_A}\n`,
  );
});

test("removalEdits takes a comment out and leaves the document it was before the comment", () => {
  const before = "# Title\n\nThe quick brown fox jumps.\n";
  const id = "t-20261118-the-quick";
  const definition = makeDefinition(id, "quick brown fox", "vfcomments/a/t-20261118-the-quick.md");
  const withComment = applyThreadInsertions(
    before,
    threadInsertions(before, before.indexOf(" jumps"), id, definition),
  );
  assert.notEqual(withComment, before);
  assert.equal(applyEdits(withComment, removalEdits(withComment, id)), before);
});

test("removalEdits leaves other comments, ordinary footnotes and the line breaks between definitions alone", () => {
  const id = "t-20261107-too-formal";
  const other = "t-20261107-another";
  const two = doc.replace("Another paragraph.", `Another paragraph.[^${other}]`) +
    `[^${other}]: [thread: "Another paragraph."](x/${other}.md)\n`;
  const removed = applyEdits(two, removalEdits(two, id));
  assert.equal(findReferences(removed).length, 1);
  assert.deepEqual(findDefinitions(removed).map((d) => d.id), [other]);
  assert.ok(removed.includes("[^1]: an ordinary footnote\n[^t-20261107-another]:"), "no blank line left behind");
  assert.ok(removed.includes("holds.[^1]"));

  const middle = applyEdits(two, removalEdits(two, other));
  assert.deepEqual(findDefinitions(middle).map((d) => d.id), [id]);
  assert.ok(middle.endsWith("too-formal.md)\n"));
});

test("removalEdits removes whichever half is there, and every marker of the comment", () => {
  const id = "t-20261107-too-formal";
  const markerOnly = "One[^t-20261107-too-formal] two[^t-20261107-too-formal].\n";
  assert.equal(applyEdits(markerOnly, removalEdits(markerOnly, id)), "One two.\n");
  const definitionOnly = `Text.\n\n[^${id}]: [thread: "x"](a.md)`;
  assert.equal(applyEdits(definitionOnly, removalEdits(definitionOnly, id)), "Text.");
  const first = `[^${id}]: [thread: "x"](a.md)\nText.\n`;
  assert.equal(applyEdits(first, removalEdits(first, id)), "Text.\n");
  assert.deepEqual(removalEdits("No comments here.\n", id), []);
});

test("removalEditsForThreads takes several comments out in one go and gives back the document they were added to", () => {
  const before = "# Plan\n\nAlpha line here.\n\nBeta line here.\n\nGamma line here.\n";
  const ids = ["t-20261206-alpha", "t-20261206-beta", "t-20261206-gamma"];
  let text = before;
  for (const [i, word] of ["Alpha", "Beta", "Gamma"].entries()) {
    const end = text.indexOf(`${word} line`) + word.length;
    text = applyThreadInsertions(
      text,
      threadInsertions(text, end, ids[i], makeDefinition(ids[i], word, `vfcomments/plan/${ids[i]}.md`)),
    );
  }
  // A comment on the whole document: a definition line with no marker.
  text = applyEdits(
    text,
    definitionOnlyEdits(text, "t-20261206-whole", wholeDocumentDefinition("t-20261206-whole", "vfcomments/plan/t-20261206-whole.md")),
  );
  assert.equal(findDefinitions(text).length, 4);
  const all = new Set([...ids, "t-20261206-whole"]);
  assert.equal(applyEdits(text, removalEditsForThreads(text, all)), before);
});

test("removalEditsForThreads keeps a thread it is not given, its line and the blank line before the definitions", () => {
  const doc = [
    "One[^t-20261206-aaaaaa] two[^t-20261206-bbbbbb] three[^t-20261206-cccccc].",
    "",
    '[^t-20261206-aaaaaa]: [thread: "One"](a.md)',
    '[^t-20261206-bbbbbb]: [thread: "two"](b.md)',
    '[^t-20261206-cccccc]: [thread: "three"](c.md)',
    "",
  ].join("\n");
  const kept = applyEdits(doc, removalEditsForThreads(doc, new Set(["t-20261206-aaaaaa", "t-20261206-cccccc"])));
  assert.equal(
    kept,
    'One two[^t-20261206-bbbbbb] three.\n\n[^t-20261206-bbbbbb]: [thread: "two"](b.md)\n',
  );
});

test("removalEditsForThreads handles definitions from the first line on, and touching markers", () => {
  const doc = '[^t-20261206-aaaaaa]: [thread: "x"](a.md)\n[^t-20261206-bbbbbb]: [thread: "y"](b.md)\nText[^t-20261206-aaaaaa][^t-20261206-bbbbbb].\n';
  assert.equal(
    applyEdits(doc, removalEditsForThreads(doc, new Set(["t-20261206-aaaaaa", "t-20261206-bbbbbb"]))),
    "Text.\n",
  );
  assert.deepEqual(removalEditsForThreads("No comments.\n", new Set(["t-20261206-aaaaaa"])), []);
});

test("forkEdits renames every marker and replaces the definition line, nothing else", () => {
  const doc = [
    "One[^t-20261122-aaaaaa] and again[^t-20261122-aaaaaa], other[^t-20261122-bbbbbb].",
    "",
    '[^t-20261122-aaaaaa]: [thread: "One"](vfcomments/a/t-20261122-aaaaaa.md)',
    '[^t-20261122-bbbbbb]: [thread: "other"](vfcomments/a/t-20261122-bbbbbb.md)',
    "",
  ].join("\n");
  const def = '[^t-20261123-cccccc]: [thread: "One"](vfcomments/a 1/t-20261123-cccccc.md)';
  const out = applyEdits(doc, forkEdits(doc, "t-20261122-aaaaaa", "t-20261123-cccccc", def));
  assert.equal(
    out,
    [
      "One[^t-20261123-cccccc] and again[^t-20261123-cccccc], other[^t-20261122-bbbbbb].",
      "",
      def,
      '[^t-20261122-bbbbbb]: [thread: "other"](vfcomments/a/t-20261122-bbbbbb.md)',
      "",
    ].join("\n"),
  );
  assert.deepEqual(forkEdits(doc, "t-20261122-zzzzzz", "t-x", def), []);
});

test("ids without a date: a comment only when its definition links to <id>.md", () => {
  const doc = [
    "A comment here[^t-k3x9p2] and one with words[^t-dog-was-lazy-a1b2c3].",
    "Real footnotes: one[^t-review], two[^t-1], three[^t-a1b2c3].",
    "",
    '[^t-k3x9p2]: [thread: "A comment here"](../vfcomments/doc/t-k3x9p2.md)',
    '[^t-dog-was-lazy-a1b2c3]: [thread: "with words"](../vfcomments/doc/t-dog-was-lazy-a1b2c3.md)',
    "[^t-review]: Just a note.",
    "[^t-1]: Another.",
    "[^t-a1b2c3]: Someone's own footnote, shaped like an id.",
  ].join("\n");
  assert.deepEqual(
    findReferences(doc).map((r) => r.id),
    ["t-k3x9p2", "t-dog-was-lazy-a1b2c3"],
  );
  assert.deepEqual(
    findDefinitions(doc).map((d) => d.id),
    ["t-k3x9p2", "t-dog-was-lazy-a1b2c3"],
  );
});

test("dated ids, old and new, need no confirming link", () => {
  const doc = "x[^t-20261122-k3x9p2] y[^t-20261107-too-formal]\n\n[^t-20261122-k3x9p2]: broken\n";
  assert.deepEqual(
    findReferences(doc).map((r) => r.id),
    ["t-20261122-k3x9p2", "t-20261107-too-formal"],
  );
});

test("a selection ending inside an inline code span gets its marker after the span", () => {
  const doc = "| `tclaude` | Keep |\n";
  const inside = doc.indexOf("tclaude") + "tclaude".length;
  const r = referenceInsertion(doc, inside, "t-abc123");
  assert.equal(r.offset, doc.indexOf("` |") + 1);
  // Ending on the closing backtick already is after the span.
  assert.equal(referenceInsertion(doc, inside + 1, "t-abc123").offset, inside + 1);
});

test("a marker never moves out of a fenced block by the inline rule", () => {
  const doc = "```\ncode here\n```\n";
  const r = referenceInsertion(doc, doc.indexOf("here") + 4, "t-abc123");
  assert.equal(r.offset, doc.indexOf("here") + 4);
});
