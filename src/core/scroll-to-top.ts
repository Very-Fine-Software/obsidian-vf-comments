/**
 * Where a jump leaves the pane's scroll: the selected row or card as near the
 * top as the content allows, so what follows it reads downward and the
 * selection is never left at the bottom edge (or under the status bar). Pure
 * arithmetic; no Obsidian or DOM imports.
 */

/** Space kept above a row or card a jump scrolls to the top of the pane. */
export const JUMP_TOP_MARGIN = 8;

export interface ScrollToTopInput {
  /** The container's current scrollTop. */
  scrollTop: number;
  /** The largest scrollTop the container allows (scrollHeight - clientHeight). */
  maxScrollTop: number;
  /** The top of the container's visible region (its client rect's top). */
  viewTop: number;
  /** The top of the target's client rect, in the same coordinates. */
  targetTop: number;
}

/**
 * The scrollTop that puts the target's top `margin` px below the container's
 * top. Near the end of the content that is out of reach: the result is
 * clamped to the scroll range, which leaves the target as high as it can go.
 */
export function scrollTopToTop(
  { scrollTop, maxScrollTop, viewTop, targetTop }: ScrollToTopInput,
  margin = JUMP_TOP_MARGIN,
): number {
  const wanted = scrollTop + (targetTop - viewTop) - margin;
  const max = Math.max(0, maxScrollTop);
  return Math.round(Math.min(max, Math.max(0, wanted)));
}
