/**
 * CodeMirror 6 pieces: thread references drawn as a glyph (with or without the
 * entry count, or hidden, or left as source), thread footnote definitions
 * collapsed, every thread's passage marked when highlighting is on, and a
 * transient stronger highlight on an anchor when its card is clicked. Live
 * Preview convention throughout: a range the cursor touches shows its source.
 */

import {
  type Extension,
  Prec,
  RangeSetBuilder,
  StateEffect,
  StateField,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  type Panel,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
  showPanel,
} from "@codemirror/view";

import { codeRanges, inCode, type CodeRange } from "../core/code-spans";
import { isUndatedThreadId } from "../core/ids";
import {
  definitionRegExp,
  findReferences,
  referenceRegExp,
} from "../core/footnotes";
import type { ReviewState } from "../core/review-state";
/**
 * The state a comment's glyph and passage mark are drawn in: open or
 * resolved, or with "Show all comment status colors in documents" on, also
 * review and FYI (settings-text D1).
 */
export type MarkState = ReviewState;
import { type LinkLineDisplay, type LinkLineRun, linkLineRuns } from "../core/link-lines";
import type { MarkerDisplay } from "./settings";
import { Platform, editorInfoField } from "obsidian";
import { modClickName } from "../core/hotkeys";

export interface MarkerExtensionOptions {
  getMarkerDisplay(): MarkerDisplay;
  getLinkLineDisplay(): LinkLineDisplay;
  /** When true, a resolved thread's marker is not drawn (glyph modes only). */
  getHideResolved(): boolean;
  onMarkerClick: (id: string) => void;
}

/** What the editor knows about one thread, pushed by the plugin after each pane reload. */
export interface ThreadMeta {
  id: string;
  state: MarkState;
  entries: number;
}

export interface AnchorRange {
  id: string;
  state: MarkState;
  from: number;
  to: number;
  /** Found from its marker after its words were edited (src/core/edited-passage.ts). */
  edited?: boolean;
}

/** Dispatched after a settings change so every editor rebuilds its decorations. */
export const refreshMarkers = StateEffect.define<null>();

/** Lucide "message-circle", drawn in currentColor so the marker color setting applies. */
const SVG_NS = "http://www.w3.org/2000/svg";
const GLYPH_PATH = "M12 2a10 10 0 0 0-8.6 15.1L2 22l4.9-1.4A10 10 0 1 0 12 2z";

/** The marker glyph, a speech bubble, built with DOM calls rather than markup. */
function glyphSvg(): SVGSVGElement {
  const svg = activeDocument.createElementNS(SVG_NS, "svg");
  const attrs: Record<string, string> = {
    viewBox: "0 0 24 24",
    width: "1em",
    height: "1em",
    fill: "currentColor",
    stroke: "none",
    "aria-hidden": "true",
  };
  for (const [name, value] of Object.entries(attrs)) svg.setAttribute(name, value);
  const path = activeDocument.createElementNS(SVG_NS, "path");
  path.setAttribute("d", GLYPH_PATH);
  svg.appendChild(path);
  return svg;
}

/** The thread metadata for the editor's document (glyph badges read it). */
export const setThreadMeta = StateEffect.define<Map<string, ThreadMeta>>();

export const threadMetaField: StateField<Map<string, ThreadMeta>> =
  StateField.define<Map<string, ThreadMeta>>({
    create: () => new Map(),
    update(value, tr) {
      for (const effect of tr.effects)
        if (effect.is(setThreadMeta)) return effect.value;
      return value;
    },
  });

/**
 * The marker glyph as an element: a speech bubble in the thread's state
 * color, with an entry count when `count` is given. Shared by the editor's
 * widget and Reading view (src/obsidian/reading-view.ts).
 */
export function buildGlyph(
  id: string,
  count: number | null,
  state: MarkState | null,
  onClick: (id: string) => void,
): HTMLElement {
  const span = createSpan();
  span.className = "vf-comments-glyph";
  if (state) span.classList.add(`is-${state}`);
  span.appendChild(glyphSvg());
  if (count !== null && count > 0) {
    const badge = createSpan();
    badge.className = "vf-comments-glyph-count";
    badge.textContent = String(count);
    span.appendChild(badge);
  }
  const stateWord = state ? `, ${state}` : "";
  const countWord = count === null ? "" : `, ${count} ${count === 1 ? "reply" : "replies"}`;
  span.title = `Comment ${id}${stateWord}${countWord}: click to open`;
  span.dataset.threadId = id;
  span.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    onClick(id);
  });
  return span;
}

