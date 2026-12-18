import assert from "node:assert/strict";
import test from "node:test";

import { findHeadings } from "../src/core/headings";
import { headingKeys } from "../src/core/outline";
import { legacy } from "./legacy-rules";
import {
  DEFAULT_CLOSED_PATTERNS,
  DEFAULT_ITEM_PATTERNS,
  DEFAULT_ITEM_ROWS,
  DEFAULT_REVIEW_ITEM_RULES,
  MAX_TESTED_HEADING_LENGTH,
  NUMBERED_ITEM_PATTERN,
  type ReviewItemRules,
  describeHeadingVerdict,
  explainHeading,
  findReviewItems,
  markSeenByKey,
  seenItemAt,
} from "../src/core/review-items";

const line = (heading: string, rules = DEFAULT_REVIEW_ITEM_RULES) => {
  const d = describeHeadingVerdict(explainHeading(heading, rules));
  return `${d.label}${d.detail}`;
};
const BOX = " A ticked box under it would close it.";
const D_PATTERN = DEFAULT_ITEM_PATTERNS[0];
const Q_PATTERN = DEFAULT_ITEM_PATTERNS[1];
const CLOSED_PATTERN = DEFAULT_CLOSED_PATTERNS[0];

test("an open decision record names its item pattern and the ticked-box note", () => {
  assert.equal(
    line("D3. Where it lives · open"),
    `Open: the Open row's pattern ${D_PATTERN} matches it; the Closed row does not.${BOX}`,
  );
});

test("a decided decision record names the closing word and the closed pattern", () => {
  const v = explainHeading("D3. Where it lives · decided 2026-11-18", DEFAULT_REVIEW_ITEM_RULES);
  assert.equal(v.itemPattern, D_PATTERN);
  assert.equal(v.closedPattern, CLOSED_PATTERN);
  assert.equal(v.closingWord, "decided");
  assert.equal(
    line("D3. Where it lives · decided 2026-11-18"),
    `Closed: the Open row's pattern ${D_PATTERN} highlights it; the Closed row's word "decided" (pattern ${CLOSED_PATTERN}) closes it.`,
  );
});

test("a question is an item, and a two-word closing word is named whole", () => {
  assert.equal(
    line("Q1 · route likely memos?"),
    `Open: the Open row's pattern ${Q_PATTERN} matches it; the Closed row does not.${BOX}`,
  );
  assert.equal(explainHeading("Q2 · keep the cache · direction set", DEFAULT_REVIEW_ITEM_RULES).closingWord, "direction set");
});

test("a numbered heading is an item only when it ends in a state word", () => {
  assert.equal(
    line("01 · four sparks → #rpg · likely · open"),
    `Open: the Open row's word "open" (pattern ${NUMBERED_ITEM_PATTERN}) matches it; the Closed row does not.${BOX}`,
  );
  assert.equal(
    line("02 · a link → someday · done"),
    `Closed: the Open row's pattern ${NUMBERED_ITEM_PATTERN} highlights it; the Closed row's word "done" (pattern ${CLOSED_PATTERN}) closes it.`,
  );
  assert.equal(line("07 · a routed memo → #rpg · certain"), "Not highlighted: no pattern in the Open, Review or FYI row matches it.");
});

test("a heading no pattern matches is not an item", () => {
  assert.equal(line("D-day planning"), "Not highlighted: no pattern in the Open, Review or FYI row matches it.");
  assert.equal(line("   "), "Type or paste a heading to see how it is read.");
  assert.equal(describeHeadingVerdict(explainHeading("### The frame", DEFAULT_REVIEW_ITEM_RULES)).state, "none");
});

test("a leading # run, closing #s and thread markers are stripped as in a document", () => {
  const v = explainHeading("### D3. Where it lives[^t-20261118-where] · decided 2026-11-18 ##", DEFAULT_REVIEW_ITEM_RULES);
  assert.equal(v.text, "D3. Where it lives · decided 2026-11-18");
  assert.equal(v.closingWord, "decided");
  assert.equal(describeHeadingVerdict(v).state, "closed");
  // `#rpg` inside the words is a tag, not a heading marker.
  assert.equal(explainHeading("#rpg D1. x", DEFAULT_REVIEW_ITEM_RULES).text, "#rpg D1. x");
});

