import assert from "node:assert/strict";
import test from "node:test";

import { computeSelector, findAnchor } from "../src/core/anchor";
import { DO_AS_RECOMMENDED, findAnswerBox } from "../src/core/answer-box";

const doc = `# Story

## Decision records

### D1. Where it lives · open

**Recommended:** option 1, because it is simple.

- [ ] do as recommended
- [ ] decline

### D2. What it is called · open

**Recommended:** option 2.

- [x] do as recommended
- [ ] decline

### D3. No boxes yet · open

Some text.

\`\`\`markdown
### D9. A template
- [ ] do as recommended
\`\`\`
`;

test("finds the unticked box of the record the cursor is in", () => {
  const box = findAnswerBox(doc, doc.indexOf("it is simple"));
  assert.ok(box);
  assert.equal(box.ticked, false);
  assert.equal(box.declined, false);
  assert.equal(box.heading, "D1. Where it lives · open");
  assert.equal(doc.charAt(box.boxOffset), " ");
  assert.equal(doc.slice(box.textFrom, box.textTo), DO_AS_RECOMMENDED);
});

test("the cursor on the heading line itself counts as inside the record", () => {
  const box = findAnswerBox(doc, doc.indexOf("### D2"));
  assert.ok(box);
  assert.equal(box.ticked, true);
  assert.equal(doc.charAt(box.boxOffset), "x");
});

test("a record with no box, or a box only inside fenced code, has none", () => {
  assert.equal(findAnswerBox(doc, doc.indexOf("Some text")), null);
  assert.equal(findAnswerBox(doc, doc.indexOf("A template")), null);
});

test("a ticked decline box is reported", () => {
  const d = "### D1. X · open\n\n- [ ] do as recommended\n- [x] decline\n";
  const box = findAnswerBox(d, 0);
  assert.ok(box);
  assert.equal(box.declined, true);
});

test("a deeper sub-heading stays inside the record", () => {
  const d = "### D1. X · open\n\n#### Options\n\nmore\n\n- [ ] do as recommended\n";
  assert.ok(findAnswerBox(d, 0));
  assert.equal(findAnswerBox("no headings\n- [ ] do as recommended\n", 0), null);
});

test("a record without a box never borrows a sibling's box", () => {
  const d = "## Records\n\n### D1. X · open\n\n- [ ] do as recommended\n\n### D2. Y · open\n\nbody\n";
  assert.equal(findAnswerBox(d, d.indexOf("body")), null);
});

test("an anchor on the second record's box words stays there after a Decided line is appended", () => {
  const rec = (n: number, why: string) =>
    `### D${n}. Choice ${n} · open\n\n**Recommended:** option 1, because ${why}.\n\n- [x] do as recommended\n- [ ] decline\n\n`;
  const d = rec(1, "it is cheap") + rec(2, "it is quick");
  const box = findAnswerBox(d, d.indexOf("it is quick"));
  assert.ok(box);
  const selector = computeSelector(d, box.textFrom, box.textTo);
  const later = d.replace(
    "- [ ] decline\n\n### D2",
    "- [ ] decline\n\n**Decided 2026-11-16:** option 1\n\n### D2",
  ) + "**Decided 2026-11-16:** option 1\n";
  const hit = findAnchor(later, selector);
  assert.ok(hit);
  assert.equal(hit.ambiguous, false);
  assert.ok(hit.from > later.indexOf("### D2"));
});
