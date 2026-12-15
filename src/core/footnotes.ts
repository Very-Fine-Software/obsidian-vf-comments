/**
 * The document side of a thread: a marker where the comment attaches and one
 * definition line at the end of the document linking to the thread file.
 * Nothing here is new syntax to a Markdown parser. Two forms are read, and
 * either can be written (the "Marker form" setting):
 *
 * - a footnote: `[^t-…]` in the text, `[^t-…]: [thread: "…"](link)` at the end;
 * - a reference link (trial, 2026-11-24): `[◊][t-…]` in the text, any short
 *   link text, and `[t-…]: link "thread: …"` at the end. Plain CommonMark, so
 *   every renderer shows the link text as a link to the thread file.
 *
 * A thread is identified by its id in the label, never by the link text. A
 * short id (`t-tr3x9k`) counts only when its definition line links to
 * `<id>.md` (src/core/ids.ts), so a footnote of the same shape that someone
 * wrote themselves is left alone; its marker counts only when such a
 * definition is in the document.
 */

import { codeRanges, fencedCodeRanges, inCode } from "./code-spans";
import { isUndatedThreadId, undatedIdConfirmed, THREAD_ID_PATTERN } from "./ids";

export type MarkerForm = "footnote" | "reference-link";

/** How new markers and definition lines are written. */
export interface MarkerStyle {
  form: MarkerForm;
  /** The link text of a reference-link marker; unused for footnotes. */
  character: string;
}

export const DEFAULT_MARKER_CHARACTER = "◊";
export const FOOTNOTE_STYLE: MarkerStyle = {
  form: "footnote",
  character: DEFAULT_MARKER_CHARACTER,
};

/** Longest link text read as a reference-link marker. */
export const MARKER_TEXT_MAX_CHARS = 8;

/**
 * A usable reference-link character: short, on one line, and nothing Markdown
 * reads as syntax inside link text (brackets, emphasis, code, escapes).
 */
