import assert from "node:assert/strict";
import test from "node:test";

import {
  COMMAND_GROUPS,
  COMMAND_NAMES,
  commandNameInText,
  firstCommentHint,
} from "../src/core/command-names";

test("every command name starts with its group's word, so the palette groups them", () => {
  for (const [id, name] of Object.entries(COMMAND_NAMES))
    assert.ok(COMMAND_GROUPS.some((g) => name.startsWith(`${g} `)), `${id}: ${name}`);
});

test("the walks are under Jump, the drawing commands under Excalidraw", () => {
  const ids = (prefix: string) =>
    Object.entries(COMMAND_NAMES)
      .filter(([, n]) => n.startsWith(prefix))
      .map(([id]) => id)
      .sort();
  assert.deepEqual(ids("Jump:"), [
    "jump-next-needs-you", "jump-previous-needs-you", "jump-to-reply", "toggle-needs-attention-scope",
  ]);
  // No old command is kept for its key: a 1.0 user has none (v1 review D5).
  for (const name of Object.values(COMMAND_NAMES)) assert.doesNotMatch(name, /old command/);
  assert.deepEqual(ids("Excalidraw:"), ["drop-comment-bubble", "place-comment-bubble"]);
  assert.match(COMMAND_NAMES["cycle-marker-display"], /markers in the text/);
});

test("an empty pane says how to make a first comment, naming the bound key when there is one", () => {
  const none = firstCommentHint(null);
  assert.equal(
    none.text,
    "Select some words, then right-click → Comment on selection, or run “new comment on the selection” from the command palette.",
  );
  assert.equal(none.offerHotkeys, true);
  const bound = firstCommentHint("⇧⌘M");
  assert.equal(bound.text, "Select some words, then press ⇧⌘M (or right-click → Comment on selection).");
  assert.equal(bound.offerHotkeys, false);
});

test("a command quoted in a sentence drops its group word", () => {
  assert.equal(commandNameInText("comment-on-selection"), "new comment on the selection");
  assert.equal(commandNameInText("jump-to-reply"), "to the comment I'm replying in");
});
