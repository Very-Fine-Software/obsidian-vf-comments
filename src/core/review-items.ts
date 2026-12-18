/**
 * Items: headings in a document that ask the reader for something or tell
 * them something, such as decision records ("### D3. Where it lives · open")
 * or the dated sections of a log of work done ("## 2026-11-23 · review").
 * An item is in one of four states, the same four words comments use:
 *
 *   open    it needs the reader's decision;
 *   review  the writer did this and the reader should know (nothing blocks);
 *   fyi     the writer did this (nothing is needed);
 *   closed  settled, or seen.
 *
 * Each state has a row of heading patterns and a list of words. The rule:
 *
 *   1. A heading is an item when a pattern in the Open, Review or FYI row
 *      matches its words.
 *   2. Its state is review if the Review row matches, else FYI if the FYI
 *      row matches, else open.
 *   3. It is closed instead when a pattern in the Closed row matches too,
 *      or (a setting) when a ticked task box sits in its section.
 *
 * Patterns are regular expressions, matched without regard to case. Pure; no
 * Obsidian imports.
 */

import { DECLINE, DO_AS_RECOMMENDED } from "./answer-box";
import { type Heading, findHeadings, headingTextOf } from "./headings";
import { headingKeys, sectionEnd } from "./outline";

/** The four states, in the order the settings table shows them. */
export const ITEM_STATES = ["open", "review", "fyi", "closed"] as const;
export type ItemState = (typeof ITEM_STATES)[number];
/** The states a heading can be an item by, in the order they win (rule 2). */
export const ITEM_ROW_PRECEDENCE = ["review", "fyi", "open"] as const;
export type ItemMakingState = (typeof ITEM_ROW_PRECEDENCE)[number];
export const ITEM_STATE_LABEL: Record<ItemState, string> = {
  open: "Open",
  review: "Review",
  fyi: "FYI",
  closed: "Closed",
};
export function isItemState(v: unknown): v is ItemState {
  return typeof v === "string" && (ITEM_STATES as readonly string[]).includes(v);
}
/** An item that still wants something of the reader: a decision (open) or a look (review). */
export function needsReader(state: ItemState): boolean {
  return state === "open" || state === "review";
}

/** What each state means, in a few words, for the settings table and tooltips. */
export const ITEM_STATE_MEANING: Record<ItemState, string> = {
  open: "Needs a decision.",
  review: "Done, and worth a look. Blocks nothing.",
  fyi: "Done. Nothing needed.",
  closed: "Settled or seen. Only “closes” a heading the other rows highlight.",
};

/** One row of the settings table: the patterns that put a heading in the state, and the state's words. */
export interface ItemRow {
  patterns: readonly string[];
  /** The words a pattern names through the row's placeholder (`{open}`, `{review}`, `{fyi}`, `{closed}`). */
  words: readonly string[];
}
export type ItemRows = Record<ItemState, ItemRow>;

export interface ReviewItemRules {
  rows: ItemRows;
  /** A ticked box (`- [x]`) anywhere in the item's section closes it. */
  tickedBoxCloses: boolean;
}

/**
 * Placeholders a pattern may use, so the patterns stay short and each
 * state's words are a plain list: `{open}`, `{review}`, `{fyi}` and
 * `{closed}` are any word of that row; `{state}` is any word in the table.
 */
export const WORDS_TOKEN: Record<ItemState, string> = {
  open: "{open}",
  review: "{review}",
  fyi: "{fyi}",
  closed: "{closed}",
};
export const OPEN_WORDS_TOKEN = WORDS_TOKEN.open;
export const CLOSED_WORDS_TOKEN = WORDS_TOKEN.closed;
export const STATE_WORDS_TOKEN = "{state}";

/** "The heading ends in a "·" and then one of the row's words", for a row's token. */
export function endsInWordPattern(token: string): string {
  return `·\\s*${token}\\b[^·]*$`;
}

/**
 * The defaults. Open: the decision-record format, "D3." or "D3:" records and
 * "Q1 ·" questions, and a numbered heading ("01 · a memo → route · likely ·
 * open") only when it ends in a state word, so a routed memo ending
 * "· certain" or a "## 1 · Day one" chapter is not one. Review and FYI: a
 * heading that ends "· review" or "· fyi", whatever else it says, so the
 * writer of a page opts each heading in. Closed: an item whose heading ends
 * in a closing word ("· decided 2026-11-18", "· seen").
 */
export const DEFAULT_OPEN_WORDS: readonly string[] = ["open", "recommended", "reopened"];
export const DEFAULT_REVIEW_WORDS: readonly string[] = ["review"];
/** "bet": a call the writer made on its own, for the reader to correct if they care; no answer is owed. */
export const DEFAULT_FYI_WORDS: readonly string[] = ["fyi", "bet"];
/** FYI word lists that were the default once; a saved copy of one becomes today's. */
const SUPERSEDED_FYI_WORDS: readonly (readonly string[])[] = [["fyi"]];
/** Closing words added with the review and FYI states: what a reader writes to say "I looked". */
export const SEEN_CLOSING_WORDS: readonly string[] = ["seen", "reviewed", "noted"];
export const DEFAULT_CLOSING_WORDS: readonly string[] = [
  "decided", "done", "declined", "resolved", "closed", "agreed", "taken",
  "built", "deferred", "dropped", "moot", "superseded", "direction set",
  ...SEEN_CLOSING_WORDS,
];
export const NUMBERED_ITEM_PATTERN = `^\\d+\\s*·.*·\\s*${STATE_WORDS_TOKEN}\\b[^·]*$`;
/**
 * A record numbered with some other letter ("O1.", "P2:"). Records are
 * numbered D, but a stray letter still shows, as long as the heading ends in
 * a state word, so "A1. Appendix" is not an item.
 */
