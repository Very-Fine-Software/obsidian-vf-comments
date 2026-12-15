/**
 * Comments on a drawing (an Excalidraw file). A drawing has no passage to
 * quote, so its threads carry an empty `exact` and the drawing carries no
 * footnote marker and no definition line: a drawing's comments are the thread
 * files in its folder whose `doc:` is the drawing.
 *
 * A comment may have a bubble: a small element in the drawing whose link opens
 * the comment file and whose custom data names the thread id. The comment file is
 * the truth and the bubble only points at it. A thread with no bubble (never
 * placed, bubble deleted, drawing regenerated) is a comment on the drawing as a
 * whole; it is never "anchor not found" and never an orphan.
 *
 * Pure: nothing here knows Obsidian or Excalidraw.
 */

import { basename } from "./paths";
import type { Thread } from "./thread-file";

/** The file-name endings of an Excalidraw drawing: kept as Markdown, or the older plain form. */
export const DRAWING_SUFFIXES = [".excalidraw.md", ".excalidraw"];
/** The frontmatter key the Excalidraw plugin puts on every drawing, whatever its name. */
export const DRAWING_FRONTMATTER_KEY = "excalidraw-plugin";
/** The key under an element's custom data that makes it a comment bubble. */
export const BUBBLE_DATA_KEY = "vfComments";
/** What a bubble looks like: one text element holding this. */
export const BUBBLE_TEXT = "💬";

