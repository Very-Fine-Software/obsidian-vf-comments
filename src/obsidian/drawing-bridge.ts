/**
 * Everything the plugin asks of the Excalidraw plugin, in one place: which
 * comments have a bubble in an open drawing, dropping one, taking one off,
 * showing one, and hearing about a bubble being clicked or selected.
 *
 * The Excalidraw plugin publishes no types this plugin can build against, so
 * the shapes below are the handful of members used, each checked before it is
 * called. When the Excalidraw plugin is absent (or older than these members)
 * every method answers "not available" and nothing else in the plugin changes:
 * a drawing's comments still list, they just cannot be placed.
 */

import { type App, FileView, type View, type WorkspaceLeaf } from "obsidian";
import { pickDocumentLeaf } from "../core/document-leaf";

import {
  BUBBLE_TEXT,
  type Box,
  type BubbleAnchor,
  type Point,
  bubbleAnchor,
  bubbleData,
  bubbleLink,
  bubblePosition,
  bubbleThreadId,
  bubbleUnder,
  unpairableTextIds,
  contains,
  followPlan,
  reanchor,
  sameAnchor,
  sceneFromClient,
  scrollToCentre,
  shapeUnder,
} from "../core/drawing";

export const EXCALIDRAW_VIEW_TYPE = "excalidraw";

/** The font size a bubble is drawn at; its box comes out a little larger. */
const BUBBLE_FONT_SIZE = 28;
/** A resolved comment's bubble is drawn faint, an open one solid. */
const BUBBLE_OPACITY_OPEN = 100;
const BUBBLE_OPACITY_RESOLVED = 35;
/** How long after a drawing opens its canvas is looked for again (it mounts after the view). */
const CANVAS_RETRY_MS = 1500;
/** The cue shown at the top of the drawing while it waits for the click. */
const PICK_CUE = "Click where the comment goes · Esc to cancel";
/** The class that turns the drawing's cursor into a crosshair while it waits (styles.css). */
const PICKING_CLASS = "vf-comments-placing";
/** The cue's own element, pinned to the top of the drawing (styles.css). */
const PICK_CUE_CLASS = "vf-comments-placing-cue";
/** Excalidraw's top canvas, the one that takes pointer input. */
const INPUT_CANVAS_SELECTOR = "canvas.excalidraw__canvas.interactive";

interface SceneElement {
  id: string;
  type?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isDeleted?: boolean;
  opacity?: number;
  link?: string | null;
  containerId?: string | null;
  customData?: unknown;
}

interface CanvasState {
  selectedElementIds?: Record<string, boolean>;
  scrollX: number;
  scrollY: number;
  width: number;
  height: number;
  offsetLeft?: number;
  offsetTop?: number;
  viewModeEnabled?: boolean;
  zoom?: { value: number };
}

/**
 * How a scene update is kept in undo history. EVENTUALLY folds it into the
 * step being recorded: a bubble moved along with a dragged shape, or
 * re-anchored while it is dragged, lands in the drag's own undo step (checked
 * in Excalidraw 2.29.1: one undo puts both back). NEVER would leave the
 * bubble behind on undo.
 */
const FOLD_INTO_NEXT_UNDO_STEP = "EVENTUALLY";

/** The few Excalidraw library helpers used, from the plugin's global. */
interface ExcalidrawLibrary {
  newElementWith?<T extends SceneElement>(element: T, updates: Partial<T>): T;
  CaptureUpdateAction?: Record<string, string>;
}


interface CanvasApi {
  getSceneElements(): readonly SceneElement[];
  getAppState(): CanvasState;
  getSceneElementsIncludingDeleted?(): readonly SceneElement[];
  onChange?(listener: () => void): () => void;
  selectElements?(elements: readonly SceneElement[]): void;
  updateScene?(scene: {
    appState?: Partial<CanvasState>;
    elements?: readonly SceneElement[];
    captureUpdate?: string;
  }): void;
}

interface LinkClick {
  element?: SceneElement | null;
}

interface DrawingView extends FileView {
  excalidrawAPI?: CanvasApi | null;
  registerViewLinkClickHook?(
    hook: (click: LinkClick) => boolean,
    ea?: unknown,
  ): () => void;
}

