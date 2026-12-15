import assert from "node:assert/strict";
import test from "node:test";

import { codeRanges, fencedCodeRanges, inCode } from "../src/core/code-spans";
import {
  applyThreadInsertions,
  definitionInsertion,
  definitionsWithoutReference,
  findDefinitions,
  findReferences,
  makeDefinition,
  referencesWithoutDefinition,
  stripMarkers,
  threadInsertions,
} from "../src/core/footnotes";

const inside = (doc: string, needle: string, nth = 0) => {
  let at = -1;
  for (let i = 0; i <= nth; i++) at = doc.indexOf(needle, at + 1);
  return inCode(codeRanges(doc), at);
};

test("a backtick fence and a tilde fence are code, with any info string", () => {
  const doc = "a\n```markdown\nX\n```\nb\n~~~~ js\nY\n~~~~\nc\n";
  assert.equal(inside(doc, "X"), true);
  assert.equal(inside(doc, "Y"), true);
  assert.equal(inside(doc, "a"), false);
  assert.equal(inside(doc, "b\n"), false);
  assert.equal(inside(doc, "c\n"), false);
});

test("a fence closes only on the same character, at least as long", () => {
  const doc = "````\n```\nstill code\n~~~~\nstill code\n````\nout\n";
  assert.equal(inside(doc, "still code", 0), true);
  assert.equal(inside(doc, "still code", 1), true);
  assert.equal(inside(doc, "out"), false);
  assert.equal(fencedCodeRanges(doc).length, 1);
});

test("an unclosed fence runs to the end of the document", () => {
  const doc = "before\n```\ncode\nmore code";
  assert.equal(inside(doc, "more code"), true);
  assert.equal(inside(doc, "before"), false);
});

test("a fence in a blockquote or an indented list item is code", () => {
  const doc = "> ```\n> Q\n> ```\n\n- item\n  ```\n  R\n  ```\nS\n";
  assert.equal(inside(doc, "Q"), true);
  assert.equal(inside(doc, "R"), true);
  assert.equal(inside(doc, "S"), false);
});

test("inline code spans close on a run of the same length, within the paragraph", () => {
  const doc = "a `X` b ``Y ` Z`` c `unclosed\n\nd ` e";
  assert.equal(inside(doc, "X"), true);
  assert.equal(inside(doc, "Y"), true);
  assert.equal(inside(doc, "Z"), true);
  assert.equal(inside(doc, " c "), false);
  assert.equal(inside(doc, "unclosed"), false);
  assert.equal(inside(doc, " e"), false);
});

test("an escaped backtick opens no span", () => {
  const doc = "a \\`X` b";
  assert.equal(inside(doc, "X"), false);
});

// The shape that put every new definition inside a README's example block:
// a fenced example holding a marker and its definition line, with no real
// definitions after it.
const readme = `# Plugin

Comments attach to a passage[^t-20261123-real01].

## The format

\`\`\`markdown
We ship the beta on the first Monday of March[^t-20261122-k3x9p2], after the freeze.

[^t-20261122-k3x9p2]: [thread: "the first Monday of March"](vfcomments/plan/t-20261122-k3x9p2.md)
\`\`\`

Inline too: \`[^t-20261122-inline]\` is what a marker looks like.

## More

Text after the example.
`;

test("markers and definitions in code are example text, not threads", () => {
  assert.deepEqual(
    findReferences(readme).map((r) => r.id),
    ["t-20261123-real01"],
  );
  assert.deepEqual(findDefinitions(readme), []);
  // No problem cards: the example's marker has no definition and the
  // example's definition no marker, and neither is listed.
  assert.deepEqual(referencesWithoutDefinition(readme), ["t-20261123-real01"]);
  assert.deepEqual(definitionsWithoutReference(readme), []);
  // Stripping for anchors leaves code alone.
  assert.ok(stripMarkers(readme).text.includes("March[^t-20261122-k3x9p2]"));
});

test("a new definition goes at the end of the document, not after the example in a fence", () => {
  const definition = makeDefinition(
    "t-20261123-real01",
    "a passage",
    "../vfcomments/plugin/t-20261123-real01.md",
  );
  const ins = definitionInsertion(readme, definition);
  const out = readme.slice(0, ins.offset) + ins.text + readme.slice(ins.offset);
  assert.ok(out.endsWith(`Text after the example.\n\n${definition}\n`));
  assert.equal(findDefinitions(out).length, 1);
  // And a second comment's definition follows the first, still outside the fence.
  const second = makeDefinition("t-20261123-real02", "Text", "x.md");
  const to = out.indexOf("Text after") + "Text".length;
  const both = applyThreadInsertions(
    out,
    threadInsertions(out, to, "t-20261123-real02", second),
  );
  assert.ok(both.trimEnd().endsWith(second));
  assert.deepEqual(
    findDefinitions(both).map((d) => d.id),
    ["t-20261123-real01", "t-20261123-real02"],
  );
});