export function isUsableMarkerCharacter(text: string): boolean {
  return (
    text.length > 0 &&
    [...text].length <= MARKER_TEXT_MAX_CHARS &&
    !/[[\]\n\\^*_`<>!]/.test(text) &&
    text.trim() === text
  );
}

export interface ReferenceHit {
  id: string;
  from: number;
  to: number;
  form: MarkerForm;
  /** A reference link's link text (`◊`); null for a footnote. */
  text: string | null;
}

export interface DefinitionHit {
  id: string;
  /** Start of the line. */
  from: number;
  /** End of the line, before its newline. */
  to: number;
  label: string | null;
  /** The link destination as written (may be percent-encoded), without `<…>`. */
  link: string | null;
  form: MarkerForm;
}

/** Link text of a reference-link marker: not starting with `^`, no brackets or newline. */
const MARKER_TEXT_SOURCE = `[^\\[\\]\\n\\\\^][^\\[\\]\\n\\\\]{0,${MARKER_TEXT_MAX_CHARS - 1}}`;
/** `[^id]` or `[text][id]`; the id is group 1 either way. */
const REFERENCE_SOURCE = `\\[(?:\\^|${MARKER_TEXT_SOURCE}\\]\\[)(${THREAD_ID_PATTERN})\\]`;
/** `[^id]: …` (footnote) or `[id]: …` (reference link); id group 1, rest group 2. */
const DEFINITION_SOURCE = `^\\[\\^?(${THREAD_ID_PATTERN})\\]:[ \\t]*(.*)$`;
const DEFINITION_LINK_RE = /^\[(.*)\]\(([^)\s]+)\)\s*$/;
/** A reference definition's destination and optional title (CommonMark, one line). */
const REFLINK_DEFINITION_RE =
  /^(?:<([^<>\n]*)>|([^\s<][^\s]*))(?:[ \t]+("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^()\\]|\\.)*\)))?[ \t]*$/;

export const LABEL_MAX_CHARS = 48;
export const LABEL_PREFIX = "thread: ";

export function referenceRegExp(): RegExp {
  return new RegExp(REFERENCE_SOURCE, "g");
}

export function definitionRegExp(): RegExp {
  return new RegExp(DEFINITION_SOURCE, "gm");
}

export function makeReference(id: string, style: MarkerStyle = FOOTNOTE_STYLE): string {
  return style.form === "reference-link" ? `[${style.character}][${id}]` : `[^${id}]`;
}

/** The form a definition line is written in, from its text. */
export function formOfLine(line: string): MarkerForm {
  return line.startsWith("[^") ? "footnote" : "reference-link";
}

/** Backslash escapes in a link title or label, removed. */
function unescape(text: string): string {
  return text.replace(/\\(.)/g, "$1");
}

/**
 * A `[^id]` at the start of a line and followed by `:` is a definition, not a
 * reference. Mid-line, a colon after the marker is ordinary punctuation
 * ("three tiers[^t-…]: Free, Team and Enterprise").
 */
export function startsDefinition(
  doc: string,
  from: number,
  to: number,
): boolean {
  const lineStart = from === 0 || doc[from - 1] === "\n";
  return lineStart && doc[to] === ":";
}

/**
 * Thread markers in the document, outside code: a `[^t-…]` in a fenced code
 * block or an inline code span is example text, not a thread.
 */
export function findReferences(doc: string): ReferenceHit[] {
  const out: ReferenceHit[] = [];
  let confirmedUndated: Set<string> | null = null;
  const code = codeRanges(doc);
  const re = referenceRegExp();
  for (let m = re.exec(doc); m; m = re.exec(doc)) {
    const from = m.index;
    const to = from + m[0].length;
    if (startsDefinition(doc, from, to)) continue;
    if (inCode(code, from)) continue;
    if (isUndatedThreadId(m[1])) {
      confirmedUndated ??= new Set(findDefinitions(doc).map((d) => d.id));
      if (!confirmedUndated.has(m[1])) continue;
    }
    const footnote = m[0][1] === "^";
    out.push({
      id: m[1],
      from,
      to,
      form: footnote ? "footnote" : "reference-link",
      text: footnote ? null : m[0].slice(1, m[0].indexOf("][")),
    });
  }
  return out;
}

/** Thread definition lines, outside code (see `findReferences`). */
export function findDefinitions(doc: string): DefinitionHit[] {
  const out: DefinitionHit[] = [];
  const code = codeRanges(doc);
  const re = definitionRegExp();
  for (let m = re.exec(doc); m; m = re.exec(doc)) {
    if (inCode(code, m.index)) continue;
    const rest = m[2];
    const from = m.index;
    const to = m.index + m[0].length;
    if (m[0][1] === "^") {
      const link = DEFINITION_LINK_RE.exec(rest);
      if (!undatedIdConfirmed(m[1], link?.[2])) continue;
      out.push({
        id: m[1],
        from,
        to,
        label: link ? link[1] : rest.trim() || null,
        link: link ? link[2] : null,
        form: "footnote",
      });
      continue;
    }
    const ref = REFLINK_DEFINITION_RE.exec(rest);
    if (!undatedIdConfirmed(m[1], ref ? (ref[1] ?? ref[2]) : null)) continue;
    out.push({
      id: m[1],
      from,
      to,
      label: ref?.[3] ? unescape(ref[3].slice(1, -1)) : ref ? null : rest.trim() || null,
      link: ref ? (ref[1] ?? ref[2]) : null,
      form: "reference-link",
    });
  }
  return out;
}

/** Ids referenced or defined anywhere in the document. */
export function threadIdsIn(doc: string): Set<string> {
  const ids = new Set<string>();
  for (const r of findReferences(doc)) ids.add(r.id);
  for (const d of findDefinitions(doc)) ids.add(d.id);
  return ids;
}

/** The anchor as a definition line quotes it: one line, shortened. */
export function shortQuote(anchorExact: string): string {
  const flat = anchorExact.replace(/\s+/g, " ").trim();
  return flat.length > LABEL_MAX_CHARS
    ? flat.slice(0, LABEL_MAX_CHARS - 1).trimEnd() + "…"
    : flat;
}

/**
 * The definition line, in `style`'s form; the label is the anchor, shortened.
 *
 * - footnote: `[^id]: [thread: "quote"](link)`
 * - reference link: `[id]: link "thread: quote"`, the link in `<…>` when it
 *   holds a space, the title's `"` and `\` escaped.
 */
export function makeDefinition(
  id: string,
  anchorExact: string,
  link: string,
  style: MarkerStyle = FOOTNOTE_STYLE,
): string {
  return definitionLine(id, shortQuote(anchorExact), link, style.form);
}

function definitionLine(id: string, quote: string, link: string, form: MarkerForm): string {
  if (form === "reference-link") {
    const dest = /[\s<>]/.test(link) ? `<${link}>` : link;
    return `[${id}]: ${dest} ${linkTitle(`${LABEL_PREFIX}${quote}`)}`;
  }
  const label = `${LABEL_PREFIX}"${quote.replace(/[[\]]/g, (c) => `\\${c}`)}"`;
  return `[^${id}]: [${label}](${link})`;
}

/**
 * A link title quoted so it needs no escaped quote: `"…"`, else `'…'` when the
 * text holds `"`, else `(…)`; only when it holds all three are its `"`
 * escaped. Prettier (remark) misreads `\"` inside a title and folds the next
 * line into it, so the escape is the last resort. Backslashes are escaped,
 * which Prettier and GitHub both keep.
 */
function linkTitle(text: string): string {
  const t = text.replace(/\\/g, "\\\\");
  if (!t.includes('"')) return `"${t}"`;
  if (!t.includes("'")) return `'${t}'`;
  if (!/[()]/.test(t)) return `(${t})`;
  return `"${t.replace(/"/g, '\\"')}"`;
}

/** The quote a definition line carries (`thread: "x"` or `thread: x`), unescaped. */
export function quoteOf(def: DefinitionHit): string {
  let label = def.label ?? "";
  if (label.startsWith(LABEL_PREFIX)) label = label.slice(LABEL_PREFIX.length);
  if (def.form === "footnote") {
    if (label.startsWith('"') && label.endsWith('"') && label.length >= 2)
      label = label.slice(1, -1);
    label = unescape(label);
  }
  return label;
}

export interface Insertion {
  offset: number;
  text: string;
}

/**
 * Where to put the reference for a selection ending at `to`: after the selected
 * words, before any trailing whitespace, so the marker hugs the passage and the
 * passage itself is never touched. A selection that ends inside an inline code
 * span gets its marker after the span's closing backtick: inside it the marker
 * would be code text, not a marker (2026-12-13, a `name` in a table cell).
 */
export function referenceInsertion(
  doc: string,
  to: number,
  id: string,
  style: MarkerStyle = FOOTNOTE_STYLE,
): Insertion {
  let offset = to;
  while (offset > 0 && /\s/.test(doc[offset - 1])) offset--;
  const fenced = fencedCodeRanges(doc);
  for (const r of codeRanges(doc))
    if (offset > r.from && offset < r.to && !fenced.some((f) => f.from === r.from))
      offset = r.to;
  return { offset, text: makeReference(id, style) };
}

/**
 * Where to put a new definition: directly after the last existing thread
 * definition, or at the end of the document separated by a blank line.
 */
export function definitionInsertion(
  doc: string,
  definition: string,
): Insertion {
  const existing = findDefinitions(doc);
  if (existing.length > 0) {
    const last = existing[existing.length - 1];
    return { offset: last.to, text: "\n" + definition };
  }
  const trimmedEnd = doc.replace(/\s+$/, "").length;
  const tail = doc.slice(trimmedEnd);
  const text =
    (trimmedEnd === 0 ? "" : "\n\n") +
    definition +
    (tail.includes("\n") ? "" : "\n");
  return { offset: trimmedEnd, text };
}

/**
 * Both insertions a new comment makes, as offsets in the same, unchanged
 * `doc`, reference first. Applied together they are one edit, so one undo takes
 * the marker and its definition out together; applied as two edits, an undo
 * removed only the definition and the comment vanished from the pane while its
 * marker stayed in the text.
 */
export function threadInsertions(
  doc: string,
  to: number,
  id: string,
  definition: string,
  style: MarkerStyle = FOOTNOTE_STYLE,
): [Insertion, Insertion] {
  return [
    referenceInsertion(doc, to, id, { ...style, form: formOfLine(definition) }),
    definitionInsertion(doc, definition),
  ];
}

/** `doc` with both of `threadInsertions`' changes applied. */
export function applyThreadInsertions(
  doc: string,
  [ref, def]: [Insertion, Insertion],
): string {
  // The definition goes at or after the reference in every document that has
  // its definitions at the end; apply the later offset first so the earlier
  // one stays valid. At equal offsets the reference comes first in the result.
  if (def.offset >= ref.offset)
    return applyInsertion(applyInsertion(doc, def), ref);
  return applyInsertion(applyInsertion(doc, ref), def);
}

/**
 * Ids of thread references that have no definition line, in document order,
 * each once. The pane lists comments from the definitions, so these are
 * comments the pane would otherwise not show at all.
 */
export function referencesWithoutDefinition(doc: string): string[] {
  const defined = new Set(findDefinitions(doc).map((d) => d.id));
  const out: string[] = [];
  for (const ref of findReferences(doc))
    if (!defined.has(ref.id) && !out.includes(ref.id)) out.push(ref.id);
  return out;
}

/**
 * Ids of thread definitions that no marker in the text points at, in document
 * order. The comment still lists (the pane reads definitions), but it is
 * attached to nothing: its marker was deleted, or never stayed in the text.
 */
export function definitionsWithoutReference(doc: string): string[] {
  const referenced = new Set(findReferences(doc).map((r) => r.id));
  const out: string[] = [];
  for (const def of findDefinitions(doc))
    if (!referenced.has(def.id) && !out.includes(def.id)) out.push(def.id);
  return out;
}

/** Replace `doc[from, to)` with `text`; an insertion when `from === to`. */
export interface Edit {
  from: number;
  to: number;
  text: string;
}

/**
 * Edits against one unchanged document, ascending, with any that touch or
 * overlap folded into one (their texts in the order given). What is left can be
 * applied in any order of offsets, all at once or one by one from the end, with
 * the same result.
 */
export function mergeEdits(edits: Edit[]): Edit[] {
  const sorted = edits
    .map((edit, index) => ({ edit, index }))
    .sort((x, y) => x.edit.from - y.edit.from || x.index - y.index)
    .map((x) => x.edit);
  const out: Edit[] = [];
  for (const edit of sorted) {
    const last = out[out.length - 1];
    if (last && edit.from <= last.to) {
      last.to = Math.max(last.to, edit.to);
      last.text += edit.text;
    } else {
      out.push({ ...edit });
    }
  }
  return out;
}

export function applyEdits(doc: string, edits: Edit[]): string {
  let out = doc;
  for (const edit of mergeEdits(edits).reverse())
    out = out.slice(0, edit.from) + edit.text + out.slice(edit.to);
  return out;
}

/**
 * The edits that attach thread `id` after the passage ending at `to`: every
 * marker the thread already has elsewhere goes, one goes in after the passage,
 * and `definition` (when given, and the document has no definition line for
 * the id) is added. All against the same unchanged `doc`, so they can be one
 * editor change and one undo. `cursor` is the offset just after the marker once
 * the edits are applied.
 */
export function reattachEdits(
  doc: string,
  to: number,
  id: string,
  definition: string | null,
  style: MarkerStyle = FOOTNOTE_STYLE,
): { edits: Edit[]; cursor: number } {
  const own = findReferences(doc).filter((r) => r.id === id);
  // The marker matches the thread's definition line when it has one, so the
  // pair stays one form; else the form of the line being added.
  const existing = findDefinitions(doc).find((d) => d.id === id);
  const form = existing?.form ?? (definition !== null ? formOfLine(definition) : style.form);
  const kept = own.find((r) => r.form === form && r.text !== null)?.text;
  let { offset, text } = referenceInsertion(doc, to, id, {
    form,
    character: kept ?? style.character,
  });
  // A selection that ends inside or against one of the thread's own markers
  // (the passage it already hangs on) lands in front of it, so the marker's
  // removal and its replacement fold into one edit.
  for (const ref of own)
    if (offset > ref.from && offset <= ref.to) offset = ref.from;
  const edits: Edit[] = own.map((r) => ({ from: r.from, to: r.to, text: "" }));
  edits.push({ from: offset, to: offset, text });
  if (definition !== null && !findDefinitions(doc).some((d) => d.id === id)) {
    const def = definitionInsertion(doc, definition);
    edits.push({ from: def.offset, to: def.offset, text: def.text });
  }
  const removedBefore = own
    .filter((r) => r.to <= offset)
    .reduce((sum, r) => sum + (r.to - r.from), 0);
  return { edits, cursor: offset - removedBefore + text.length };
}

/**
 * The edits that take thread `id` out of the document: every marker it has and
 * its definition line, whichever of the two are there. All against the same
 * unchanged `doc`, so they can be one editor change and one undo. A definition
 * line goes with the newline before it; when it was the last thread definition
 * the blank line that set the definitions apart goes too, so a document that
 * gains a comment and loses it again is the document it was.
 */
export function removalEdits(doc: string, id: string): Edit[] {
  return removalEditsForThreads(doc, new Set([id]));
}

/**
 * The edits that take every thread in `ids` out of the document at once, as
 * `removalEdits` does for one: all against the same unchanged `doc`, so the
 * whole removal is one editor change and one undo. The blank line before the
 * definitions goes only when no other thread's definition stays.
 */
export function removalEditsForThreads(doc: string, ids: ReadonlySet<string>): Edit[] {
  const edits: Edit[] = findReferences(doc)
    .filter((r) => ids.has(r.id))
    .map((r) => ({ from: r.from, to: r.to, text: "" }));
  const definitions = findDefinitions(doc);
  const othersRemain = definitions.some((d) => !ids.has(d.id));
  // Where the run of removed lines at the very top of the document ends: a
  // definition there goes with the newline after it, not the one before.
  let topEnd = 0;
  for (const def of [...definitions].sort((a, b) => a.from - b.from)) {
    if (!ids.has(def.id)) continue;
    if (def.from === topEnd) {
      const to = doc[def.to] === "\n" ? def.to + 1 : def.to;
      edits.push({ from: def.from, to, text: "" });
      topEnd = to;
      continue;
    }
    let from = def.from - 1;
    if (!othersRemain && doc[from - 1] === "\n") from--;
    edits.push({ from, to: def.to, text: "" });
  }
  return edits;
}

/**
 * The edits that hand a document's marks for thread `oldId` to `newId`: every
 * marker renamed, and each definition line replaced by `definition` (the new
 * thread's line). Used by "Fork to this note" on a duplicated document; all
 * against the same unchanged `doc`, so they are one editor change.
 */
export function forkEdits(
  doc: string,
  oldId: string,
  newId: string,
  definition: string,
): Edit[] {
  // Each marker keeps its own form and link text; the definition line keeps
  // the form it had, with the new thread's link.
  const fresh = findDefinitions(definition)[0];
  const edits: Edit[] = findReferences(doc)
    .filter((r) => r.id === oldId)
    .map((r) => ({
      from: r.from,
      to: r.to,
      text: makeReference(newId, { form: r.form, character: r.text ?? DEFAULT_MARKER_CHARACTER }),
    }));
  for (const def of findDefinitions(doc))
    if (def.id === oldId)
      edits.push({
        from: def.from,
        to: def.to,
        text:
          fresh && fresh.link !== null && def.form !== fresh.form
            ? definitionLine(newId, quoteOf(fresh), fresh.link, def.form)
            : definition,
      });
  return edits;
}

export function applyInsertion(doc: string, ins: Insertion): string {
  return doc.slice(0, ins.offset) + ins.text + doc.slice(ins.offset);
}

/** True when `offset` sits on an ATX heading line (`# …`), where a marker is forbidden. */
export function isInHeading(doc: string, offset: number): boolean {
  const lineStart = doc.lastIndexOf("\n", offset - 1) + 1;
  return /^#{1,6}[ \t]/.test(doc.slice(lineStart, lineStart + 8));
}

export interface StrippedDoc {
  /** The document with every thread reference removed. */
  text: string;
  /** Map an offset in the original document to the stripped text. */
  toStripped(offset: number): number;
  /**
   * Map an offset in the stripped text back to the original document. At a
   * marker's position the answer is two-valued: the start of an anchor wants
   * the offset after the marker (`"start"`), the end of an anchor wants the
   * offset before it (`"end"`), so a highlight never swallows the marker.
   */
  toOriginal(offset: number, side?: "start" | "end"): number;
}

/**
 * Anchors are computed and re-found on text without the markers themselves, so
 * a marker inserted after a passage never changes that passage's context. The
 * definition lines go too: their labels quote the anchors, so a passage deleted
 * from the body would otherwise still be "found" in its own footnote.
 */
export function stripMarkers(doc: string): StrippedDoc {
  const cuts = [
    ...findReferences(doc).map((r) => ({ from: r.from, to: r.to })),
    ...findDefinitions(doc).map((d) => ({
      from: d.from,
      // Take the line's newline with it, so the stripped text has no blank line.
      to: doc[d.to] === "\n" ? d.to + 1 : d.to,
    })),
  ].sort((x, y) => x.from - y.from);
  if (cuts.length === 0) {
    return { text: doc, toStripped: (o) => o, toOriginal: (o) => o };
  }
  let text = "";
  let last = 0;
  // removed[i] = { origStart, length, strippedPos }
  const removed: Array<{
    origStart: number;
    length: number;
    strippedPos: number;
  }> = [];
  for (const r of cuts) {
    text += doc.slice(last, r.from);
    removed.push({
      origStart: r.from,
      length: r.to - r.from,
      strippedPos: text.length,
    });
    last = r.to;
  }
  text += doc.slice(last);
  return {
    text,
    toStripped(offset: number): number {
      let shift = 0;
      for (const r of removed) {
        if (offset >= r.origStart + r.length) shift += r.length;
        else if (offset > r.origStart) return r.strippedPos;
        else break;
      }
      return offset - shift;
    },
    toOriginal(offset: number, side: "start" | "end" = "start"): number {
      let shift = 0;
      for (const r of removed) {
        const passes =
          side === "start" ? offset >= r.strippedPos : offset > r.strippedPos;
        if (passes) shift += r.length;
        else break;
      }
      return offset + shift;
    },
  };
}

/**
 * The edits that point every definition line of thread `id` at `link`,
 * keeping its label. Used by Repair when the link no longer leads to the
 * thread file from where the document now is.
 */
export function relinkEdits(doc: string, id: string, link: string): Edit[] {
  const edits: Edit[] = [];
  for (const def of findDefinitions(doc)) {
    if (def.id !== id || def.link === null || def.link === link) continue;
    edits.push({
      from: def.from,
      to: def.to,
      text:
        def.form === "footnote"
          ? `[^${id}]: [${def.label ?? ""}](${link})`
          : definitionLine(id, quoteOf(def), link, "reference-link"),
    });
  }
  return edits;
}

/**
 * The edits that rewrite every thread marker and definition line in `doc` to
 * `style`'s form, keeping each thread's id, link and quote. Lines already in
 * that form are left alone (a reference link keeps its own link text). One
 * document at a time, all against the same unchanged `doc`: one undo.
 */
export function convertEdits(doc: string, style: MarkerStyle): Edit[] {
  const edits: Edit[] = [];
  for (const ref of findReferences(doc))
    if (ref.form !== style.form)
      edits.push({ from: ref.from, to: ref.to, text: makeReference(ref.id, style) });
  for (const def of findDefinitions(doc)) {
    if (def.form === style.form || def.link === null) continue;
    edits.push({
      from: def.from,
      to: def.to,
      text: definitionLine(def.id, quoteOf(def), def.link, style.form),
    });
  }
  return edits;
}
