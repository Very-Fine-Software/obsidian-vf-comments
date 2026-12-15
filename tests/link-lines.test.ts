import { test } from "node:test";
import assert from "node:assert/strict";

import { linkLineRuns, nextLinkLineDisplay } from "../src/core/link-lines";

test("consecutive link lines, and blank lines between them, are one run", () => {
  const link = [false, true, false, true, true, false, false, true];
  const blank = [false, false, true, false, false, true, false, false];
  assert.deepEqual(linkLineRuns(link, blank), [
    { first: 1, last: 4, count: 3 },
    { first: 7, last: 7, count: 1 },
  ]);
});

test("a run never ends on a trailing blank line", () => {
  assert.deepEqual(linkLineRuns([true, false, false], [false, true, true]), [{ first: 0, last: 0, count: 1 }]);
});

test("the command cycles shown, folded, hidden", () => {
  assert.equal(nextLinkLineDisplay("shown"), "folded");
  assert.equal(nextLinkLineDisplay("folded"), "hidden");
  assert.equal(nextLinkLineDisplay("hidden"), "shown");
});
