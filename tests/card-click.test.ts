import assert from "node:assert/strict";
import test from "node:test";

import { cardClickReveals } from "../src/core/card-click";

const plain = {
  onOwnJob: false,
  selectedText: "",
  button: 0,
  handled: false,
  wholePanel: false,
};

test("a plain click anywhere in a card shows its spot in the document", () => {
  assert.equal(cardClickReveals(plain), true);
});

test("a click on something with its own job, a selection, another button, a handled click or the whole panel does not", () => {
  assert.equal(cardClickReveals({ ...plain, onOwnJob: true }), false);
  assert.equal(cardClickReveals({ ...plain, selectedText: "some words" }), false);
  assert.equal(cardClickReveals({ ...plain, selectedText: "  " }), true);
  assert.equal(cardClickReveals({ ...plain, button: 2 }), false);
  assert.equal(cardClickReveals({ ...plain, handled: true }), false);
  assert.equal(cardClickReveals({ ...plain, wholePanel: true }), false);
});

test("a double-click selects a word and does not jump", () => {
  assert.equal(cardClickReveals({ ...plain, detail: 1 }), true);
  assert.equal(cardClickReveals({ ...plain, detail: 2 }), false);
  assert.equal(cardClickReveals({ ...plain, detail: 3 }), false);
});
