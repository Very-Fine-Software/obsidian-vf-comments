/**
 * The thread file: a note with frontmatter, an H1 quoting the anchor, and one
 * `## author · date` entry per turn. Append-only: the only in-place edit the
 * grammar allows is `state:` in the frontmatter, flipped by the entry that
 * carries `resolved` or `reopened`.
 *
 *   ---
 *   thread: t-20261107-too-formal
 *   doc: design/stories/drafts/newsletter.md
 *   anchor:
 *     exact: "Hilltop Bulletin, with Briefs as Sections"
 *     prefix: "D1 recommends "
 *   opened: 2026-11-07 14:02
 *   by: alice
 *   state: resolved
 *   ---
 *
 *   # "Hilltop Bulletin, with Briefs as Sections"
 *
 *   ## alice · 2026-11-07 14:02
 *   Bulletin feels stiff for a monthly letter.
 *
 *   ## alice · 2026-11-07 15:10 · resolved
 *   Going with Porchlight.
 */

import type { TextQuoteSelector } from "./anchor";
import { drawingName } from "./drawing";
import { type PdfPoint, pdfPointFromFields, pdfPointLines } from "./pdf";

export type ThreadState = "open" | "resolved";
export type EntryVerb = "resolved" | "reopened";

export interface ThreadEntry {
  author: string;
  /** `YYYY-MM-DD HH:MM` */
  date: string;
  verb?: EntryVerb;
  /**
   * True when the heading ends in ` · fyi`: the entry records something and
   * needs nothing from the reader. It matters only on a thread's last entry,
   * and never changes `state:`.
   */
  fyi?: boolean;
  body: string;
  /**
   * When its author last edited it (`YYYY-MM-DD HH:MM`), from the edited mark
   * on the body's last line; absent for an entry never edited.
   */
  edited?: string;
}

/**
 * The mark an edit leaves as the last line of an entry's body: an HTML
 * comment, so Obsidian draws nothing and an older reader or an agent sees one
 * more body line, never a changed heading.
 */
export const EDITED_MARK_PREFIX = "<!-- edited ";
const EDITED_MARK_RE = /^<!-- edited (\d{4}-\d{2}-\d{2} \d{2}:\d{2}) -->$/;

export function editedMark(date: string): string {
  return `${EDITED_MARK_PREFIX}${date} -->`;
}

/** A body without its edited mark, and the mark's date when there was one. */
export function splitEditedMark(body: string): { body: string; edited?: string } {
  const lines = body.replace(/\s+$/, "").split("\n");
  const m = EDITED_MARK_RE.exec(lines[lines.length - 1]?.trim() ?? "");
  if (!m) return { body };
  return { body: lines.slice(0, -1).join("\n").trim(), edited: m[1] };
}

export interface Thread {
  id: string;
  /** Vault-relative path of the document the thread is about. */
  doc: string;
  anchor: TextQuoteSelector;
  /**
   * The document line (1-based) the marker was on when the thread was opened
   * or last moved. A hint only: it goes stale as lines are added above it, and
   * is used when the quote cannot be found, or cannot be told apart from an
   * identical one.
   */
  line?: number;
  /**
   * Where on a PDF the comment was placed (src/core/pdf.ts): a page and
   * fractions of it. Absent for every other thread, and for a comment on a
   * PDF as a whole.
   */
  at?: PdfPoint;
  /** The PDF's fingerprint when the comment was placed, to tell when the file has since been replaced. */
  pdf?: string;
  opened: string;
  by: string;
  state: ThreadState;
  /**
   * Text between the title line and the first entry heading: something a person
   * typed straight into the file outside the entry grammar. Kept and shown as an
   * unattributed note, never rewritten.
   */
  preamble?: string;
  entries: ThreadEntry[];
}

export const ENTRY_SEPARATOR = " · ";
/** How the title line of a thread with no quote starts; the document's name follows. */
export const QUOTELESS_TITLE_PREFIX = "Comment on ";

/**
 * An author name is a handle, optionally followed by provenance for agents:
 * `handle/family/model` (`reviewer-bot/acme/model-x`). People sign with a
 * bare handle. The parts are display hints; the whole string is the name.
 */
export interface AuthorParts {
  handle: string;
  family?: string;
  model?: string;
}