class GlyphWidget extends WidgetType {
  constructor(
    readonly id: string,
    readonly count: number | null,
    readonly state: MarkState | null,
    private readonly onClick: (id: string) => void,
  ) {
    super();
  }

  eq(other: GlyphWidget): boolean {
    return (
      other.id === this.id &&
      other.count === this.count &&
      other.state === this.state
    );
  }

  toDOM(): HTMLElement {
    return buildGlyph(this.id, this.count, this.state, this.onClick);
  }

  ignoreEvent(): boolean {
    return true;
  }
}

class HiddenDefinitionWidget extends WidgetType {
  eq(): boolean {
    return true;
  }

  toDOM(): HTMLElement {
    const span = createSpan();
    span.className = "vf-comments-hidden-def";
    span.textContent = "⋯";
    span.title = "A comment footnote (hidden by VF Comments; put the cursor here to see it)";
    return span;
  }
}

/** A link line after the first in a folded run: no height of its own. */
const FOLDED_LINE = Decoration.line({ class: "vf-comments-folded-link-line" });

/**
 * A folded run of comment link lines, drawn as one line in the open colour:
 * a speech bubble and "N comment footnotes". A click puts the cursor at the
 * run's start, which shows the run as written.
 */
class FoldedLinksWidget extends WidgetType {
  constructor(
    readonly count: number,
    readonly at: number,
  ) {
    super();
  }

  eq(other: FoldedLinksWidget): boolean {
    return other.count === this.count && other.at === this.at;
  }

