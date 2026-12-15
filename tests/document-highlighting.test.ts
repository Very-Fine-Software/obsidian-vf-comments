import assert from "node:assert/strict";
import test from "node:test";

import { agentInstructions } from "../src/core/agent-note";
import { DEFAULT_PATH_SETTINGS } from "../src/core/paths";
import {
  DEFAULT_REVIEW_ITEM_RULES as DEFAULT_ITEM_RULES_FOR_TEST,
  ITEM_STATES,
  explainHeading,
  highlightHeadingsAfterLoad,
  sampleHeading,
} from "../src/core/review-items";

test("a new vault starts with Document highlighting off", () => {
  assert.equal(highlightHeadingsAfterLoad(undefined, 0, 0), false);
});

test("a vault saved before the switch existed keeps highlighting on", () => {
  assert.equal(highlightHeadingsAfterLoad(undefined, 8, 12), true);
  assert.equal(highlightHeadingsAfterLoad(undefined, 0, 3), true);
});

test("a saved choice stands, whatever the version", () => {
  assert.equal(highlightHeadingsAfterLoad(false, 8, 12), false);
  assert.equal(highlightHeadingsAfterLoad(true, 9, 12), true);
  assert.equal(highlightHeadingsAfterLoad(false, 9, 12), false);
});

test("each Try sample is read as its own state at the defaults", () => {
  for (const state of ITEM_STATES) {
    const v = explainHeading(sampleHeading(state, DEFAULT_ITEM_RULES_FOR_TEST.rows), DEFAULT_ITEM_RULES_FOR_TEST);
    assert.equal(v.state, state, sampleHeading(state, DEFAULT_ITEM_RULES_FOR_TEST.rows));
  }
});

test("a sample follows the row's first word", () => {
  const rows = structuredClone(DEFAULT_ITEM_RULES_FOR_TEST.rows);
  rows.review.words = ["look"];
  assert.equal(sampleHeading("review", rows), "## 2026-11-23 · look");
});

test("with highlighting off the agent instructions leave out the plugin's own part", () => {
  const on = agentInstructions(DEFAULT_PATH_SETTINGS);
  const off = agentInstructions(DEFAULT_PATH_SETTINGS, "fyi", { date: false, words: false }, undefined, false);
  assert.match(on, /### Beyond the thread format/);
  assert.match(on, /#### Decision records/);
  assert.doesNotMatch(off, /Beyond the thread format/);
  assert.doesNotMatch(off, /Decision records/);
  assert.ok(off.startsWith(on.slice(0, on.indexOf("### Beyond the thread format")).trimEnd()));
  assert.ok(off.trimEnd().endsWith(on.trimEnd().split("\n").pop()!));
});
