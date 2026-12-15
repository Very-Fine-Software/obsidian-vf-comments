import assert from "node:assert/strict";
import test from "node:test";

import { buildIdentityParts, formatBuildIdentity } from "../src/core/build-identity";

test("formatBuildIdentity leads with the release version, then build count, local time and sha", () => {
  const iso = new Date(2026, 10, 9, 15, 30).toISOString();
  assert.equal(
    formatBuildIdentity({ version: "0.18.1", count: 12, sha: "abc1234+", time: iso }),
    "0.18.1 · build 12 · 2026-11-09 15:30 · abc1234+",
  );
  assert.deepEqual(buildIdentityParts({ version: "0.18.1", count: 12 }), ["0.18.1", "build 12"]);
});

test("formatBuildIdentity omits what it does not know and renders nothing when it knows nothing", () => {
  assert.equal(formatBuildIdentity({ sha: "abc1234" }), "abc1234");
  assert.equal(formatBuildIdentity({ count: 3 }), "build 3");
  assert.equal(formatBuildIdentity({ version: "  " }), "");
  assert.equal(formatBuildIdentity({ version: "0.18.1" }), "0.18.1");
  assert.equal(formatBuildIdentity({ time: "not a date" }), "");
  assert.equal(formatBuildIdentity({}), "");
});
