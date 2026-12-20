/**
 * Landing on a passage inside a Markdown table in Live Preview. There the
 * table is drawn as one widget over its whole source, and CodeMirror knows
 * only the widget's box: a scroll to any offset in the table stops at the
 * table's top, and a tall table leaves the passage off the screen. This finds
 * the drawn cell the offset is in and scrolls that to the top instead. In
 * source mode the table is plain text and there is no widget: nothing to do.
 */

import type { EditorView } from "@codemirror/view";
import { type TableCellPlace, tableCellAt } from "../core/table-cell";

/** The class on the editor's container while it shows Live Preview. */
const LIVE_PREVIEW_SELECTOR = ".is-live-preview";
/** The class Live Preview gives a table widget. */
const TABLE_WIDGET_SELECTOR = ".cm-table-widget";
/** Frames to wait for the widget to be drawn after the first scroll. */
const TABLE_WIDGET_WAIT_FRAMES = 20;
/** Space kept left of a cell scrolled to sideways. */
const CELL_SIDE_MARGIN_PX = 16;
/** The class that lights a passage (styles.css), put on the cell for a moment. */
const LIT_CLASS = "vf-comments-anchor-highlight";

/** The drawn cell `place` names in the table widget over `offset`, if that widget is drawn. */
function drawnCell(cm: EditorView, offset: number, place: TableCellPlace): HTMLElement | null {
  const block = cm.lineBlockAt(offset);
  for (const widget of Array.from(cm.contentDOM.querySelectorAll<HTMLElement>(TABLE_WIDGET_SELECTOR))) {
    let at: number;
    try {
      at = cm.posAtDOM(widget);
    } catch {
      continue;
    }
    if (at < block.from || at > block.to) continue;
    const row = widget.querySelectorAll("tr")[place.row];
    if (!row) return null;
    const cells = row.querySelectorAll<HTMLElement>(":scope > th, :scope > td");
    if (cells.length === 0) return null;
    return cells[Math.min(place.column, cells.length - 1)];
  }
  return null;
}

/** The nearest ancestor of `el`, up to `stop`, that scrolls sideways (the widget itself, as Live Preview draws it). */
function sidewaysScroller(el: HTMLElement, stop: HTMLElement): HTMLElement | null {
  for (let cur = el.parentElement; cur && cur !== stop; cur = cur.parentElement) {
    if (cur.scrollWidth <= cur.clientWidth) continue;
    const overflow = cur.win.getComputedStyle(cur).overflowX;
    if (overflow === "auto" || overflow === "scroll") return cur;
  }
  return null;
}

/** How far to scroll: down so the cell's top sits `marginPx` below the editor's top, and sideways to show its start. */
interface CellScroll {
  cell: HTMLElement;
  down: number;
  sideways: { el: HTMLElement; by: number } | null;
}

function measureCell(cm: EditorView, cell: HTMLElement, marginPx: number): CellScroll {
  const box = cell.getBoundingClientRect();
  const editor = cm.scrollDOM.getBoundingClientRect();
  const down = box.top - editor.top - marginPx;
  const scroller = sidewaysScroller(cell, cm.contentDOM);
  let sideways: CellScroll["sideways"] = null;
  if (scroller) {
    const port = scroller.getBoundingClientRect();
    const right = port.left + scroller.clientWidth;
    // Show the cell's start; past the right edge, as much of it as fits.
    if (box.left < port.left) sideways = { el: scroller, by: box.left - port.left - CELL_SIDE_MARGIN_PX };
    else if (box.right > right)
      sideways = { el: scroller, by: Math.min(box.right - right + CELL_SIDE_MARGIN_PX, box.left - port.left - CELL_SIDE_MARGIN_PX) };
  }
  return { cell, down, sideways };
}

/**
 * When `offset` is inside a table Live Preview draws as a widget, scroll the
 * cell holding it to `marginPx` below the editor's top (and into sight
 * sideways) and light the cell for `litMs`. Call it after the editor's own
 * scroll to `offset`, which brings the widget into the drawn part of the
 * document; this waits a few frames for that.
 */
export function landOnTableCell(cm: EditorView, offset: number, marginPx: number, litMs: number): void {
  if (!cm.dom.closest(LIVE_PREVIEW_SELECTOR)) return;
  const place = tableCellAt(cm.state.doc.toString(), offset);
  if (!place) return;
  const attempt = (framesLeft: number): void => {
    cm.requestMeasure({
      read: (view) => {
        const cell = drawnCell(view, offset, place);
        return cell ? measureCell(view, cell, marginPx) : null;
      },
      write: (scroll, view) => {
        if (!scroll) {
          if (framesLeft > 0) view.dom.win.requestAnimationFrame(() => attempt(framesLeft - 1));
          return;
        }
        view.scrollDOM.scrollTop += scroll.down;
        if (scroll.sideways) scroll.sideways.el.scrollLeft += scroll.sideways.by;
        scroll.cell.addClass(LIT_CLASS);
        view.dom.win.setTimeout(() => scroll.cell.removeClass(LIT_CLASS), litMs);
      },
    });
  };
  // From the next frame: CodeMirror applies its own scroll in the measure the
  // dispatch asked for, and a cell measured before that would be undone by it.
  cm.dom.win.requestAnimationFrame(() => attempt(TABLE_WIDGET_WAIT_FRAMES));
}
