import assert from "node:assert/strict";
import test from "node:test";

import {
  dateStamp,
  formatDateTime,
  idWords,
  isThreadId,
  isUndatedThreadId,
  makeThreadId,
  randomIdPart,
  randomIdTail,
  undatedIdConfirmed,
} from "../src/core/ids";

test("dateStamp and formatDateTime use the local calendar", () => {
  const d = new Date(2026, 10, 7, 14, 2); // 2026-11-07 14:02 local
  assert.equal(dateStamp(d), "20261107");
  assert.equal(formatDateTime(d), "2026-11-07 14:02");
});

/** A random source that walks through `values`, then repeats the last. */
function seq(values: number[]): () => number {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

const DATED = { date: true, words: null };

test("a new id is short by default: t- and six random characters with a digit", () => {
  const d = new Date(2026, 10, 22, 9, 0);
  for (let i = 0; i < 300; i++) {
    const id = makeThreadId(d, []);
    assert.match(id, /^t-[a-z0-9]{6}$/);
    assert.match(id, /\d/);
    assert.equal(isThreadId(id), true);
    assert.equal(isUndatedThreadId(id), true);
  }
});

test("the random six always holds a digit, swapping one in when none was drawn", () => {
  // 0 → "a" six times, then the swap: position 0, digit 0.
  assert.equal(randomIdTail(() => 0), "0aaaaa");
  assert.equal(randomIdTail(() => 35 / 36), "999999");
});

test("the four shapes: date and passage words are optional, the random six always last", () => {
  const d = new Date(2026, 10, 24, 9, 0);
  const r = () => 35 / 36;
  assert.equal(makeThreadId(d, [], r, { date: false, words: null }), "t-999999");
  assert.equal(makeThreadId(d, [], r, DATED), "t-20261124-999999");
  assert.equal(makeThreadId(d, [], r, { date: false, words: "why the dog was lazy" }), "t-why-the-dog-999999");
  assert.equal(
    makeThreadId(d, [], r, { date: true, words: "the dog was lazy" }),
    "t-20261124-the-dog-was-999999",
  );
  for (const id of ["t-999999", "t-20261124-999999", "t-why-the-dog-999999", "t-20261124-the-dog-was-999999"])
    assert.equal(isThreadId(id), true, id);
});

test("passage words: three at most, 24 characters, ASCII, dropped when nothing is left", () => {
  assert.equal(idWords("Why the DOG was lazy"), "why-the-dog");
  assert.equal(idWords("Café déjà vu"), "cafe-deja-vu");
  assert.equal(idWords("**bold** and `code`!"), "bold-and-code");
  assert.equal(idWords("extraordinarily complicated wording here"), "extraordinarily");
  assert.equal(idWords("supercalifragilisticexpialidocious"), "supercalifragilisticexpi");
  assert.equal(idWords("— … ✓"), "");
  const d = new Date(2026, 10, 24, 9, 0);
  assert.equal(makeThreadId(d, [], () => 35 / 36, { date: false, words: "— ✓" }), "t-999999");
});

test("makeThreadId draws again when the id is already taken", () => {
  const d = new Date(2026, 10, 22, 9, 0);
  const random = seq([35 / 36, 35 / 36, 35 / 36, 35 / 36, 35 / 36, 35 / 36, 1 / 36, 35 / 36]);
  assert.equal(makeThreadId(d, ["t-999999"], random), "t-b99999");
  assert.equal(makeThreadId(d, ["t-20261122-999999"], seq([35 / 36, 35 / 36, 35 / 36, 35 / 36, 35 / 36, 35 / 36, 1 / 36, 35 / 36]), DATED), "t-20261122-b99999");
});

test("randomIdPart never leaves the alphabet, even at the edge of the range", () => {
  assert.equal(randomIdPart(3, () => 0.999999999), "999");
  assert.equal(randomIdPart(0), "");
});

test("isThreadId accepts the grammar and rejects near misses", () => {
  assert.equal(isThreadId("t-20261107-too-formal"), true);
  assert.equal(isThreadId("t-20261107-too-formal-2"), true);
  assert.equal(isThreadId("t-20261122-k3x9p2"), true);
  assert.equal(isThreadId("t-2026117-too-formal"), false);
  assert.equal(isThreadId("20261107-too-formal"), false);
  assert.equal(isThreadId("t-20261107-Too-Formal"), false);
  assert.equal(isThreadId("t-20261107-"), false);
  assert.equal(isThreadId("t-k3x9p2"), true);
  assert.equal(isThreadId("t-dog-was-lazy-k3x9p2"), true);
  assert.equal(isThreadId("t-20261124-dog-was-lazy-k3x9p2"), true);
});

test("ordinary footnote labels are not thread ids", () => {
  for (const label of ["t-review", "t-1", "t-abcdef", "t-k3x9p", "t-k3x9p22", "t-K3X9P2", "t-dog_k3x9p2", "t-dog--k3x9p2"])
    assert.equal(isThreadId(label), false, label);
});

test("an id without a date counts only when its link is its own file", () => {
  assert.equal(undatedIdConfirmed("t-k3x9p2", "../vfcomments/doc/t-k3x9p2.md"), true);
  assert.equal(undatedIdConfirmed("t-k3x9p2", "../vfcomments/My%20doc/t-k3x9p2.md"), true);
  assert.equal(undatedIdConfirmed("t-k3x9p2", "https://example.com/page"), false);
  assert.equal(undatedIdConfirmed("t-k3x9p2", null), false);
  assert.equal(undatedIdConfirmed("t-20261122-k3x9p2", null), true);
});
