import assert from "node:assert/strict";
import test from "node:test";

import {
  applyEdits,
  convertEdits,
  definitionsWithoutReference,
  findDefinitions,
  findReferences,
  forkEdits,
  isUsableMarkerCharacter,
  makeDefinition,
  makeReference,
  quoteOf,
  reattachEdits,
  relinkEdits,
  referencesWithoutDefinition,
  removalEdits,
  stripMarkers,
  type MarkerStyle,
} from "../src/core/footnotes";
import { parseHeadingLine } from "../src/core/headings";
import { wholeDocumentDefinition } from "../src/core/whole-document";

const REF: MarkerStyle = { form: "reference-link", character: "◊" };
const FOOT: MarkerStyle = { form: "footnote", character: "◊" };

const id = "t-20261124-abc123";
const link = "../vfcomments/plan/t-20261124-abc123.md";

const reflinkDoc = `# Plan

We hire three engineers[◊][${id}] this quarter.

[${id}]: ${link} "thread: three engineers"
`;

test("a reference-link marker and its definition are read as one thread", () => {
  const refs = findReferences(reflinkDoc);
  assert.equal(refs.length, 1);
  assert.equal(refs[0].id, id);
  assert.equal(refs[0].form, "reference-link");
  assert.equal(refs[0].text, "◊");
  const defs = findDefinitions(reflinkDoc);
  assert.equal(defs.length, 1);
  assert.equal(defs[0].form, "reference-link");
  assert.equal(defs[0].link, link);
  assert.equal(quoteOf(defs[0]), "three engineers");
  assert.deepEqual(referencesWithoutDefinition(reflinkDoc), []);
  assert.deepEqual(definitionsWithoutReference(reflinkDoc), []);
});

test("any short link text marks a thread; the id decides, not the character", () => {
  for (const text of ["◊", "†", "c", "💬", "note"]) {
    const doc = `words[${text}][${id}] more`;
    const refs = findReferences(doc);
    assert.equal(refs.length, 1, text);
    assert.equal(refs[0].text, text);
  }
  // Ordinary reference links and footnotes are not threads.
  assert.deepEqual(findReferences("see [docs][guide] and [^1]"), []);
});

test("both forms are read side by side in one document", () => {
  const doc = `A[^${id}] and B[◊][t-20261124-zzz999].

[^${id}]: [thread: "A"](a.md)
[t-20261124-zzz999]: b.md "thread: B"
`;
  assert.deepEqual(
    findReferences(doc).map((r) => [r.id, r.form]),
    [
      [id, "footnote"],
      ["t-20261124-zzz999", "reference-link"],
    ],
  );
  assert.deepEqual(
    findDefinitions(doc).map((d) => [d.id, d.form, d.link]),
    [
      [id, "footnote", "a.md"],
      ["t-20261124-zzz999", "reference-link", "b.md"],
    ],
  );
});

test("markers next to brackets, wikilinks and code are found exactly", () => {
  const doc = [
    `ends in a bracket [sic][◊][${id}] here`,
    `a [[wikilink text]][◊][t-20261124-wiki01] here`,
    `beside \`code\`[◊][t-20261124-code01] here`,
    `inside \`[◊][t-20261124-incode]\` code is example text`,
    `| cell words[◊][t-20261124-cell01] | other |`,
  ].join("\n");
  assert.deepEqual(
    findReferences(doc).map((r) => r.id),
    [id, "t-20261124-wiki01", "t-20261124-code01", "t-20261124-cell01"],
  );
});

test("stripping markers takes reference-link markers and their lines out", () => {
  const stripped = stripMarkers(reflinkDoc);
  assert.ok(!stripped.text.includes("◊"));
  assert.ok(!stripped.text.includes(`[${id}]:`));
  assert.ok(stripped.text.includes("three engineers this quarter"));
});

test("the writer follows the style", () => {
  assert.equal(makeReference(id, FOOT), `[^${id}]`);
  assert.equal(makeReference(id, REF), `[◊][${id}]`);
  assert.equal(
    makeReference(id, { form: "reference-link", character: "†" }),
    `[†][${id}]`,
  );
  assert.equal(
    makeDefinition(id, "three engineers", link, FOOT),
    `[^${id}]: [thread: "three engineers"](${link})`,
  );
  assert.equal(
    makeDefinition(id, "three engineers", link, REF),
    `[${id}]: ${link} "thread: three engineers"`,
  );
  assert.equal(
    wholeDocumentDefinition(id, link, REF),
    `[${id}]: ${link} "thread: on the whole document"`,
  );
});

