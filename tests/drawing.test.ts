import assert from "node:assert/strict";
import test from "node:test";

import {
  BUBBLE_OVERLAP,
  bubbleAnchor,
  bubbleData,
  bubbleLink,
  bubblePosition,
  bubbleThreadId,
  bubbleUnder,
  contains,
  drawingName,
  followPlan,
  isDrawingPath,
  isQuoteless,
  reanchor,
  sameAnchor,
  sceneFromClient,
  scrollToCentre,
  shapeUnder,
  unpairableTextIds,
} from "../src/core/drawing";
import { hasProblem } from "../src/core/review-state";
import { DEFAULT_PATH_SETTINGS, threadFilePath, threadsDirFor } from "../src/core/paths";

const DESIGN = { ...DEFAULT_PATH_SETTINGS, threadsHome: "named-folder" as const, rootFolder: "design" };
import {
  type Thread,
  appendEntry,
  parseThread,
  serializeThread,
} from "../src/core/thread-file";

const DRAWING = "design/notes/topology.excalidraw.md";

const drawingThread = (): Thread => ({
  id: "t-20261118-drawing",
  doc: DRAWING,
  anchor: { exact: "" },
  opened: "2026-11-18 14:00",
  by: "alice",
  state: "open",
  entries: [],
});

test("a drawing is told by its name, with or without the .md", () => {
  assert.equal(isDrawingPath(DRAWING), true);
  assert.equal(isDrawingPath("sketch.EXCALIDRAW.md"), true);
  assert.equal(isDrawingPath("old/sketch.excalidraw"), true);
  assert.equal(isDrawingPath("design/notes/excalidraw.md"), false);
  assert.equal(isDrawingPath("design/notes/report.md"), false);
});

test("a drawing's name drops the folder and both endings", () => {
  assert.equal(drawingName(DRAWING), "topology");
  assert.equal(drawingName("sketch.excalidraw"), "sketch");
});

test("a drawing's comment folder is its whole file name", () => {
  assert.equal(threadsDirFor(DRAWING, DESIGN), "design/vfcomments/notes/topology.excalidraw.md");
  assert.equal(
    threadFilePath(DRAWING, "t-20261118-drawing", DESIGN),
    "design/vfcomments/notes/topology.excalidraw.md/t-20261118-drawing.md",
  );
});

