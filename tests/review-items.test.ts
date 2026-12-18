import assert from "node:assert/strict";
import test from "node:test";

import { findHeadings, headingIndexAt } from "../src/core/headings";
import { type JumpWalk, JUMP_SCOPES, itemIsStop, migrateJumpScope, otherJumpScope } from "../src/core/jump";
import { headingKeys } from "../src/core/outline";
import { legacy } from "./legacy-rules";
import {
  DEFAULT_CLOSED_PATTERNS,
  DEFAULT_CLOSING_WORDS,
  DEFAULT_ITEM_ROWS,
  DEFAULT_OPEN_WORDS,
  DEFAULT_ITEM_PATTERNS,
  DEFAULT_REVIEW_ITEM_RULES,
  ITEM_STATES,
  MAX_AGENT_NAME_LENGTH,
  MAX_OPEN_ENDED_REPEATS,
  MAX_PATTERN_LENGTH,
  MAX_VARIABLE_PARTS,
  SUPERSEDED_DEFAULT_PATTERNS,
  type ReviewItemRules,
  agentPatternMatches,
  compilePatterns,
  explainHeading,
  hasRiskyRepeat,
  markSeenByKey,
  openEndedRepeats,
  riskyPattern,
  seenItemAt,
  variableParts,
  expandPattern,
  findReviewItems,
  itemsWaitingOnOthers,
  parseWordList,
  waitsOnOthers,
} from "../src/core/review-items";

const doc = [
  "# A story",
  "## Decision records",
  "### D1. Where it lives · decided 2026-11-18",
  "Settled.",
  "### D2. Who reads it · open",
  "- [ ] do as recommended",
  "- [ ] decline",
  "### D3. How often · recommended",
  "- [x] do as recommended",
  "- [ ] decline",
  "### D4: What is kept",
  "Nothing ticked yet.",
  "## Questions",
  "### Q1 · route likely memos?",
  "Text.",
  "- [ ] do as recommended",
  "### 01 · four sparks → #rpg · likely · open",
  "### 02 · a link → someday · done",
  "### 07 · a routed memo → #rpg · certain",
  "### 3 · a held memo → later · guess · open",
  "## 1 · Day one",
  "## The frame",
  "### D-day planning",
].join("\n");

const summary = (rules = DEFAULT_REVIEW_ITEM_RULES) =>
  findReviewItems(doc, findHeadings(doc), rules).map(
    (i) =>
      `${i.heading.text.split(" ")[0]} ${(i.state === "open") ? "open" : `closed:${i.closedBy}`}`,
  );

test("the default rules find decision records, questions and numbered items", () => {
  assert.deepEqual(summary(), [
    "D1. closed:pattern",
    "D2. open",
    "D3. closed:ticked-box",
    "D4: open",
    "Q1 open",
    "01 open",
    "02 closed:pattern",
    "3 open",
  ]);
});

test("with the ticked-box rule off, only the patterns close an item", () => {
  assert.deepEqual(
    summary(legacy({ tickedBoxCloses: false }))[2],
    "D3. open",
  );
});

test("a jump lands on an item's heading, boxes or not, so the item reads downward", () => {
  const items = findReviewItems(
    doc,
    findHeadings(doc),
    DEFAULT_REVIEW_ITEM_RULES,
  );
  for (const item of items) assert.equal(item.landAt, item.heading.from);
  assert.equal(doc.slice(items[1].landAt).split("\n")[0], "### D2. Who reads it · open");
});

test("a bad pattern is reported and left out, the rest still work", () => {
  const { regexes, errors } = compilePatterns(["^D\\d+", "(unclosed", "  "]);
  assert.equal(regexes.length, 1);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].pattern, "(unclosed");
  const items = findReviewItems(doc, findHeadings(doc), legacy({
    itemPatterns: ["(unclosed", "^Q\\d"],
    closedPatterns: ["[bad"],
    tickedBoxCloses: true,
    openWords: [],
    closingWords: [],
  }));
  assert.deepEqual(
    items.map((i) => i.heading.text.slice(0, 2)),
    ["Q1"],
  );
});