export const LETTERED_ITEM_PATTERN = `^[A-Z]\\d+[.:]\\s.*·\\s*${STATE_WORDS_TOKEN}\\b[^·]*$`;
export const DEFAULT_ITEM_PATTERNS: readonly string[] = [
  "^[DQ]\\d+[.:]\\s",
  "^Q\\d+\\s*·",
  LETTERED_ITEM_PATTERN,
  NUMBERED_ITEM_PATTERN,
];
export const DEFAULT_REVIEW_PATTERNS: readonly string[] = [endsInWordPattern(WORDS_TOKEN.review)];
export const DEFAULT_FYI_PATTERNS: readonly string[] = [endsInWordPattern(WORDS_TOKEN.fyi)];
export const DEFAULT_CLOSED_PATTERNS: readonly string[] = [endsInWordPattern(WORDS_TOKEN.closed)];
/**
 * The shipped default patterns, as typed: vetted, so exempt from the cap on
 * open-ended repeats (each of their repeats sits between `·` marks it cannot
 * cross). Every other check still applies to them.
 */
const VETTED_PATTERNS: ReadonlySet<string> = new Set([
  ...DEFAULT_ITEM_PATTERNS,
  ...DEFAULT_REVIEW_PATTERNS,
  ...DEFAULT_FYI_PATTERNS,
  ...DEFAULT_CLOSED_PATTERNS,
]);
export const DEFAULT_ITEM_ROWS: ItemRows = {
  open: { patterns: DEFAULT_ITEM_PATTERNS, words: DEFAULT_OPEN_WORDS },
  review: { patterns: DEFAULT_REVIEW_PATTERNS, words: DEFAULT_REVIEW_WORDS },
  fyi: { patterns: DEFAULT_FYI_PATTERNS, words: DEFAULT_FYI_WORDS },
  closed: { patterns: DEFAULT_CLOSED_PATTERNS, words: DEFAULT_CLOSING_WORDS },
};
export const DEFAULT_REVIEW_ITEM_RULES: ReviewItemRules = {
  rows: DEFAULT_ITEM_ROWS,
  tickedBoxCloses: true,
};
/** A copy of the default rows that a settings object may own and change. */
export function defaultItemRows(): Record<ItemState, { patterns: string[]; words: string[] }> {
  const copy = (row: ItemRow) => ({ patterns: [...row.patterns], words: [...row.words] });
  return {
    open: copy(DEFAULT_ITEM_ROWS.open),
    review: copy(DEFAULT_ITEM_ROWS.review),
    fyi: copy(DEFAULT_ITEM_ROWS.fyi),
    closed: copy(DEFAULT_ITEM_ROWS.closed),
  };
}

/**
 * Earlier releases' defaults, spelled out, and what each is now. A vault
 * whose saved patterns still equal one of these gets the current default,
 * in the flat lists of old releases and in a saved table alike.
 */
const OLD_CLOSING_WORDS = DEFAULT_CLOSING_WORDS.filter((w) => !SEEN_CLOSING_WORDS.includes(w));
const OLD_CLOSING_ALTERNATION = OLD_CLOSING_WORDS.join("|");
const OLD_STATE_ALTERNATION = `${DEFAULT_OPEN_WORDS.join("|")}|${OLD_CLOSING_ALTERNATION}`;
/**
 * Open-row lists that were the whole default once, after the single-pattern
 * upgrades below. A pattern added to the defaults has no old pattern to
 * replace, so it reaches a saved row holding one of these lists this way.
 */
export const SUPERSEDED_DEFAULT_OPEN_PATTERN_LISTS: readonly (readonly string[])[] = [
  ["^[DQ]\\d+[.:]\\s", "^Q\\d+\\s*·", NUMBERED_ITEM_PATTERN], // before 2026-11-30: no lettered records
];
/** The settings version from which the additions above have been applied (`SETTINGS_VERSION` 7). */
export const ITEM_ROWS_ADDITIONS_VERSION = 7;
export const SUPERSEDED_DEFAULT_PATTERNS: ReadonlyMap<string, string> = new Map([
  ["^D\\d+[.:]\\s", "^[DQ]\\d+[.:]\\s"], // before 2026-11-26: questions in the DR shape (`### Q1. Title · open`)
  ["^\\d{2,}\\s*·", NUMBERED_ITEM_PATTERN], // 0.13.0
  [`^\\d+\\s*·.*·\\s*(${OLD_STATE_ALTERNATION})\\b[^·]*$`, NUMBERED_ITEM_PATTERN], // 0.14.1
  [`·\\s*(${OLD_CLOSING_ALTERNATION})\\b[^·]*$`, DEFAULT_CLOSED_PATTERNS[0] ?? ""], // 0.13.0
]);

/**
 * The item settings as saved, from any release. Before the four-state table
 * (settings version 4 and earlier) they were four flat lists: `itemPatterns`
 * and `openWords` are now the Open row, `closedItemPatterns` and
 * `closingWords` the Closed row, each moved as it was, so every heading that
 * was an open or closed item still is. Review and FYI start from their
 * defaults, and the three "seen" closing words are added to a saved list
 * that lacks them. A row that is missing or malformed gets its default.
 */