  toDOM(view: EditorView): HTMLElement {
    const span = createSpan();
    span.className = "vf-comments-folded-links";
    span.appendChild(glyphSvg());
    span.appendText(` ${this.count} comment footnote${this.count === 1 ? "" : "s"}`);
    span.title = "Comment footnotes, folded by VF Comments. Click to show them.";
    span.addEventListener("mousedown", (event) => {
      event.preventDefault();
      view.dispatch({ selection: { anchor: this.at } });
      view.focus();
    });
    return span;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

/**
 * The runs of comment link lines in the whole document (a run can start
 * above the viewport), cached per document version.
 */
const runCache = new WeakMap<object, LinkLineRun[]>();
function linkLineRunsOf(view: EditorView): LinkLineRun[] {
  const doc = view.state.doc;
  let runs = runCache.get(doc);
  if (runs) return runs;
  const code = codeOf(view);
  const isLink: boolean[] = [];
  const isBlank: boolean[] = [];
  for (let n = 1; n <= doc.lines; n++) {
    const line = doc.line(n);
    isBlank.push(line.text.trim() === "");
    const m = definitionRegExp().exec(line.text);
    isLink.push(
      !!m &&
        m.index === 0 &&
        !inCode(code, line.from) &&
        !(isUndatedThreadId(m[1]) && !m[2].includes(`${m[1]}.md`)),
    );
  }
  runs = linkLineRuns(isLink, isBlank);
  runCache.set(doc, runs);
  return runs;
}

/**
 * The document's code (fenced blocks, inline spans), where a `[^t-…]` is
 * example text and is drawn as written. Computed on the whole document, since
 * a fence can open above the viewport; cached per document version.
 */
const codeCache = new WeakMap<object, CodeRange[]>();
function codeOf(view: EditorView): CodeRange[] {
  const doc = view.state.doc;
  let ranges = codeCache.get(doc);
  if (!ranges) {
    ranges = codeRanges(doc.toString());
    codeCache.set(doc, ranges);
  }
  return ranges;
}

interface Pending {
  from: number;
  to: number;
  deco: Decoration;
}

function buildMarkerDecorations(
  view: EditorView,
  opts: MarkerExtensionOptions,
): DecorationSet {
  const pending: Pending[] = [];
  const display = opts.getMarkerDisplay();
  const linkLines = opts.getLinkLineDisplay();
  const hideResolved = opts.getHideResolved();
  const meta = view.state.field(threadMetaField, false) ?? new Map();
  const selection = view.state.selection;
  const touched = (from: number, to: number) =>
    selection.ranges.some((r) => r.from <= to && r.to >= from);
  const code = codeOf(view);

  for (const { from, to } of view.visibleRanges) {
    const text = view.state.sliceDoc(from, to);

    const refRe = referenceRegExp();
    for (let m = refRe.exec(text); m; m = refRe.exec(text)) {
      const a = from + m.index;
      const b = a + m[0].length;
      // A marker opening a definition line is handled below, not drawn as a glyph.
      if (
        view.state.doc.lineAt(a).from === a &&
        view.state.sliceDoc(b, b + 1) === ":"
      )
        continue;
      if (touched(a, b)) continue;
      if (inCode(code, a)) continue;
      const info = meta.get(m[1]) as ThreadMeta | undefined;
      // A label without a date is a comment only when the document's thread list has it.
      if (!info && isUndatedThreadId(m[1])) continue;
      if (display !== "source" && hideResolved && info?.state === "resolved") {
        pending.push({ from: a, to: b, deco: Decoration.replace({}) });
      } else if (display === "glyph" || display === "count") {
        pending.push({
          from: a,
          to: b,
          deco: Decoration.replace({
            widget: new GlyphWidget(
              m[1],
              display === "count" && info ? info.entries : null,
              info?.state ?? null,
              opts.onMarkerClick,
            ),
          }),
        });
      } else if (display === "hidden") {
        pending.push({ from: a, to: b, deco: Decoration.replace({}) });
      } else {
        pending.push({
          from: a,
          to: b,
          deco: Decoration.mark({ class: "vf-comments-ref" }),
        });
      }
    }

  }

  if (linkLines !== "shown") {
    const doc = view.state.doc;
    for (const run of linkLineRunsOf(view)) {
      const from = doc.line(run.first + 1).from;
      const to = doc.line(run.last + 1).to;
      // The cursor in a run shows the whole run as written, to edit it.
      if (touched(from, to)) continue;
      for (let n = run.first + 1; n <= run.last + 1; n++) {
        const line = doc.line(n);
        if (linkLines === "hidden") {
          if (line.length > 0)
            pending.push({
              from: line.from,
              to: line.to,
              deco: Decoration.replace({ widget: new HiddenDefinitionWidget() }),
            });
          continue;
        }
        if (n === run.first + 1) {
          pending.push({
            from: line.from,
            to: line.to,
            deco: Decoration.replace({ widget: new FoldedLinksWidget(run.count, from) }),
          });
          continue;
        }
        pending.push({ from: line.from, to: line.from, deco: FOLDED_LINE });
        if (line.length > 0)
          pending.push({ from: line.from, to: line.to, deco: Decoration.replace({}) });
      }
    }
  }

  pending.sort((x, y) => x.from - y.from || x.to - y.to);
  const builder = new RangeSetBuilder<Decoration>();
  for (const p of pending) builder.add(p.from, p.to, p.deco);
  return builder.finish();
}

export function markerDecorations(opts: MarkerExtensionOptions): Extension {
  // Highest precedence: Live Preview draws a reference link (`[◊][t-…]`) by
  // replacing its brackets and label itself, and its replacements would
  // otherwise win over the glyph. A footnote marker never needed this.
  return Prec.highest(ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = buildMarkerDecorations(view, opts);
      }

      update(update: ViewUpdate): void {
        const forced = update.transactions.some((tr) =>
          tr.effects.some((e) => e.is(refreshMarkers) || e.is(setThreadMeta)),
        );
        if (
          update.docChanged ||
          update.viewportChanged ||
          update.selectionSet ||
          forced
        ) {
          this.decorations = buildMarkerDecorations(update.view, opts);
        }
      }
    },
    { decorations: (v) => v.decorations },
  ));
}

/**
 * Widgets Live Preview renders on its own, where editor decorations do not
 * reach: tables, and callouts (rendered without the document's link lines, so
 * a reference-link marker inside one shows as written).
 */