test("a custom pattern, its own closing words, and the ticked-box toggle", () => {
  const rules = legacy({
    itemPatterns: ["^ADR-\\d+:"],
    closedPatterns: ["\\[{closed}\\]\\s*$"],
    closingWords: ["accepted", "rejected"],
    tickedBoxCloses: false,
  });
  assert.equal(
    line("## ADR-007: Use PostgreSQL [accepted]", rules),
    'Closed: the Open row\'s pattern ^ADR-\\d+: highlights it; the Closed row\'s word "accepted" (pattern \\[{closed}\\]\\s*$) closes it.',
  );
  assert.equal(
    line("## ADR-010: Shard by region", rules),
    "Open: the Open row's pattern ^ADR-\\d+: matches it; the Closed row does not.",
  );
  assert.equal(line("D3. Where it lives · open", rules), "Not highlighted: no pattern in the Open, Review or FYI row matches it.");
  // A closed pattern that names no closing word is reported as the pattern alone.
  const plain = legacy({ itemPatterns: ["^ADR-\\d+:"], closedPatterns: ["\\(superseded\\)$"], closingWords: ["accepted", "rejected"], tickedBoxCloses: false });
  assert.equal(
    line("ADR-002: Old idea (superseded)", plain),
    "Closed: the Open row's pattern ^ADR-\\d+: highlights it; the Closed row's pattern \\(superseded\\)$ closes it.",
  );
});

test("invalid patterns are reported and left out, as under the pattern lists", () => {
  const v = explainHeading("D1. x", legacy({ closedPatterns: ["[bad", ...DEFAULT_CLOSED_PATTERNS] }));
  assert.deepEqual(v.errors.map((e) => e.pattern), ["[bad"]);
  assert.equal(describeHeadingVerdict(v).state, "open");
});

test("the test box and the documents agree on every heading of a document", () => {
  const doc = [
    "# A story",
    "### D1. Where it lives · decided 2026-11-18",
    "### D2. Who reads it · open",
    "### D4: What is kept",
    "### Q1 · route likely memos?",
    "### 01 · four sparks → #rpg · likely · open",
    "### 02 · a link → someday · done",
    "### 07 · a routed memo → #rpg · certain",
    "## 1 · Day one",
    "### D-day planning",
  ].join("\n");
  const rules = legacy({ tickedBoxCloses: false });
  const fromDoc = new Map(findReviewItems(doc, findHeadings(doc), rules).map((i) => [i.heading.text, (i.state === "open")]));
  for (const raw of doc.split("\n")) {
    const v = explainHeading(raw, rules);
    const state = describeHeadingVerdict(v).state;
    const expected = !fromDoc.has(v.text) ? "none" : fromDoc.get(v.text) ? "open" : "closed";
    assert.equal(state, expected, raw);
  }
});

/** A Review heading whose words are exactly `length` characters long. */
const reviewHeadingOf = (length: number) => {
  const tail = " · review";
  return "x".repeat(length - tail.length) + tail;
};

test("a heading longer than the cap is never an item, wherever headings are read", () => {
  const atCap = reviewHeadingOf(MAX_TESTED_HEADING_LENGTH);
  const overCap = reviewHeadingOf(MAX_TESTED_HEADING_LENGTH + 1);
  assert.equal(explainHeading(`## ${atCap}`, DEFAULT_REVIEW_ITEM_RULES).state, "review");
  const over = explainHeading(`## ${overCap}`, DEFAULT_REVIEW_ITEM_RULES);
  assert.equal(over.state, null);
  assert.equal(over.tooLong, true);
  assert.equal(over.text, overCap, "the verdict still shows the heading as typed");
  assert.match(describeHeadingVerdict(over).detail, new RegExp(`longer than ${MAX_TESTED_HEADING_LENGTH} characters`));

  const doc = `# Log\n\n## ${atCap}\n- [ ] seen\n\n## ${overCap}\n- [ ] seen\n`;
  const headings = findHeadings(doc);
  const keys = headingKeys(headings);
  assert.deepEqual(
    findReviewItems(doc, headings, DEFAULT_REVIEW_ITEM_RULES).map((i) => i.heading.from),
    [headings[1].from],
  );
  assert.ok(markSeenByKey(doc, keys[1], DEFAULT_REVIEW_ITEM_RULES));
  assert.equal(markSeenByKey(doc, keys[2], DEFAULT_REVIEW_ITEM_RULES), null);
  assert.equal(seenItemAt(doc, doc.indexOf(overCap) + overCap.length + 2, DEFAULT_REVIEW_ITEM_RULES), null);
});

test("a pattern that repeats a repeated group is refused on every path that reads headings", () => {
  // Refused, the pattern matches nothing; were it run, it would match this
  // short heading at once, so a lost guard fails here instead of hanging.
  const rules: ReviewItemRules = {
    rows: { ...DEFAULT_ITEM_ROWS, review: { patterns: ["(a+)+"], words: [] } },
    tickedBoxCloses: true,
  };
  const heading = "aaa";
  const verdict = explainHeading(`## ${heading}`, rules);
  assert.equal(verdict.state, null);
  assert.deepEqual(verdict.errors.map((e) => e.pattern), ["(a+)+"]);
  const doc = `# Log\n\n## ${heading}\n- [ ] seen\n`;
  const keys = headingKeys(findHeadings(doc));
  assert.equal(markSeenByKey(doc, keys[1], rules), null);
  assert.equal(seenItemAt(doc, doc.indexOf("- [ ] seen"), rules), null);
});
