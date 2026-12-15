import assert from "node:assert/strict";
import test from "node:test";

import {
  EDITED_MARK_PREFIX,
  editableLastEntry,
  editLastEntry,
} from "../src/core/entry-edit";
import { parseThread } from "../src/core/thread-file";

const file = (entries: string) =>
  [
    "---",
    "thread: t-20261121-x",
    'doc: "design/a.md"',
    "anchor:",
    '  exact: "x"',
    "opened: 2026-11-21 13:00",
    "by: alice",
    "state: open",
    "---",
    "",
    '# "x"',
    "",
    entries,
  ].join("\n");

const two = file(
  "## bob · 2026-11-21 13:00\nA question.\n\n## alice · 2026-11-21 13:05\nMy answr, with a typo.\n",
);

test("only the reader's own last entry, with no verb and not a seen, can be edited", () => {
  const t = parseThread(two)!;
  assert.deepEqual(editableLastEntry(t, "alice"), { index: 1, author: "alice", date: "2026-11-21 13:05" });
  assert.equal(editableLastEntry(t, "bob"), null, "someone else's");
  assert.equal(editableLastEntry(t, ""), null, "no name set");
  const replied = parseThread(two + "\n## bob · 2026-11-21 13:10\nThanks.\n")!;
  assert.equal(editableLastEntry(replied, "alice"), null, "replied since");
  const resolved = parseThread(file("## alice · 2026-11-21 13:05 · resolved\nDone.\n"))!;
  assert.equal(editableLastEntry(resolved, "alice"), null, "a resolve");
  const seen = parseThread(file("## bob · 2026-11-21 13:00\nQ.\n\n## alice · 2026-11-21 13:05\nseen\n"))!;
  assert.equal(editableLastEntry(seen, "alice"), null, "a seen");
  assert.equal(editableLastEntry(parseThread(file(""))!, "alice"), null, "no entries");
});

test("an edit rewrites only the last entry's body and marks it edited, out of sight", () => {
  const out = editLastEntry(two, { index: 1, author: "alice", date: "2026-11-21 13:05" }, "My answer, fixed.", "2026-11-21 13:20");
  assert.equal(out.ok, true);
  if (!out.ok) return;
  assert.ok(out.text.startsWith(two.slice(0, two.indexOf("## alice"))), "everything above is untouched");
  assert.ok(out.text.endsWith(`## alice · 2026-11-21 13:05\nMy answer, fixed.\n${EDITED_MARK_PREFIX}2026-11-21 13:20 -->\n`));
  const t = parseThread(out.text)!;
  assert.equal(t.entries.length, 2);
  assert.equal(t.entries[1].body, "My answer, fixed.", "the mark is not part of the body");
  assert.equal(t.entries[1].edited, "2026-11-21 13:20");
  // A second edit replaces the mark rather than stacking another.
  const again = editLastEntry(out.text, { index: 1, author: "alice", date: "2026-11-21 13:05" }, "Fixed twice.", "2026-11-21 13:30");
  assert.equal(again.ok, true);
  if (!again.ok) return;
  assert.equal(again.text.split(EDITED_MARK_PREFIX).length, 2);
  assert.equal(parseThread(again.text)!.entries[1].edited, "2026-11-21 13:30");
  assert.equal(parseThread(again.text)!.entries[1].body, "Fixed twice.");
});

test("an edit is refused when someone replied, or the entry is no longer the one opened", () => {
  const replied = two + "\n## bob · 2026-11-21 13:10\nThanks.\n";
  const r = editLastEntry(replied, { index: 1, author: "alice", date: "2026-11-21 13:05" }, "x", "2026-11-21 13:20");
  assert.deepEqual(r, { ok: false, reason: "replied" });
  const other = editLastEntry(two, { index: 1, author: "alice", date: "2026-11-21 13:04" }, "x", "2026-11-21 13:20");
  assert.deepEqual(other, { ok: false, reason: "changed" });
  const empty = editLastEntry(two, { index: 1, author: "alice", date: "2026-11-21 13:05" }, "   ", "2026-11-21 13:20");
  assert.deepEqual(empty, { ok: false, reason: "empty" });
});

test("a file an older reader parses keeps the same entries", () => {
  // Older plugin versions and agents see the mark as one more body line: an
  // HTML comment, which Obsidian does not draw.
  const out = editLastEntry(two, { index: 1, author: "alice", date: "2026-11-21 13:05" }, "Fixed.", "2026-11-21 13:20");
  assert.ok(out.ok);
  if (!out.ok) return;
  const lines = out.text.split("\n").filter((l) => l.startsWith("## "));
  assert.deepEqual(lines, ["## bob · 2026-11-21 13:00", "## alice · 2026-11-21 13:05"]);
});

test("an fyi entry can be edited by its author, and keeps its · fyi heading", () => {
  const text = file(
    "## bob · 2026-11-21 13:00\nA question.\n\n## alice · 2026-11-21 13:05 · fyi\nDone, nothing needd.\n",
  );
  const thread = parseThread(text);
  assert.ok(thread);
  const target = editableLastEntry(thread, "alice");
  assert.ok(target);
  const result = editLastEntry(text, target, "Done, nothing needed.", "2026-11-21 13:07");
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.match(result.text, /^## alice · 2026-11-21 13:05 · fyi$/m);
  const after = parseThread(result.text);
  assert.equal(after?.entries[1].fyi, true);
  assert.equal(after?.entries[1].body, "Done, nothing needed.");
  assert.equal(after?.entries[1].edited, "2026-11-21 13:07");
});

test("an edit to a CRLF thread file keeps its endings", () => {
  const crlf = two.replace(/\n/g, "\r\n");
  const target = editableLastEntry(parseThread(crlf)!, "alice")!;
  const result = editLastEntry(crlf, target, "My answer.", "2026-11-21 13:20");
  assert.ok(result.ok);
  assert.ok(!/[^\r]\n/.test(result.text), "every line still ends in CRLF");
  const t = parseThread(result.text)!;
  assert.equal(t.entries.length, 2);
  assert.equal(t.entries[1].body, "My answer.");
  assert.equal(t.entries[1].edited, "2026-11-21 13:20");
});

test("an edit containing a heading-shaped line stays one entry, and re-saving it changes nothing", () => {
  const target = editableLastEntry(parseThread(two)!, "alice")!;
  const body = "Quoting bob:\n## bob · 2026-11-21 13:00\nA question.";
  const result = editLastEntry(two, target, body, "2026-11-21 13:20");
  assert.ok(result.ok);
  const t = parseThread(result.text)!;
  assert.equal(t.entries.length, 2);
  assert.equal(t.entries[1].body, "Quoting bob:\n\\## bob · 2026-11-21 13:00\nA question.");
  const again = editLastEntry(result.text, target, t.entries[1].body, "2026-11-21 13:25");
  assert.ok(again.ok);
  assert.equal(parseThread(again.text)!.entries[1].body, t.entries[1].body);
});