test("no item patterns means no items", () => {
  assert.deepEqual(
    findReviewItems(doc, findHeadings(doc), {
      rows: {
        open: { patterns: [], words: [] },
        review: { patterns: [], words: [] },
        fyi: { patterns: [], words: [] },
        closed: { patterns: [], words: [] },
      },
      tickedBoxCloses: true,
    }),
    [],
  );
});

test("the state words are a list the patterns name with {closed} and {state}", () => {
  assert.deepEqual(parseWordList(" done, direction set ,, moot"), ["done", "direction set", "moot"]);
  assert.match(expandPattern("·\\s*{closed}$", legacy({ openWords: [], closingWords: ["done", "a.b"] }).rows), /\(\?:done\|a\\\.b\)/);
  // A closing word added to the list closes items with no pattern edit.
  const doc2 = "### D1. One · shelved\n### D2. Two · open\n";
  const rules = legacy({ closingWords: [...DEFAULT_CLOSING_WORDS, "shelved"] });
  assert.deepEqual(findReviewItems(doc2, findHeadings(doc2), rules).map((i) => (i.state === "open")), [false, true]);
  assert.deepEqual(findReviewItems(doc2, findHeadings(doc2), DEFAULT_REVIEW_ITEM_RULES).map((i) => (i.state === "open")), [true, true]);
  // No closing words: {closed} matches nothing rather than everything.
  const none = legacy({ closingWords: [] });
  assert.deepEqual(findReviewItems("### D1. One · done\n", findHeadings("### D1. One · done\n"), none).map((i) => (i.state === "open")), [true]);
});

test("{open} names the open words alone; {state} still names open and closing words", () => {
  const words = legacy({ openWords: ["open", "recommended"], closingWords: ["done"] }).rows;
  const open = new RegExp(expandPattern("·\\s*{open}$", words), "i");
  assert.ok(open.test("### D1. One · open"));
  assert.ok(open.test("### D1. One · recommended"));
  assert.ok(!open.test("### D1. One · done"));
  const state = new RegExp(expandPattern("·\\s*{state}$", words), "i");
  assert.ok(state.test("### D1. One · open"));
  assert.ok(state.test("### D1. One · done"));
  // No open words: {open} matches nothing rather than everything.
  assert.ok(!new RegExp(expandPattern("{open}", legacy({ openWords: [], closingWords: ["done"] }).rows)).test("open"));
});

test("an earlier release's spelled-out defaults map to the current ones", () => {
  const current = new Set([...DEFAULT_ITEM_PATTERNS, ...DEFAULT_CLOSED_PATTERNS]);
  assert.equal(SUPERSEDED_DEFAULT_PATTERNS.size, 4);
  for (const [old, now] of SUPERSEDED_DEFAULT_PATTERNS) {
    assert.ok(current.has(now));
    // Spelled out, the old and new patterns match the same headings.
    if (old.includes("(")) {
      const a = new RegExp(old, "iu");
      const b = compilePatterns([now]).regexes[0];
      for (const h of ["01 · x → y · likely · open", "07 · x → y · certain", "D1. a · decided 2026-11-18", "Q1 · b · direction set"])
        assert.equal(a.test(h), b.test(h), `${old} vs ${now} on ${h}`);
    }
  }
});

const drDoc = [
  "# Plan",
  "### D1. Where it lives · open",
  "Recommend the shared folder.",
  "#### Options",
  "Two of them.",
  "### D2. Who reads it · open",
  "Nobody yet.",
  "### D3. Name · decided",
  "",
].join("\n");

function drSetup() {
  const headings = findHeadings(drDoc);
  const items = findReviewItems(drDoc, headings, DEFAULT_REVIEW_ITEM_RULES);
  const at = (needle: string) => {
    const offset = drDoc.indexOf(needle);
    const i = headingIndexAt(headings, offset);
    return i === -1 ? null : headings[i].from;
  };
  return { items, at, d1: items[0], d2: items[1], d3: items[2] };
}

test("an open DR whose newest comment is the reader's waits on them", () => {
  const { at, d1 } = drSetup();
  const comments = [
    {
      headingFrom: at("Recommend"),
      entries: [
        { author: "bot/acme/model-x", date: "2026-11-22 09:00" },
        { author: "alice", date: "2026-11-22 09:30" },
      ],
    },
  ];
  assert.equal(waitsOnOthers(d1, comments, "alice"), true);
  assert.equal(waitsOnOthers(d1, comments, "bob"), false, "someone else's DR view");
  assert.equal(waitsOnOthers(d1, comments, ""), false, "no name: it needs you");
});

