import assert from "node:assert/strict";
import test from "node:test";

import { bottomOverlap, revealDelta } from "../src/core/keep-visible";

// The pane and status bar as measured in a 1024x800 window, 0.17.1.
const pane = { top: 40, bottom: 800, left: 724, right: 1024 };
const bar = { top: 773, bottom: 800, left: 722.7, right: 1024 };

test("the status bar covers the pane from its top edge to the pane's bottom", () => {
  assert.equal(bottomOverlap(pane, bar), 27);
  // A pane that ends above the window's bottom loses only what is under the bar.
  assert.equal(bottomOverlap({ ...pane, bottom: 790 }, bar), 17);
});

test("no bar, an empty bar, or a bar beside the pane covers nothing", () => {
  assert.equal(bottomOverlap(pane, null), 0);
  assert.equal(bottomOverlap(pane, { ...bar, top: 800 }), 0);
  assert.equal(bottomOverlap(pane, { ...bar, left: 1024, right: 1024 }), 0);
  assert.equal(bottomOverlap(pane, { ...bar, left: 300, right: 700 }), 0);
  assert.equal(bottomOverlap(pane, { ...bar, top: 820, bottom: 850 }), 0);
  assert.equal(bottomOverlap({ ...pane, top: 0, bottom: 0 }, bar), 0);
});

const view = { top: 40, bottom: 773 };

test("nothing scrolls while the caret and the box's bottom are in view", () => {
  assert.equal(revealDelta(view, { top: 700, bottom: 716 }, 760), 0);
});

test("a box growing under the status bar scrolls its bottom clear of it", () => {
  // 0.17.1: caret line ends at 811, the buttons at 849, the bar starts at 773.
  assert.equal(revealDelta(view, { top: 793, bottom: 811 }, 849), 849 - 767);
});

test("the caret wins when the box is taller than the visible region", () => {
  // Showing the bottom (1500) would push the caret (top 200) off the top.
  assert.equal(revealDelta(view, { top: 200, bottom: 218 }, 1500), 200 - 46);
});

test("a caret moved above the view scrolls up; the box's bottom never does", () => {
  assert.equal(revealDelta(view, { top: 10, bottom: 28 }, 300), 10 - 46);
  assert.equal(revealDelta(view, { top: 300, bottom: 318 }, 100), 0);
});

test("a caret below the view is revealed even with the box's bottom in view", () => {
  assert.equal(revealDelta(view, { top: 770, bottom: 790 }, 700), 790 - 767);
});

test("a visible region too small for the margins scrolls nothing", () => {
  assert.equal(
    revealDelta({ top: 100, bottom: 105 }, { top: 300, bottom: 318 }, 400),
    0,
  );
});
