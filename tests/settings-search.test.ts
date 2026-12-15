import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SEARCHABLE_SETTINGS } from "../src/core/settings-search";
import * as text from "../src/core/settings-text";

// Each searchable name is a row the settings tab draws: written out in
// settings.ts, or one of the named constants it uses.
test("every searchable setting is a row the tab draws", () => {
  const source = readFileSync(resolve(__dirname, "../../src/obsidian/settings.ts"), "utf8");
  const constants = new Set<unknown>(Object.values(text).filter((v: unknown) => typeof v === "string"));
  for (const { name } of SEARCHABLE_SETTINGS) {
    assert.ok(source.includes(`"${name}"`) || constants.has(name), `not a row: ${name}`);
  }
});

test("no setting is listed twice", () => {
  const names = SEARCHABLE_SETTINGS.map((s) => s.name);
  assert.equal(new Set(names).size, names.length);
});
