import assert from "node:assert/strict";
import test from "node:test";

import { DocumentLeafUse, pickDocumentLeaf } from "../src/core/document-leaf";

const used = (stamps: Record<string, number>) => (leaf: string) => stamps[leaf];

test("no open tab on the document: none", () => {
  assert.equal(pickDocumentLeaf([], "a", used({})), null);
});

test("the active tab wins when it shows the document", () => {
  assert.equal(pickDocumentLeaf(["a", "b"], "b", used({ a: 9, b: 1 })), "b");
});

test("the pane is active: the tab on the document used last", () => {
  assert.equal(pickDocumentLeaf(["a", "b"], "pane", used({ a: 1, b: 2 })), "b");
  assert.equal(pickDocumentLeaf(["a", "b"], "pane", used({ a: 3, b: 2 })), "a");
});

test("nothing active: the tab used last", () => {
  assert.equal(pickDocumentLeaf(["a", "b", "c"], null, used({ b: 5 })), "b");
});

test("no tab used yet: the first in the layout", () => {
  assert.equal(pickDocumentLeaf(["a", "b"], "pane", used({})), "a");
});

test("leaf use: the last leaf used is the one the pane follows and the tab a jump picks", () => {
  const main = { name: "main" };
  const popout = { name: "popout" };
  const use = new DocumentLeafUse<{ name: string }>();
  assert.equal(use.lastUsed(), null);
  use.markUsed(main);
  // Revealed in a popout window, never made active: recorded the same way.
  use.markUsed(popout);
  assert.equal(use.lastUsed(), popout);
  assert.equal(pickDocumentLeaf([main, popout], null, (l) => use.usedAtOf(l)), popout);
  use.markUsed(main);
  assert.equal(use.lastUsed(), main);
  assert.equal(pickDocumentLeaf([main, popout], null, (l) => use.usedAtOf(l)), main);
});
