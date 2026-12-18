/**
 * Everything the plugin asks of Obsidian's PDF viewer, in one place: drawing
 * the comment bubbles on its pages, waiting for the click that places one,
 * showing one, and reading the open PDF's fingerprint.
 *
 * Obsidian's PDF view is pdf.js inside undocumented members
 * (`view.viewer.child.pdfViewer.pdfViewer` is pdf.js's `PDFViewer`). They
 * are reached only through `pdfInternals`, which checks each one and answers
 * null when anything is missing; then nothing is drawn and a PDF's comments
 * are listed in the pane as comments on the whole file, which is all a
 * reader without this layer gets anyway. The PDF itself is never written:
 * a bubble is an element added to the page on screen, and the comment's file
 * holds where it goes.
 *
 * pdf.js clears a page each time it redraws it (zoom, a page scrolled back
 * into range), and builds later pages only when they are scrolled to, so the
 * bubbles are drawn per page from its `pagerendered` event, never in one pass.
 */

import { type App, FileView, type View, type WorkspaceLeaf } from "obsidian";
import { pickDocumentLeaf } from "../core/document-leaf";

import { type PdfPin, type PdfPoint, pinStyle, pinsOnPage, pointOnPage } from "../core/pdf";
import { nodeOf } from "./dom";

export const PDF_VIEW_TYPE = "pdf";

/** The layer the bubbles of one page are drawn in, a child of the page element (styles.css). */
const LAYER_CLASS = "vf-comments-pdf-layer";
const BUBBLE_CLASS = "vf-comments-pdf-bubble";
const RESOLVED_CLASS = "is-resolved";
const SELECTED_CLASS = "is-selected";
/** The class that turns the viewer's cursor into a crosshair while it waits for a click (styles.css). */
const PICKING_CLASS = "vf-comments-placing";
const PICK_CUE_CLASS = "vf-comments-placing-cue";
const PICK_CUE = "Click where the comment goes · Esc to cancel";
const BUBBLE_TEXT = "💬";
/** How long after a PDF opens its viewer is looked for again (pdf.js loads after the view). */
const VIEWER_RETRY_MS = 1000;
const VIEWER_RETRIES = 10;

/** The few pdf.js members used, each checked before use. */
interface PdfJsEventBus {
  on(name: string, listener: (e: unknown) => void): void;
  off(name: string, listener: (e: unknown) => void): void;
}
interface PdfJsViewer {
  eventBus: PdfJsEventBus;
  pagesCount: number;
  currentPageNumber: number;
  pdfDocument?: { fingerprints?: (string | null)[] } | null;
  scrollPageIntoView?: (params: { pageNumber: number; destArray?: unknown[] }) => void;
  container?: HTMLElement;
}

/** What the bridge reaches inside one PDF view, or null when any of it is missing. */
export interface PdfInternals {
  viewer: PdfJsViewer;
  /** The scrolling element that holds the pages. */
  root: HTMLElement;
}

/**
 * The one accessor for Obsidian's PDF viewer internals: null when the view is
 * not a PDF view or anything this layer needs is not there (an older or newer
 * Obsidian, a PDF still loading, a phone whose viewer differs).
 */
export function pdfInternals(view: View | null | undefined): PdfInternals | null {
  try {
    if (!view || view.getViewType() !== PDF_VIEW_TYPE) return null;
    const viewer = (view as unknown as { viewer?: { child?: { pdfViewer?: { pdfViewer?: unknown } } } }).viewer
      ?.child?.pdfViewer?.pdfViewer as Partial<PdfJsViewer> | undefined;
    if (!viewer || typeof viewer !== "object") return null;
    const bus = viewer.eventBus;
    if (!bus || typeof bus.on !== "function" || typeof bus.off !== "function") return null;
    if (typeof viewer.pagesCount !== "number" || typeof viewer.currentPageNumber !== "number") return null;
    const root = nodeOf(view.containerEl, HTMLElement);
    if (!root) return null;
    return { viewer: viewer as PdfJsViewer, root };
  } catch {
    return null;
  }
}

/** The open PDF's fingerprint (pdf.js `fingerprints[0]`), or null when it is not known yet. */
function fingerprintOf(internals: PdfInternals): string | null {
  const fp = internals.viewer.pdfDocument?.fingerprints?.[0];
  return typeof fp === "string" && fp !== "" ? fp : null;
}