export function isDrawingPath(path: string): boolean {
  const lower = path.toLowerCase();
  return DRAWING_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

/** The drawing's name as a person would say it: no folder, no `.excalidraw.md`. */
export function drawingName(path: string): string {
  return basename(path)
    .replace(/\.md$/i, "")
    .replace(/\.excalidraw$/i, "");
}

/** True for a thread that quotes no passage: a comment on a drawing. */
export function isQuoteless(thread: Pick<Thread, "anchor">): boolean {
  return thread.anchor.exact === "";
}

/**
 * The shape a bubble follows: the id of the element it was placed on. Drag the
 * shape and the bubble moves by the same amount; drag the bubble and it follows
 * whatever is under it then, or nothing. No offset is kept: an offset written
 * on re-anchoring lands in the next undo step, so undo could leave it stale,
 * and following by the shape's own movement does not need one.
 */
export interface BubbleAnchor {
  shape: string;
}

/** What a bubble's custom data holds under `BUBBLE_DATA_KEY`. */
export interface BubbleRecord {
  thread: string;
  anchor?: BubbleAnchor;
}

/** The custom data that marks an element as the bubble of thread `id`, following `anchor` when given. */
export function bubbleData(
  id: string,
  anchor: BubbleAnchor | null = null,
): Record<string, BubbleRecord> {
  return {
    [BUBBLE_DATA_KEY]: anchor ? { thread: id, anchor } : { thread: id },
  };
}

/** The anchor a bubble's custom data names, or null for a bubble that follows nothing (every bubble placed before 0.10.0). */
export function bubbleAnchor(customData: unknown): BubbleAnchor | null {
  if (!bubbleThreadId(customData)) return null;
  const anchor = (customData as Record<string, { anchor?: unknown }>)[
    BUBBLE_DATA_KEY
  ].anchor;
  if (!anchor || typeof anchor !== "object") return null;
  const { shape } = anchor as Record<string, unknown>;
  return typeof shape === "string" && shape ? { shape } : null;
}

/**
 * The length of an element id the Excalidraw plugin can pair with its line in
 * a drawing's "Text Elements" section: the line must end in `^` and exactly
 * this many characters. A text whose id is any other length is read back from
 * the drawing's JSON only while no id in the file pairs; once one does (a
 * bubble, or any text added in Excalidraw), its text swallows every unpaired
 * line above it and the drawing reopens with one long text.
 */
export const PAIRABLE_ID_LENGTH = 8;

/**
 * The ids of the live text elements whose id cannot be paired with their
 * Text Elements line, in scene order. Placing a bubble on a drawing that has
 * any would break it the next time it opens.
 */
export function unpairableTextIds(
  elements: readonly { id: string; type?: string; isDeleted?: boolean }[],
): string[] {
  return elements
    .filter(
      (e) =>
        e.type === "text" &&
        !e.isDeleted &&
        e.id.length !== PAIRABLE_ID_LENGTH,
    )
    .map((e) => e.id);
}

/** The thread id an element's custom data names, or null when it is not a bubble. */
export function bubbleThreadId(customData: unknown): string | null {
  if (!customData || typeof customData !== "object") return null;
  const data = (customData as Record<string, unknown>)[BUBBLE_DATA_KEY];
  if (!data || typeof data !== "object") return null;
  const thread = (data as Record<string, unknown>).thread;
  return typeof thread === "string" && thread ? thread : null;
}

/** The wikilink a bubble carries: the comment file, by vault path without `.md`. */
export function bubbleLink(threadPath: string): string {
  return `[[${threadPath.replace(/\.md$/i, "")}]]`;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** How far a bubble's corner sits inside the top-right corner of what it is dropped on. */
export const BUBBLE_OVERLAP = 6;

/**
 * Where a new bubble's top-left corner goes: just over the top-right corner
 * of the selection when there is one, else centred on the pointer, else
 * centred on the middle of the view. `size` is the bubble's own side.
 */
export function bubblePosition(
  selection: Box | null,
  pointer: Point | null,
  centre: Point,
  size: number,
): Point {
  if (selection)
    return {
      x: selection.x + selection.width - BUBBLE_OVERLAP,
      y: selection.y - size + BUBBLE_OVERLAP,
    };
  const at = pointer ?? centre;
  return { x: at.x - size / 2, y: at.y - size / 2 };
}

/** True when `point` is inside `box`. */
export function contains(box: Box, point: Point): boolean {
  return (
    point.x >= box.x &&
    point.x <= box.x + box.width &&
    point.y >= box.y &&
    point.y <= box.y + box.height
  );
}

/**
 * The scroll that puts `point` in the middle of a view showing `seen` (both in
 * the drawing's own coordinates). A canvas's scroll is the negative of the
 * drawing coordinate at its top-left corner.
 */
export function scrollToCentre(
  seen: Box,
  point: Point,
): { scrollX: number; scrollY: number } {
  return {
    scrollX: seen.width / 2 - point.x,
    scrollY: seen.height / 2 - point.y,
  };
}

/** What a canvas's app state says about where it sits on screen and what it shows. */
export interface CanvasPlacement {
  scrollX: number;
  scrollY: number;
  offsetLeft?: number;
  offsetTop?: number;
  zoom?: { value: number };
}

/**
 * The drawing coordinate under a screen point (a pointer event's `clientX` /
 * `clientY`), for a canvas whose top-left corner sits at `offsetLeft` /
 * `offsetTop` on screen. The same sum Excalidraw's own
 * `viewportCoordsToSceneCoords` does.
 */
export function sceneFromClient(
  state: CanvasPlacement,
  clientX: number,
  clientY: number,
): Point {
  const zoom = state.zoom?.value ?? 1;
  return {
    x: (clientX - (state.offsetLeft ?? 0)) / zoom - state.scrollX,
    y: (clientY - (state.offsetTop ?? 0)) / zoom - state.scrollY,
  };
}

/** The thread id of the topmost live bubble under `point`, or null. Later elements are drawn on top. */
export function bubbleUnder(
  elements: readonly {
    x: number;
    y: number;
    width: number;
    height: number;
    isDeleted?: boolean;
    customData?: unknown;
  }[],
  point: Point,
): string | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const element = elements[i];
    if (element.isDeleted) continue;
    const id = bubbleThreadId(element.customData);
    if (id && contains(element, point)) return id;
  }
  return null;
}

/** An element as the anchoring helpers read it. */
export interface PlacedElement {
  id: string;
  type?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isDeleted?: boolean;
  containerId?: string | null;
  customData?: unknown;
}

/**
 * Element types a bubble never follows. A line or arrow is hit by its whole
 * bounding box, so a click beside a diagonal one would land on it; an arrow
 * bound to shapes moves with them anyway.
 */
