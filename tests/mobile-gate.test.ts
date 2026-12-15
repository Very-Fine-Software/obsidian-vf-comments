import assert from "node:assert/strict";
import test from "node:test";

import { readRunOnMobile, runsOnThisDevice } from "../src/core/mobile-gate";

test("the plugin runs in full on desktop, and on mobile only once turned on there", () => {
  assert.equal(runsOnThisDevice(false, null), true);
  assert.equal(runsOnThisDevice(false, false), true);
  assert.equal(runsOnThisDevice(true, null), false);
  assert.equal(runsOnThisDevice(true, undefined), false);
  assert.equal(runsOnThisDevice(true, true), true);
});

test("only a stored true turns it on; anything else is off", () => {
  for (const v of ["true", 1, {}, [], false, null, undefined]) assert.equal(readRunOnMobile(v), false, String(v));
  assert.equal(readRunOnMobile(true), true);
});