const TABLE_WIDGET_SELECTOR = ".cm-table-widget, .cm-callout";
const TABLE_CELL_SELECTOR = ".cm-table-widget .table-cell-wrapper, .cm-callout .callout-content";
const CELL_MARKER_CLASS = "vf-comments-cell-marker";
/** A pointerdown and its mousedown are one press when this close together. */
const PRESS_REPEAT_MS = 400;
/** Everything a press on a marker raises that the table could start editing on. */
const CELL_MARKER_EVENTS = [
  "pointerdown",
  "mousedown",
  "pointerup",
  "mouseup",
  "click",
  "dblclick",
];

/**
 * Markers inside a Live Preview table. Obsidian draws a table as one widget
 * and renders each cell itself, where a footnote reference comes out as its
 * bare id run into the words before it ("notet-20261117-note"); editor
 * decorations do not reach inside the widget. This finds those ids in the
 * rendered cells and puts the glyph there instead. Only ids the document
 * really references are touched, and never a cell that is being edited (that
 * one holds its own editor, showing the source).
 */
export function tableCellMarkers(opts: MarkerExtensionOptions): Extension {
  return ViewPlugin.fromClass(
    class {
      private scheduled = false;
      private lastPress = -Infinity;
      private readonly observer: MutationObserver;

      constructor(private readonly view: EditorView) {
        // Cells are re-rendered outside the editor's update cycle (when a cell
        // stops being edited), so the DOM is watched as well.
        this.observer = new MutationObserver(() => this.schedule());
        this.observer.observe(view.dom, { childList: true, subtree: true });
        // The table starts editing a cell on a press inside it. A press on a
        // marker opens its thread instead, so it is taken here, on the way
        // down to the table, before the table sees it.
        for (const type of CELL_MARKER_EVENTS)
          view.dom.addEventListener(type, this.onCellMarkerEvent, true);
        this.schedule();
      }

      private readonly onCellMarkerEvent = (event: Event): void => {
        const marker = (event.target as HTMLElement | null)?.closest<HTMLElement>(
          `.${CELL_MARKER_CLASS}`,
        );
        const id = marker?.dataset.threadId;
        if (!id) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        // Cancelling pointerdown also cancels the mousedown that would follow
        // it, so the press is whichever of the two arrives first.
        const press = event.type === "pointerdown" || event.type === "mousedown";
        if (press && event.timeStamp - this.lastPress > PRESS_REPEAT_MS)
          opts.onMarkerClick(id);
        if (press) this.lastPress = event.timeStamp;
      };

      update(update: ViewUpdate): void {
        const forced = update.transactions.some((tr) =>
          tr.effects.some((e) => e.is(refreshMarkers) || e.is(setThreadMeta)),
        );
        if (update.docChanged || update.viewportChanged || forced)
          this.schedule();
      }

      destroy(): void {
        this.observer.disconnect();
        for (const type of CELL_MARKER_EVENTS)
          this.view.dom.removeEventListener(type, this.onCellMarkerEvent, true);
      }

      private schedule(): void {
        if (this.scheduled) return;
        this.scheduled = true;
        window.requestAnimationFrame(() => {
          this.scheduled = false;
          this.apply();
        });
      }

      private apply(): void {
        const dom = this.view.dom;
        if (!dom.isConnected || !dom.querySelector(TABLE_WIDGET_SELECTOR))
          return;
        const display = opts.getMarkerDisplay();
        const hideResolved = opts.getHideResolved();
        const meta = this.view.state.field(threadMetaField, false) ?? new Map();
        const signatureOf = (id: string) => {
          const info = meta.get(id) as ThreadMeta | undefined;
          return `${display}|${info?.state ?? ""}|${display === "count" && info ? info.entries : ""}|${hideResolved}`;
        };
        const render = (id: string): HTMLElement | Text => {
          // "source" shows what Obsidian itself rendered: the bare id.
          if (display === "source") return dom.doc.createTextNode(id);
          let el: HTMLElement;
          const info = meta.get(id) as ThreadMeta | undefined;
          if (display === "hidden" || (hideResolved && info?.state === "resolved")) {
            el = createSpan();
          } else {
            el = new GlyphWidget(
              id,
              display === "count" && info ? info.entries : null,
              info?.state ?? null,
              opts.onMarkerClick,
            ).toDOM();
          }
          el.classList.add(CELL_MARKER_CLASS);
          el.dataset.threadId = id;
          el.dataset.signature = signatureOf(id);
          return el;
        };

        // Markers placed on an earlier pass: redraw the ones whose thread or
        // display setting changed since.
        dom
          .querySelectorAll<HTMLElement>(`.${CELL_MARKER_CLASS}`)
          .forEach((el) => {
            const id = el.dataset.threadId;
            if (id && el.dataset.signature !== signatureOf(id))
              el.replaceWith(render(id));
          });
        if (display === "source") return;

        const ids = new Set<string>();
        const text = this.view.state.doc.toString();
        for (const ref of findReferences(text)) ids.add(ref.id);
        if (ids.size === 0) return;
        // Longest first, so `t-…-note-2` is not taken for `t-…-note`.
        const ordered = [...ids].sort((a, b) => b.length - a.length);

        dom
          .querySelectorAll<HTMLElement>(TABLE_CELL_SELECTOR)
          .forEach((cell) => {
            if (cell.querySelector(".cm-editor")) return;
            // A reference-link marker (`[◊][t-…]`) comes out as a link to the
            // comment file, not as its id: swap the whole link for the glyph.
            cell
              .querySelectorAll<HTMLAnchorElement>("a")
              .forEach((a) => {
                if (a.closest(`.${CELL_MARKER_CLASS}`)) return;
                const target = safeDecode(
                  a.getAttribute("data-href") ?? a.getAttribute("href") ?? "",
                );
                const id = ordered.find((t) => target.endsWith(`${t}.md`) || target.endsWith(t));
                if (id) a.replaceWith(render(id));
              });
            const walker = cell.doc.createTreeWalker(
              cell,
              NodeFilter.SHOW_TEXT,
            );
            const nodes: Text[] = [];
            for (let n = walker.nextNode(); n; n = walker.nextNode())
              nodes.push(n as Text);
            for (let node of nodes) {
              if (node.parentElement?.closest(`code, .${CELL_MARKER_CLASS}`))
                continue;
              for (;;) {
                const value = node.nodeValue ?? "";
                let at = -1;
                let found = "";
                for (const id of ordered) {
                  const i = value.indexOf(id);
                  if (i !== -1 && (at === -1 || i < at)) {
                    at = i;
                    found = id;
                  }
                }
                if (at === -1) break;
                // A reference-link marker the cell shows as written
                // (`[◊][t-…]`: the cell is rendered without the document's
                // link lines) goes whole, brackets and link text too.
                const before = /\[[^[\]\n]{1,8}\]\[$/.exec(value.slice(0, at));
                let start = at;
                let length = found.length;
                if (before && value[at + found.length] === "]") {
                  start = at - before[0].length;
                  length = before[0].length + found.length + 1;
                }
                const rest = node.splitText(start);
                const after = rest.splitText(length);
                rest.replaceWith(render(found));
                node = after;
              }
            }
          });
      }
    },
  );
}

export interface HighlightRange {
  from: number;
  to: number;
}

/** Set (or, with null, clear) the transient click highlight. */
export const setAnchorHighlight = StateEffect.define<HighlightRange | null>();

const anchorMark = Decoration.mark({ class: "vf-comments-anchor-highlight" });

export const anchorHighlightField: StateField<DecorationSet> =
  StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(decorations, tr) {
      let next = decorations.map(tr.changes);
      for (const effect of tr.effects) {
        if (!effect.is(setAnchorHighlight)) continue;
        const range = effect.value;
        next =
          range && range.to > range.from
            ? Decoration.set([anchorMark.range(range.from, range.to)])
            : Decoration.none;
      }
      return next;
    },
    provide: (field) => EditorView.decorations.from(field),
  });

