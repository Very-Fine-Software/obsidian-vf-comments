import { test } from "node:test";
import assert from "node:assert/strict";
import { waitForLinkUpdate } from "../src/core/link-update-wait";
import { applyEdits } from "../src/core/footnotes";
import { relinkEdits } from "../src/core/footnotes";

/** A fake clock: sleep advances it, and `openUntil` says when the dialog closes. */
function clock(openUntil: number | ((t: number) => boolean)) {
  let t = 0;
  const slept: number[] = [];
  const open = typeof openUntil === "number" ? (x: number) => x < openUntil : openUntil;
  return {
    slept,
    now: () => t,
    sleep: async (ms: number) => {
      slept.push(ms);
      t += ms;
    },
    promptOpen: () => open(t),
  };
}

test("no dialog: only the settle time is waited", async () => {
  const c = clock(0);
  assert.equal(await waitForLinkUpdate({ ...c, settleMs: 1000 }), "clear");
  assert.deepEqual(c.slept, [1000]);
});

test("a dialog clicked late is waited out before the settle starts", async () => {
  const c = clock(5000);
  assert.equal(await waitForLinkUpdate({ ...c, settleMs: 1000, pollMs: 250 }), "clear");
  // Past the click at 5 s, then the full settle after it.
  assert.equal(c.now(), 6000);
  assert.equal(c.slept.at(-1), 1000);
});

test("a dialog that opens during the settle is waited out too", async () => {
  // Open 0–500 ms, closed, then open again 1000–3000 ms.
  const c = clock((t) => t < 500 || (t >= 1000 && t < 3000));
  assert.equal(await waitForLinkUpdate({ ...c, settleMs: 1000, pollMs: 250 }), "clear");
  assert.ok(c.now() >= 4000, `finished at ${c.now()}`);
});

test("a dialog left open past the limit times out, so the document is left alone", async () => {
  const c = clock(Number.POSITIVE_INFINITY);
  assert.equal(await waitForLinkUpdate({ ...c, settleMs: 1000, pollMs: 250, maxWaitMs: 2000 }), "timed-out");
  assert.ok(c.now() <= 2250);
});

// The collision itself: Obsidian's update is positions in the text as it was
// when the file moved. Applied after a follow rewrote the definition line, it
// garbles the link; applied first, the follow's edit (worked out on the text
// as it is when written) repairs what Obsidian wrote.
const before = 'Hello there[^t-abc123].\n\n[^t-abc123]: [thread: "Hello there"](../../vfcomments/design/a/doc.md/t-abc123.md)\n';
const oldLink = "../../vfcomments/design/a/doc.md/t-abc123.md";
const obsidianEdit = { from: before.indexOf(oldLink), to: before.indexOf(oldLink) + oldLink.length, text: "t-abc123.md" };
const ourLink = "../../../vfcomments/design/b/c/doc.md/t-abc123.md";

test("Obsidian's stale-position edit after ours garbles the line (the bug)", () => {
  const ours = applyEdits(before, relinkEdits(before, "t-abc123", ourLink));
  const garbled = applyEdits(ours, [obsidianEdit]);
  assert.notEqual(garbled, ours);
  assert.ok(!garbled.includes(`(${ourLink})`));
});

test("Obsidian's edit first, ours after on the current text: the link comes out right", () => {
  const theirs = applyEdits(before, [obsidianEdit]);
  const fixed = applyEdits(theirs, relinkEdits(theirs, "t-abc123", ourLink));
  assert.ok(fixed.endsWith(`[^t-abc123]: [thread: "Hello there"](${ourLink})\n`));
});
