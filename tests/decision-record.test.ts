import assert from "node:assert/strict";
import test from "node:test";

import {
  DECLINE,
  DO_AS_RECOMMENDED,
  findAnswerBox,
} from "../src/core/answer-box";
import {
  TITLE_PLACEHOLDER,
  decisionRecordTemplate,
  insertDecisionRecord,
  nextDecisionNumber,
} from "../src/core/decision-record";
import { findHeadings } from "../src/core/headings";
import {
  DEFAULT_REVIEW_ITEM_RULES,
  findReviewItems,
} from "../src/core/review-items";

function apply(doc: string, offset: number) {
  const ins = insertDecisionRecord(doc, offset);
  const out = doc.slice(0, ins.from) + ins.text + doc.slice(ins.to);
  return { out, selected: out.slice(ins.selectFrom, ins.selectTo), ins };
}

test("the next number is one more than the highest D heading, ignoring fenced code and prose", () => {
  assert.equal(nextDecisionNumber(""), 1);
  assert.equal(
    nextDecisionNumber("# Plan\n\nD7. in prose is not a record\n"),
    1,
  );
  const doc = [
    "# Plan",
    "### D1. First · decided 2026-01-02",
    "### D4: Fourth · open",
    "```markdown",
    "### D9. A template inside a fence",
    "```",
    "## Q2 · a question",
  ].join("\n");
  assert.equal(nextDecisionNumber(doc), 5);
});

test("the template is an open record that the open-item rules and the Agree command both recognise", () => {
  const record = decisionRecordTemplate(3);
  assert.ok(record.startsWith(`### D3. ${TITLE_PLACEHOLDER} · open\n`));
  const lines = record.split("\n");
  assert.deepEqual(lines.slice(-2), [
    `- [ ] ${DO_AS_RECOMMENDED}`,
    `- [ ] ${DECLINE}`,
  ]);
  assert.ok(
    !record.includes("**Decided"),
    "an open record has no Decided line",
  );
  assert.ok(
    !/<[a-z]/i.test(record),
    "no angle-bracket placeholders a renderer would swallow",
  );
  const items = findReviewItems(
    record,
    findHeadings(record),
    DEFAULT_REVIEW_ITEM_RULES,
  );
  assert.equal(items.length, 1);
  assert.equal((items[0].state === "open"), true);
  const box = findAnswerBox(record, record.length - 1);
  assert.ok(box && !box.ticked && !box.declined);
});

test("in an empty document the record is the whole document and the title is selected", () => {
  const { out, selected } = apply("", 0);
  assert.equal(out, decisionRecordTemplate(1) + "\n");
  assert.equal(selected, TITLE_PLACEHOLDER);
});

test("mid-paragraph the record goes after the paragraph, with blank lines around it", () => {
  const doc = "# Plan\n\nFirst line of a paragraph\nsecond line.\nNext para";
  const doc2 = doc.replace("\nNext para", "\n\nNext para");
  const { out, selected } = apply(doc2, doc2.indexOf("line of"));
  assert.equal(
    out,
    "# Plan\n\nFirst line of a paragraph\nsecond line.\n\n" +
      decisionRecordTemplate(1) +
      "\n\nNext para",
  );
  assert.equal(selected, TITLE_PLACEHOLDER);
});

test("at the end of a document without a final newline, the record gets one", () => {
  const doc = "### D2. Earlier · open\n\nSome text";
  const { out, selected } = apply(doc, doc.length);
  assert.equal(out, doc + "\n\n" + decisionRecordTemplate(3) + "\n");
  assert.equal(selected, TITLE_PLACEHOLDER);
});

test("on a blank line between paragraphs the record takes that line and keeps one blank line each side", () => {
  const doc = "Above.\n\n\n\nBelow.\n";
  const { out } = apply(doc, "Above.\n\n".length);
  assert.equal(
    out,
    "Above.\n\n" + decisionRecordTemplate(1) + "\n\nBelow.\n",
  );
  const tight = "Above.\n   \nBelow.\n";
  assert.equal(
    apply(tight, "Above.\n".length).out,
    "Above.\n\n" + decisionRecordTemplate(1) + "\n\nBelow.\n",
  );
});

test("on a heading line the record goes below the heading", () => {
  const doc = "## Decision records\n\n### D1. A · open\n";
  const { out } = apply(doc, 3);
  assert.ok(out.startsWith("## Decision records\n\n### D2. Title · open\n"));
  assert.ok(out.endsWith("- [ ] decline\n\n### D1. A · open\n"));
});