/**
 * Replace the persistent passage marks (every thread's anchor), or clear them
 * with null. The ranges ride along with edits until the next reload replaces
 * them, so a passage keeps its mark while it is being typed around.
 */
export const setAnchorMarks = StateEffect.define<AnchorRange[] | null>();

function passageMark(range: AnchorRange): Decoration {
  return Decoration.mark({
    // An edited passage runs up to its marker, so text typed at its end
    // belongs to it: the mark grows with it until the next reload agrees.
    inclusiveEnd: range.edited === true,
    class: `vf-comments-passage is-${range.state}`,
    attributes: {
      "data-thread-id": range.id,
      title: `Comment ${range.id} (${range.state}); ${modClickName(Platform.isMacOS)} to open`,
    },
  });
}

export const anchorMarksField: StateField<DecorationSet> =
  StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(decorations, tr) {
      let next = decorations.map(tr.changes);
      for (const effect of tr.effects) {
        if (!effect.is(setAnchorMarks)) continue;
        const ranges = effect.value;
        if (!ranges) {
          next = Decoration.none;
          continue;
        }
        const sorted = ranges
          .filter((r) => r.to > r.from)
          .sort((x, y) => x.from - y.from || x.to - y.to);
        next = Decoration.set(
          sorted.map((r) => passageMark(r).range(r.from, r.to)),
          true,
        );
      }
      return next;
    },
    provide: (field) => EditorView.decorations.from(field),
  });