/** One ExcalidrawAutomate instance bound to a view; made per job and destroyed after it. */
interface Automate {
  style: { fontSize: number };
  addText(x: number, y: number, text: string): string;
  getElement(id: string): SceneElement;
  addElementsToView(
    repositionToCursor: boolean,
    save: boolean,
    newElementsOnTop?: boolean,
  ): Promise<boolean>;
  copyViewElementsToEAforEditing(elements: SceneElement[]): void;
  deleteViewElements(elements: SceneElement[]): boolean;
  getViewSelectedElements(): SceneElement[];
  getViewLastPointerPosition(): Point | null;
  getViewCenterPosition(): Point | null;
  getBoundingBox(elements: SceneElement[]): {
    topX: number;
    topY: number;
    width: number;
    height: number;
  };
  destroy?(): void;
}

interface AutomateRoot {
  getAPI(view: View): Automate;
}

export interface DrawingEvents {
  /** A bubble's link was clicked: open the pane on its comment. */
  onBubbleClick(docPath: string, threadId: string): void;
  /** A bubble became the one selected element: point at its card. */
  onBubbleSelect(docPath: string, threadId: string): void;
  /** The set of bubbles in an open drawing changed (one dropped, deleted, undone). */
  onBubblesChange(docPath: string): void;
  /** When `leaf` was last made active (a running count), for choosing between two tabs on one drawing. */
  leafUsedAt(leaf: WorkspaceLeaf): number | undefined;
}

interface Watch {
  api: CanvasApi | null;
  offChange: (() => void) | null;
  offLink: (() => void) | null;
  bubbles: string;
  selected: string | null;
  /** Where each bubble, and each anchored bubble's shape, stood at the last scene change. */
  seen: Map<string, Point>;
}

/** Where a new bubble goes when nothing is selected: the pointer, the middle of the view, or a drawing point picked by a click. */
export type BubbleFallback = "pointer" | "centre" | Point;

/** What happens when a drawing that is waiting for a click gets one, or stops waiting. */
export interface PickHandlers {
  /** The click landed on empty canvas or a shape: here, in drawing coordinates. */
  onPoint(point: Point): void;
  /** The click landed on an existing bubble. */
  onBubble(threadId: string): void;
  /** The wait ended without a click: Esc, the button again, another tab, the drawing closed. */
  onCancel(): void;
}

/** Why a drawing cannot wait for a click. */
export type PickRefusal = "no-drawing" | "view-mode";

interface Pick {
  view: DrawingView;
  docPath: string;
  handlers: PickHandlers;
  release: () => void;
}

export class DrawingBridge {
  private watches = new Map<DrawingView, Watch>();
  private retry: number | null = null;
  private pick: Pick | null = null;

  constructor(
    private readonly app: App,
    private readonly events: DrawingEvents,
  ) {}

  /** True when the Excalidraw plugin is loaded and offers what bubbles need. */
  available(): boolean {
    return this.root() !== null;
  }

  private root(): AutomateRoot | null {
    const root = (window as unknown as { ExcalidrawAutomate?: AutomateRoot })
      .ExcalidrawAutomate;
    return root && typeof root.getAPI === "function" ? root : null;
  }

  isDrawingView(view: View | null | undefined): view is DrawingView {
    return (
      view instanceof FileView && view.getViewType() === EXCALIDRAW_VIEW_TYPE
    );
  }

  /**
   * The open Excalidraw view on `docPath` with its canvas up, or null. With
   * the drawing in two tabs, the active one, else the one used last.
   */
  viewFor(docPath: string): DrawingView | null {
    const candidates = this.app.workspace
      .getLeavesOfType(EXCALIDRAW_VIEW_TYPE)
      .filter((leaf) => {
        const view = leaf.view;
        return this.isDrawingView(view) && view.file?.path === docPath && !!view.excalidrawAPI;
      });
    const active = this.app.workspace.getActiveViewOfType(FileView)?.leaf ?? null;
    const leaf = pickDocumentLeaf(candidates, active, (l) => this.events.leafUsedAt(l));
    return leaf && this.isDrawingView(leaf.view) ? leaf.view : null;
  }