test("a comment with no quote is written with an empty exact and a title in words", () => {
  const text = serializeThread(drawingThread());
  assert.match(text, /^anchor:\n {2}exact: ""\n/m);
  assert.match(text, /^# Comment on topology$/m);
  assert.doesNotMatch(text, /^# ""$/m);
});

test("a comment with no quote reads back as it was written, entries and all", () => {
  let text = serializeThread(drawingThread());
  text = appendEntry(text, {
    author: "alice",
    date: "2026-11-18 14:01",
    body: "The arrow points the wrong way.",
  });
  const thread = parseThread(text);
  assert.ok(thread);
  assert.equal(thread.anchor.exact, "");
  assert.equal(isQuoteless(thread), true);
  assert.equal(thread.doc, DRAWING);
  assert.equal(thread.preamble, undefined);
  assert.deepEqual(
    thread.entries.map((e) => e.body),
    ["The arrow points the wrong way."],
  );
});

test("a comment on a passage is not quote-less", () => {
  assert.equal(isQuoteless({ anchor: { exact: "some words" } }), false);
});

test("a drawing comment is never a problem: its anchor is not looked for", () => {
  assert.equal(
    hasProblem({
      anchorFound: null,
      ambiguous: false,
      definitionMissing: false,
      markerMissing: false,
    }),
    false,
  );
});

test("a bubble names its thread in custom data and anything else is not a bubble", () => {
  assert.equal(
    bubbleThreadId(bubbleData("t-20261118-drawing")),
    "t-20261118-drawing",
  );
  assert.equal(bubbleThreadId(undefined), null);
  assert.equal(bubbleThreadId(null), null);
  assert.equal(bubbleThreadId("vfComments"), null);
  assert.equal(
    bubbleThreadId({ other: { thread: "t-20261118-drawing" } }),
    null,
  );
  assert.equal(bubbleThreadId({ vfComments: { thread: "" } }), null);
  assert.equal(bubbleThreadId({ vfComments: { thread: 7 } }), null);
});

test("a bubble links to the thread file by vault path, without .md", () => {
  assert.equal(
    bubbleLink("design/vfcomments/topology.excalidraw/t-20261118-drawing.md"),
    "[[design/vfcomments/topology.excalidraw/t-20261118-drawing]]",
  );
});

test("a bubble sits over the top-right corner of the selection", () => {
  const at = bubblePosition(
    { x: 0, y: 0, width: 200, height: 100 },
    { x: 999, y: 999 },
    { x: 500, y: 500 },
    35,
  );
  assert.deepEqual(at, { x: 200 - BUBBLE_OVERLAP, y: -35 + BUBBLE_OVERLAP });
});

test("with nothing selected a bubble is centred on the pointer, else on the middle of the view", () => {
  assert.deepEqual(
    bubblePosition(null, { x: 120, y: 220 }, { x: 500, y: 500 }, 40),
    {
      x: 100,
      y: 200,
    },
  );
  assert.deepEqual(bubblePosition(null, null, { x: 500, y: 500 }, 40), {
    x: 480,
    y: 480,
  });
});

test("scrolling to a point puts it in the middle of what the view shows", () => {
  const seen = { x: 5000, y: 5000, width: 800, height: 600 };
  const point = { x: 120, y: 220 };
  assert.equal(contains(seen, point), false);
  const { scrollX, scrollY } = scrollToCentre(seen, point);
  // A canvas's scroll is the negative of the drawing coordinate at its corner.
  const after = { x: -scrollX, y: -scrollY, width: 800, height: 600 };
  assert.equal(contains(after, point), true);
  assert.equal(after.x + after.width / 2, point.x);
  assert.equal(after.y + after.height / 2, point.y);
});

test("a text whose id is not 8 characters is unpairable; other elements and deleted texts are not", () => {
  const elements = [
    { id: "t0001", type: "text" },
    { id: "r0001", type: "rectangle" },
    { id: "4s0fJwAe", type: "text" },
    { id: "gone1", type: "text", isDeleted: true },
    { id: "aVeryLongExcalidrawId", type: "text" },
  ];
  assert.deepEqual(unpairableTextIds(elements), [
    "t0001",
    "aVeryLongExcalidrawId",
  ]);
  assert.deepEqual(unpairableTextIds([{ id: "abcd1234", type: "text" }]), []);
});

test("a click on screen maps to the drawing point under it, at any zoom and scroll", () => {
  assert.deepEqual(
    sceneFromClient({ scrollX: 0, scrollY: 0, offsetLeft: 0, offsetTop: 0 }, 100, 50),
    { x: 100, y: 50 },
  );
  // The canvas sits 300 px in and 40 px down, zoomed to 2x, scrolled so drawing x=-100 is at its left edge.
  assert.deepEqual(
    sceneFromClient(
      { scrollX: 100, scrollY: -20, offsetLeft: 300, offsetTop: 40, zoom: { value: 2 } },
      500,
      140,
    ),
    { x: 0, y: 70 },
  );
});

test("the bubble under a point is the topmost live one; other elements and deleted bubbles do not count", () => {
  const bubble = (id: string, x: number, extra = {}) => ({
    x, y: 0, width: 40, height: 40, customData: bubbleData(id), ...extra,
  });
  const shape = { x: 0, y: 0, width: 200, height: 200 };
  const elements = [shape, bubble("t-a", 0), bubble("t-b", 20), bubble("t-c", 30, { isDeleted: true })];
  assert.equal(bubbleUnder(elements, { x: 10, y: 10 }), "t-a");
  assert.equal(bubbleUnder(elements, { x: 35, y: 10 }), "t-b");
  assert.equal(bubbleUnder(elements, { x: 65, y: 10 }), null);
  assert.equal(bubbleUnder(elements, { x: 150, y: 150 }), null);
});

test("a bubble's anchor round-trips through its custom data; a bubble without one, or a broken one, follows nothing", () => {
  const anchor = { shape: "rectA001" };
  assert.deepEqual(bubbleAnchor(bubbleData("t-a", anchor)), anchor);
  assert.equal(bubbleThreadId(bubbleData("t-a", anchor)), "t-a");
  assert.equal(bubbleAnchor(bubbleData("t-a")), null);
  assert.equal(bubbleAnchor({ vfComments: { thread: "t-a", anchor: { shape: 7 } } }), null);
  assert.equal(bubbleAnchor({ other: { anchor } }), null);
  assert.ok(sameAnchor(anchor, { shape: "rectA001" }));
  assert.ok(!sameAnchor(anchor, { shape: "rectB001" }));
  assert.ok(sameAnchor(null, null));
  assert.ok(!sameAnchor(anchor, null));
});

const el = (id: string, x: number, y: number, extra = {}) => ({ id, x, y, width: 100, height: 50, ...extra });

test("the shape under a point is the topmost live non-bubble, not a line or arrow; a text counts as its container", () => {
  const elements = [
    el("rectA001", 0, 0),
    el("textA001", 10, 10, { type: "text", containerId: "rectA001", width: 40, height: 20 }),
    el("rectB001", 50, 0),
    el("arrowA01", 0, 0, { type: "arrow", width: 400, height: 400 }),
    el("bubble01", 60, 10, { width: 30, height: 30, customData: bubbleData("t-a") }),
    el("goneA001", 0, 0, { isDeleted: true }),
  ];
  assert.equal(shapeUnder(elements, { x: 20, y: 15 }), "rectA001");
  assert.equal(shapeUnder(elements, { x: 70, y: 20 }), "rectB001");
  assert.equal(shapeUnder(elements, { x: 300, y: 300 }), null);
  assert.equal(shapeUnder(elements, { x: 70, y: 20 }, "rectB001"), "rectA001");
});

test("re-anchoring follows the shape under the bubble's centre, never the bubble itself", () => {
  const elements = [el("rectA001", 100, 100), el("rectB001", 400, 100)];
  const bubble = el("bubble01", 410, 110, { width: 30, height: 30, customData: bubbleData("t-a") });
  assert.deepEqual(reanchor([...elements, bubble], bubble), { shape: "rectB001" });
  assert.equal(reanchor([...elements, { ...bubble, x: 900 }], { ...bubble, x: 900 }), null);
});

test("a shape that moves takes its bubble along; a bubble moved alone is flagged; moving together needs nothing", () => {
  const anchored = (x: number, y: number) =>
    el("bubble01", x, y, { width: 30, height: 30, customData: bubbleData("t-a", { shape: "rectA001" }) });
  const seen = followPlan([el("rectA001", 0, 0), anchored(90, -10)], new Map()).seen;
  assert.deepEqual([...seen.keys()].sort(), ["bubble01", "rectA001"]);

  const shapeMoved = followPlan([el("rectA001", 20, 40), anchored(90, -10)], seen);
  assert.deepEqual(shapeMoved.follow, [{ id: "bubble01", x: 110, y: 30 }]);
  assert.deepEqual(shapeMoved.movedAlone, []);
  assert.deepEqual(shapeMoved.seen.get("bubble01"), { x: 110, y: 30 });

  const bubbleMoved = followPlan([el("rectA001", 0, 0), anchored(200, 200)], seen);
  assert.deepEqual(bubbleMoved.follow, []);
  assert.deepEqual(bubbleMoved.movedAlone, ["bubble01"]);

  const together = followPlan([el("rectA001", 5, 5), anchored(95, -5)], seen);
  assert.deepEqual(together.follow, []);
  assert.deepEqual(together.movedAlone, []);

  const deleted = followPlan([el("rectA001", 50, 50, { isDeleted: true }), anchored(90, -10)], seen);
  assert.deepEqual(deleted.follow, []);
  assert.deepEqual(deleted.movedAlone, []);

  // A bubble that follows nothing is still watched: moved, it may land on a shape.
  const loose = (x: number) => el("bubble02", x, 0, { customData: bubbleData("t-b") });
  const looseSeen = followPlan([el("rectA001", 0, 0), loose(500)], new Map()).seen;
  assert.ok(looseSeen.has("bubble02"));
  assert.deepEqual(followPlan([el("rectA001", 0, 0), loose(10)], looseSeen).movedAlone, ["bubble02"]);
  assert.deepEqual(followPlan([el("rectA001", 30, 0), loose(500)], looseSeen).follow, []);
});
