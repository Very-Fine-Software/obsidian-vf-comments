/**
 * Type checks that work in every Obsidian window. A popout window has its own
 * Element, HTMLElement and so on, so `x instanceof HTMLElement` is false for a
 * node of a popout window; Obsidian's `Node.instanceOf` checks by name and
 * works in all of them.
 */
export function nodeOf<T>(value: unknown, type: { new (): T }): T | null {
  if (!value || typeof (value as Node).instanceOf !== "function") return null;
  return (value as Node).instanceOf(type) ? (value as T) : null;
}