function pageElement(root: HTMLElement, page: number): HTMLElement | null {
  const el = root.querySelector(`.page[data-page-number="${page}"]`);
  return nodeOf(el, HTMLElement);
}

export interface PdfEvents {
  /** The bubbles to draw on `docPath`: the plugin reads its comment files. */
  pinsFor(docPath: string): Promise<PdfPin[]>;
  /** A bubble was clicked. */
  onBubbleClick(docPath: string, id: string): void;
  /** A PDF's viewer came up (or showed another file): its fingerprint is known now. */
  onReady(docPath: string): void;
  /** When `leaf` was last made active (a running count), for choosing between two tabs on one PDF. */
  leafUsedAt(leaf: WorkspaceLeaf): number | undefined;
}

export interface PdfPickHandlers {
  /** The click landed on a page, here. */
  onPoint(point: PdfPoint): void;
  /** The click landed on an existing bubble. */
  onBubble(id: string): void;
  /** The wait ended without a click (Esc, another tab, the PDF closed). */
  onCancel(): void;
}

interface Watch {
  view: FileView;
  internals: PdfInternals;
  docPath: string;
  onRendered: (e: unknown) => void;
  onPagesInit: (e: unknown) => void;
}

interface Pick {
  view: FileView;
  docPath: string;
  handlers: PdfPickHandlers;
  release: () => void;
}

export class PdfBridge {
  private watches = new Map<FileView, Watch>();
  /** The pins of each PDF, as last read. */
  private pins = new Map<string, PdfPin[]>();
  /** The bubble shown as selected on each PDF (a card was clicked). */
  private selected = new Map<string, string>();
  private pick: Pick | null = null;
  /** A bubble to scroll to once its PDF's viewer is up (a card clicked while the PDF was closed). */
  private pendingShow = new Map<string, string>();
  private retry: number | null = null;
  private retries = 0;

  constructor(
    private readonly app: App,
    private readonly events: PdfEvents,
  ) {}

  /** True for a PDF view, whether or not its internals are reachable. */
  isPdfView(view: View | null | undefined): view is FileView {
    return view instanceof FileView && view.getViewType() === PDF_VIEW_TYPE;
  }

  /**
   * The open PDF view showing `docPath` whose internals are reachable, or
   * null. With the PDF in two tabs, the active one, else the one used last.
   */
  private watchFor(docPath: string): Watch | null {
    const candidates = [...this.watches.values()].filter((watch) => watch.docPath === docPath);
    const active = this.app.workspace.getActiveViewOfType(FileView)?.leaf ?? null;
    const leaf = pickDocumentLeaf(
      candidates.map((watch) => watch.view.leaf),
      active,
      (l) => this.events.leafUsedAt(l),
    );
    return candidates.find((watch) => watch.view.leaf === leaf) ?? null;
  }

  /** True when `docPath` is open in a PDF view that bubbles can be drawn on. */
  canPlace(docPath: string): boolean {
    return this.watchFor(docPath) !== null;
  }

  /** The fingerprint of `docPath` as open now, or null when it is not open or not known. */
  fingerprint(docPath: string): string | null {
    const watch = this.watchFor(docPath);
    return watch ? fingerprintOf(watch.internals) : null;
  }

  /** Replace `docPath`'s pins and redraw every open page of it. */
  setPins(docPath: string, pins: PdfPin[]): void {
    this.pins.set(docPath, pins);
    for (const watch of this.watches.values()) if (watch.docPath === docPath) this.drawAll(watch);
  }

  /** Read `docPath`'s pins again from its comment files and redraw. */
  async refresh(docPath: string): Promise<void> {
    if (!this.watchFor(docPath)) return;
    this.setPins(docPath, await this.events.pinsFor(docPath));
  }

  private drawAll(watch: Watch): void {
    for (const el of Array.from(watch.internals.root.querySelectorAll(".page[data-page-number]"))) {
      const page = Number((el as HTMLElement).dataset.pageNumber);
      if (Number.isInteger(page)) this.drawPage(watch, page);
    }
  }