test("the newest entry across all the DR's comments decides, and a same-minute tie with another author needs you", () => {
  const { at, d1 } = drSetup();
  const head = at("Recommend");
  const mine = { headingFrom: head, entries: [{ author: "alice", date: "2026-11-22 09:30" }] };
  const later = { headingFrom: head, entries: [{ author: "bob", date: "2026-11-22 10:00" }] };
  assert.equal(waitsOnOthers(d1, [mine, later], "alice"), false);
  const tie = { headingFrom: head, entries: [{ author: "bob", date: "2026-11-22 09:30" }] };
  assert.equal(waitsOnOthers(d1, [mine, tie], "alice"), false);
  const older = { headingFrom: head, entries: [{ author: "bob", date: "2026-11-21 09:30" }] };
  assert.equal(waitsOnOthers(d1, [older, mine], "alice"), true);
});

test("a DR with no comments, a closed DR, and comments under a subheading leave the rule alone", () => {
  const { at, d1, d2, d3 } = drSetup();
  assert.equal(waitsOnOthers(d2, [], "alice"), false);
  const onD3 = { headingFrom: d3.heading.from, entries: [{ author: "alice", date: "2026-11-22 09:30" }] };
  assert.equal((d3.state === "open"), false);
  assert.equal(waitsOnOthers(d3, [onD3], "alice"), false, "closed is closed");
  // The outline lays a comment out under the nearest heading: one under
  // "#### Options" is that heading's, not D1's.
  const underOptions = { headingFrom: at("Two of them"), entries: [{ author: "alice", date: "2026-11-22 09:30" }] };
  assert.equal(waitsOnOthers(d1, [underOptions], "alice"), false);
  const onD1 = { headingFrom: at("Recommend"), entries: [{ author: "alice", date: "2026-11-22 09:30" }] };
  assert.deepEqual(
    [...itemsWaitingOnOthers([d1, d2, d3], [onD1, underOptions, onD3], "alice")],
    [d1.heading.from],
  );
});

test("the needs-you walk passes a DR waiting on them; the open-item walk still visits it", () => {
  const waiting = { state: "open" as const, waitsOnOthers: true };
  const needs = { state: "open" as const, waitsOnOthers: false };
  const closed = { state: "closed" as const, waitsOnOthers: false };
  const stops = (walk: JumpWalk) => [waiting, needs, closed].map((i) => itemIsStop(walk, i));
  assert.deepEqual(stops("all"), [false, true, false]);
  assert.deepEqual(stops("items"), [true, true, false]);
  assert.deepEqual(stops("comments"), [false, false, false]);
});

test("the custom layout worked through in DECISIONS.md behaves as it says", () => {
  const rules = legacy({
    itemPatterns: ["^ADR-\\d+:"],
    closedPatterns: ["\\[{closed}\\]\\s*$"],
    closingWords: [...DEFAULT_CLOSING_WORDS, "accepted", "rejected"],
    openWords: [...DEFAULT_OPEN_WORDS, "proposed"],
  });
  const doc = [
    "## ADR-007: Use PostgreSQL [accepted]",
    "## ADR-008: Nightly off-site backups [proposed]",
    "## ADR-009: Drop the cache [rejected]",
    "## ADR-010: Shard by region",
    "## Background",
  ].join("\n");
  const items = findReviewItems(doc, findHeadings(doc), rules);
  assert.deepEqual(
    items.map((i) => [i.heading.text.slice(0, 7), (i.state === "open")]),
    [["ADR-007", false], ["ADR-008", true], ["ADR-009", false], ["ADR-010", true]],
  );
});

