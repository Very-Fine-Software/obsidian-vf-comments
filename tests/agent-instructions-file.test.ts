import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { STANDALONE_INSTRUCTIONS_FILE, agentInstructions, standaloneInstructions } from "../src/core/agent-note";
import { DEFAULT_PATH_SETTINGS } from "../src/core/paths";

// npm test runs from the repo root.
const committed = readFileSync(path.resolve(process.cwd(), STANDALONE_INSTRUCTIONS_FILE), "utf8");

test("the committed standalone instructions are the generated ones (npm run agent-instructions)", () => {
  assert.equal(committed, standaloneInstructions(DEFAULT_PATH_SETTINGS));
});

test("the standalone file carries the note exactly as the plugin writes it at the defaults", () => {
  assert.ok(committed.includes(agentInstructions(DEFAULT_PATH_SETTINGS)));
});
