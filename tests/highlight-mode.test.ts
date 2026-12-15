import assert from "node:assert/strict";
import test from "node:test";

import { applyHighlightMode, defaultHighlightValues, pickHighlight, setHighlightMode, syncHighlightCustom } from "../src/core/highlight-mode";
import { defaultItemRows } from "../src/core/review-items";

function customRows() {
  const rows = defaultItemRows();
  rows.open.patterns.push("^TODO:");
  return rows;
}

test("a vault saved before the switch on the default table starts on the defaults", () => {
  const out: Record<string, unknown> = { itemRows: defaultItemRows(), tickedBoxCloses: true };
  applyHighlightMode(out);
  assert.equal(out.highlightUseCustom, false);
  assert.equal(out.highlightCustom, null);
  assert.deepEqual(pickHighlight(out), defaultHighlightValues());
});

test("a vault saved before the switch with its own table starts on Custom, table unchanged", () => {
  const out: Record<string, unknown> = { itemRows: customRows(), tickedBoxCloses: true };
  applyHighlightMode(out);
  assert.equal(out.highlightUseCustom, true);
  assert.deepEqual((out.itemRows as ReturnType<typeof defaultItemRows>).open.patterns.at(-1), "^TODO:");
  assert.deepEqual(out.highlightCustom, pickHighlight(out));
});

test("a changed ticked-box switch alone also starts on Custom", () => {
  const out: Record<string, unknown> = { itemRows: defaultItemRows(), tickedBoxCloses: false };
  applyHighlightMode(out);
  assert.equal(out.highlightUseCustom, true);
  assert.equal(out.tickedBoxCloses, false);
});

test("turning Custom off uses the defaults and keeps the reader's table; on again brings it back", () => {
  const out: Record<string, unknown> = { itemRows: customRows(), tickedBoxCloses: false };
  applyHighlightMode(out);
  setHighlightMode(out, false);
  assert.equal(out.highlightUseCustom, false);
  assert.deepEqual(pickHighlight(out), defaultHighlightValues());
  assert.ok(out.highlightCustom);
  setHighlightMode(out, true);
  assert.equal(out.highlightUseCustom, true);
  assert.equal(out.tickedBoxCloses, false);
  assert.equal((out.itemRows as ReturnType<typeof defaultItemRows>).open.patterns.at(-1), "^TODO:");
});

test("on the defaults, the kept table survives a reload; turning off never writes the defaults over it", () => {
  const out: Record<string, unknown> = { itemRows: customRows(), tickedBoxCloses: true };
  applyHighlightMode(out);
  setHighlightMode(out, false);
  const reloaded = JSON.parse(JSON.stringify(out)) as Record<string, unknown>;
  applyHighlightMode(reloaded);
  assert.equal(reloaded.highlightUseCustom, false);
  assert.deepEqual(pickHighlight(reloaded), defaultHighlightValues());
  setHighlightMode(reloaded, false);
  setHighlightMode(reloaded, true);
  assert.equal((reloaded.itemRows as ReturnType<typeof defaultItemRows>).open.patterns.at(-1), "^TODO:");
});

test("Custom with nothing kept starts from the values in use; edits on Custom are kept", () => {
  const out: Record<string, unknown> = { itemRows: defaultItemRows(), tickedBoxCloses: true };
  applyHighlightMode(out);
  setHighlightMode(out, true);
  (out.itemRows as ReturnType<typeof defaultItemRows>).review.words.push("look");
  syncHighlightCustom(out);
  setHighlightMode(out, false);
  setHighlightMode(out, true);
  assert.ok((out.itemRows as ReturnType<typeof defaultItemRows>).review.words.includes("look"));
});

test("the kept copy is not the table in use: editing one never changes the other", () => {
  const out: Record<string, unknown> = { itemRows: customRows(), tickedBoxCloses: true };
  applyHighlightMode(out);
  (out.itemRows as ReturnType<typeof defaultItemRows>).open.words.push("pending");
  assert.ok(!(out.highlightCustom as { itemRows: ReturnType<typeof defaultItemRows> }).itemRows.open.words.includes("pending"));
});

test("a malformed saved row falls back to the default row", () => {
  const picked = pickHighlight({ itemRows: { open: { patterns: "nope" } }, tickedBoxCloses: "yes" });
  assert.deepEqual(picked, defaultHighlightValues());
});

test("reloading a vault on Custom reads the same table, so its headings read the same", () => {
  const out: Record<string, unknown> = { itemRows: customRows(), tickedBoxCloses: true };
  applyHighlightMode(out);
  const again = JSON.parse(JSON.stringify(out)) as Record<string, unknown>;
  applyHighlightMode(again);
  assert.deepEqual(pickHighlight(again), pickHighlight(out));
  assert.equal(again.highlightUseCustom, true);
});
