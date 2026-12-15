import assert from "node:assert/strict";
import test from "node:test";

import { JUMP_TOP_MARGIN, scrollTopToTop } from "../src/core/scroll-to-top";

// The pane as measured in a 1024x800 window, 0.18.1: its top at 40, a scroll
// range of 1235 px, the status bar's top edge at 773.
const viewTop = 40;
const maxScrollTop = 1235;
const barTop = 773;

test("a row low in the pane goes to the top, a margin below the pane's edge", () => {
  // The first open item's heading row, left at 757 by a "nearest" scroll.
  const next = scrollTopToTop({
    scrollTop: 450,
    maxScrollTop,
    viewTop,
    targetTop: 757,
  });
  assert.equal(next, 450 + 717 - JUMP_TOP_MARGIN);
  // Where the row's top lands once scrolled there.
  assert.equal(757 - (next - 450), viewTop + JUMP_TOP_MARGIN);
});

test("a row near the end of the list goes as high as the scroll range allows", () => {
  // The second open item, below a long expanded card: out of reach of the top.
  const next = scrollTopToTop({
    scrollTop: 1052,
    maxScrollTop,
    viewTop,
    targetTop: 757,
  });
  assert.equal(next, maxScrollTop);
  const top = 757 - (next - 1052);
  const bottom = 800 - (next - 1052);
  assert.ok(top > viewTop + JUMP_TOP_MARGIN);
  // Clear of the status bar, not half under it as before.
  assert.ok(bottom < barTop);
});

test("a row above the visible region scrolls the pane back up to it", () => {
  assert.equal(
    scrollTopToTop({ scrollTop: 1052, maxScrollTop, viewTop, targetTop: -200 }),
    1052 - 240 - JUMP_TOP_MARGIN,
  );
});

test("never above the start of the content", () => {
  assert.equal(
    // The first row, 20 px into the content: the margin would ask for -8.
    scrollTopToTop({ scrollTop: 20, maxScrollTop, viewTop, targetTop: 20 }),
    0,
  );
  assert.equal(
    scrollTopToTop({ scrollTop: 0, maxScrollTop, viewTop, targetTop: 44 }),
    0,
  );
});

test("content shorter than the pane does not scroll", () => {
  assert.equal(
    scrollTopToTop({ scrollTop: 0, maxScrollTop: 0, viewTop, targetTop: 500 }),
    0,
  );
  assert.equal(
    scrollTopToTop({
      scrollTop: 0,
      maxScrollTop: -10,
      viewTop,
      targetTop: 500,
    }),
    0,
  );
});

test("the margin can be set, and the result is a whole pixel", () => {
  assert.equal(
    scrollTopToTop(
      { scrollTop: 100, maxScrollTop, viewTop, targetTop: 300.6 },
      0,
    ),
    361,
  );
});
