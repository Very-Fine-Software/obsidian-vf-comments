import assert from "node:assert/strict";
import test from "node:test";

import {
  FOLD_STORAGE_KEY,
  pruneFolds,
  readFolds,
  renameFolds,
  writeFolds,
} from "../src/core/fold-store";

test("stored folds are read back by document, and anything malformed is dropped", () => {
  const folds = readFolds({
    "a.md": ["2|Decisions|0", "3|D1. One|0"],
    "b.md": "not a list",
    "c.md": ["2|x|0", 7],
    "d.md": [],
  });
  assert.deepEqual([...folds.keys()], ["a.md", "c.md"]);
  assert.deepEqual([...(folds.get("c.md") ?? [])], ["2|x|0"]);
  assert.equal(readFolds(null).size, 0);
  assert.equal(readFolds(["a"]).size, 0);
  assert.equal(FOLD_STORAGE_KEY, "vf-comments:folds");
});

test("writing leaves out documents with nothing folded", () => {
  const folds = new Map([
    ["a.md", new Set(["2|Decisions|0"])],
    ["b.md", new Set<string>()],
  ]);
  assert.deepEqual(writeFolds(folds), { "a.md": ["2|Decisions|0"] });
});

test("a renamed document keeps its folds under the new path", () => {
  const folds = new Map([["old/a.md", new Set(["2|D|0"])]]);
  assert.equal(renameFolds(folds, "old/a.md", "new/a.md"), true);
  assert.deepEqual([...folds.keys()], ["new/a.md"]);
  assert.equal(renameFolds(folds, "missing.md", "x.md"), false);
});

test("a renamed folder moves the folds of every document under it", () => {
  const folds = new Map([
    ["design/a.md", new Set(["1|A|0"])],
    ["design/sub/b.md", new Set(["1|B|0"])],
    ["designs.md", new Set(["1|C|0"])],
  ]);
  assert.equal(renameFolds(folds, "design", "notes"), true);
  assert.deepEqual([...folds.keys()].sort(), ["designs.md", "notes/a.md", "notes/sub/b.md"]);
});

test("pruning drops the folds of documents that no longer exist", () => {
  const folds = new Map([
    ["a.md", new Set(["1|A|0"])],
    ["gone.md", new Set(["1|G|0"])],
  ]);
  assert.equal(pruneFolds(folds, (p) => p === "a.md"), true);
  assert.deepEqual([...folds.keys()], ["a.md"]);
  assert.equal(pruneFolds(folds, () => true), false);
});
