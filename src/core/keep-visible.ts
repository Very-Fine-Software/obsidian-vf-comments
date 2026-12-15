/**
 * Keeping a growing compose box in view inside the pane's scroll container.
 * Obsidian's status bar floats over the bottom of the right sidebar, so the
 * part of the pane under it counts as hidden. Pure rect arithmetic; no
 * Obsidian or DOM imports.
 */

export interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface Span {
  top: number;
  bottom: number;
}

/** Gap kept between a revealed line and the edge of the visible region. */
export const REVEAL_MARGIN = 6;

/**
 * How many pixels of the container's bottom the bar covers. Zero when there
 * is no bar, either has no size, or they do not overlap.
 */
export function bottomOverlap(container: Box, bar: Box | null): number {
  if (!bar) return 0;
  if (bar.bottom <= bar.top || bar.right <= bar.left) return 0;
  if (container.bottom <= container.top || container.right <= container.left)
    return 0;
  if (bar.right <= container.left || bar.left >= container.right) return 0;
  const top = Math.max(bar.top, container.top);
  const bottom = Math.min(bar.bottom, container.bottom);
  if (bottom <= top) return 0;
  // Only the part from the bar's top edge to the container's bottom is lost
  // to scrolling; a bar floating mid-container is not something to pad for.
  return Math.max(0, container.bottom - top);
}

/**
 * How far to scroll the container (positive moves the content up, as added
 * to scrollTop) so the caret line is visible and, where it fits alongside the
 * caret, so is the box's bottom edge with its buttons. `view` is the
 * container's visible region in the same coordinates (its bottom already
 * raised above any status bar). Zero when nothing needs to move. Only the
 * caret ever scrolls the container up; the box's bottom only scrolls it down.
 */
export function revealDelta(
  view: Span,
  caret: Span,
  boxBottom: number,
  margin = REVEAL_MARGIN,
): number {
  const top = view.top + margin;
  const bottom = view.bottom - margin;
  if (bottom <= top) return 0;
  let delta = 0;
  if (boxBottom > bottom) delta = boxBottom - bottom;
  // The caret wins over the box's bottom: never push it off the top.
  if (caret.top - delta < top) delta = caret.top - top;
  if (caret.bottom - delta > bottom) delta = caret.bottom - bottom;
  delta = Math.round(delta);
  return Math.abs(delta) < 1 ? 0 : delta;
}
