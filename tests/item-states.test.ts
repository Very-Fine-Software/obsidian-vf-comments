import assert from "node:assert/strict";
import test from "node:test";

import { findHeadings } from "../src/core/headings";
import { itemIsStop, walkStops } from "../src/core/jump";
import { foldSummary, headingKeys } from "../src/core/outline";
import {
  DEFAULT_CLOSED_PATTERNS,
  DEFAULT_CLOSING_WORDS,
  DEFAULT_ITEM_PATTERNS,
  NUMBERED_ITEM_PATTERN,
  LETTERED_ITEM_PATTERN,
  DEFAULT_ITEM_ROWS,
  DEFAULT_OPEN_WORDS,
  DEFAULT_REVIEW_ITEM_RULES,
  SEEN_CLOSING_WORDS,
  type ReviewItemRules,
  countItemStates,
  describeHeadingVerdict,
  explainHeading,
  findReviewItems,
  isThreadFileText,
  itemCountParts,
  markSeenByKey,
  markSeenEdit,
  migrateItemRows,
  seenItemAt,
  waitsOnOthers,
} from "../src/core/review-items";
import { legacy } from "./legacy-rules";

const RULES = DEFAULT_REVIEW_ITEM_RULES;
const states = (doc: string, rules: ReviewItemRules = RULES) =>
  findReviewItems(doc, findHeadings(doc), rules).map((i) => `${i.heading.text} = ${i.state}`);
const apply = (doc: string, edit: { from: number; to: number; insert: string }) =>
  doc.slice(0, edit.from) + edit.insert + doc.slice(edit.to);
const verdict = (heading: string, rules: ReviewItemRules = RULES) => {
  const d = describeHeadingVerdict(explainHeading(heading, rules));
  return `${d.label}${d.detail}`;
};

test("a heading ending in a review or FYI word is an item in that state", () => {
  const doc = [
    "# Done without you",
    "## 2026-11-24 · review",
    "- [ ] seen",
    "## 2026-11-23 · fyi",
    "## 2026-11-22 · FYI",
    "- [x] seen",
    "## 2026-11-21 · review",
    "- [x] seen",
    "## 2026-11-20",
    "## A plain heading about a review",
    "## Notes · done",
  ].join("\n");
  assert.deepEqual(states(doc), [
    "2026-11-24 · review = review",
    "2026-11-23 · fyi = fyi",
    "2026-11-22 · FYI = closed",
    "2026-11-21 · review = closed",
  ]);
});

test("a bet is an FYI item: the writer's own call, listed, never waited on", () => {
  const doc = [
    "### D11. Blocks, tackles and getting away · bet",
    "### D13. Players play both ways · bet, pending D26",
    "### D2. The scoring · review",
    "### D23. One ball or two? · open",
    "### D12. The defense · Bet",
    "- [x] seen",
  ].join("\n");
  assert.deepEqual(states(doc), [
    "D11. Blocks, tackles and getting away · bet = fyi",
    "D13. Players play both ways · bet, pending D26 = fyi",
    "D2. The scoring · review = review",
    "D23. One ball or two? · open = open",
    "D12. The defense · Bet = closed",
  ]);
});

test("a saved FYI word list that was the old default gains bet; one the reader changed is kept", () => {
  const row = (words: string[]) => ({ itemRows: { fyi: { patterns: [], words } } });
  assert.deepEqual(migrateItemRows(row(["fyi"])).fyi.words, ["fyi", "bet"]);
  assert.deepEqual(migrateItemRows(row(["fyi", "info"])).fyi.words, ["fyi", "info"]);
  assert.deepEqual(migrateItemRows(row([])).fyi.words, []);
});

test("questions in the decision-record shape are items: Qn. and Qn: as well as Qn ·", () => {
  assert.deepEqual(
    states(["### Q1. Who reads it? · open", "### Q2: When? · decided 2026-11-26", "### Q3 · Where? · open", "### Questions"].join("\n")),
    [
      "Q1. Who reads it? · open = open",
      "Q2: When? · decided 2026-11-26 = closed",
      "Q3 · Where? · open = open",
    ],
  );
});