  /** Draw page `page`'s bubbles afresh: what was there before is taken away first. */
  private drawPage(watch: Watch, page: number): void {
    const pageEl = pageElement(watch.internals.root, page);
    if (!pageEl) return;
    for (const old of Array.from(pageEl.querySelectorAll(`:scope > .${LAYER_CLASS}`))) old.remove();
    const pins = pinsOnPage(this.pins.get(watch.docPath) ?? [], page);
    if (pins.length === 0) return;
    const layer = pageEl.createDiv({ cls: LAYER_CLASS });
    const selected = this.selected.get(watch.docPath);
    for (const pin of pins) {
      const bubble = layer.createDiv({ cls: BUBBLE_CLASS, text: BUBBLE_TEXT });
      bubble.dataset.thread = pin.id;
      bubble.setAttr("aria-label", "Comment");
      if (pin.resolved) bubble.addClass(RESOLVED_CLASS);
      if (pin.id === selected) bubble.addClass(SELECTED_CLASS);
      const { left, top } = pinStyle(pin.at);
      bubble.style.setProperty("--vf-pdf-x", left);
      bubble.style.setProperty("--vf-pdf-y", top);
      bubble.addEventListener("pointerdown", (e) => e.stopPropagation());
      bubble.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.pick) return;
        this.select(watch.docPath, pin.id);
        this.events.onBubbleClick(watch.docPath, pin.id);
      });
    }
  }

  private select(docPath: string, id: string | null): void {
    if (id) this.selected.set(docPath, id);
    else this.selected.delete(docPath);
    for (const watch of this.watches.values()) {
      if (watch.docPath !== docPath) continue;
      for (const el of Array.from(watch.internals.root.querySelectorAll(`.${BUBBLE_CLASS}`)))
        (el as HTMLElement).toggleClass(SELECTED_CLASS, (el as HTMLElement).dataset.thread === id);
    }
  }

  /**
   * Scroll `docPath` to thread `id`'s bubble and select it; true when the
   * thread has a bubble and the PDF is open. A page not built yet draws the
   * bubble selected when it arrives.
   */
  showBubble(docPath: string, id: string): boolean {
    const watch = this.watchFor(docPath);
    const pin = (this.pins.get(docPath) ?? []).find((p) => p.id === id);
    if (!watch) {
      this.pendingShow.set(docPath, id);
      return false;
    }
    if (!pin) return false;
    this.select(docPath, id);
    const { viewer } = watch.internals;
    try {
      if (pin.at.page !== viewer.currentPageNumber) viewer.currentPageNumber = pin.at.page;
    } catch {
      return false;
    }
    const pageEl = pageElement(watch.internals.root, pin.at.page);
    const bubble = pageEl?.querySelector(`.${BUBBLE_CLASS}[data-thread="${id}"]`);
    nodeOf(bubble, HTMLElement)?.scrollIntoView({ block: "center", inline: "nearest" });
    return true;
  }

  /** The PDF waiting for a click, or null. */
  pickingOn(): string | null {
    return this.pick?.docPath ?? null;
  }

  /**
   * Make the open PDF on `docPath` wait for one click on a page: a crosshair
   * and a cue. The click is kept from pdf.js and handed over as a point on
   * its page; a click on an existing bubble names that bubble instead. Esc,
   * `cancelPick`, another main tab becoming active, or the PDF closing end
   * the wait with `onCancel`. False when the PDF is not open with a viewer.
   */
  startPick(docPath: string, handlers: PdfPickHandlers): boolean {
    const watch = this.watchFor(docPath);
    if (!watch) return false;
    this.cancelPick();
    const root = watch.internals.root;
    let swallowUp = false;
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const target = e.target;
      if (!(target instanceof Element)) return;
      const bubble = target.closest(`.${BUBBLE_CLASS}`);
      const pageEl = target.closest(".page[data-page-number]");
      if (!bubble && !nodeOf(pageEl, HTMLElement)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      swallowUp = true;
      const current = this.pick;
      this.endPick();
      if (!current) return;
      const id = nodeOf(bubble, HTMLElement)?.dataset.thread;
      if (id) {
        current.handlers.onBubble(id);
        return;
      }
      const el = pageEl as HTMLElement;
      const point = pointOnPage(Number(el.dataset.pageNumber), el.getBoundingClientRect(), e.clientX, e.clientY);
      if (point) current.handlers.onPoint(point);
      else current.handlers.onCancel();
    };
    const onRelease = (e: Event) => {
      if (!swallowUp) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === "click") swallowUp = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.cancelPick();
    };
    const win = root.win ?? window;
    root.addEventListener("pointerdown", onPointerDown, true);
    root.addEventListener("pointerup", onRelease, true);
    root.addEventListener("click", onRelease, true);
    win.addEventListener("keydown", onKey, true);
    root.addClass(PICKING_CLASS);
    const cue = root.createDiv({ cls: PICK_CUE_CLASS, text: PICK_CUE });
    const release = () => {
      root.removeEventListener("pointerdown", onPointerDown, true);
      win.setTimeout(() => {
        root.removeEventListener("pointerup", onRelease, true);
        root.removeEventListener("click", onRelease, true);
      }, 500);
      win.removeEventListener("keydown", onKey, true);
      root.removeClass(PICKING_CLASS);
      cue.remove();
    };
    this.pick = { view: watch.view, docPath, handlers, release };
    return true;
  }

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

  /** Another main-area tab became active: a waiting PDF stops waiting (the sidebars do not count). */
  leafActivated(leaf: WorkspaceLeaf | null): void {
    const current = this.pick;
    if (!current || !leaf || leaf.view === current.view) return;
    const root = leaf.getRoot();
    const ws = this.app.workspace;
    if (root === ws.leftSplit || root === ws.rightSplit) return;
    this.cancelPick();
  }

  /**
   * Draw on every open PDF whose viewer is up, and let go of those closed or
   * gone. Safe to call again whenever the workspace changes; a PDF whose
   * viewer is still loading is looked at again shortly.
   */
  watch(): void {
    const open = new Set<FileView>();
    let waiting = false;
    for (const leaf of this.app.workspace.getLeavesOfType(PDF_VIEW_TYPE)) {
      const view = leaf.view;
      if (!this.isPdfView(view) || !view.file) continue;
      const internals = pdfInternals(view);
      if (!internals || !internals.viewer.pdfDocument) {
        waiting = true;
        // Reloading (the file changed on disk): keep what is watched, and a waiting click.
        if (this.watches.get(view)?.docPath === view.file.path) open.add(view);
        continue;
      }
      open.add(view);
      this.watchView(view, internals, view.file.path);
    }
    const current = this.pick;
    if (current && (!open.has(current.view) || current.view.file?.path !== current.docPath)) this.cancelPick();
    for (const [view, watch] of this.watches) {
      if (open.has(view)) continue;
      this.release(watch);
      this.watches.delete(view);
    }
    if (waiting && this.retry === null && this.retries < VIEWER_RETRIES) {
      this.retries++;
      this.retry = window.setTimeout(() => {
        this.retry = null;
        this.watch();
      }, VIEWER_RETRY_MS);
    } else if (!waiting) this.retries = 0;
  }

  private watchView(view: FileView, internals: PdfInternals, docPath: string): void {
    const existing = this.watches.get(view);
    // The same view shows another file, or pdf.js built a new viewer: start again.
    if (existing && existing.internals.viewer === internals.viewer && existing.docPath === docPath) return;
    if (existing) {
      this.release(existing);
      this.watches.delete(view);
    }
    const watch: Watch = {
      view,
      internals,
      docPath,
      onRendered: (e) => {
        const page = (e as { pageNumber?: unknown }).pageNumber;
        if (view.file?.path !== watch.docPath) {
          this.watch();
          return;
        }
        if (typeof page === "number") this.drawPage(watch, page);
      },
      // A new document in the viewer: its fingerprint is now the one to compare.
      onPagesInit: () => {
        if (view.file?.path !== watch.docPath) this.watch();
        else void this.refresh(watch.docPath).then(() => this.events.onReady(watch.docPath));
      },
    };
    internals.viewer.eventBus.on("pagerendered", watch.onRendered);
    internals.viewer.eventBus.on("pagesinit", watch.onPagesInit);
    this.watches.set(view, watch);
    void this.refresh(docPath).then(() => {
      this.events.onReady(docPath);
      const pending = this.pendingShow.get(docPath);
      this.pendingShow.delete(docPath);
      if (pending) this.showBubble(docPath, pending);
    });
  }

  private release(watch: Watch): void {
    try {
      watch.internals.viewer.eventBus.off("pagerendered", watch.onRendered);
      watch.internals.viewer.eventBus.off("pagesinit", watch.onPagesInit);
    } catch {
      // the viewer is gone already
    }
    for (const el of Array.from(watch.internals.root.querySelectorAll(`.${LAYER_CLASS}`))) el.remove();
  }

  /** Let go of every PDF (the plugin unloads). */
  unwatch(): void {
    this.cancelPick();
    if (this.retry !== null) window.clearTimeout(this.retry);
    this.retry = null;
    for (const watch of this.watches.values()) this.release(watch);
    this.watches.clear();
  }
}