export function migrateItemRows(
  raw: Record<string, unknown>,
  /**
   * The settings version they were saved under. The upgrades that add to a
   * list (a new default pattern, the "bet" FYI word) run only for a version
   * before `ITEM_ROWS_ADDITIONS_VERSION`, once, so a pattern or word removed
   * afterwards stays removed. Omitted, they run.
   */
  savedVersion = 0,
): Record<ItemState, { patterns: string[]; words: string[] }> {
  const addDefaults = savedVersion < ITEM_ROWS_ADDITIONS_VERSION;
  const strings = (v: unknown): string[] | null =>
    Array.isArray(v) && v.every((x) => typeof x === "string") ? [...v] : null;
  const upgrade = (patterns: string[]) =>
    patterns.map((p) => SUPERSEDED_DEFAULT_PATTERNS.get(p) ?? p);
  // A saved Open row that still holds every pattern of an old default list
  // (perhaps with patterns of its own added) gains the defaults added since,
  // placed where the default list has them. One that dropped a default keeps
  // its choice.
  const upgradeOpen = (patterns: string[]) => {
    const up = upgrade(patterns);
    if (!addDefaults) return up;
    const old = SUPERSEDED_DEFAULT_OPEN_PATTERN_LISTS.find((d) => d.every((p) => up.includes(p)));
    if (!old) return up;
    const out = [...up];
    DEFAULT_ITEM_PATTERNS.forEach((p, i) => {
      if (out.includes(p)) return;
      const before = DEFAULT_ITEM_PATTERNS[i - 1];
      const at = before === undefined ? 0 : out.indexOf(before) + 1;
      out.splice(at, 0, p);
    });
    return out;
  };
  const rows = defaultItemRows();
  const saved = raw.itemRows;
  if (saved && typeof saved === "object") {
    for (const state of ITEM_STATES) {
      const row = (saved as Record<string, unknown>)[state];
      if (!row || typeof row !== "object") continue;
      const patterns = strings((row as Record<string, unknown>).patterns);
      const words = strings((row as Record<string, unknown>).words);
      if (patterns) rows[state].patterns = state === "open" ? upgradeOpen(patterns) : upgrade(patterns);
      if (words) {
        const wasDefault =
          addDefaults &&
          state === "fyi" &&
          SUPERSEDED_FYI_WORDS.some(
            (d) => d.length === words.length && d.every((w, i) => w === words[i].trim().toLowerCase()),
          );
        rows[state].words = wasDefault ? [...DEFAULT_FYI_WORDS] : words;
      }
    }
    return rows;
  }
  const openPatterns = strings(raw.itemPatterns);
  const closedPatterns = strings(raw.closedItemPatterns);
  const openWords = strings(raw.openWords);
  const closingWords = strings(raw.closingWords);
  if (openPatterns) rows.open.patterns = upgradeOpen(openPatterns);
  if (closedPatterns) rows.closed.patterns = upgrade(closedPatterns);
  if (openWords) rows.open.words = openWords;
  if (closingWords) {
    const have = new Set(closingWords.map((w) => w.trim().toLowerCase()));
    rows.closed.words = [...closingWords, ...SEEN_CLOSING_WORDS.filter((w) => !have.has(w))];
  }
  return rows;
}

/** Split a comma-separated word list as typed in the settings. */
export function parseWordList(text: string): string[] {
  return text.split(",").map((w) => w.trim()).filter((w) => w.length > 0);
}

function alternation(words: readonly string[]): string {
  const escaped = words.map((w) =>
    w.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"),
  ).filter((w) => w.length > 0)
    // Once each, ignoring case as the patterns do: a word in two lists, or twice in one, is still one choice.
    .filter((w, i, all) => all.findIndex((x) => x.toLowerCase() === w.toLowerCase()) === i);
  // No words: a group that matches nothing, so a pattern using it never fires.
  return escaped.length ? `(?:${escaped.join("|")})` : "(?!)";
}

/** A pattern with its placeholders replaced by the rows' word lists. */
export function expandPattern(pattern: string, rows: ItemRows): string {
  let out = pattern;
  for (const state of ITEM_STATES)
    out = out.split(WORDS_TOKEN[state]).join(alternation(rows[state].words));
  return out
    .split(STATE_WORDS_TOKEN)
    .join(alternation(ITEM_STATES.flatMap((state) => [...rows[state].words])));
}

export interface PatternError {
  pattern: string;
  message: string;
}

/**
 * Patterns come from the settings file, which anyone who can write the vault
 * can change, and a JavaScript regular expression cannot be stopped once it
 * runs. So a pattern is refused before it runs when it is very long, or when
 * it repeats a group holding a choice or a part that varies (`(a+)+`,
 * `(a|aa){10}`; see `hasRiskyRepeat`), the shapes whose matching time
 * multiplies with each character of a heading. Slower patterns that pass
 * are bounded per document by `MATCH_BUDGET_MS` in `findReviewItems`, and per
 * heading by `MAX_TESTED_HEADING_LENGTH`: no pattern runs on a heading longer
 * than that, which is then never an item, wherever headings are read
 * (`findReviewItems`, and so `markSeenByKey` and `seenItemAt`, and
 * `explainHeading`).
 */
export const MAX_PATTERN_LENGTH = 200;
export const MATCH_BUDGET_MS = 50;
export const MAX_TESTED_HEADING_LENGTH = 500;

/** True when a heading's words are too long for the patterns to be run on them (see `MAX_TESTED_HEADING_LENGTH`). */
export function headingTooLongToTest(text: string): boolean {
  return text.length > MAX_TESTED_HEADING_LENGTH;
}

/** A quantifier: whether it may match more than once, and whether it may match a varying number of times. */
interface Quantifier {
  /** Where it ends in the pattern (the index of its last character). */
  end: number;
  /** Its maximum is above 1: `*`, `+`, `{n,}`, and `{n}` or `{n,m}` past 1. */
  repeats: boolean;
  /** It has no maximum: `*`, `+`, `{n,}`. */
  openEnded: boolean;
  /** It may match a varying number of times: anything but a fixed `{n}`. */
  variable: boolean;
}