test("review wins over FYI and both over open; the Closed row closes any of them", () => {
  assert.deepEqual(
    states(["## D3. Where it lives", "## D4. Ship it · review", "## D5. Shipped · fyi", "## D6. Old · review · seen", "## Q1 · route? · fyi · noted 2026-11-25"].join("\n")),
    [
      "D3. Where it lives = open",
      "D4. Ship it · review = review",
      "D5. Shipped · fyi = fyi",
      "D6. Old · review · seen = closed",
      "Q1 · route? · fyi · noted 2026-11-25 = closed",
    ],
  );
  // A layout that matches both the Review and FYI rows is a review item.
  const both: ReviewItemRules = {
    ...RULES,
    rows: {
      ...DEFAULT_ITEM_ROWS,
      review: { patterns: ["^\\d{4}-\\d{2}-\\d{2}"], words: ["review"] },
    },
  };
  assert.deepEqual(states("## 2026-11-23 · fyi", both), ["2026-11-23 · fyi = review"]);
});

test("the word is the one after the last ·, and reviewed closes where review does not", () => {
  assert.deepEqual(states(["## D1. X · reviewed", "## Day · review · then more", "## Day · review 2026-11-25", "## Day · preview"].join("\n")), [
    "D1. X · reviewed = closed",
    "Day · review 2026-11-25 = review",
  ]);
  // "· reviewed" alone makes no item: the Closed row only closes.
  assert.deepEqual(states("## Notes · reviewed"), []);
  for (const word of SEEN_CLOSING_WORDS) assert.ok(DEFAULT_CLOSING_WORDS.includes(word), word);
});