/** Cmd-click (Ctrl-click off macOS) on a marked passage opens its thread. */
export function passageClicks(onOpen: (id: string) => void): Extension {
  return EditorView.domEventHandlers({
    mousedown(event, view) {
      if (!(event.metaKey || event.ctrlKey)) return false;
      const target = event.target as HTMLElement | null;
      const el = target?.closest<HTMLElement>(".vf-comments-passage");
      const id = el?.dataset.threadId;
      if (!id) return false;
      event.preventDefault();
      onOpen(id);
      return true;
    },
  });
}

/** A reader's place in a document: the cursor when it is on screen, else the first line in view. */
export interface DocumentPlace {
  path: string;
  offset: number;
  head: number;
}

/** Where the reader is in `v` (see DocumentPlace), or null when it shows no file. */
export function placeIn(v: EditorView): DocumentPlace | null {
  const path = v.state.field(editorInfoField, false)?.file?.path;
  if (!path) return null;
  const rect = v.scrollDOM.getBoundingClientRect();
  const top = v.lineBlockAtHeight(Math.max(0, rect.top - v.documentTop));
  const bottom = v.lineBlockAtHeight(Math.max(0, rect.bottom - v.documentTop));
  const head = v.state.selection.main.head;
  return { path, offset: head >= top.from && head <= bottom.to ? head : top.from, head };
}

/**
 * Report the reader's place in a document as they move (see placeIn), with
 * the editor it came from. At most once a frame; the pane lights the heading
 * of that place's section.
 */
export function placeTracker(
  onPlace: (place: DocumentPlace, view: EditorView) => void,
): Extension {
  let pending: EditorView | null = null;
  const report = (view: EditorView) => {
    if (pending) {
      pending = view;
      return;
    }
    pending = view;
    window.requestAnimationFrame(() => {
      const v = pending;
      pending = null;
      if (!v) return;
      const place = placeIn(v);
      if (place) onPlace(place, v);
    });
  };
  return [
    EditorView.updateListener.of((update) => {
      if (update.selectionSet || update.viewportChanged || update.focusChanged)
        report(update.view);
    }),
    EditorView.domEventHandlers({
      scroll: (_event, view) => {
        report(view);
        return false;
      },
    }),
  ];
}

/**
 * The strip at the top of a document that has comments on it as a whole:
 * "2 comments on this document · 1 waiting on you". The plugin pushes the
 * text (null: no strip) whenever it counts the document's comments, with the
 * pane open or not; a click opens the pane on them.
 */
export const setDocumentStrip = StateEffect.define<string | null>();

export function documentStrip(onOpen: () => void): Extension {
  const field = StateField.define<string | null>({
    create: () => null,
    update(value, tr) {
      for (const e of tr.effects) if (e.is(setDocumentStrip)) value = e.value;
      return value;
    },
    provide: (f) =>
      showPanel.from(f, (text) =>
        text === null
          ? null
          : (): Panel => {
              const dom = createDiv();
              dom.className = "vf-comments-doc-strip";
              dom.setAttribute("role", "button");
              dom.setAttribute("aria-label", "Open the comments pane on this document's comments");
              dom.textContent = text;
              dom.addEventListener("mousedown", (e) => {
                e.preventDefault();
                onOpen();
              });
              return { dom, top: true };
            },
      ),
  });
  return field;
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