/** The quantifier at `i`, or null when there is none. */
function quantifierAt(src: string, i: number): Quantifier | null {
  const c = src[i];
  if (c === "*" || c === "+") return { end: i, repeats: true, openEnded: true, variable: true };
  if (c === "?") return { end: i, repeats: false, openEnded: false, variable: true };
  if (c !== "{") return null;
  const m = /^\{(\d+)(,(\d*))?\}/.exec(src.slice(i));
  if (!m) return null;
  const end = i + m[0].length - 1;
  const min = Number(m[1]);
  if (m[2] === undefined) return { end, repeats: min > 1, openEnded: false, variable: false };
  if (m[3] === "") return { end, repeats: true, openEnded: true, variable: true };
  const max = Number(m[3]);
  return { end, repeats: max > 1, openEnded: false, variable: max !== min };
}

/**
 * True when a quantifier that can match more than once (`*`, `+`, `{n}`,
 * `{n,m}`, `{n,}` with a maximum above 1) applies to a group holding a choice
 * (`|`) or a part that matches a varying number of times (`?`, `*`, `+`,
 * `{n,m}`), at any depth: `(a|aa)+`, `(a?)+`, `(a+)+`, `(a|a){10}`,
 * `((ab)*c){2,}`. Those are the shapes whose matching time can multiply with
 * each character of a heading. A `?` that opens a group's syntax (`(?:`,
 * `(?=`, `(?<name>`) or makes a quantifier lazy (`+?`) is not a quantifier;
 * nothing inside a class or after a backslash counts.
 */
export function hasRiskyRepeat(src: string): boolean {
  // Per open group: does it hold a choice or a variable part?
  const groups: boolean[] = [];
  const mark = () => {
    if (groups.length) groups[groups.length - 1] = true;
  };
  let inClass = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\\") {
      i++;
    } else if (inClass) {
      if (c === "]") inClass = false;
    } else if (c === "[") {
      inClass = true;
    } else if (c === "(") {
      groups.push(false);
      if (src[i + 1] === "?") i++;
    } else if (c === "|") {
      mark();
    } else if (c === ")" && groups.length) {
      const risky = groups.pop() ?? false;
      const q = quantifierAt(src, i + 1);
      if (q?.repeats && risky) return true;
      if (risky || q?.variable) mark();
      if (q) i = lazyEnd(src, q.end);
    } else {
      const q = quantifierAt(src, i);
      if (q) {
        if (q.variable) mark();
        i = lazyEnd(src, q.end);
      }
    }
  }
  return false;
}

/** Past a lazy `?` right after a quantifier that ends at `i`. */
function lazyEnd(src: string, i: number): number {
  return src[i + 1] === "?" ? i + 1 : i;
}

/**
 * The most open-ended repeats (`*`, `+`, `{n,}`) a pattern may have as typed.
 * Side by side they multiply (`.*.*.*.*x` is about n⁴ steps on a heading of n
 * characters that does not match), so a pattern with more is refused; the
 * shipped defaults, which have up to five but keep each between `·` marks it
 * cannot cross, are vetted and exempt (see `VETTED_PATTERNS`).
 */
export const MAX_OPEN_ENDED_REPEATS = 3;

/**
 * The most variable parts (`?`, `*`, `+`, `{n,m}`, `{n,}`) and choice groups
 * a pattern may have, counted with each `{…}` word token as one choice
 * whatever its words. Each multiplies the ways a heading can be tried, as in
 * `(a|a)(a|a)(a|a)…`; the most in a shipped default is 6.
 */
export const MAX_VARIABLE_PARTS = 8;

/** What `countParts` finds in a pattern, outside classes and escapes. */
interface PatternParts {
  openEndedRepeats: number;
  /** Variable quantifiers, plus groups (and the top level) holding a `|`. */
  variableParts: number;
}

/** Count a pattern's open-ended repeats and variable parts (see the two caps above). */
function countParts(src: string): PatternParts {
  const out: PatternParts = { openEndedRepeats: 0, variableParts: 0 };
  // Per open group, the top level first: does it hold a `|` of its own?
  const bars = [false];
  const count = (q: Quantifier) => {
    if (q.openEnded) out.openEndedRepeats++;
    if (q.variable) out.variableParts++;
  };
  let inClass = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\\") {
      i++;
    } else if (inClass) {
      if (c === "]") inClass = false;
    } else if (c === "[") {
      inClass = true;
    } else if (c === "(") {
      bars.push(false);
      if (src[i + 1] === "?") i++;
    } else if (c === "|") {
      bars[bars.length - 1] = true;
    } else if (c === ")" && bars.length > 1) {
      if (bars.pop()) out.variableParts++;
      const q = quantifierAt(src, i + 1);
      if (q) {
        count(q);
        i = lazyEnd(src, q.end);
      }
    } else {
      const q = quantifierAt(src, i);
      if (q) {
        count(q);
        i = lazyEnd(src, q.end);
      }
    }
  }
  if (bars[0]) out.variableParts++;
  return out;
}

/** The open-ended repeats (`*`, `+`, `{n,}`) in a pattern, outside classes and escapes. */
export function openEndedRepeats(src: string): number {
  return countParts(src).openEndedRepeats;
}

/** The variable parts and choice groups in a pattern (see `MAX_VARIABLE_PARTS`). */
export function variableParts(src: string): number {
  return countParts(src).variableParts;
}

/** Stand-in words for counting: each `{…}` token becomes one two-way choice, whatever the reader's word lists hold. */
const ONE_CHOICE_PER_TOKEN: ItemRows = {
  open: { patterns: [], words: ["a", "b"] },
  review: { patterns: [], words: ["a", "b"] },
  fyi: { patterns: [], words: ["a", "b"] },
  closed: { patterns: [], words: ["a", "b"] },
};