  private bubblesIn(view: DrawingView): Map<string, SceneElement[]> {
    const out = new Map<string, SceneElement[]>();
    for (const element of view.excalidrawAPI?.getSceneElements() ?? []) {
      if (element.isDeleted) continue;
      const id = bubbleThreadId(element.customData);
      if (!id) continue;
      out.set(id, [...(out.get(id) ?? []), element]);
    }
    return out;
  }

  /**
   * The ids of the comments that have a bubble in the drawing, read from its
   * open canvas. Null when the drawing is not open as a drawing: the caller
   * then has only the saved file to go by.
   */
  placedThreadIds(docPath: string): Set<string> | null {
    const view = this.viewFor(docPath);
    return view ? new Set(this.bubblesIn(view).keys()) : null;
  }

  /**
   * The texts in the open drawing whose ids the Excalidraw plugin cannot pair
   * with their saved lines (see `unpairableTextIds`). Null when the drawing is
   * not open as a drawing.
   */
  unpairableTextIds(docPath: string): string[] | null {
    const view = this.viewFor(docPath);
    if (!view) return null;
    return unpairableTextIds(view.excalidrawAPI?.getSceneElements() ?? []);
  }

  private async withAutomate<T>(
    view: DrawingView,
    job: (ea: Automate) => Promise<T> | T,
  ): Promise<T | null> {
    const root = this.root();
    if (!root) return null;
    const ea = root.getAPI(view);
    try {
      return await job(ea);
    } finally {
      // Each getAPI() call is kept in a list by the Excalidraw plugin until destroyed.
      ea.destroy?.();
    }
  }

  /**
   * Drop the bubble of `threadId` on the drawing: centred on a picked point;
   * else over the top-right corner of what is selected, else at `fallback`. The drawing is saved with it. False
   * when the drawing is not open as a drawing or Excalidraw is absent.
   */
  async placeBubble(
    docPath: string,
    threadId: string,
    threadPath: string,
    fallback: BubbleFallback,
    resolved = false,
  ): Promise<boolean> {
    const view = this.viewFor(docPath);
    if (!view) return false;
    const done = await this.withAutomate(view, async (ea) => {
      const picked = typeof fallback === "object" ? fallback : null;
      // A picked point is where the click landed: the selection does not move it.
      const selected = picked
        ? []
        : ea
            .getViewSelectedElements()
            .filter((e) => !bubbleThreadId(e.customData));
      const box = selected.length > 0 ? ea.getBoundingBox(selected) : null;
      const selection: Box | null = box
        ? { x: box.topX, y: box.topY, width: box.width, height: box.height }
        : null;
      const centre = ea.getViewCenterPosition();
      if (!centre) return false;
      const pointer =
        fallback === "pointer" ? ea.getViewLastPointerPosition() : null;

      ea.style.fontSize = BUBBLE_FONT_SIZE;
      const id = ea.addText(0, 0, BUBBLE_TEXT);
      const bubble = ea.getElement(id);
      const at = picked
        ? { x: picked.x - bubble.width / 2, y: picked.y - bubble.height / 2 }
        : bubblePosition(
            selection,
            pointer,
            centre,
            Math.max(bubble.width, bubble.height),
          );
      bubble.x = at.x;
      bubble.y = at.y;
      bubble.link = bubbleLink(threadPath);
      bubble.customData = bubbleData(
        threadId,
        this.anchorFor(view, selected, {
          x: at.x + bubble.width / 2,
          y: at.y + bubble.height / 2,
        }),
      );
      bubble.opacity = resolved ? BUBBLE_OPACITY_RESOLVED : BUBBLE_OPACITY_OPEN;
      // On top: added elements go to the bottom by default, under a filled shape.
      return ea.addElementsToView(false, true, true);
    });
    return done === true;
  }

  /**
   * The shape a new bubble follows: the topmost selected element when it was
   * dropped on the selection, else the shape under its centre; null on empty
   * canvas. A text inside a shape counts as the shape.
   */
  private anchorFor(
    view: DrawingView,
    selected: readonly SceneElement[],
    centre: Point,
  ): BubbleAnchor | null {
    const elements = view.excalidrawAPI?.getSceneElements() ?? [];
    const chosen = new Set(selected.map((e) => e.id));
    const top = [...elements].reverse().find((e) => chosen.has(e.id));
    const shape = top
      ? top.containerId || top.id
      : shapeUnder(elements, centre);
    return shape ? { shape } : null;
  }

