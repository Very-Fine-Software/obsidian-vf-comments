/**
 * "Move comment files to match the settings", and a document's comment files
 * following it when it is renamed or moved: from the comment files on disk and
 * the documents that link to them, which files go where, which links change,
 * and what is left alone and why. Pure; no Obsidian imports. The plugin reads
 * the vault into these shapes, runs the plan, and writes it.
 *
 * Files are moved one by one, never whole folders: a folder can hold the
 * threads of several documents (the old dot-joined layout, a copied note), and
 * a new folder can sit inside an old one (`vfcomments/notes/` was `notes.md`'s
 * folder and is the parent of `notes/README.md`'s new one).
 */

import {
  COMMENT_ATTACHMENTS_FOLDER,
  type PathSettings,
  basename,
  decodeLinkPath,
  dirname,
  encodeLinkPath,
  joinPath,
  relativePath,
  resolveRelative,
  threadsDirFor,
} from "./paths";

/** One link in a comment file's entries to another file (an embedded image). */
export interface EntryLink {
  /** The destination as written in the entry, before decoding. */
  written: string;
  /**
   * The vault path it resolves to, and how it was written: `relative` to the
   * comment file's folder, `absolute` from the vault root, or by file `name`
   * alone (found by Obsidian wherever it is, so never rewritten).
   */
  target: string;
  form: "relative" | "absolute" | "name";
}

/** A comment file as the planner needs it. */
export interface PlanThread {
  path: string;
  id: string;
  doc: string;
  links: EntryLink[];
}

/** A document's definition lines, as the planner needs them. */
export interface PlanDocument {
  path: string;
  definitions: Array<{ id: string; link: string | null }>;
}

export interface MovePlanInput {
  threads: PlanThread[];
  documents: PlanDocument[];
  /** True when a file or folder is at the path now. */
  exists: (path: string) => boolean;
  settings: PathSettings;
  /** Plan only for these documents (by the `doc:` their threads name); every document when absent. */
  only?: ReadonlySet<string>;
  /**
   * Move a document's comment file only when every comment file beside it is
   * that document's (Repair, after a move made outside Obsidian: a folder the
   * document shares is left where it is).
   */
  ownFoldersOnly?: boolean;
  /**
   * True when a file other than the comment files in \`threads\` links to
   * \`path\` (a note of the vault's own embeds the image). Such an attachment
   * stays where it is, like one several documents' comments use: moving it
   * would break that note's link. Absent: only comment files are counted.
   */
  usedOutsideThreads?: (path: string) => boolean;
}

export interface FileMove {
  from: string;
  to: string;
}

/** A link in a comment file's entries that changes because a file moved. */
export interface EntryLinkRewrite {
  /** The comment file's path after the move. */
  thread: string;
  from: string;
  to: string;
}

export interface DocumentMovePlan {
  doc: string;
  moves: FileMove[];
  entryLinks: EntryLinkRewrite[];
}

export interface SkippedDocument {
  doc: string;
  reason: string;
}

export interface MovePlan {
  documents: DocumentMovePlan[];
  /**
   * Definition links to rewrite, by the document that holds them; one edit
   * each. `thread` is the moved file's path before the move.
   */
  relinks: Map<string, Array<{ id: string; link: string; thread: string }>>;
  skipped: SkippedDocument[];
  /** Attachments that stay where they are: used by threads of more than one document, or by a note that is not a thread. */
  sharedAttachments: string[];
  /** Folders files leave, deepest first: candidates to trash when they end up empty. */
  emptied: string[];
  /** Documents whose comment files are all where the settings put them. */
  inPlace: number;
}

/** "a/b/c" → ["a/b/c", "a/b", "a"]. */
function selfAndAncestors(folder: string): string[] {
  const out: string[] = [];
  for (let f = folder; f !== ""; f = dirname(f)) out.push(f);
  return out;
}

/** True when `path` is inside an `_attachments` folder that sits beside comment files in `threadFolder`. */
function isAttachmentOf(threadFolder: string, path: string): boolean {
  return dirname(path) === joinPath(threadFolder, COMMENT_ATTACHMENTS_FOLDER);
}

