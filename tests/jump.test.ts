import assert from "node:assert/strict";
import test from "node:test";

import {
  type JumpItem,
  currentCommentId,
  jumpOrder,
  jumpPlace,
  jumpTarget,
  walkHasStops,
  walkStops,
} from "../src/core/jump";

const items: JumpItem[] = [
  { id: "late", review: true, position: 900 },
  { id: "early", review: true, position: 10 },
  { id: "mine", review: false, position: 400 },
  { id: "lost", review: true, position: null },
  { id: "middle", review: true, position: 500 },
];

test("document order puts passages by position, then the ones without one", () => {
  assert.deepEqual(
    jumpOrder(items).map((i) => i.id),
    ["early", "mine", "middle", "late", "lost"],
  );
});

test("from the top, next is the first waiting comment and previous the last", () => {
  assert.equal(jumpTarget(items, "next"), "early");
  assert.equal(jumpTarget(items, "previous"), "lost");
});

test("from the comment last jumped to, steps skip comments not waiting and wrap", () => {
  assert.equal(jumpTarget(items, "next", { id: "early" }), "middle");
  assert.equal(jumpTarget(items, "next", { id: "late" }), "lost");
  assert.equal(jumpTarget(items, "next", { id: "lost" }), "early");
  assert.equal(jumpTarget(items, "previous", { id: "early" }), "lost");
  assert.equal(jumpTarget(items, "previous", { id: "middle" }), "early");
});

test("from a cursor position, the next waiting passage after it or the last before it", () => {
  assert.equal(jumpTarget(items, "next", { position: 450 }), "middle");
  assert.equal(jumpTarget(items, "previous", { position: 450 }), "early");
  assert.equal(jumpTarget(items, "previous", { position: 5 }), "lost");
  // A cursor at a passage's start is on that comment: next moves past it.
  assert.equal(jumpTarget(items, "next", { position: 10 }), "middle");
});

test("a comment no longer listed falls back to the cursor, then the top", () => {
  assert.equal(jumpTarget(items, "next", { id: "gone", position: 600 }), "late");
  assert.equal(jumpTarget(items, "next", { id: "gone" }), "early");
});

test("one waiting comment jumps to itself; none gives null", () => {
  const one: JumpItem[] = [{ id: "a", review: true, position: 3 }];
  assert.equal(jumpTarget(one, "next", { id: "a" }), "a");
  assert.equal(jumpTarget([{ id: "b", review: false, position: 1 }], "next"), null);
  assert.equal(jumpTarget([], "previous"), null);
});

test("a stop's place counts only the stops of its walk, in document order", () => {
  assert.deepEqual(jumpPlace(items, "middle"), { index: 2, total: 4 });
  assert.deepEqual(jumpPlace(items, "lost"), { index: 4, total: 4 });
});

test("the current comment is the last jump's while the cursor has not moved since", () => {
  const ranges = [
    { id: "t-a", from: 10, to: 20 },
    { id: "t-b", from: 40, to: 50 },
  ];
  assert.equal(currentCommentId({ cursor: 10, ranges, lastJump: { id: "t-a", cursor: 10 } }), "t-a");
  // On a drawing there is no cursor: the jump decides.
  assert.equal(currentCommentId({ cursor: null, ranges: [], lastJump: { id: "t-d", cursor: null } }), "t-d");
});

test("once the cursor moves, the passage under it is the current comment", () => {
  const ranges = [
    { id: "t-a", from: 10, to: 20 },
    { id: "t-b", from: 40, to: 50 },
  ];
  assert.equal(currentCommentId({ cursor: 45, ranges, lastJump: { id: "t-a", cursor: 10 } }), "t-b");
  assert.equal(currentCommentId({ cursor: 50, ranges, lastJump: null }), "t-b", "the passage's end counts");
  assert.equal(currentCommentId({ cursor: 30, ranges, lastJump: { id: "t-a", cursor: 10 } }), null);
});

test("nested passages: the innermost one holds the cursor", () => {
  const ranges = [
    { id: "t-outer", from: 0, to: 100 },
    { id: "t-inner", from: 30, to: 40 },
  ];
  assert.equal(currentCommentId({ cursor: 35, ranges, lastJump: null }), "t-inner");
  assert.equal(currentCommentId({ cursor: 60, ranges, lastJump: null }), "t-outer");
});

test("a jump to an open item names no comment", () => {
  const ranges = [{ id: "t-a", from: 10, to: 20 }];
  assert.equal(currentCommentId({ cursor: 5, ranges, lastJump: { id: "item:5", cursor: 5 } }), null);
  assert.equal(currentCommentId({ cursor: 15, ranges, lastJump: { id: "item:5", cursor: 15 } }), "t-a");
});

test("walkStops: each walk takes its own kinds, and only its stops count", () => {
  const comments = [
    { id: "c1", review: true, position: 50 },
    { id: "c2", review: false, position: 10 },
  ];
  const items = [
    { id: "i1", state: "open" as const, waitsOnOthers: false, position: 20 },
    { id: "i2", state: "open" as const, waitsOnOthers: true, position: 30 },
    { id: "i3", state: "closed" as const, waitsOnOthers: false, position: 40 },
  ];
  const stopIds = (walk: "all" | "comments" | "items") =>
    walkStops(walk, comments, items)
      .filter((s) => s.review)
      .map((s) => s.id);
  assert.deepEqual(stopIds("all"), ["c1", "i1"]);
  assert.deepEqual(stopIds("comments"), ["c1"]);
  assert.deepEqual(stopIds("items"), ["i1", "i2"]);
  assert.equal(walkStops("comments", comments, items).length, 2);
  assert.equal(walkStops("items", comments, items).length, 3);
});

test("walkHasStops: the jump button is lit only when its walk would go somewhere", () => {
  const none = walkStops("all", [{ id: "c", review: false, position: 1 }], [
    { id: "i", state: "open" as const, waitsOnOthers: true, position: 2 },
  ]);
  assert.equal(walkHasStops(none), false);
  // The same item is a stop of the open-item walk.
  assert.equal(
    walkHasStops(walkStops("items", [], [{ id: "i", state: "open" as const, waitsOnOthers: true, position: 2 }])),
    true,
  );
  assert.equal(walkHasStops(walkStops("comments", [], [])), false);
  // Where walkStops says there is a stop, jumpTarget finds one; and only there.
  for (const walk of ["all", "comments", "items"] as const) {
    const stops = walkStops(walk, [{ id: "c", review: true, position: 5 }], [
      { id: "i", state: "open" as const, waitsOnOthers: false, position: 9 },
    ]);
    assert.equal(walkHasStops(stops), jumpTarget(stops, "next") !== null);
  }
});