const UNANCHORABLE_TYPES = new Set(["arrow", "line", "selection"]);

/**
 * The id of the shape a bubble at `point` would follow: the topmost live
 * element whose box holds the point, that is not a bubble, a line or an arrow.
 * A text inside a shape counts as the shape (its container). Null on empty canvas.
 */
export function shapeUnder(
  elements: readonly PlacedElement[],
  point: Point,
  except: string | null = null,
): string | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const element = elements[i];
    if (element.isDeleted || element.id === except) continue;
    if (UNANCHORABLE_TYPES.has(element.type ?? "")) continue;
    if (bubbleThreadId(element.customData)) continue;
    if (!contains(element, point)) continue;
    return element.containerId || element.id;
  }
  return null;
}

/** The anchor a bubble element would get where it now stands: the shape under its centre, or null. */
export function reanchor(
  elements: readonly PlacedElement[],
  bubble: PlacedElement,
): BubbleAnchor | null {
  const centre = {
    x: bubble.x + bubble.width / 2,
    y: bubble.y + bubble.height / 2,
  };
  const shape = shapeUnder(elements, centre, bubble.id);
  return shape ? { shape } : null;
}

/** True when two anchors name the same shape, or both are none. */
export function sameAnchor(
  a: BubbleAnchor | null,
  b: BubbleAnchor | null,
): boolean {
  return (a?.shape ?? null) === (b?.shape ?? null);
}

/** Where an element stood the last time the scene was looked at. */
export type SeenPositions = ReadonlyMap<string, Point>;

/** What a scene change asks of the anchored bubbles. */
export interface FollowPlan {
  /** Bubbles to move by the delta their shape just moved, to these top-left corners. */
  follow: { id: string; x: number; y: number }[];
  /** Bubbles moved on their own (dragged, nudged, undone): re-anchor them to what is under them now. */
  movedAlone: string[];
  /** Every bubble and every anchored bubble's shape, where they stand after `follow` is applied: the next `seen`. */
  seen: Map<string, Point>;
}

/**
 * Compare the scene with where its bubbles and their shapes stood last time. A shape that moved while its bubble stayed put takes the bubble
 * along by the same delta; a bubble that moved and its shape did not (or the
 * two moved by different amounts) was moved on its own; both moving by the
 * same delta (dragged together, or undone together) needs nothing. A bubble
 * whose shape is deleted or gone stays where it is. Anything not seen before
 * (just placed, the drawing just opened) is only recorded.
 */
export function followPlan(
  elements: readonly PlacedElement[],
  seen: SeenPositions,
): FollowPlan {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const plan: FollowPlan = { follow: [], movedAlone: [], seen: new Map() };
  for (const bubble of elements) {
    if (bubble.isDeleted || !bubbleThreadId(bubble.customData)) continue;
    const anchor = bubbleAnchor(bubble.customData);
    const shape = anchor ? byId.get(anchor.shape) : undefined;
    let at: Point = { x: bubble.x, y: bubble.y };
    const before = seen.get(bubble.id);
    if (before && (bubble.x !== before.x || bubble.y !== before.y)) {
      const shapeBefore = shape ? seen.get(shape.id) : undefined;
      const sdx = shape && shapeBefore ? shape.x - shapeBefore.x : 0;
      const sdy = shape && shapeBefore ? shape.y - shapeBefore.y : 0;
      if (bubble.x - before.x !== sdx || bubble.y - before.y !== sdy)
        plan.movedAlone.push(bubble.id);
    } else if (before && shape && !shape.isDeleted) {
      const shapeBefore = seen.get(shape.id);
      if (
        shapeBefore &&
        (shape.x !== shapeBefore.x || shape.y !== shapeBefore.y)
      ) {
        at = {
          x: bubble.x + shape.x - shapeBefore.x,
          y: bubble.y + shape.y - shapeBefore.y,
        };
        plan.follow.push({ id: bubble.id, ...at });
      }
    }
    plan.seen.set(bubble.id, at);
    if (shape) plan.seen.set(shape.id, { x: shape.x, y: shape.y });
  }
  return plan;
}