export function planCommentMoves(input: MovePlanInput): MovePlan {
  const { threads, settings } = input;
  const byDoc = new Map<string, PlanThread[]>();
  for (const t of threads) {
    if (input.only && !input.only.has(t.doc)) continue;
    const list = byDoc.get(t.doc) ?? [];
    list.push(t);
    byDoc.set(t.doc, list);
  }
  // Who uses each attachment: an image embedded by threads of two documents
  // cannot follow both, so it stays and the links to it are rewritten.
  const attachmentUsers = new Map<string, Set<string>>();
  for (const t of threads)
    for (const l of t.links)
      if (isAttachmentOf(dirname(t.path), l.target)) {
        const users = attachmentUsers.get(l.target) ?? new Set<string>();
        users.add(t.doc);
        attachmentUsers.set(l.target, users);
      }
  const folderDocs = new Map<string, Set<string>>();
  for (const t of threads) {
    const docs = folderDocs.get(dirname(t.path)) ?? new Set<string>();
    docs.add(t.doc);
    folderDocs.set(dirname(t.path), docs);
  }
  const docExists = (p: string) => input.exists(p);
  // A commented document is never moved as an attachment, even when it sits
  // in an _attachments folder and a comment embeds it: a PDF is commented on
  // in place, and moving it is not this plan's to do.
  const commented = new Set(threads.map((t) => t.doc));

  const plan: MovePlan = {
    documents: [],
    relinks: new Map(),
    skipped: [],
    sharedAttachments: [],
    emptied: [],
    inPlace: 0,
  };
  const claimed = new Map<string, string>();
  const shared = new Set<string>();
  const emptied = new Set<string>();
  const docs = [...byDoc.keys()].sort();
  const pending: Array<{ doc: string; plan: DocumentMovePlan; targets: string[] }> = [];

  for (const doc of docs) {
    const own = byDoc.get(doc) ?? [];
    if (!docExists(doc)) {
      plan.skipped.push({
        doc,
        reason: `its comment files name ${doc}, which does not exist (open the document where it is now and use Repair comment links)`,
      });
      continue;
    }
    const target = threadsDirFor(doc, settings);
    const moving = own.filter((t) => {
      if (dirname(t.path) === target) return false;
      if (!input.ownFoldersOnly) return true;
      const docsHere = folderDocs.get(dirname(t.path));
      return docsHere !== undefined && docsHere.size === 1;
    });
    if (moving.length === 0) {
      plan.inPlace++;
      continue;
    }
    const newPath = new Map<string, string>();
    for (const t of moving) newPath.set(t.path, joinPath(target, basename(t.path)));
    for (const t of moving)
      for (const l of t.links) {
        if (!isAttachmentOf(dirname(t.path), l.target) || newPath.has(l.target)) continue;
        if (commented.has(l.target)) {
          shared.add(l.target);
          continue;
        }
        const users = attachmentUsers.get(l.target);
        if ((users && users.size > 1) || input.usedOutsideThreads?.(l.target)) {
          shared.add(l.target);
          continue;
        }
        newPath.set(l.target, joinPath(target, COMMENT_ATTACHMENTS_FOLDER, basename(l.target)));
      }
    const moves: FileMove[] = [...newPath.entries()].map(([from, to]) => ({ from, to }));
    const conflict = moves.find(
      (m) => m.from !== m.to && (input.exists(m.to) || claimed.has(m.to) || moves.filter((o) => o.to === m.to).length > 1),
    );
    if (conflict) {
      plan.skipped.push({
        doc,
        reason: `${conflict.to} already exists, so ${conflict.from} was not moved there`,
      });
      continue;
    }
    for (const m of moves) claimed.set(m.to, doc);

    // Links in entries: one written relative to the comment file, or from the
    // vault root, is rewritten when it would no longer reach its file.
    const entryLinks: EntryLinkRewrite[] = [];
    for (const t of moving) {
      const threadTo = newPath.get(t.path) as string;
      for (const l of t.links) {
        if (l.form === "name") continue;
        const targetTo = newPath.get(l.target) ?? l.target;
        const next = l.form === "relative" ? relativePath(threadTo, targetTo) : targetTo;
        const now = l.form === "relative" ? resolveRelative(threadTo, decodeLinkPath(l.written)) : decodeLinkPath(l.written);
        if (now === targetTo) continue;
        entryLinks.push({ thread: threadTo, from: l.written, to: encodeLinkPath(next) });
      }
    }
    for (const m of moves) for (const f of selfAndAncestors(dirname(m.from))) emptied.add(f);
    pending.push({ doc, plan: { doc, moves, entryLinks }, targets: moves.map((m) => m.to) });
  }

  // Definition links: every document whose definition reaches a moved thread
  // file (a copy that links to the original's threads, too), and the owner's
  // definition for each of its moved threads, however it was written.
  const moved = new Map<string, { to: string; doc: string; id: string }>();
  for (const p of pending)
    for (const m of p.plan.moves) {
      const t = threads.find((x) => x.path === m.from);
      if (t) moved.set(m.from, { to: m.to, doc: t.doc, id: t.id });
    }
  const movedByDocId = new Map<string, string>();
  for (const [from, v] of moved) movedByDocId.set(`${v.doc}\u0000${v.id}`, from);
  for (const d of input.documents)
    for (const def of d.definitions) {
      let from: string | undefined;
      if (def.link !== null) {
        const at = resolveRelative(d.path, decodeLinkPath(def.link));
        if (moved.get(at)?.id === def.id) from = at;
      }
      from ??= movedByDocId.get(`${d.path}\u0000${def.id}`);
      if (from === undefined) continue;
      const to = (moved.get(from) as { to: string }).to;
      const link = encodeLinkPath(relativePath(d.path, to));
      if (def.link !== null && decodeLinkPath(def.link) === decodeLinkPath(link)) continue;
      const list = plan.relinks.get(d.path) ?? [];
      if (!list.some((r) => r.id === def.id)) list.push({ id: def.id, link, thread: from });
      plan.relinks.set(d.path, list);
    }

  plan.documents = pending.map((p) => p.plan);
  plan.sharedAttachments = [...shared].sort();
  plan.emptied = [...emptied].sort((a, b) => b.split("/").length - a.split("/").length || a.localeCompare(b));
  return plan;
}