/** Why a pattern is refused before it runs (see `MAX_PATTERN_LENGTH`), or null. */
export function riskyPattern(pattern: string, expanded = pattern): string | null {
  if (pattern.length > MAX_PATTERN_LENGTH)
    return `longer than ${MAX_PATTERN_LENGTH} characters`;
  // As typed and as expanded: a `{state}` token is a choice once its words are put in.
  if (hasRiskyRepeat(pattern) || hasRiskyRepeat(expanded))
    return "it repeats a group that has a choice or a part that varies in it, such as (a+)+ or (a|aa)+, which can hang on one long heading";
  if (!VETTED_PATTERNS.has(pattern) && openEndedRepeats(pattern) > MAX_OPEN_ENDED_REPEATS)
    return `it has more than ${MAX_OPEN_ENDED_REPEATS} open-ended repeats (*, + or {n,}), which can hang on one long heading`;
  // Counted with each word token as one choice, so a word list with spaces in
  // its words (each a \s+) never refuses a pattern that uses it.
  if (variableParts(expandPattern(pattern, ONE_CHOICE_PER_TOKEN)) > MAX_VARIABLE_PARTS)
    return `it has more than ${MAX_VARIABLE_PARTS} optional, repeated or alternative parts, which can hang on one long heading`;
  return null;
}

/** The longest author name the agent pattern is run on; a longer one is not an agent by the pattern. */
export const MAX_AGENT_NAME_LENGTH = 100;

/** True when the compiled agent pattern matches an author name, never running it on a name over `MAX_AGENT_NAME_LENGTH`. */
export function agentPatternMatches(pattern: RegExp | null, name: string): boolean {
  if (!pattern || name.length > MAX_AGENT_NAME_LENGTH) return false;
  return pattern.test(name);
}