test('a quote holding " is quoted without an escaped quote and read back intact', () => {
  const cases: Array<[string, string]> = [
    [`plain words`, `"thread: plain words"`],
    [`the "best" path`, `'thread: the "best" path'`],
    [`the "best" one's`, `(thread: the "best" one's)`],
    [`"a" b's (c)`, `"thread: \\"a\\" b's (c)"`],
    [`back\\slash`, `"thread: back\\\\slash"`],
  ];
  for (const [quote, title] of cases) {
    const line = makeDefinition(id, quote, link, REF);
    assert.equal(line, `[${id}]: ${link} ${title}`, quote);
    const def = findDefinitions(line)[0];
    assert.equal(def.link, link, quote);
    assert.equal(quoteOf(def), quote, quote);
  }
});

test("a link with a space is written in angle brackets and read back without them", () => {
  const spaced = "../vfcomments/2026-11-23 Revising/t-20261124-abc123.md";
  const line = makeDefinition(id, "x", spaced, REF);
  assert.equal(line, `[${id}]: <${spaced}> "thread: x"`);
  assert.equal(findDefinitions(line)[0].link, spaced);
});

test("a new marker takes the form of the thread's definition line", () => {
  const doc = `Words here.\n\n[${id}]: ${link} "thread: Words"\n`;
  const { edits } = reattachEdits(
    doc,
    5,
    id,
    makeDefinition(id, "Words", link, FOOT),
    FOOT,
  );
  assert.equal(applyEdits(doc, edits).split("\n")[0], `Words[◊][${id}] here.`);
});

test("a new comment in reference-link style writes both halves in that form", () => {
  const doc = "Words here.\n";
  const { edits } = reattachEdits(
    doc,
    5,
    id,
    makeDefinition(id, "Words", link, REF),
    REF,
  );
  assert.equal(
    applyEdits(doc, edits),
    `Words[◊][${id}] here.\n\n[${id}]: ${link} "thread: Words"\n`,
  );
});

test("removing a thread takes out a reference-link marker and its line", () => {
  const out = applyEdits(reflinkDoc, removalEdits(reflinkDoc, id));
  assert.equal(out, "# Plan\n\nWe hire three engineers this quarter.\n");
});

test("relinking keeps the reference-link form and its quote", () => {
  const out = applyEdits(
    reflinkDoc,
    relinkEdits(reflinkDoc, id, "../new/place.md"),
  );
  assert.ok(out.includes(`[${id}]: ../new/place.md "thread: three engineers"`));
});

test("forking keeps each marker's form and link text", () => {
  const fresh = "t-20261124-fork01";
  const out = applyEdits(
    reflinkDoc,
    forkEdits(
      reflinkDoc,
      id,
      fresh,
      makeDefinition(fresh, "three engineers", "f.md", FOOT),
    ),
  );
  assert.ok(out.includes(`engineers[◊][${fresh}] this`));
  assert.ok(out.includes(`[${fresh}]: f.md "thread: three engineers"`));
});

test("converting round-trips: footnotes to reference links and back", () => {
  const footnoteDoc = `# Plan

We hire three engineers[^${id}] this quarter, a "lean" team[^t-20261124-lean01].

[^${id}]: [thread: "three engineers"](${link})
[^t-20261124-lean01]: [thread: "a "lean" team"](l.md)
[^t-20261124-whole1]: [thread: "on the whole document"](w.md)
`;
  const asRefs = applyEdits(footnoteDoc, convertEdits(footnoteDoc, REF));
  assert.ok(asRefs.includes(`engineers[◊][${id}] this`));
  assert.ok(asRefs.includes(`[${id}]: ${link} "thread: three engineers"`));
  assert.ok(
    asRefs.includes(
      `[t-20261124-whole1]: w.md "thread: on the whole document"`,
    ),
  );
  assert.deepEqual(convertEdits(asRefs, REF), [], "already converted");
  const back = applyEdits(asRefs, convertEdits(asRefs, FOOT));
  assert.equal(back, footnoteDoc);
});

test("an ordinary footnote is never converted", () => {
  const doc = "Words[^1].\n\n[^1]: A note.\n";
  assert.deepEqual(convertEdits(doc, REF), []);
});

test("headings drop reference-link markers from their words", () => {
  assert.equal(parseHeadingLine(`## Plan[◊][${id}]`)?.text, "Plan");
});

test("marker characters: short, and nothing Markdown reads as syntax", () => {
  for (const ok of ["◊", "†", "c", "💬", "note"])
    assert.ok(isUsableMarkerCharacter(ok), ok);
  for (const bad of [
    "",
    "*",
    "_",
    "a]",
    "[",
    "`",
    "<",
    "!",
    "\\",
    "^",
    "nine char",
    " ◊",
  ])
    assert.ok(!isUsableMarkerCharacter(bad), bad);
});
