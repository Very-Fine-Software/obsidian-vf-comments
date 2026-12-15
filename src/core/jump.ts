/**
 * Stepping through the comments in one document that wait for the reader's
 * review, in document order, wrapping round at either end.
 */

import { type ItemState, needsReader } from "./review-items";

export interface JumpItem {
  id: string;
  /** True when the comment waits for the reader's review. */
  review: boolean;
  /** Where its passage starts in the document; null when it has none (not found, or on a drawing). */
  position: number | null;
}

export type JumpDirection = "next" | "previous";

/**
 * Where the step starts from: the comment last jumped to, when the reader is
 * still there, or else a place in the document (the cursor). Neither means the
 * top.
 */
export interface JumpFrom {
  id?: string | null;
  position?: number | null;
}

/**
 * Document order: comments with a passage by where it starts, then the ones
 * without, in the order given (the listing's, oldest first).
 */
export function jumpOrder<T extends JumpItem>(items: readonly T[]): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const pa = a.item.position ?? Number.POSITIVE_INFINITY;
      const pb = b.item.position ?? Number.POSITIVE_INFINITY;
      return pa === pb ? a.index - b.index : pa - pb;
    })
    .map((x) => x.item);
}

/** The id of the comment to jump to, or null when none waits for review. */
export function jumpTarget(
  items: readonly JumpItem[],
  direction: JumpDirection,
  from: JumpFrom = {},
): string | null {
  const ordered = jumpOrder(items);
  const waiting = ordered
    .map((item, index) => ({ item, index }))
    .filter((x) => x.item.review);
  if (waiting.length === 0) return null;
  const first = waiting[0].item.id;
  const last = waiting[waiting.length - 1].item.id;

  const at = from.id ? ordered.findIndex((i) => i.id === from.id) : -1;
  if (at >= 0) {
    const hit =
      direction === "next"
        ? waiting.find((x) => x.index > at)
        : [...waiting].reverse().find((x) => x.index < at);
    return hit?.item.id ?? (direction === "next" ? first : last);
  }

  if (typeof from.position === "number") {
    const pos = from.position;
    const key = (i: JumpItem) => i.position ?? Number.POSITIVE_INFINITY;
    const hit =
      direction === "next"
        ? waiting.find((x) => key(x.item) > pos)
        : [...waiting].reverse().find((x) => key(x.item) < pos);
    return hit?.item.id ?? (direction === "next" ? first : last);
  }

  return direction === "next" ? first : last;
}

/** Where a stop sits among the stops of its walk, counted from 1, for a "3 of 7" notice. */
export function jumpPlace(
  items: readonly JumpItem[],
  id: string,
): { index: number; total: number } {
  const stops = jumpOrder(items).filter((i) => i.review);
  return { index: stops.findIndex((i) => i.id === id) + 1, total: stops.length };
}

/**
 * The Needs you arrow's two scopes (settings-text D2, 2026-11-26):
 * everything that needs the reader, or comments only. The pane's arrow and
 * the next/previous Needs you commands follow the saved scope. A vault
 * that had "Open items only" (the old third choice, "items") moves to
 * everything, which still visits every open and review item.
 */
export type JumpScope = "all" | "comments";
export const JUMP_SCOPES: readonly JumpScope[] = ["all", "comments"];
export function isJumpScope(v: unknown): v is JumpScope {
  return v === "all" || v === "comments";
}
export function migrateJumpScope(v: unknown): JumpScope {
  return isJumpScope(v) ? v : "all";
}
export function otherJumpScope(scope: JumpScope): JumpScope {
  return scope === "all" ? "comments" : "all";
}

/** The walks: everything that needs the reader, only comments, only items (`items` is no longer offered; a saved scope of it migrates). */
export type JumpWalk = "all" | "comments" | "items";
export const JUMP_WALKS: readonly JumpWalk[] = ["all", "comments", "items"];
export function isJumpWalk(v: unknown): v is JumpWalk {
  return v === "all" || v === "comments" || v === "items";
}

/**
 * Whether an item is a stop of a walk. The items walk visits every open item
 * (it needs a decision) and every review item (it wants a look); the walk
 * through everything that needs the reader passes over one that waits on
 * someone else (see `waitsOnOthers` in review-items). An FYI item is marked
 * and counted but never walked, and a closed one is settled.
 */
export function itemIsStop(
  walk: JumpWalk,
  item: { state: ItemState; waitsOnOthers: boolean },
): boolean {
  if (walk === "comments" || !needsReader(item.state)) return false;
  return walk === "items" || !item.waitsOnOthers;
}

/** A comment's passage in the document, for telling which one the cursor is in. */
export interface PassageRange {
  id: string;
  from: number;
  to: number;
}

/**
 * The comment a "current comment" command acts on: the one the last jump
 * landed on while the cursor is still where that jump left it (or there is no
 * cursor, as on a drawing), else the one whose passage holds the cursor; the
 * innermost when passages nest. Whichever of the two happened more recently
 * wins, without timestamps: the cursor moving is what makes it newer than the
 * jump. `lastJump` is for this document only; a jump to an open item (an id
 * starting `item:`) names no comment. Null when nothing is current.
 */
export function currentCommentId(input: {
  cursor: number | null;
  ranges: readonly PassageRange[];
  lastJump: { id: string; cursor: number | null } | null;
}): string | null {
  const { cursor, ranges, lastJump } = input;
  if (
    lastJump &&
    !lastJump.id.startsWith("item:") &&
    (cursor === null || cursor === lastJump.cursor)
  )
    return lastJump.id;
  if (cursor === null) return null;
  let best: PassageRange | null = null;
  for (const r of ranges)
    if (r.from <= cursor && cursor <= r.to && (!best || r.to - r.from < best.to - best.from))
      best = r;
  return best?.id ?? null;
}

/** A comment as a walk sees it. */
export interface WalkComment {
  id: string;
  /** True when it waits for the reader's review. */
  review: boolean;
  position: number | null;
}

/** An item (a heading that is an item, in any state) as a walk sees it. */
export interface WalkItem {
  id: string;
  state: ItemState;
  /** An open or review item whose newest comment is the reader's (see review-items). */
  waitsOnOthers: boolean;
  /** Where a jump lands on it: its heading. */
  position: number;
}

/**
 * The stops of a walk through one document, in the shape `jumpTarget`
 * takes: comments (unless the walk is items only) and items (unless it
 * is comments only), each marked whether the walk stops there. The jump and
 * the pane's jump button both read this, so the button is lit exactly when
 * a jump would go somewhere.
 */
export function walkStops(
  walk: JumpWalk,
  comments: readonly WalkComment[],
  items: readonly WalkItem[],
): JumpItem[] {
  return [
    ...(walk === "items" ? [] : comments).map((c) => ({
      id: c.id,
      review: c.review,
      position: c.position,
    })),
    ...(walk === "comments" ? [] : items).map((item) => ({
      id: item.id,
      review: itemIsStop(walk, item),
      position: item.position,
    })),
  ];
}

/** True when the walk has somewhere to go. */
export function walkHasStops(stops: readonly JumpItem[]): boolean {
  return stops.some((s) => s.review);
}