/** Compile patterns, skipping blank lines; a bad or risky one is reported and left out. */
export function compilePatterns(
  patterns: readonly string[],
  rows: ItemRows = DEFAULT_ITEM_ROWS,
): {
  regexes: RegExp[];
  /** The pattern each regex was compiled from, as typed. */
  sources: string[];
  errors: PatternError[];
} {
  const regexes: RegExp[] = [];
  const sources: string[] = [];
  const errors: PatternError[] = [];
  for (const raw of patterns) {
    const pattern = raw.trim();
    if (!pattern) continue;
    const expanded = expandPattern(pattern, rows);
    const risk = riskyPattern(pattern, expanded);
    if (risk) {
      errors.push({ pattern, message: risk });
      continue;
    }
    try {
      regexes.push(new RegExp(expanded, "iu"));
      sources.push(pattern);
    } catch (e) {
      errors.push({
        pattern,
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }
  return { regexes, sources, errors };
}

/** A time limit on matching one document's headings; `now` is in milliseconds. */
export interface MatchBudget {
  now: () => number;
  ms: number;
  /** Called once when the limit is passed, with the pattern that took longest. */
  onOverrun: (pattern: string) => void;
}

export interface ReviewItem {
  heading: Heading;
  state: ItemState;
  /** Why a closed item is closed. */
  closedBy: "pattern" | "ticked-box" | null;
  /**
   * Where a jump lands: the heading, so the item reads downward from it. (A
   * landing on its first unticked box, as 0.13.0 did, looked like a jump to
   * the next item when the item was long.)
   */
  landAt: number;
}

const TASK_RE = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[(.)\]/;

type CompiledPatterns = ReturnType<typeof compilePatterns>;
type CompiledRows = Record<ItemState, CompiledPatterns>;

function compileRows(rows: ItemRows): CompiledRows {
  return {
    open: compilePatterns(rows.open.patterns, rows),
    review: compilePatterns(rows.review.patterns, rows),
    fyi: compilePatterns(rows.fyi.patterns, rows),
    closed: compilePatterns(rows.closed.patterns, rows),
  };
}

/** Runs one compiled pattern on a heading's words; `source` is the pattern as typed. */
type PatternTester = (re: RegExp, source: string, text: string) => boolean;

const untimed: PatternTester = (re, _source, text) => re.test(text);

interface HeadingClass {
  /** The row that makes the heading an item (rule 2's winner); null when it is not one. */
  row: ItemMakingState | null;
  /** Index of the pattern in that row that matched. */
  pattern: number;
  /** Index of the Closed row's pattern that matched; -1 when none did (or it is not an item). */
  closed: number;
}

/**
 * How the rule reads one heading's words: the first of the Review, FYI and
 * Open rows with a pattern that matches (none: not an item) and, for an
 * item, the first Closed pattern that matches. The one step both
 * `findReviewItems` and `explainHeading` run, so the settings' test box can
 * never disagree with the documents.
 */
function classifyHeadingText(text: string, rows: CompiledRows, test: PatternTester): HeadingClass {
  if (headingTooLongToTest(text)) return { row: null, pattern: -1, closed: -1 };
  const first = (set: CompiledPatterns) =>
    set.regexes.findIndex((re, k) => test(re, set.sources[k] ?? re.source, text));
  for (const row of ITEM_ROW_PRECEDENCE) {
    const pattern = first(rows[row]);
    if (pattern !== -1) return { row, pattern, closed: first(rows.closed) };
  }
  return { row: null, pattern: -1, closed: -1 };
}

/**
 * True when a file's text is a comment (thread) file: its frontmatter names a
 * `thread:` and a `doc:`. Items are never read in one, because its entry
 * headings end in the same words items use ("## alice · 2026-11-07 · fyi").
 */
export function isThreadFileText(text: string): boolean {
  if (!/^---[ \t]*\r?\n/.test(text)) return false;
  const end = text.search(/\n---[ \t]*\r?(?:\n|$)/);
  if (end === -1) return false;
  const frontmatter = text.slice(0, end + 1);
  return /^thread:[ \t]*\S/m.test(frontmatter) && /^doc:[ \t]*\S/m.test(frontmatter);
}

/** Every heading that is an item, in any state, in document order. None in a comment file. */
export function findReviewItems(
  doc: string,
  headings: readonly Heading[],
  rules: ReviewItemRules,
  budget?: MatchBudget,
): ReviewItem[] {
  if (isThreadFileText(doc)) return [];
  const rows = compileRows(rules.rows);
  if (ITEM_ROW_PRECEDENCE.every((row) => rows[row].regexes.length === 0)) return [];
  // Time spent per pattern, so an overrun can name the slowest one.
  const spent = new Map<string, number>();
  let total = 0;
  const test: PatternTester = !budget
    ? untimed
    : (re, source, text) => {
        const start = budget.now();
        const hit = re.test(text);
        const took = budget.now() - start;
        spent.set(source, (spent.get(source) ?? 0) + took);
        total += took;
        return hit;
      };
  const out: ReviewItem[] = [];
  for (let i = 0; i < headings.length; i++) {
    // Past the limit, the remaining headings are not items for this pass.
    if (budget && total > budget.ms) break;
    const heading = headings[i];
    const verdict = classifyHeadingText(heading.text, rows, test);
    if (verdict.row === null) continue;
    const end = Math.min(sectionEnd(headings, i), doc.length);
    const bodyStart = doc.indexOf("\n", heading.from);
    let ticked = false;
    if (bodyStart !== -1 && bodyStart < end) {
      for (const line of doc.slice(bodyStart + 1, end).split("\n")) {
        const box = TASK_RE.exec(line);
        if (box && box[1] !== " ") ticked = true;
      }
    }
    const byPattern = verdict.closed !== -1;
    const byBox = rules.tickedBoxCloses && ticked;
    out.push({
      heading,
      state: byPattern || byBox ? "closed" : verdict.row,
      closedBy: byPattern ? "pattern" : byBox ? "ticked-box" : null,
      landAt: heading.from,
    });
  }
  if (budget && total > budget.ms) {
    let slowest = "";
    let most = -1;
    for (const [source, took] of spent)
      if (took > most) {
        slowest = source;
        most = took;
      }
    budget.onOverrun(slowest);
  }
  return out;
}

/** How many items are in each state. */
export function countItemStates(items: readonly Pick<ReviewItem, "state">[]): Record<ItemState, number> {
  const counts: Record<ItemState, number> = { open: 0, review: 0, fyi: 0, closed: 0 };
  for (const item of items) counts[item.state]++;
  return counts;
}

/**
 * The pane's line of item counts ("2 open", "3 review", "5 FYI"): one part
 * per state that still stands, none for closed. Empty when no item stands.
 */
export function itemCountParts(
  counts: Record<ItemState, number>,
): { state: ItemState; text: string }[] {
  const word: Record<ItemState, string> = { open: "open", review: "review", fyi: "FYI", closed: "closed" };
  return (["open", "review", "fyi"] as const)
    .filter((state) => counts[state] > 0)
    .map((state) => ({ state, text: `${counts[state]} ${word[state]}` }));
}

/** What the rule makes of one heading, for the settings' test box. */
export interface HeadingVerdict {
  /** The heading's words as matched: no leading `#` run, closing `#`s or thread markers. */
  text: string;
  /** The heading's state; null when it is not an item. */
  state: ItemState | null;
  /** The row that makes it an item (Review before FYI before Open); null when it is not one. */
  row: ItemMakingState | null;
  /** The pattern of that row that matched, as typed. */
  itemPattern: string | null;
  /** The word of that row inside the pattern's match, as written; null when it names none. */
  itemWord: string | null;
  /** Rows lower in the order whose patterns match too, and so lose to `row`. */
  alsoMatches: ItemMakingState[];
  /** The Closed row's pattern that matched, as typed; null when none did. For a heading that is not an item it closes nothing. */
  closedPattern: string | null;
  /** The closing word inside the closed pattern's match, as written; null when it names none. */
  closingWord: string | null;
  /** A ticked box under the heading would close it; a heading alone cannot show one. */
  tickedBoxCloses: boolean;
  /** Patterns left out because they are invalid or risky, from every row. */
  errors: PatternError[];
  /** The heading is too long for any pattern to be run on it (see `MAX_TESTED_HEADING_LENGTH`), so it is not an item. */
  tooLong: boolean;
}

/** The word of `words` that sits earliest in `matched`, or null. */
function wordIn(matched: string, words: readonly string[]): string | null {
  let best: { at: number; word: string } | null = null;
  for (const word of words) {
    if (!word.trim()) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${alternation([word])}(?![\\p{L}\\p{N}])`, "iu");
    const hit = re.exec(matched);
    if (hit && (!best || hit.index < best.at || (hit.index === best.at && hit[0].length > best.word.length)))
      best = { at: hit.index, word: hit[0] };
  }
  return best?.word ?? null;
}

/**
 * Read one heading line as the documents read it: the leading `#` run is
 * stripped, then the same compiled patterns and the same step as
 * `findReviewItems` decide whether it is an item and in which state.
 */
export function explainHeading(line: string, rules: ReviewItemRules): HeadingVerdict {
  const text = headingTextOf(line);
  const rows = compileRows(rules.rows);
  const errors = ITEM_STATES.flatMap((state) => rows[state].errors);
  if (headingTooLongToTest(text))
    return {
      text,
      state: null,
      row: null,
      itemPattern: null,
      itemWord: null,
      alsoMatches: [],
      closedPattern: null,
      closingWord: null,
      tickedBoxCloses: rules.tickedBoxCloses,
      errors,
      tooLong: true,
    };
  const verdict = classifyHeadingText(text, rows, untimed);
  const matchOf = (set: CompiledPatterns, index: number) => set.regexes[index]?.exec(text)?.[0] ?? "";
  // For a heading that is not an item, still say when the Closed row matches.
  const closedIndex =
    verdict.row === null
      ? rows.closed.regexes.findIndex((re) => re.test(text))
      : verdict.closed;
  const closedHit = closedIndex !== -1;
  return {
    text,
    state: verdict.row === null ? null : verdict.closed !== -1 ? "closed" : verdict.row,
    row: verdict.row,
    itemPattern: verdict.row ? (rows[verdict.row].sources[verdict.pattern] ?? null) : null,
    itemWord: verdict.row
      ? wordIn(matchOf(rows[verdict.row], verdict.pattern), rules.rows[verdict.row].words)
      : null,
    alsoMatches: verdict.row
      ? ITEM_ROW_PRECEDENCE.filter(
          (row) =>
            ITEM_ROW_PRECEDENCE.indexOf(row) > ITEM_ROW_PRECEDENCE.indexOf(verdict.row as ItemMakingState) &&
            rows[row].regexes.some((re) => re.test(text)),
        )
      : [],
    closedPattern: closedHit ? (rows.closed.sources[closedIndex] ?? null) : null,
    closingWord: closedHit ? wordIn(matchOf(rows.closed, closedIndex), rules.rows.closed.words) : null,
    tickedBoxCloses: rules.tickedBoxCloses,
    errors,
    tooLong: false,
  };
}

/** The one line the settings' test box shows for a verdict, and which state it reads as. */
export function describeHeadingVerdict(v: HeadingVerdict): {
  state: "empty" | "none" | ItemState;
  /** The leading words, shown in the state's colour. */
  label: string;
  /** The rest of the line. */
  detail: string;
} {
  if (!v.text) return { state: "empty", label: "", detail: "Type or paste a heading to see how it is read." };
  if (v.tooLong)
    return {
      state: "none",
      label: "Not highlighted",
      detail: `: it is longer than ${MAX_TESTED_HEADING_LENGTH} characters, and no pattern is run on a heading that long.`,
    };
  if (v.row === null || v.state === null)
    return {
      state: "none",
      label: "Not highlighted",
      detail: `: no pattern in the Open, Review or FYI row matches it.${
        v.closedPattern === null
          ? ""
          : " The Closed row matches, but that row only closes a heading the other rows highlight."
      }`,
    };
  const rowName = ITEM_STATE_LABEL[v.row];
  const by = (row: string, word: string | null, pattern: string | null) =>
    word ? `the ${row} row's word "${word}" (pattern ${pattern})` : `the ${row} row's pattern ${pattern}`;
  const item = by(rowName, v.itemWord, v.itemPattern);
  const also = v.alsoMatches.length
    ? ` The ${v.alsoMatches.map((row) => ITEM_STATE_LABEL[row]).join(" and ")} row${v.alsoMatches.length === 1 ? " matches" : "s match"} too; ${rowName} wins.`
    : "";
  if (v.state === "closed")
    return {
      state: "closed",
      label: "Closed",
      detail: `: ${item} highlights it; ${by("Closed", v.closingWord, v.closedPattern)} closes it.`,
    };
  const box = v.tickedBoxCloses ? " A ticked box under it would close it." : "";
  return {
    state: v.state,
    label: ITEM_STATE_LABEL[v.state],
    detail: `: ${item} matches it; the Closed row does not.${also}${box}`,
  };
}

/** One change to a document's text: replace `from`..`to` with `insert`. */
export interface TextEdit {
  from: number;
  to: number;
  insert: string;
}

/** The label of the box the plugin adds to mark an item seen. */
export const SEEN_BOX_LABEL = "seen";
const FENCE_LINE_RE = /^ {0,3}(`{3,}|~{3,})/;

function isAnswerBoxLabel(rest: string): boolean {
  const label = rest.trim().toLowerCase();
  return [DO_AS_RECOMMENDED, DECLINE].some(
    (word) => label.startsWith(word) && !/[a-z0-9]/.test(label.charAt(word.length)),
  );
}

/**
 * The edit that marks the item at `headings[index]` seen, by ticking a box
 * under it, which is what closes an item (and reads the same without the
 * plugin). Among the unticked boxes in the heading's own text, above any
 * subheading, it ticks the first whose label starts with a closing word
 * ("- [ ] seen"), else the first of any label; when there is none it adds
 * `- [x] seen` as a paragraph of its own directly under the heading, so a
 * box that was put there for the reader is preferred to a line of a
 * checklist that happens to come first. The heading line is never changed,
 * so links to it keep working. A "do as recommended" or "decline" box is
 * never ticked: that would record a decision nobody made. Boxes inside
 * fenced code are not boxes.
 */
export function markSeenEdit(
  doc: string,
  headings: readonly Heading[],
  index: number,
  closingWords: readonly string[] = DEFAULT_CLOSING_WORDS,
): TextEdit {
  const heading = headings[index];
  const lineEnd = doc.indexOf("\n", heading.from);
  const headingEnd = lineEnd === -1 ? doc.length : lineEnd;
  const bodyEnd = Math.min(headings[index + 1]?.from ?? doc.length, doc.length);
  let offset = headingEnd + 1;
  let inFence = false;
  // Offset of the character inside the brackets of the first unticked box of any label.
  let firstBox = -1;
  const closing = new RegExp(`^\\s*${alternation(closingWords)}(?![\\p{L}\\p{N}])`, "iu");
  if (offset < bodyEnd) {
    for (const line of doc.slice(offset, bodyEnd).split("\n")) {
      if (FENCE_LINE_RE.test(line)) inFence = !inFence;
      else if (!inFence) {
        const box = TASK_RE.exec(line);
        const label = box ? line.slice(box[0].length) : "";
        if (box && box[1] === " " && !isAnswerBoxLabel(label)) {
          const at = offset + box[0].length - 2;
          if (closing.test(label)) return { from: at, to: at + 1, insert: "x" };
          if (firstBox === -1) firstBox = at;
        }
      }
      offset += line.length + 1;
    }
  }
  if (firstBox !== -1) return { from: firstBox, to: firstBox + 1, insert: "x" };
  // Its own paragraph: a blank line above, and one below unless one is there
  // already, so the box never runs into the text that follows.
  const rest = doc.slice(headingEnd);
  const cr = doc.charAt(headingEnd - 1) === "\r" ? "\r" : "";
  const nl = `${cr}\n`;
  const nextLineBlank = /^\r?\n[ \t]*\r?(?:\n|$)/.test(rest) || !/^\r?\n[\s\S]/.test(rest);
  const at = headingEnd - cr.length;
  return {
    from: at,
    to: at,
    insert: `${nl}${nl}- [x] ${SEEN_BOX_LABEL}${nextLineBlank ? "" : nl}`,
  };
}

/**
 * Mark seen the review or FYI item whose heading has `key` (see `headingKeys`
 * in outline.ts), read from the document's text as it stands now, never from
 * offsets kept from an earlier reading. Null when no heading has that key, or
 * the heading is no longer a review or FYI item (already closed, or an open
 * item, which is closed by deciding it).
 */
export function markSeenByKey(doc: string, key: string, rules: ReviewItemRules): TextEdit | null {
  const headings = findHeadings(doc);
  const index = headingKeys(headings).indexOf(key);
  if (index === -1) return null;
  const item = findReviewItems(doc, headings, rules).find((i) => i.heading.from === headings[index].from);
  if (!item || (item.state !== "review" && item.state !== "fyi")) return null;
  return markSeenEdit(doc, headings, index, rules.rows.closed.words);
}

/** The review or FYI item whose section holds `offset` (the innermost), or null. */
export function seenItemAt(
  doc: string,
  offset: number,
  rules: ReviewItemRules,
): { key: string; heading: Heading } | null {
  const headings = findHeadings(doc);
  const keys = headingKeys(headings);
  const items = findReviewItems(doc, headings, rules);
  let best: { key: string; heading: Heading } | null = null;
  for (const item of items) {
    if (item.state !== "review" && item.state !== "fyi") continue;
    const i = headings.indexOf(item.heading);
    if (item.heading.from <= offset && offset < sectionEnd(headings, i))
      best = { key: keys[i], heading: item.heading };
  }
  return best;
}

/** A comment as the open-item rule sees it: the heading the outline puts it under, and who wrote when. */
export interface ItemComment {
  /** `from` of the heading the outline lays the comment out under; null above the first heading or unplaced. */
  headingFrom: number | null;
  entries: ReadonlyArray<{ author: string; date: string }>;
}

/**
 * True when an open or review item is waiting on someone other than the reader: among
 * the comments the outline puts under its heading (its own section, not its
 * subheadings', as the outline lays them out), the newest entry is the
 * reader's. It is still an open item, but it no longer needs the reader, so
 * the walks through what needs the reader pass it by. Errs toward "needs
 * you": no name set, no comments under it, or another author's entry in the
 * same newest minute all leave it waiting on the reader.
 */
export function waitsOnOthers(
  item: Pick<ReviewItem, "state" | "heading">,
  comments: readonly ItemComment[],
  reader: string,
): boolean {
  const me = reader.trim();
  if (!needsReader(item.state) || !me) return false;
  let newest = "";
  const authors = new Set<string>();
  for (const c of comments) {
    if (c.headingFrom !== item.heading.from) continue;
    for (const e of c.entries) {
      if (e.date > newest) {
        newest = e.date;
        authors.clear();
      }
      if (e.date === newest) authors.add(e.author.trim());
    }
  }
  return newest !== "" && authors.size === 1 && authors.has(me);
}

/** The `heading.from` of every open or review item that waits on someone other than the reader (see `waitsOnOthers`). */
export function itemsWaitingOnOthers(
  items: readonly ReviewItem[],
  comments: readonly ItemComment[],
  reader: string,
): Set<number> {
  return new Set(
    items
      .filter((item) => waitsOnOthers(item, comments, reader))
      .map((item) => item.heading.from),
  );
}

/**
 * A heading to drop into "Try a heading" for one state: a fixed shape ending
 * in the row's first word ("D3. Where it lives · open", "2026-11-23 · review").
 * Built from the words as they stand, not from the patterns, so a sample that
 * edited patterns no longer match still goes in and the result says so.
 */
export function sampleHeading(state: ItemState, rows: ItemRows): string {
  const word = (s: ItemState, fallback: string) => rows[s].words[0] ?? fallback;
  switch (state) {
    case "open":
      return `## D3. Where it lives · ${word("open", "open")}`;
    case "review":
      return `## 2026-11-23 · ${word("review", "review")}`;
    case "fyi":
      return `## 2026-11-22 · ${word("fyi", "fyi")}`;
    case "closed":
      return `## D3. Where it lives · ${word("closed", "decided")}`;
  }
}

/** The settings version that gave Document highlighting its switch. */
export const HIGHLIGHT_SWITCH_VERSION = 9;

/**
 * Whether Document highlighting is on after loading saved settings: a saved
 * choice stands; otherwise a vault saved before the switch existed (any keys,
 * version below 9) keeps highlighting, which it already had, and a new vault
 * starts with it off.
 */
export function highlightHeadingsAfterLoad(saved: unknown, version: number, savedKeyCount: number): boolean {
  if (typeof saved === "boolean") return saved;
  return version < HIGHLIGHT_SWITCH_VERSION && savedKeyCount > 0;
}

/**
 * An item's mark in the outline, the counts line and the settings' previews:
 * a shape per state as well as the state's colour, so the mark never rests on
 * hue alone. The hollow form is an open or review item that waits on someone
 * else.
 */
export const ITEM_MARK: Readonly<Record<ItemState, { solid: string; hollow: string }>> = {
  open: { solid: "●", hollow: "○" },
  review: { solid: "◆", hollow: "◇" },
  fyi: { solid: "■", hollow: "□" },
  closed: { solid: "✓", hollow: "✓" },
};
