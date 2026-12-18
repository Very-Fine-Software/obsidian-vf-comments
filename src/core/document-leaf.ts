/**
 * Which of several open tabs on one document a jump goes to. With the same
 * document open in two tabs, the pane's actions (an outline heading, a
 * comment card, Back to document) go to the tab the user is on: the active
 * one when it shows the document, else the one on it they used last. The
 * first tab in the layout only when none of them has been used yet.
 */
export function pickDocumentLeaf<L>(
  candidates: readonly L[],
  active: L | null,
  usedAt: (leaf: L) => number | undefined,
): L | null {
  if (candidates.length === 0) return null;
  if (active !== null && candidates.includes(active)) return active;
  let best: L | null = null;
  let bestAt = -Infinity;
  for (const leaf of candidates) {
    const at = usedAt(leaf);
    if (at !== undefined && at > bestAt) {
      best = leaf;
      bestAt = at;
    }
  }
  return best ?? candidates[0];
}

/**
 * Which document leaves were used, and in what order: the one record behind
 * both "which document is in use" (the pane follows it while it has the
 * focus) and "which tab on this document" (pickDocumentLeaf). Every way a
 * document leaf comes into use (made active, or revealed in a popout window,
 * which does not make it active) goes through markUsed, so the two answers
 * never disagree. A closed leaf drops out with the leaf.
 */
export class DocumentLeafUse<L extends object> {
  private readonly usedAt = new WeakMap<L, number>();
  private count = 0;
  private last: L | null = null;

  markUsed(leaf: L): void {
    this.usedAt.set(leaf, ++this.count);
    this.last = leaf;
  }

  /** When `leaf` was last used, as a running count; undefined when never. */
  usedAtOf(leaf: L): number | undefined {
    return this.usedAt.get(leaf);
  }

  /** The document leaf used last, whether or not it is still open. */
  lastUsed(): L | null {
    return this.last;
  }
}