test("the item rule holds for the headings a reader would try", () => {
  assert.match(verdict("D3. X"), /^Open: the Open row's pattern/);
  assert.match(verdict("D3. X · review"), /^Review: the Review row's word "review" .* The Open row matches too; Review wins\./);
  assert.match(verdict("2026-11-23 · fyi"), /^FYI: the FYI row's word "fyi" .*A ticked box under it would close it\.$/);
  assert.equal(
    verdict("Notes · done"),
    "Not highlighted: no pattern in the Open, Review or FYI row matches it. The Closed row matches, but that row only closes a heading the other rows highlight.",
  );
  assert.match(verdict("D3. X · reviewed"), /^Closed: .*the Closed row's word "reviewed" .* closes it\.$/);
  // A word-marked heading whose last word is a closing word is no longer an
  // item at all: nothing is left that makes it one. Either way it asks nothing.
  assert.match(verdict("2026-11-23 · review · seen"), /^Not highlighted: .* The Closed row matches, but/);
  assert.match(verdict("D6. Old · review · seen"), /^Closed: the Open row's pattern .* highlights it; the Closed row's word "seen"/);
  assert.equal(explainHeading("2026-11-23 · review", RULES).state, "review");
  assert.equal(explainHeading("Plain", RULES).state, null);
});

test("the test box and the documents agree on every state", () => {
  const doc = ["## D1. a", "## D2. b · review", "## c · fyi", "## D3. d · done", "## e · review · seen", "## f", "## g · done"].join("\n");
  const rules = { ...RULES, tickedBoxCloses: false };
  const fromDoc = new Map(findReviewItems(doc, findHeadings(doc), rules).map((i) => [i.heading.text, i.state]));
  for (const raw of doc.split("\n")) {
    const v = explainHeading(raw, rules);
    assert.equal(describeHeadingVerdict(v).state, fromDoc.get(v.text) ?? "none", raw);
  }
});

test("items are never read in a comment file", () => {
  const thread = [
    "---",
    "thread: t-k3x9p2",
    'doc: "design/story.md"',
    "state: open",
    "---",
    "",
    '# "a passage"',
    "",
    "## alice · 2026-11-07 14:02",
    "Text.",
    "",
    "## bot/acme/x · 2026-11-07 15:10 · fyi",
    "Done.",
    "",
    "## D1. quoted · review",
  ].join("\n");
  assert.equal(isThreadFileText(thread), true);
  assert.deepEqual(states(thread), []);
  // The same headings in an ordinary document, frontmatter or not, are read.
  const plain = thread.replace("thread: t-k3x9p2\n", "");
  assert.equal(isThreadFileText(plain), false);
  assert.equal(states(plain).length, 2);
  assert.equal(isThreadFileText("## x · fyi\nthread: t-1\ndoc: a\n"), false);
});

test("saved settings from before the table move in unchanged as the Open and Closed rows", () => {
  const docs = [
    ["# A", "### D1. One · decided 2026-11-18", "### D2. Two · open", "- [x] do as recommended", "### D4: Three", "### Q1 · four?", "### 01 · five · likely · open", "### 02 · six · done", "### 07 · seven · certain", "## 1 · Day one", "## Notes · done"].join("\n"),
    ["## ADR-007: Use PostgreSQL [accepted]", "## ADR-008: Backups [proposed]", "## ADR-009: Drop the cache [rejected]", "## ADR-010: Shard", "## D1. Not ours · done", "## Background · done"].join("\n"),
  ];
  const saved: Record<string, unknown>[] = [
    // The defaults as 0.22.0 saved them.
    {
      itemPatterns: ["^D\\d+[.:]\\s", "^Q\\d+\\s*·", NUMBERED_ITEM_PATTERN],
      closedItemPatterns: [...DEFAULT_CLOSED_PATTERNS],
      openWords: [...DEFAULT_OPEN_WORDS],
      closingWords: DEFAULT_CLOSING_WORDS.filter((w) => !SEEN_CLOSING_WORDS.includes(w)),
    },
    // The ADR layout of DECISIONS.md: the default closed pattern was replaced, and stays replaced.
    {
      itemPatterns: ["^ADR-\\d+:"],
      closedItemPatterns: ["\\[{closed}\\]\\s*$"],
      openWords: ["open", "proposed"],
      closingWords: ["decided", "done", "accepted", "rejected"],
    },
    // A vault still on 0.13.0's spelled-out patterns.
    {
      itemPatterns: ["^D\\d+[.:]\\s", "^Q\\d+\\s*·", "^\\d{2,}\\s*·"],
      closedItemPatterns: ["·\\s*(decided|done|declined|resolved|closed|agreed|taken|built|deferred|dropped|moot|superseded|direction set)\\b[^·]*$"],
    },
  ];
  // What each saved set made of the documents before: open or closed, by the old two-list rule.
  const before = (raw: Record<string, unknown>, doc: string) => {
    const old = legacy({
      itemPatterns: migrateItemRows({ itemPatterns: raw.itemPatterns }).open.patterns,
      closedPatterns: migrateItemRows({ closedItemPatterns: raw.closedItemPatterns }).closed.patterns,
      openWords: (raw.openWords as string[] | undefined) ?? DEFAULT_OPEN_WORDS,
      closingWords: (raw.closingWords as string[] | undefined) ?? DEFAULT_CLOSING_WORDS.filter((w) => !SEEN_CLOSING_WORDS.includes(w)),
    });
    old.rows = { ...old.rows, review: { patterns: [], words: [] }, fyi: { patterns: [], words: [] } };
    return states(doc, old);
  };
  for (const raw of saved)
    for (const doc of docs) {
      const rows = migrateItemRows(raw);
      assert.deepEqual(states(doc, { rows, tickedBoxCloses: true }), before(raw, doc));
    }
  const adr = migrateItemRows(saved[1]);
  assert.deepEqual(adr.open.patterns, ["^ADR-\\d+:"]);
  assert.deepEqual(adr.closed.patterns, ["\\[{closed}\\]\\s*$"], "the removed default is not handed back");
  assert.deepEqual(adr.closed.words, ["decided", "done", "accepted", "rejected", "seen", "reviewed", "noted"]);
  assert.deepEqual(adr.review, { patterns: [...DEFAULT_ITEM_ROWS.review.patterns], words: ["review"] });
  assert.deepEqual(migrateItemRows(saved[2]).open.patterns, [...DEFAULT_ITEM_PATTERNS]);
  // A saved table still holding the old D-only default gets the D-or-Q one; a changed pattern is kept.
  const table = { itemRows: { open: { patterns: ["^D\\d+[.:]\\s", "^X"], words: ["open"] } } };
  assert.deepEqual(migrateItemRows(table).open.patterns, ["^[DQ]\\d+[.:]\\s", "^X"]);
});

test("the table as saved is read back as it is; a missing or broken row gets its default", () => {
  const mine = {
    itemRows: {
      open: { patterns: ["^X"], words: ["todo"] },
      review: { patterns: [], words: [] },
      fyi: "nonsense",
      closed: { patterns: ["·\\s*{closed}$"], words: ["done"] },
    },
    // Left over from an older release: ignored once the table exists.
    itemPatterns: ["^IGNORED"],
  };
  const rows = migrateItemRows(mine);
  assert.deepEqual(rows.open, { patterns: ["^X"], words: ["todo"] });
  assert.deepEqual(rows.review, { patterns: [], words: [] });
  assert.deepEqual(rows.fyi, { patterns: [...DEFAULT_ITEM_ROWS.fyi.patterns], words: ["fyi", "bet"] });
  assert.deepEqual(rows.closed.words, ["done"], "no words are added to a saved table");
  assert.deepEqual(migrateItemRows({}), {
    open: { patterns: [...DEFAULT_ITEM_ROWS.open.patterns], words: [...DEFAULT_ITEM_ROWS.open.words] },
    review: { patterns: [...DEFAULT_ITEM_ROWS.review.patterns], words: [...DEFAULT_ITEM_ROWS.review.words] },
    fyi: { patterns: [...DEFAULT_ITEM_ROWS.fyi.patterns], words: [...DEFAULT_ITEM_ROWS.fyi.words] },
    closed: { patterns: [...DEFAULT_ITEM_ROWS.closed.patterns], words: [...DEFAULT_ITEM_ROWS.closed.words] },
  });
});

test("walks stop on open and review items, never on FYI or closed ones", () => {
  const item = (state: "open" | "review" | "fyi" | "closed", waitsOnOthers = false) => ({ state, waitsOnOthers });
  assert.deepEqual(
    (["open", "review", "fyi", "closed"] as const).map((s) => itemIsStop("items", item(s))),
    [true, true, false, false],
  );
  assert.deepEqual(
    (["open", "review", "fyi", "closed"] as const).map((s) => itemIsStop("all", item(s))),
    [true, true, false, false],
  );
  assert.equal(itemIsStop("all", item("review", true)), false);
  assert.equal(itemIsStop("items", item("review", true)), true);
  assert.equal(itemIsStop("comments", item("review")), false);
  const stops = walkStops("all", [], [
    { id: "a", state: "fyi", waitsOnOthers: false, position: 1 },
    { id: "b", state: "review", waitsOnOthers: false, position: 2 },
  ]);
  assert.deepEqual(stops.filter((s) => s.review).map((s) => s.id), ["b"]);
});

test("a review item whose newest comment is the reader's waits on them; an FYI item never does", () => {
  const doc = "## Day · review\n\n## Other · fyi\n";
  const [review, fyi] = findReviewItems(doc, findHeadings(doc), RULES);
  const mine = (from: number) => ({ headingFrom: from, entries: [{ author: "alice", date: "2026-11-25 09:00" }] });
  assert.equal(waitsOnOthers(review, [mine(review.heading.from)], "alice"), true);
  assert.equal(waitsOnOthers(fyi, [mine(fyi.heading.from)], "alice"), false);
});

test("items are counted on their own line, by state, closed ones left out", () => {
  const doc = ["## D1. a", "## D2. b", "## c · review", "## d · fyi", "## e · fyi", "## f · fyi", "## D3. g · done"].join("\n");
  const counts = countItemStates(findReviewItems(doc, findHeadings(doc), RULES));
  assert.deepEqual(counts, { open: 2, review: 1, fyi: 3, closed: 1 });
  assert.deepEqual(itemCountParts(counts).map((p) => p.text), ["2 open", "1 review", "3 FYI"]);
  assert.deepEqual(itemCountParts({ open: 0, review: 0, fyi: 0, closed: 4 }), []);
  assert.equal(foldSummary(["review"], 2, 1), "2 open headings · 1 review heading · 1 waiting");
  assert.equal(foldSummary([], 0, 2), "2 review headings");
});

test("marking seen ticks the first unticked box under the heading", () => {
  const doc = ["## 2026-11-24 · review", "", "- [x] 08:35 · did a thing", "- [ ] seen", "- [ ] another", "", "## Next"].join("\n");
  const headings = findHeadings(doc);
  const after = apply(doc, markSeenEdit(doc, headings, 0));
  assert.equal(after, doc.replace("- [ ] seen", "- [x] seen"));
  assert.equal(after.split("\n")[0], doc.split("\n")[0], "the heading line is untouched");
});

test("marking seen prefers a box labelled with a closing word to a checklist line above it", () => {
  const doc = ["## 2026-11-24 · review", "- [ ] 08:35 · follow up with the vendor", "- [ ] Seen", "- [ ] seen it twice"].join("\n");
  const after = apply(doc, markSeenEdit(doc, findHeadings(doc), 0));
  assert.equal(after, doc.replace("- [ ] Seen", "- [x] Seen"));
  // "seenish" is not the word "seen": with no labelled box, the first box is ticked.
  const plain = "## Day · fyi\n- [ ] seenish\n- [ ] other\n";
  assert.equal(apply(plain, markSeenEdit(plain, findHeadings(plain), 0)), plain.replace("- [ ] seenish", "- [x] seenish"));
});

test("marking seen adds a seen box when the heading has none, as a paragraph of its own", () => {
  const cases: [string, string][] = [
    ["## Day · review\nText straight under.\n\n## Next\n", "## Day · review\n\n- [x] seen\n\nText straight under.\n\n## Next\n"],
    ["## Day · review\n\nText after a blank.\n", "## Day · review\n\n- [x] seen\n\nText after a blank.\n"],
    ["## Day · fyi", "## Day · fyi\n\n- [x] seen"],
    ["## Day · fyi\n", "## Day · fyi\n\n- [x] seen\n"],
    ["## Day · fyi\n## Next\n", "## Day · fyi\n\n- [x] seen\n\n## Next\n"],
    ["## Day · fyi\r\nText.\r\n", "## Day · fyi\r\n\r\n- [x] seen\r\n\r\nText.\r\n"],
  ];
  for (const [doc, expected] of cases) {
    const after = apply(doc, markSeenEdit(doc, findHeadings(doc), 0));
    assert.equal(after, expected, JSON.stringify(doc));
    assert.deepEqual(states(after)[0]?.endsWith("= closed"), true, JSON.stringify(doc));
  }
});

test("marking seen never ticks an answer box, a box in code, or a box under a subheading", () => {
  const doc = [
    "## D2. Chosen · review",
    "- [ ] do as recommended",
    "- [ ] decline",
    "```",
    "- [ ] in a code block",
    "```",
    "### A step · fyi",
    "- [ ] the subheading's own box",
  ].join("\n");
  const headings = findHeadings(doc);
  const after = apply(doc, markSeenEdit(doc, headings, 0));
  assert.equal(
    after,
    doc.replace("## D2. Chosen · review\n", "## D2. Chosen · review\n\n- [x] seen\n\n"),
  );
  // The subheading's own box is ticked for the subheading.
  assert.equal(
    apply(doc, markSeenEdit(doc, headings, 1)),
    doc.replace("- [ ] the subheading's own box", "- [x] the subheading's own box"),
  );
});

test("marking seen by key reads the text as it stands, and refuses what is not a review or FYI item", () => {
  const doc = "# Log\n\n## Day · review\n\n## Day · review\n- [ ] seen\n\n## D1. Decide · open\n- [ ] do as recommended\n";
  const keys = headingKeys(findHeadings(doc));
  // Text typed above since the pane last read the document moves every offset; the key still finds the heading.
  const edited = `A new first paragraph.\n\n${doc}`;
  const edit = markSeenByKey(edited, keys[2], RULES);
  assert.ok(edit);
  assert.equal(apply(edited, edit), edited.replace("- [ ] seen", "- [x] seen"));
  assert.equal(markSeenByKey(doc, keys[3], RULES), null, "an open item is closed by deciding it");
  assert.equal(markSeenByKey(doc, "2|Gone|0", RULES), null);
  const seen = apply(doc, markSeenByKey(doc, keys[1], RULES)!);
  assert.equal(markSeenByKey(seen, keys[1], RULES), null, "already closed");
  assert.equal(seenItemAt(doc, doc.indexOf("- [ ] seen"), RULES)?.key, keys[2]);
  assert.equal(seenItemAt(doc, doc.indexOf("- [ ] do as"), RULES), null);
  assert.equal(seenItemAt(doc, 0, RULES), null);
});

test("a record numbered with another letter is an item only when its heading ends in a state word", () => {
  const rules = DEFAULT_REVIEW_ITEM_RULES;
  const doc = [
    "### D1. Positive control · open",
    "### D2. Positive control, no state word",
    "### O1. Stray letter · open",
    "### P3: Stray letter · decided 2026-11-30",
    "### W1. Stray letter · review",
    "## A1. Appendix",
    "## B2: Background · notes",
  ].join("\n");
  assert.deepEqual(states(doc, rules), [
    "D1. Positive control · open = open",
    "D2. Positive control, no state word = open",
    "O1. Stray letter · open = open",
    "P3: Stray letter · decided 2026-11-30 = closed",
    "W1. Stray letter · review = review",
  ]);
});

test("a saved Open row holding the old default list gains the lettered-record pattern", () => {
  const old = ["^[DQ]\\d+[.:]\\s", "^Q\\d+\\s*·", NUMBERED_ITEM_PATTERN];
  assert.deepEqual(migrateItemRows({ itemRows: { open: { patterns: old, words: ["open"] } } }).open.patterns, [...DEFAULT_ITEM_PATTERNS]);
  assert.ok(DEFAULT_ITEM_PATTERNS.includes(LETTERED_ITEM_PATTERN));
  // A list with a pattern of its own added gains it too, in the default's place.
  assert.deepEqual(migrateItemRows({ itemRows: { open: { patterns: [...old, "^X"], words: ["open"] } } }).open.patterns, [...DEFAULT_ITEM_PATTERNS, "^X"]);
  // Once applied (settings version 7 on), a pattern removed afterwards stays removed.
  assert.deepEqual(migrateItemRows({ itemRows: { open: { patterns: old, words: ["open"] } } }, 7).open.patterns, old);
  // A list that dropped a default pattern is left alone.
  assert.deepEqual(migrateItemRows({ itemRows: { open: { patterns: [old[0], "^X"], words: ["open"] } } }).open.patterns, [old[0], "^X"]);
});

test("the bet word is added to a saved default FYI list once, not again after it is removed", () => {
  const raw = { itemRows: { fyi: { patterns: [...DEFAULT_ITEM_ROWS.fyi.patterns], words: ["fyi"] } } };
  assert.deepEqual(migrateItemRows(raw, 6).fyi.words, ["fyi", "bet"]);
  assert.deepEqual(migrateItemRows(raw, 7).fyi.words, ["fyi"]);
});