  /** Take every bubble of `threadId` off the drawing. False when there was none to take, or no open drawing. */
  async removeBubble(docPath: string, threadId: string): Promise<boolean> {
    const view = this.viewFor(docPath);
    if (!view) return false;
    const bubbles = this.bubblesIn(view).get(threadId) ?? [];
    if (bubbles.length === 0) return false;
    const done = await this.withAutomate(view, (ea) =>
      ea.deleteViewElements(bubbles),
    );
    return done === true;
  }

  /**
   * Select the comment's bubble and, when it is out of sight, scroll the
   * drawing to centre it; the zoom is never changed. False when the comment
   * has no bubble in an open drawing.
   */
  showBubble(docPath: string, threadId: string): boolean {
    const api = this.viewFor(docPath)?.excalidrawAPI;
    if (!api || typeof api.selectElements !== "function") return false;
    const view = this.viewFor(docPath);
    const bubbles = view ? (this.bubblesIn(view).get(threadId) ?? []) : [];
    if (bubbles.length === 0) return false;
    api.selectElements(bubbles);
    const state = api.getAppState();
    const zoom = state.zoom?.value ?? 1;
    const seen: Box = {
      x: -state.scrollX,
      y: -state.scrollY,
      width: state.width / zoom,
      height: state.height / zoom,
    };
    const first = bubbles[0];
    const centre: Point = {
      x: first.x + first.width / 2,
      y: first.y + first.height / 2,
    };
    if (!contains(seen, centre) && typeof api.updateScene === "function")
      api.updateScene({ appState: scrollToCentre(seen, centre) });
    return true;
  }

  /** Draw the comment's bubble faint when resolved, solid when open. Nothing happens without an open drawing. */
  async setBubbleResolved(
    docPath: string,
    threadId: string,
    resolved: boolean,
  ): Promise<void> {
    const view = this.viewFor(docPath);
    if (!view) return;
    const opacity = resolved ? BUBBLE_OPACITY_RESOLVED : BUBBLE_OPACITY_OPEN;
    const stale = (this.bubblesIn(view).get(threadId) ?? []).filter(
      (e) => (e.opacity ?? BUBBLE_OPACITY_OPEN) !== opacity,
    );
    if (stale.length === 0) return;
    await this.withAutomate(view, async (ea) => {
      ea.copyViewElementsToEAforEditing(stale);
      for (const element of stale) ea.getElement(element.id).opacity = opacity;
      return ea.addElementsToView(false, true);
    });
  }

  /** The drawing waiting for a click, or null. */
  pickingOn(): string | null {
    return this.pick?.docPath ?? null;
  }

