import assert from "node:assert/strict";
import test from "node:test";

import {
  FIXED_SETTINGS_TEXT,
  THREADS_HOME_LABEL,
  threadsHomeOptions,
  allStatusColorsDesc,
  customSettingsSwitchDesc,
  hideFromSearchDesc,
  instructionsFileDesc,
  needsAttentionDesc,
  shiftClick,
} from "../src/core/settings-text";

/** Every variant a setting's description can take, alongside the fixed text. */
const ALL_TEXT = [
  ...FIXED_SETTINGS_TEXT,
  customSettingsSwitchDesc(true),
  customSettingsSwitchDesc(false),
  hideFromSearchDesc(true, "vfcomments"),
  hideFromSearchDesc(false, "vfcomments"),
  needsAttentionDesc(true),
  needsAttentionDesc(false),
  allStatusColorsDesc(true),
  allStatusColorsDesc(false),
  instructionsFileDesc("AGENTS.md"),
];

test("the settings text uses the names the screen uses, not the format's", () => {
  // One name per thing: a comment, a comment footnote, a passage.
  for (const text of ALL_TEXT) {
    assert.doesNotMatch(text, /\bentr(y|ies)\b/i, text);
    assert.doesNotMatch(text, /\blink lines?\b/i, text);
    assert.doesNotMatch(text, /\banchor/i, text);
    assert.doesNotMatch(text, /\bprovenance\b/i, text);
    // The screen says comment and reply; "thread" is the file format's word.
    assert.doesNotMatch(text, /\bthreads?\b/i, text);
  }
});

test("a shift-click is written the way the platform writes it", () => {
  assert.equal(shiftClick(true), "⇧-click");
  assert.equal(shiftClick(false), "Shift-click");
  assert.match(needsAttentionDesc(true), /\(⇧-click goes back\.\)$/);
  assert.match(needsAttentionDesc(false), /\(Shift-click goes back\.\)$/);
});

test("a switch's description says what is true now, and differs with the switch", () => {
  assert.match(customSettingsSwitchDesc(false), /^Using the defaults/);
  assert.match(customSettingsSwitchDesc(true), /^Using your own settings/);
  assert.match(allStatusColorsDesc(false), /Open color/);
  assert.match(allStatusColorsDesc(true), /their own colors\.$/);
  assert.notEqual(hideFromSearchDesc(true, "x"), hideFromSearchDesc(false, "x"));
});

test("the folder and file named in a description are the ones set", () => {
  assert.match(hideFromSearchDesc(false, "notes-comments"), /“notes-comments” folders/);
  assert.match(hideFromSearchDesc(true, "notes-comments"), /“notes-comments” folders/);
  assert.match(instructionsFileDesc("AI.md"), /into AI\.md \(only between/);
});

test("the Where choices are all named as places", () => {
  for (const label of Object.values(THREADS_HOME_LABEL)) assert.match(label, /^(In|Beside|Under) /);
});

test("the named parent folder is offered only to a vault already using it", () => {
  assert.deepEqual(Object.keys(threadsHomeOptions("vault-root")), ["vault-root", "beside-document"]);
  assert.deepEqual(Object.keys(threadsHomeOptions("beside-document")), ["vault-root", "beside-document"]);
  assert.deepEqual(Object.keys(threadsHomeOptions("named-folder")), ["vault-root", "beside-document", "named-folder"]);
  assert.equal(threadsHomeOptions("named-folder")["named-folder"], THREADS_HOME_LABEL["named-folder"]);
});