/**
 * Why `name` cannot sign an entry, or null when it can (SPEC grammar, NAME):
 * anything but a line break, and never the separator ` · `, which would make
 * the heading read as other parts.
 */
export function authorNameProblem(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "A name is needed.";
  if (/[\r\n]/.test(trimmed)) return "A name has to fit on one line.";
  if (trimmed.includes(ENTRY_SEPARATOR.trim()))
    return "A name cannot contain a middle dot (·): it separates the parts of a reply's heading.";
  return null;
}

export function parseAuthor(name: string): AuthorParts {
  const [handle, family, ...rest] = name.split("/");
  const out: AuthorParts = { handle: handle || name };
  if (family) out.family = family;
  if (rest.length) out.model = rest.join("/");
  return out;
}

export function formatAuthor(parts: AuthorParts): string {
  return [parts.handle, parts.family, parts.model].filter(Boolean).join("/");
}
/** The word an entry heading ends with when its entry needs nothing from the reader. */
export const FYI_MARK = "fyi";
const ENTRY_HEADING_RE =
  /^## (.+?) · (\d{4}-\d{2}-\d{2} \d{2}:\d{2})(?: · (resolved|reopened))?( · fyi)?\s*$/;
const FRONTMATTER_RE = /^---\n([\s\S]*?)\n---\n?/;

/** True when a line would be read as an entry heading. */
export function isEntryHeading(line: string): boolean {
  return ENTRY_HEADING_RE.test(line);
}

/**
 * The author of an entry heading given as its text without the `## `, as
 * Obsidian's metadata cache lists a file's headings; null when the text is
 * not an entry heading's.
 */
export function entryHeadingAuthor(headingText: string): string | null {
  const m = ENTRY_HEADING_RE.exec(`## ${headingText}`);
  return m ? m[1] : null;
}

/**
 * A body with every line that would be read as an entry heading (a quoted
 * `## alice · 2026-11-07 14:02`, say) written with a backslash before it,
 * so it stays text of the entry it is in. Markdown shows `\##` as the line
 * itself, as text. Escaping an already escaped body changes nothing.
 */
export function escapeEntryHeadings(body: string): string {
  return body
    .split("\n")
    .map((line) => (isEntryHeading(line) ? `\\${line}` : line))
    .join("\n");
}

/**
 * Text with every line ending as `\n`. A thread file saved on Windows, or
 * checked out with git's autocrlf, ends its lines in `\r\n`; the grammar is
 * read and edited on `\n` alone.
 */