/**
 * The destinations of the embeds and links in a comment file's text (`![[x]]`,
 * `[[x|y]]`, `![alt](x)`, `[t](x)`), each with where it is, so one can be
 * rewritten without touching anything else in the entry. External URLs and
 * `#` links are left out.
 */
export function findEntryLinks(text: string): Array<{ from: number; to: number; written: string; wiki: boolean }> {
  const out: Array<{ from: number; to: number; written: string; wiki: boolean }> = [];
  // Only the entries: the title line quotes the document, links and all.
  const firstEntry = text.search(/^## /m);
  if (firstEntry === -1) return out;
  const wiki = /!?\[\[([^\]|#^\n]+)([#^|][^\]\n]*)?\]\]/g;
  for (let m = wiki.exec(text); m; m = wiki.exec(text)) {
    const from = m.index + m[0].indexOf("[[") + 2;
    if (m.index < firstEntry) continue;
    out.push({ from, to: from + m[1].length, written: m[1], wiki: true });
  }
  const md = /!?\[[^\]\n]*\]\((<[^>\n]+>|[^)\s]+)(\s+"[^"\n]*")?\)/g;
  for (let m = md.exec(text); m; m = md.exec(text)) {
    let dest = m[1];
    let from = m.index + m[0].indexOf("](") + 2;
    if (dest.startsWith("<")) {
      dest = dest.slice(1, -1);
      from += 1;
    }
    if (m.index < firstEntry || /^[a-z][a-z0-9+.-]*:/i.test(dest) || dest.startsWith("#")) continue;
    out.push({ from, to: from + dest.length, written: dest, wiki: false });
  }
  return out.sort((a, b) => a.from - b.from);
}

/** `text` with each written link destination in `rewrites` replaced (by exact match of what is written). */
export function rewriteEntryLinks(text: string, rewrites: Array<{ from: string; to: string }>): string {
  if (rewrites.length === 0) return text;
  const map = new Map(rewrites.map((r) => [r.from, r.to]));
  let out = "";
  let at = 0;
  for (const l of findEntryLinks(text)) {
    const to = map.get(l.written);
    if (to === undefined) continue;
    out += text.slice(at, l.from) + (l.wiki ? decodeLinkPath(to) : to);
    at = l.to;
  }
  return out + text.slice(at);
}

/**
 * How an entry link resolves: a wikilink with no folder in it is found by
 * `name` wherever the file is; otherwise `relative` when the written path,
 * read from the comment file's folder, is an existing file, else `absolute`
 * when it is one as a vault path. Null when it leads to nothing known.
 */
export function classifyEntryLink(
  threadPath: string,
  written: string,
  wiki: boolean,
  exists: (path: string) => boolean,
  byName: (name: string) => string | null,
): EntryLink | null {
  const decoded = decodeLinkPath(written);
  if (wiki && !decoded.includes("/")) {
    const found = byName(decoded);
    return found ? { written, target: found, form: "name" } : null;
  }
  const rel = resolveRelative(threadPath, decoded);
  if (decoded.includes("/") || decoded.startsWith(".")) {
    if (exists(rel)) return { written, target: rel, form: "relative" };
    if (exists(decoded)) return { written, target: decoded, form: "absolute" };
    return null;
  }
  if (exists(rel)) return { written, target: rel, form: "relative" };
  const found = byName(decoded);
  return found ? { written, target: found, form: "name" } : null;
}

/** "1 file", "3 files". */
function countOf(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** The lines of the confirmation before a vault-wide move. */
export function moveConfirmBody(plan: MovePlan, settings: PathSettings): string[] {
  const files = plan.documents.reduce((n, d) => n + d.moves.length, 0);
  const docs = plan.documents.length;
  const example = plan.documents[0];
  const lines = [
    `${countOf(files, "comment file", "comment files")} of ${countOf(docs, "document", "documents")} move to where the settings put them: a folder for each document under its comments folder, named after the document's path.`,
  ];
  if (example)
    lines.push(`For example, ${example.doc}'s comment files go to ${threadsDirFor(example.doc, settings)}/.`);
  const relinked = plan.relinks.size;
  if (relinked > 0)
    lines.push(
      `The comment links in ${countOf(relinked, "document", "documents")} are updated to match, one edit per document (one undo in an open document puts it back).`,
    );
  lines.push("No file is overwritten, and comment folders left empty go to the trash. Nothing in a comment is lost.");
  if (plan.inPlace > 0)
    lines.push(`${countOf(plan.inPlace, "document's comment files are", "documents' comment files are")} already in place.`);
  if (plan.skipped.length > 0)
    lines.push(
      `${countOf(plan.skipped.length, "document is", "documents are")} left alone: ${plan.skipped.map((s) => `${s.doc} (${s.reason})`).join("; ")}.`,
    );
  return lines;
}

/**
 * True when a folder a move emptied may go to the trash: it is the comments
 * folder (`threadsFolder`, matched by its last name) or inside one. A folder
 * of the vault's own, outside any comments folder, never goes, even emptied.
 */
export function mayTrashEmptiedFolder(folder: string, threadsFolder: string): boolean {
  const name = basename(threadsFolder.replace(/\/+$/, ""));
  return name !== "" && folder.split("/").includes(name);
}

/**
 * True when a folder's listing on disk (the vault adapter's \`list\`, which
 * sees dot-files such as \`.git/\` and \`.env\`) holds nothing at all. Obsidian's
 * own index leaves dot-files out, so a folder it calls empty may not be;
 * only this listing decides that a folder may go to the trash. Null (the
 * listing failed) is never empty.
 */
export function isEmptyOnDisk(listed: { files: readonly string[]; folders: readonly string[] } | null): boolean {
  return listed !== null && listed.files.length === 0 && listed.folders.length === 0;
}
