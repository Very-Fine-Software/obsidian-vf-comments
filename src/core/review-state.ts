/**
 * Whose move a comment is, derived from its file and nothing else:
 * `resolved` when the thread is; `review` when it is open and somebody else
 * had the last word, so it is waiting on the reader; `fyi` when somebody else
 * had the last word and marked it ` · fyi`, so it is recorded and needs
 * nothing from the reader (it stays open until someone resolves it); `open`
 * when the reader had the last word (or nobody has written yet) and it is
 * waiting on someone else. Nothing here is stored: the same files give each
 * reader their own answer, from the name they sign with.
 *
 * Reading a `review` comment without replying is recorded by an ordinary entry
 * whose whole body is the word "seen", written as FYI (` · fyi` in its
 * heading) since 0.21.0. That makes the reader the last author, so the
 * comment is `open` again for them, and `fyi` rather than `review` for
 * everyone else, on every machine the file reaches. A `seen` entry without
 * the mark (written before 0.21.0) reads the same: `fyi` for everyone else.
 */

import type { Thread, ThreadEntry, ThreadState } from "./thread-file";

export type ReviewState = "review" | "open" | "fyi" | "resolved";

/** The whole body of the entry that says "I read this" and nothing more. */
export const SEEN_BODY = "seen";

/** The entry Mark seen appends: `## NAME · DATE · fyi` with `seen` as its body. */
export function seenEntry(author: string, date: string): ThreadEntry {
  return { author, date, body: SEEN_BODY, fyi: true };
}

/** True for an entry that only acknowledges reading: no verb, and "seen" as its whole body. */
export function isSeenEntry(
  entry: Pick<ThreadEntry, "body" | "verb">,
): boolean {
  return !entry.verb && entry.body.trim().toLowerCase() === SEEN_BODY;
}

/**
 * `reader` is the name the reader signs entries with. With no name set there
 * is no telling whose word was last, so nothing is `review`.
 */
export function reviewState(
  thread: Pick<Thread, "state" | "entries">,
  reader: string,
): ReviewState {
  if (thread.state === "resolved") return "resolved";
  const last = thread.entries[thread.entries.length - 1];
  const me = reader.trim();
  if (!last || !me) return "open";
  if (last.author.trim() === me) return "open";
  // A bare `seen` (written before 0.21.0, without the mark) is FYI too: the
  // body, not the mark, makes it an acknowledgement (SPEC rule 11).
  return last.fyi || isSeenEntry(last) ? "fyi" : "review";
}

/** True when a comment is waiting on the reader: their move, and nothing else counts. */
export function waitsOnReader(state: ReviewState): boolean {
  return state === "review";
}

/**
 * The groups the pane counts and can hide: the four states, exclusive, adding
 * up to every comment. A problem (anchor or links needing repair) is not a
 * group; it is a badge on the comment, whatever its state.
 */
export type PaneGroup = ReviewState;

export const PANE_GROUP_ORDER: PaneGroup[] = ["review", "open", "fyi", "resolved"];

export function isPaneGroup(value: unknown): value is PaneGroup {
  return (
    typeof value === "string" && (PANE_GROUP_ORDER as string[]).includes(value)
  );
}

/** What the pane knows about where a comment sits in its document. */
export interface AttachmentFlags {
  /** null when the document text could not be read. */
  anchorFound: boolean | null;
  ambiguous: boolean;
  definitionMissing: boolean;
  markerMissing: boolean;
}

/** True when the comment's anchor is gone or ambiguous, or its marker or link line is missing. */
export function hasProblem(flags: AttachmentFlags): boolean {
  return (
    flags.anchorFound === false ||
    flags.ambiguous ||
    flags.definitionMissing ||
    flags.markerMissing
  );
}

/**
 * A comment shows when its state's group is shown; a problem never hides it.
 * One the reader is working in (a reply or an edit under way, or a comment
 * just opened for its first words) shows whatever its group.
 */
export function isShown(
  state: ReviewState,
  hidden: readonly PaneGroup[],
  inUse = false,
): boolean {
  return inUse || !hidden.includes(state);
}

/**
 * Whether a card is collapsed when nobody has chosen: a resolved one is,
 * when the setting says so, unless the reader is working in it (unsent
 * text, an edit, the keyboard in its box), so a comment resolved while
 * someone types in it does not fold shut under them.
 */
export function collapsedByDefault(
  threadState: ThreadState,
  collapseResolved: boolean,
  inUse: boolean,
): boolean {
  return threadState === "resolved" && collapseResolved && !inUse;
}

/** How many comments are in each group. */
export function countGroups(
  items: ReadonlyArray<{ state: ReviewState }>,
): Record<PaneGroup, number> {
  const counts: Record<PaneGroup, number> = {
    review: 0,
    open: 0,
    fyi: 0,
    resolved: 0,
  };
  for (const item of items) counts[item.state]++;
  return counts;
}

/** `hidden` with `group` switched: added when absent, removed when present. */
export function toggleGroup(
  hidden: readonly PaneGroup[],
  group: PaneGroup,
): PaneGroup[] {
  return hidden.includes(group)
    ? hidden.filter((g) => g !== group)
    : PANE_GROUP_ORDER.filter((g) => g === group || hidden.includes(g));
}

/** The word a count chip shows after its number, so the groups differ by more than colour. */
export const CHIP_WORD: Record<PaneGroup, string> = {
  review: "review",
  open: "open",
  fyi: "FYI",
  resolved: "resolved",
};

/**
 * Each group's shape, the same one a tracked heading in that state carries in
 * the outline, so a chip reads without its colour (the word is in its hover).
 */
export const CHIP_MARK: Record<PaneGroup, string> = {
  review: "◆",
  open: "●",
  fyi: "■",
  resolved: "✓",
};

/** What a count chip shows: its group's shape and its number ("◆ 3"). */
export function chipText(group: PaneGroup, count: number): string {
  return `${CHIP_MARK[group]} ${count}`;
}

/**
 * What a count chip says on hover (and to a screen reader, which reads it in
 * place of the chip's text): its first line, the count, what the group is,
 * and whether it is hidden; `chipHelpLines` adds what each click does. `readerNamed` is false when no signing name is set:
 * then nothing can be told apart as waiting on the reader, and the open group
 * says to set one.
 */
export function chipSentence(
  group: PaneGroup,
  count: number,
  hidden: boolean,
  readerNamed: boolean,
): string {
  const meaning: Record<PaneGroup, string> = {
    review: "review",
    open: readerNamed ? "open" : "open (set your name to see which wait on you)",
    fyi: "FYI",
    resolved: "resolved",
  };
  return `${count} ${meaning[group]}${hidden ? " · hidden" : ""}`;
}