  /**
   * Make the open drawing on `docPath` wait for one click: a crosshair cursor
   * and a cue at its top. The first primary click on the canvas is kept from
   * Excalidraw (no selection box, nothing selected) and handed to `handlers`
   * in drawing coordinates, so zoom and scroll do not matter; wheel zoom,
   * trackpad pan and space-drag still work while it waits. Esc, `cancelPick`,
   * another main tab becoming active, or the drawing closing end the wait with
   * `onCancel`. One drawing waits at a time; starting another cancels the first.
   */
  startPick(docPath: string, handlers: PickHandlers): PickRefusal | null {
    const view = this.viewFor(docPath);
    const api = view?.excalidrawAPI;
    if (!view || !api) return "no-drawing";
    if (api.getAppState().viewModeEnabled) return "view-mode";
    this.cancelPick();

    let spaceHeld = false;
    let swallowUp = false;
    const root = view.contentEl;
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || spaceHeld) return;
      const target = e.target;
      if (!(target instanceof Element) || !target.matches(INPUT_CANVAS_SELECTOR))
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      swallowUp = true;
      const point = sceneFromClient(api.getAppState(), e.clientX, e.clientY);
      const hit = bubbleUnder(api.getSceneElements(), point);
      const current = this.pick;
      this.endPick();
      if (!current) return;
      if (hit) current.handlers.onBubble(hit);
      else current.handlers.onPoint(point);
    };
    // The press was taken, so its release and click are too.
    const onRelease = (e: Event) => {
      if (!swallowUp) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === "click") swallowUp = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " ") spaceHeld = e.type === "keydown";
      if (e.type === "keydown" && e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.cancelPick();
      }
    };
    const win = root.win ?? window;
    root.addEventListener("pointerdown", onPointerDown, true);
    root.addEventListener("pointerup", onRelease, true);
    root.addEventListener("click", onRelease, true);
    win.addEventListener("keydown", onKey, true);
    win.addEventListener("keyup", onKey, true);
    root.addClass(PICKING_CLASS);

    // Excalidraw's own setToast draws nothing inside Obsidian (checked in 2.29.1), so the cue is ours.
    const cue = root.createDiv({ cls: PICK_CUE_CLASS, text: PICK_CUE });

    const release = () => {
      root.removeEventListener("pointerdown", onPointerDown, true);
      // Leave the release swallowers a moment, for the press just taken.
      win.setTimeout(() => {
        root.removeEventListener("pointerup", onRelease, true);
        root.removeEventListener("click", onRelease, true);
      }, 500);
      win.removeEventListener("keydown", onKey, true);
      win.removeEventListener("keyup", onKey, true);
      root.removeClass(PICKING_CLASS);
      cue.remove();
    };
    this.pick = { view, docPath, handlers, release };
    return null;
  }

  /** Stop waiting for a click, if a drawing is; its `onCancel` runs. */
  cancelPick(): void {
    const current = this.pick;
    if (!current) return;
    this.endPick();
    current.handlers.onCancel();
  }

  private endPick(): void {
    const current = this.pick;
    if (!current) return;
    this.pick = null;
    current.release();
  }

  /**
   * A leaf became active: a waiting drawing stops waiting when another tab in
   * the main area (or a pop-out) takes over. The sidebars do not count, so
   * pressing the pane's button does not end the wait it just started.
   */
  leafActivated(leaf: WorkspaceLeaf | null): void {
    const current = this.pick;
    if (!current || !leaf || leaf.view === current.view) return;
    const root = leaf.getRoot();
    const ws = this.app.workspace;
    if (root === ws.leftSplit || root === ws.rightSplit) return;
    this.cancelPick();
  }

  /**
   * Listen on every open drawing: a click on a bubble's link, a bubble being
   * selected, the set of bubbles changing. Safe to call again whenever the
   * workspace changes; a drawing whose canvas was not up yet is picked up then.
   */
  watch(): void {
    const open = new Set<DrawingView>();
    let waiting = false;
    for (const leaf of this.app.workspace.getLeavesOfType(
      EXCALIDRAW_VIEW_TYPE,
    )) {
      const view = leaf.view;
      if (!this.isDrawingView(view)) continue;
      open.add(view);
      if (!view.excalidrawAPI) waiting = true;
      this.watchView(view);
    }
    const current = this.pick;
    if (
      current &&
      (!open.has(current.view) || current.view.file?.path !== current.docPath)
    )
      this.cancelPick();
    for (const [view, watch] of this.watches) {
      if (open.has(view)) continue;
      this.release(watch);
      this.watches.delete(view);
    }
    if (waiting && this.retry === null)
      this.retry = window.setTimeout(() => {
        this.retry = null;
        this.watch();
      }, CANVAS_RETRY_MS);
  }

  private watchView(view: DrawingView): void {
    let watch = this.watches.get(view);
    if (!watch) {
      watch = {
        api: null,
        offChange: null,
        offLink: null,
        bubbles: "",
        selected: null,
        seen: new Map(),
      };
      this.watches.set(view, watch);
      if (typeof view.registerViewLinkClickHook === "function")
        watch.offLink = view.registerViewLinkClickHook((click) => {
          const id = bubbleThreadId(click.element?.customData);
          const path = view.file?.path;
          // Not a bubble: let Excalidraw and any other hook have the click.
          if (!id || !path) return true;
          this.events.onBubbleClick(path, id);
          return false;
        });
    }
    const api = view.excalidrawAPI ?? null;
    if (api === watch.api) return;
    // The canvas is replaced when a drawing is reloaded: listen on the new one.
    watch.offChange?.();
    watch.offChange = null;
    watch.api = api;
    if (!api || typeof api.onChange !== "function") return;
    const current = watch;
    current.bubbles = this.bubbleSignature(view);
    current.seen = followPlan(api.getSceneElements(), new Map()).seen;
    current.offChange = api.onChange(() => this.onSceneChange(view, current));
    const path = view.file?.path;
    if (path) this.events.onBubblesChange(path);
  }

  private bubbleSignature(view: DrawingView): string {
    return [...this.bubblesIn(view).keys()].sort().join(" ");
  }

  private onSceneChange(view: DrawingView, watch: Watch): void {
    const path = view.file?.path;
    if (!path) return;
    this.followShapes(view, watch);
    const bubbles = this.bubbleSignature(view);
    if (bubbles !== watch.bubbles) {
      watch.bubbles = bubbles;
      this.events.onBubblesChange(path);
    }
    const ids = Object.keys(
      view.excalidrawAPI?.getAppState().selectedElementIds ?? {},
    );
    let selected: string | null = null;
    if (ids.length === 1) {
      const element = view.excalidrawAPI
        ?.getSceneElements()
        .find((e) => e.id === ids[0]);
      selected = bubbleThreadId(element?.customData);
    }
    if (selected === watch.selected) return;
    watch.selected = selected;
    if (selected) this.events.onBubbleSelect(path, selected);
  }

  /**
   * Keep anchored bubbles with their shapes: a shape that moved takes its
   * bubble along, and a bubble moved on its own follows whatever is under its
   * centre now (or nothing), written as it crosses onto or off a shape, while
   * the drag is still going. Both are written in one scene update folded into
   * the current undo step, so one undo puts a drag back whole; `seen` is
   * updated first, so the change that update raises finds nothing to do.
   */
  private followShapes(view: DrawingView, watch: Watch): void {
    const api = view.excalidrawAPI;
    if (!api || typeof api.updateScene !== "function") return;
    const elements = api.getSceneElements();
    const plan = followPlan(elements, watch.seen);
    watch.seen = plan.seen;
    const updates = new Map<string, Partial<SceneElement>>();
    for (const move of plan.follow)
      updates.set(move.id, { x: move.x, y: move.y });
    for (const id of plan.movedAlone) {
      const bubble = elements.find((e) => e.id === id);
      const thread = bubble ? bubbleThreadId(bubble.customData) : null;
      if (!bubble || !thread) continue;
      const anchor = reanchor(elements, bubble);
      if (sameAnchor(anchor, bubbleAnchor(bubble.customData))) continue;
      updates.set(id, { customData: bubbleData(thread, anchor) });
      if (anchor)
        watch.seen.set(anchor.shape, positionOf(elements, anchor.shape));
    }
    if (updates.size === 0) return;
    const lib = (window as unknown as { ExcalidrawLib?: ExcalidrawLibrary })
      .ExcalidrawLib;
    const remake = (element: SceneElement, change: Partial<SceneElement>) =>
      typeof lib?.newElementWith === "function"
        ? lib.newElementWith(element, change)
        : { ...element, ...change };
    const all = api.getSceneElementsIncludingDeleted?.() ?? elements;
    api.updateScene({
      elements: all.map((e) => {
        const change = updates.get(e.id);
        return change ? remake(e, change) : e;
      }),
      captureUpdate:
        lib?.CaptureUpdateAction?.EVENTUALLY ?? FOLD_INTO_NEXT_UNDO_STEP,
    });
  }

  private release(watch: Watch): void {
    watch.offChange?.();
    watch.offLink?.();
  }

  /** Stop listening everywhere; every hook this registered is taken back. */
  unwatch(): void {
    this.cancelPick();
    if (this.retry !== null) window.clearTimeout(this.retry);
    this.retry = null;
    for (const watch of this.watches.values()) this.release(watch);
    this.watches.clear();
  }
}

function positionOf(elements: readonly SceneElement[], id: string): Point {
  const element = elements.find((e) => e.id === id);
  return { x: element?.x ?? 0, y: element?.y ?? 0 };
}