test("a pattern that repeats a risky group, or is very long, is refused before it runs", () => {
  for (const p of [...DEFAULT_ITEM_PATTERNS, ...DEFAULT_CLOSED_PATTERNS])
    assert.equal(riskyPattern(p, expandPattern(p, DEFAULT_ITEM_ROWS)), null, p);
  assert.equal(hasRiskyRepeat("(a+)+$"), true);
  assert.equal(hasRiskyRepeat("(?:\\s*x)*"), true);
  assert.equal(hasRiskyRepeat("((ab)*c){2,}"), true);
  assert.equal(hasRiskyRepeat("(a+)?"), false, "a group matched at most once is bounded");
  assert.equal(hasRiskyRepeat("\\(a+\\)+"), false, "escaped parentheses are not a group");
  assert.equal(hasRiskyRepeat("[(a+)]+"), false, "inside a class nothing groups");
  assert.ok(riskyPattern("x".repeat(MAX_PATTERN_LENGTH + 1)));

  const { regexes, errors } = compilePatterns(["(a+)+$", "^D\\d+"]);
  assert.equal(regexes.length, 1);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].pattern, "(a+)+$");

  // The refused pattern never meets the heading that would hang it.
  const heading = "a".repeat(40) + "!";
  const started = Date.now();
  const items = findReviewItems(`# ${heading}\n`, findHeadings(`# ${heading}\n`), legacy({
    itemPatterns: ["(a+)+$"],
  }));
  assert.deepEqual(items, []);
  assert.ok(Date.now() - started < 1000);
});

test("matching stops at the time limit and names the slowest pattern once", () => {
  const text = ["## D1. one", "## D2. two", "## D3. three", "## D4. four", "## D5. five"].join("\n");
  let clock = 0;
  const overruns: string[] = [];
  const none = { patterns: [], words: [] };
  const items = findReviewItems(text, findHeadings(text), {
    rows: { open: { patterns: ["^D\\d+\\."], words: [] }, review: none, fyi: none, closed: none },
    tickedBoxCloses: true,
  }, {
    now: () => (clock += 15),
    ms: 50,
    onOverrun: (p) => overruns.push(p),
  });
  // Each test takes 15 ms of fake time: past 50 after the fourth heading, so
  // the fifth is never matched.
  assert.equal(items.length, 4);
  assert.deepEqual(overruns, ["^D\\d+\\."]);

  const quick: string[] = [];
  findReviewItems(text, findHeadings(text), DEFAULT_REVIEW_ITEM_RULES, {
    now: () => 0,
    ms: 50,
    onOverrun: (p) => quick.push(p),
  });
  assert.deepEqual(quick, [], "no notice when matching is quick");
});

test("the Needs you scope: two choices; the old \"Open items only\" moves to everything", () => {
  assert.deepEqual([...JUMP_SCOPES], ["all", "comments"]);
  assert.equal(migrateJumpScope("items"), "all");
  assert.equal(migrateJumpScope("comments"), "comments");
  assert.equal(migrateJumpScope(undefined), "all");
  assert.equal(otherJumpScope("all"), "comments");
  assert.equal(otherJumpScope("comments"), "all");
});

test("any repeat of a group with a choice or a part that varies is refused", () => {
  for (const p of [
    "(a|aa)+", "(a+)+", "(a?)+", "(\\w+\\s?)+", "((a|b)c)*", "(?:x{0,2}y){2,}", "({review}\\s*)+",
    "(a|aa){1,30}", "(a|b){2}", "(a?){11}", "((a|a){10}){10}", "(a|a){10}(a|a){10}(a|a){10}", "(a+?)+",
  ])
    assert.ok(riskyPattern(p, expandPattern(p, DEFAULT_ITEM_ROWS)), p);
  for (const p of [
    "^D\\d+", "\\b(review|decide)\\b", "(a+)?", "(?:ab)+?", "[(a|b)]+", "\\(a|b\\)+", "^(?<n>D)\\d+",
    "(?:Q|D)\\d{1,3}", "((ab){3})+", "^\\d{4}-\\d{2}-\\d{2}", "(a|b)?c",
  ])
    assert.equal(riskyPattern(p, expandPattern(p, DEFAULT_ITEM_ROWS)), null, p);
  for (const state of ITEM_STATES)
    for (const p of DEFAULT_ITEM_ROWS[state].patterns)
      assert.equal(riskyPattern(p, expandPattern(p, DEFAULT_ITEM_ROWS)), null, p);
});

