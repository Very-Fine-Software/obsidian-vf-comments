import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CLAUDE_FILE_SUGGEST_SCRIPT,
  fileSuggestCommand,
  fileSuggestScriptFor,
  isOwnHelperScript,
  mergeFileSuggestion,
  runsFileSuggest,
} from "../src/core/claude-file-suggest";

test("the embedded script is tools/claude-file-suggest, word for word", () => {
  assert.equal(CLAUDE_FILE_SUGGEST_SCRIPT, readFileSync("tools/claude-file-suggest", "utf8"));
});

test("the script hides the vault's comments folder name", () => {
  assert.match(fileSuggestScriptFor("vfcomments"), /HIDDEN_DIRS = \{"vfcomments"\}/);
  assert.match(fileSuggestScriptFor("design/notes-comments/"), /HIDDEN_DIRS = \{"notes-comments"\}/);
});

test("the command quotes the path, apostrophes included", () => {
  assert.equal(fileSuggestCommand("/v/it's/x.py"), `python3 -I '/v/it'\\''s/x.py'`);
});

test("merging adds fileSuggestion and keeps the rest", () => {
  const cmd = fileSuggestCommand("/v/.claude/x.py");
  const r = mergeFileSuggestion('{"permissions": {"allow": ["Bash(ls)"]}}', cmd);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const out = JSON.parse(r.text);
  assert.deepEqual(out.permissions, { allow: ["Bash(ls)"] });
  assert.deepEqual(out.fileSuggestion, { type: "command", command: cmd });
  assert.equal(runsFileSuggest(r.text, cmd), true);
  assert.equal(mergeFileSuggestion(null, cmd).ok, true);
});

test("a fileSuggestion of the user's own, or a broken file, is left alone", () => {
  const cmd = fileSuggestCommand("/v/.claude/x.py");
  assert.equal(mergeFileSuggestion('{"fileSuggestion": {"type": "command", "command": "mine"}}', cmd).ok, false);
  assert.equal(mergeFileSuggestion("{not json", cmd).ok, false);
  assert.equal(mergeFileSuggestion("[]", cmd).ok, false);
  const same = mergeFileSuggestion(JSON.stringify({ fileSuggestion: { type: "command", command: cmd } }), cmd);
  assert.equal(same.ok && same.changed, false);
});

test("a command an earlier build wrote without -I is recognised and upgraded", () => {
  const cmd = fileSuggestCommand("/v/.claude/x.py");
  const old = JSON.stringify({ fileSuggestion: { type: "command", command: "python3 '/v/.claude/x.py'" } });
  assert.equal(runsFileSuggest(old, cmd), true);
  const r = mergeFileSuggestion(old, cmd);
  assert.equal(r.ok && r.changed, true);
  if (r.ok) assert.equal(JSON.parse(r.text).fileSuggestion.command, cmd);
  assert.match(CLAUDE_FILE_SUGGEST_SCRIPT, /^#!\/usr\/bin\/env -S python3 -I\n/);
});

test("only a script VF Comments wrote counts as its own", () => {
  assert.equal(isOwnHelperScript(fileSuggestScriptFor("vfcomments")), true);
  assert.equal(isOwnHelperScript(fileSuggestScriptFor("notes/comments")), true);
  assert.equal(isOwnHelperScript("#!/usr/bin/env python3\nprint('mine')\n"), false);
});