export function toLf(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/** Run an edit written for `\n` text, keeping `\r\n` endings when the file has them. */
export function keepLineEndings(
  text: string,
  edit: (lfText: string) => string,
): string {
  if (!text.includes("\r")) return edit(text);
  return edit(toLf(text)).replace(/\n/g, "\r\n");
}

/** A YAML double-quoted scalar; JSON's string form is valid YAML. */
function quote(value: string): string {
  return JSON.stringify(value);
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith('"')) {
    try {
      return String(JSON.parse(trimmed));
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  // A YAML single-quoted scalar, as Obsidian's properties editor writes a
  // value that holds a double quote: '' inside stands for one '.
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'"))
    return trimmed.slice(1, -1).replace(/''/g, "'");
  return trimmed;
}

export function entryHeading(
  entry: Pick<ThreadEntry, "author" | "date" | "verb" | "fyi">,
): string {
  const parts = [entry.author, entry.date];
  if (entry.verb) parts.push(entry.verb);
  // A resolving entry closes the thread: there is nothing left to need, so
  // " · fyi" on one would say nothing and is never written.
  if (entry.fyi && entry.verb !== "resolved") parts.push(FYI_MARK);
  return `## ${parts.join(ENTRY_SEPARATOR)}`;
}

export function serializeEntry(entry: ThreadEntry): string {
  const body = escapeEntryHeadings(entry.body.replace(/\s+$/, ""));
  const mark = entry.edited ? `\n${editedMark(entry.edited)}` : "";
  return `${entryHeading(entry)}\n${body}${mark}\n`;
}

export function serializeFrontmatter(thread: Omit<Thread, "entries">): string {
  const lines = [
    "---",
    `thread: ${thread.id}`,
    `doc: ${quote(thread.doc)}`,
    "anchor:",
    `  exact: ${quote(thread.anchor.exact)}`,
  ];
  if (thread.anchor.prefix)
    lines.push(`  prefix: ${quote(thread.anchor.prefix)}`);
  if (thread.anchor.suffix)
    lines.push(`  suffix: ${quote(thread.anchor.suffix)}`);
  if (thread.line) lines.push(`  line: ${thread.line}`);
  if (thread.at) lines.push(...pdfPointLines(thread.at));
  if (thread.pdf) lines.push(`pdf: ${quote(thread.pdf)}`);
  lines.push(
    `opened: ${thread.opened}`,
    `by: ${quote(thread.by)}`,
    `state: ${thread.state}`,
    "---",
  );
  return lines.join("\n") + "\n";
}

/**
 * The title line: the quote the thread was opened on. A thread that quotes
 * nothing (a comment on a drawing) names its document in plain words instead,
 * so the note has a title a person can read.
 */
export function titleLine(thread: Pick<Thread, "anchor" | "doc">): string {
  if (thread.anchor.exact !== "") return `# ${quote(thread.anchor.exact)}`;
  return `# ${QUOTELESS_TITLE_PREFIX}${drawingName(thread.doc)}`;
}

export function serializeThread(thread: Thread): string {
  const head = serializeFrontmatter(thread) + "\n" + titleLine(thread) + "\n";
  const preamble = thread.preamble ? "\n" + thread.preamble.trim() + "\n" : "";
  const entries = thread.entries.map((e) => "\n" + serializeEntry(e)).join("");
  return head + preamble + entries;
}

/** Parse a thread file. Returns null when the text has no `thread:` frontmatter key. */
export function parseThread(raw: string): Thread | null {
  const text = toLf(raw);
  const fm = FRONTMATTER_RE.exec(text);
  if (!fm) return null;
  const fields = parseFrontmatter(fm[1]);
  if (!fields.thread) return null;
  const anchor: TextQuoteSelector = { exact: fields["anchor.exact"] ?? "" };
  if (fields["anchor.prefix"]) anchor.prefix = fields["anchor.prefix"];
  if (fields["anchor.suffix"]) anchor.suffix = fields["anchor.suffix"];
  const body = parseBody(text.slice(fm[0].length));
  const thread: Thread = {
    id: fields.thread,
    doc: fields.doc ?? "",
    anchor,
    opened: fields.opened ?? "",
    by: fields.by ?? "",
    // The entries decide; `state:` only repeats them (SPEC rule 1), so a
    // writer that appended `· resolved` and left the line alone is still read
    // as resolved, and a line flipped by hand with no entry is not.
    state: derivedState(body.entries),
    entries: body.entries,
  };
  const line = Number.parseInt(fields["anchor.line"] ?? "", 10);
  if (Number.isInteger(line) && line > 0) thread.line = line;
  const at = pdfPointFromFields(fields);
  if (at) thread.at = at;
  if (fields.pdf) thread.pdf = fields.pdf;
  if (body.preamble) thread.preamble = body.preamble;
  return thread;
}

/** Our fixed two-level frontmatter, flattened to `key` / `parent.key`. */
function parseFrontmatter(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  let parent = "";
  for (const raw of block.split("\n")) {
    if (!raw.trim()) continue;
    const indented = /^\s/.test(raw);
    const m = /^\s*([A-Za-z_][\w-]*):\s*(.*)$/.exec(raw);
    if (!m) continue;
    const [, key, value] = m;
    if (!indented) {
      if (value === "") {
        parent = key;
        continue;
      }
      parent = "";
      out[key] = unquote(value);
    } else if (parent) {
      out[`${parent}.${key}`] = unquote(value);
    }
  }
  return out;
}

export interface ParsedBody {
  /** Text before the first entry, excluding the `# ` title line; empty when none. */
  preamble: string;
  entries: ThreadEntry[];
}

/**
 * Split the body (everything after the frontmatter) into the title line, any
 * hand-typed preamble, and the entries. A `## ` line that does not match the
 * entry grammar is ordinary text and stays in whichever part it sits in.
 */
export function parseBody(body: string): ParsedBody {
  const entries: ThreadEntry[] = [];
  const preambleLines: string[] = [];
  let sawTitle = false;
  let current: ThreadEntry | null = null;
  const bodyLines: string[] = [];
  const lines = toLf(body).split("\n");
  const flush = () => {
    if (current) {
      const { body, edited } = splitEditedMark(bodyLines.join("\n").trim());
      current.body = body;
      if (edited) current.edited = edited;
      entries.push(current);
    }
    bodyLines.length = 0;
  };
  for (const line of lines) {
    const m = ENTRY_HEADING_RE.exec(line);
    if (m) {
      flush();
      current = { author: m[1], date: m[2], body: "" };
      if (m[3]) current.verb = m[3] as EntryVerb;
      if (m[4]) current.fyi = true;
    } else if (current) {
      bodyLines.push(line);
    } else if (!sawTitle && line.startsWith("# ")) {
      sawTitle = true;
    } else {
      preambleLines.push(line);
    }
  }
  flush();
  return { preamble: preambleLines.join("\n").trim(), entries };
}

export function parseEntries(body: string): ThreadEntry[] {
  return parseBody(body).entries;
}

/**
 * Append an entry to a thread file's text. Lines already there are never
 * rewritten, except `state:` in the frontmatter, which is set to what the
 * entries now say (SPEC rule 1): flipped by a verb, and put right when an
 * earlier writer left it out of step.
 */
export function appendEntry(text: string, entry: ThreadEntry): string {
  return keepLineEndings(text, (lf) => {
    const out = lf.replace(/\s+$/, "") + "\n\n" + serializeEntry(entry);
    const fm = FRONTMATTER_RE.exec(out);
    if (!fm) return out;
    return setState(out, derivedState(parseBody(out.slice(fm[0].length)).entries));
  });
}

export function setState(text: string, state: ThreadState): string {
  return replaceFrontmatter(text, (fm) =>
    fm.replace(/^state: .*$/m, `state: ${state}`),
  );
}

/**
 * A fork's frontmatter: the copy of a thread file gets its own id. Only the
 * `thread:` line changes; entries and the title line stay byte for byte.
 */
export function setThreadId(text: string, id: string): string {
  return replaceFrontmatter(text, (fm) => fm.replace(/^thread: .*$/m, `thread: ${id}`));
}

/**
 * Metadata repair (SPEC rule 1, amended): `doc:` after the document moved.
 * Entries and the title line are never touched.
 */
export function setDoc(text: string, doc: string): string {
  return replaceFrontmatter(text, (fm) =>
    fm.replace(/^doc: .*$/m, `doc: ${quote(doc)}`),
  );
}

/**
 * Metadata repair (SPEC rule 1, amended): the anchor, after the passage was
 * rewritten or the thread moved to other words. The title line keeps the
 * original quote; the pane shows the current anchor.
 */
export function setAnchor(
  text: string,
  anchor: TextQuoteSelector,
  line?: number,
): string {
  const block = [`anchor:`, `  exact: ${quote(anchor.exact)}`];
  if (anchor.prefix) block.push(`  prefix: ${quote(anchor.prefix)}`);
  if (anchor.suffix) block.push(`  suffix: ${quote(anchor.suffix)}`);
  if (line) block.push(`  line: ${line}`);
  return replaceFrontmatter(text, (fm) => {
    const lines = fm.split("\n");
    const start = lines.findIndex((l) => /^anchor:\s*$/.test(l));
    if (start === -1) return [...lines, ...block].join("\n");
    let end = start + 1;
    while (end < lines.length && /^\s/.test(lines[end])) end++;
    return [...lines.slice(0, start), ...block, ...lines.slice(end)].join("\n");
  });
}

function replaceFrontmatter(
  text: string,
  edit: (frontmatter: string) => string,
): string {
  return keepLineEndings(text, (lf) => {
    const fm = FRONTMATTER_RE.exec(lf);
    if (!fm) return lf;
    return lf.slice(0, 4) + edit(fm[1]) + lf.slice(4 + fm[1].length);
  });
}

/** Whether a thread is resolved: its last entry carrying a verb decides (SPEC rule 1). */
export function derivedState(entries: ThreadEntry[]): ThreadState {
  for (let i = entries.length - 1; i >= 0; i--) {
    const verb = entries[i].verb;
    if (verb === "resolved") return "resolved";
    if (verb === "reopened") return "open";
  }
  return "open";
}