test("a word in two lists, or twice in one, is one choice once the words are put in", () => {
  const rows = {
    ...DEFAULT_ITEM_ROWS,
    open: { patterns: [], words: ["cat", "Cat", " cat "] },
    closed: { patterns: [], words: ["cat", "done"] },
  };
  assert.equal(expandPattern("{open}", rows), "(?:cat)");
  assert.equal(expandPattern("{state}", rows).match(/cat/gi)?.length, 1);
});

test("a refused pattern is refused on every path that reads headings", () => {
  // Each would match its short heading at once were it run, so a lost guard
  // fails here instead of hanging.
  for (const [pattern, heading] of [
    ["(a|aa)+", "aaa"],
    ["(a?)+", "aaa"],
    ["(\\w+\\s?)+", "ab cd"],
    ["(a|a){10}", "aaaaaaaaaa"],
    [".*.*.*.*x", "x"],
  ]) {
    const rules: ReviewItemRules = {
      rows: { ...DEFAULT_ITEM_ROWS, review: { patterns: [pattern], words: [] } },
      tickedBoxCloses: true,
    };
    const verdict = explainHeading(`## ${heading}`, rules);
    assert.equal(verdict.state, null, pattern);
    assert.deepEqual(verdict.errors.map((e) => e.pattern), [pattern]);
    const doc = `# Log\n\n## ${heading}\n- [ ] seen\n`;
    const headings = findHeadings(doc);
    assert.deepEqual(findReviewItems(doc, headings, rules), [], pattern);
    assert.equal(markSeenByKey(doc, headingKeys(headings)[1], rules), null, pattern);
    assert.equal(seenItemAt(doc, doc.indexOf("- [ ] seen"), rules), null, pattern);
  }
});

test("a pattern with more open-ended repeats than the cap is refused; the shipped defaults are vetted", () => {
  assert.equal(openEndedRepeats("^a+b*c{2,}[x*+]\\d{2}\\+"), 3);
  assert.equal(riskyPattern("^a+b*c+"), null);
  assert.ok(riskyPattern(".*.*.*.*x"));
  assert.ok(riskyPattern(".*".repeat(MAX_OPEN_ENDED_REPEATS + 1) + "x"));
});

test("a pattern with too many optional, repeated or alternative parts is refused; every default is under the cap", () => {
  assert.equal(variableParts("(a|a)".repeat(MAX_VARIABLE_PARTS)), MAX_VARIABLE_PARTS);
  assert.equal(riskyPattern("(a|a)".repeat(MAX_VARIABLE_PARTS)), null);
  assert.ok(riskyPattern("(a|a)".repeat(9)));
  assert.ok(riskyPattern("a?".repeat(9)));
  assert.equal(variableParts("(?:ab)+?x{3}(?<n>y)"), 1, "group syntax, a lazy mark and a fixed count are not variable");
  assert.equal(variableParts("a|b"), 1, "a choice at the top level counts once");
  // A word token counts as one choice, however many words with spaces its list has.
  const wordy = { ...DEFAULT_ITEM_ROWS, closed: { patterns: [], words: Array.from({ length: 12 }, (_, i) => `on hold ${i}`) } };
  for (const state of ITEM_STATES)
    for (const p of DEFAULT_ITEM_ROWS[state].patterns) assert.equal(riskyPattern(p, expandPattern(p, wordy)), null, p);
  const { errors } = compilePatterns(["a?".repeat(9)]);
  assert.equal(errors.length, 1, "refused the way every risky pattern is");
});

test("the agent pattern is never run on an author name over the length cap", () => {
  let ran = 0;
  const pattern = /-bot$/i;
  const counting = { test: (name: string) => (ran++, pattern.test(name)) };
  const re = Object.assign(new RegExp(pattern), counting);
  assert.equal(agentPatternMatches(re, "helper-bot"), true);
  assert.equal(agentPatternMatches(re, "x".repeat(MAX_AGENT_NAME_LENGTH - 4) + "-bot"), true);
  assert.equal(ran, 2);
  assert.equal(agentPatternMatches(re, "x".repeat(MAX_AGENT_NAME_LENGTH) + "-bot"), false);
  assert.equal(ran, 2, "not run on the long name");
  assert.equal(agentPatternMatches(null, "helper-bot"), false);
});
