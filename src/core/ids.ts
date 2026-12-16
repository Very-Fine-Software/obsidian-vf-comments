/**
 * Thread ids: `t-`, then optionally the day the thread was opened
 * (`YYYYMMDD-`), then optionally up to three words of the passage, then six
 * random lowercase letters and digits with at least one digit, always last:
 *
 *   t-k3x9p2 · t-20261124-k3x9p2 · t-dog-was-lazy-k3x9p2 · t-20261124-dog-was-lazy-k3x9p2
 *
 * The vault's "Date in comment ids" and "Passage words in comment ids"
 * settings choose the shape of new ids; uniqueness rests on the random six
 * alone. Every reader accepts every shape, and the older ones: any
 * `t-YYYYMMDD-…` id (0.21.0's dated random ids, and the slug ids before them).
 *
 * An id without the date could also be someone's own footnote label
 * (`[^t-a1b2c3]`), so it counts as a comment only when its definition line
 * links to the thread's own file, `<id>.md` (`undatedIdConfirmed`). The
 * eight digits of a dated id are mark enough.
 */

/** Any `t-YYYYMMDD-…` id: the dated shapes, old and new. */
const DATED_ID_PATTERN = "t-\\d{8}-[a-z0-9]+(?:-[a-z0-9]+)*";
/**
 * `t-`, any words, and a last run of exactly six with a digit among them (the
 * lookahead stays inside the six).
 */
const RANDOM_LAST_ID_PATTERN = "t-(?:[a-z0-9]+-)*(?=[a-z]{0,5}\\d)[a-z0-9]{6}(?![a-z0-9-])";
export const THREAD_ID_PATTERN = `(?:${DATED_ID_PATTERN}|${RANDOM_LAST_ID_PATTERN})`;
export const THREAD_ID_RE = new RegExp(`^${THREAD_ID_PATTERN}$`);
const DATED_ID_RE = new RegExp(`^${DATED_ID_PATTERN}$`);

export function isThreadId(value: string): boolean {
  return THREAD_ID_RE.test(value);
}

/** True for an id with no date in it, which needs its definition to confirm it. */
export function isUndatedThreadId(value: string): boolean {
  return THREAD_ID_RE.test(value) && !DATED_ID_RE.test(value);
}

/**
 * Whether a definition line's link confirms `id` as a comment: always for a
 * dated id; for an undated one, only when the link's file is `<id>.md`.
 */
export function undatedIdConfirmed(id: string, link: string | null | undefined): boolean {
  if (!isUndatedThreadId(id)) return true;
  if (!link) return false;
  let path = link.split("#")[0].split("?")[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    // keep it as written
  }
  return path.slice(path.lastIndexOf("/") + 1) === `${id}.md`;
}

/** How many random characters follow the date in a new id. */
export const RANDOM_ID_CHARS = 6;
const RANDOM_ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** A source of numbers in [0, 1); the platform's crypto by default, fixed in tests. */
export type RandomSource = () => number;

/** Crypto-quality randomness where the platform has it (Obsidian and Node both do). */
export const cryptoRandom: RandomSource = () =>
  typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function"
    ? crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32
    : Math.random();

/** `count` characters from `[a-z0-9]`. */
export function randomIdPart(
  count: number = RANDOM_ID_CHARS,
  random: RandomSource = cryptoRandom,
): string {
  let out = "";
  for (let i = 0; i < count; i++)
    out += RANDOM_ID_ALPHABET[Math.floor(random() * RANDOM_ID_ALPHABET.length) % RANDOM_ID_ALPHABET.length];
  return out;
}

/** Local calendar date as YYYYMMDD. */
export function dateStamp(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

/** Local date and time as `YYYY-MM-DD HH:MM`, the entry-heading form. */
export function formatDateTime(date: Date): string {
  const stamp = dateStamp(date);
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)} ${hh}:${mm}`;
}

/** Six random characters with at least one digit: a drawn letter is swapped for a drawn digit when none came up. */
export function randomIdTail(random: RandomSource = cryptoRandom): string {
  const part = randomIdPart(RANDOM_ID_CHARS, random);
  if (/\d/.test(part)) return part;
  const at = Math.floor(random() * RANDOM_ID_CHARS) % RANDOM_ID_CHARS;
  const digit = String(Math.floor(random() * 10) % 10);
  return part.slice(0, at) + digit + part.slice(at + 1);
}

export const ID_WORDS_MAX = 3;
export const ID_WORDS_MAX_CHARS = 24;

/**
 * Up to three words of a passage for an id: lowercase ASCII letters and
 * digits (accents dropped, other characters taken as spaces), joined by
 * "-", at most 24 characters. Empty when nothing usable remains.
 */
export function idWords(passage: string): string {
  const words = passage
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0)
    .slice(0, ID_WORDS_MAX);
  const out: string[] = [];
  for (const w of words) {
    const next = [...out, w].join("-");
    if (next.length <= ID_WORDS_MAX_CHARS) out.push(w);
    else {
      if (out.length === 0) out.push(w.slice(0, ID_WORDS_MAX_CHARS));
      break;
    }
  }
  return out.join("-");
}

/** What goes into a new id besides the random six (the vault's settings). */
export interface IdOptions {
  date: boolean;
  /** The passage, when words are wanted and there is one; null otherwise. */
  words: string | null;
}

export const DEFAULT_ID_OPTIONS: IdOptions = { date: false, words: null };

/**
 * A fresh id: `t-`, the date when asked, the passage's words when asked, and
 * six random characters. The random part is what keeps two machines from
 * picking the same id, since neither sees the other's files until they sync;
 * it is redrawn on the rare clash with an id in `taken` (the document's
 * references and the thread folder's files).
 */
export function makeThreadId(
  date: Date,
  taken: Iterable<string>,
  random: RandomSource = cryptoRandom,
  options: IdOptions = DEFAULT_ID_OPTIONS,
): string {
  const used = new Set(taken);
  const parts = ["t"];
  if (options.date) parts.push(dateStamp(date));
  const words = options.words === null ? "" : idWords(options.words);
  if (words) parts.push(words);
  const prefix = parts.join("-") + "-";
  for (;;) {
    const candidate = prefix + randomIdTail(random);
    if (!used.has(candidate)) return candidate;
  }
}
