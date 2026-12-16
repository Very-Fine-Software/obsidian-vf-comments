/**
 * Where a comment file lives and how the document links to it. All paths are
 * POSIX-style vault-relative strings (Obsidian's own form); nothing here touches
 * the filesystem.
 *
 * Threads for `DOC.md` go in `<home>/<threadsFolder>/<DOC's path from home>/`,
 * where `<home>` is chosen by `threadsHome`: the vault root (the default since
 * settings version 8, so a vault grows one comments folder, as Obsidian's
 * "attachments in one folder" does), the document's own folder, or the
 * nearest ancestor folder named `rootFolder` (with `design`,
 * `design/stories/drafts/x.md` threads land in
 * `design/vfcomments/stories/drafts/x.md/`), else the vault root when there
 * is no such ancestor, so a document outside every such folder never grows a
 * comments folder beside it. The comment folders mirror the vault's.
 */

/**
 * The three places a document's comments folder can go. "named-folder"
 * is deprecated: the settings offer it only to a vault already using it
 * (settings-text.ts, threadsHomeOptions), where it works as it always has.
 */
export const THREADS_HOMES = ["vault-root", "beside-document", "named-folder"] as const;
export type ThreadsHome = (typeof THREADS_HOMES)[number];

export function isThreadsHome(value: unknown): value is ThreadsHome {
  return typeof value === "string" && (THREADS_HOMES as readonly string[]).includes(value);
}

export interface PathSettings {
  /** Folder name that holds thread folders, default `threads`. */
  threadsFolder: string;
  /** Where the threads folder goes: the vault root, beside the document, or under the nearest folder named `rootFolder`. */
  threadsHome: ThreadsHome;
  /** With `threadsHome` "named-folder": the ancestor folder name that anchors the threads folder. Unused otherwise. */
  rootFolder: string;
}

export const DEFAULT_PATH_SETTINGS: PathSettings = {
  threadsFolder: "vfcomments",
  threadsHome: "vault-root",
  rootFolder: "",
};

/**
 * Why a folder or file setting would point outside the vault's notes (an
 * absolute path, a `..` segment, or a folder or file whose name starts with
 * a dot, such as `.obsidian`, `.git` or `.trash`, which Obsidian does not
 * index and which hold the vault's configuration and other tools' files), or
 * null when it stays among them. Read after turning backslashes into
 * slashes and decoding percent-escapes, so `%2Eobsidian` is `.obsidian`. The
 * settings refuse such a value when it is typed and when it is loaded from
 * the settings file.
 */
export function unsafeVaultPath(value: string): string | null {
  let v = value.trim().replace(/\\/g, "/");
  try {
    v = decodeURIComponent(v);
  } catch {
    // keep it as written
  }
  v = v.replace(/\\/g, "/");
  if (/^\//.test(v) || /^[A-Za-z]:/.test(v))
    return "an absolute path; give a path inside the vault";
  const segments = v.split("/").filter((segment) => segment !== "" && segment !== ".");
  if (segments.some((segment) => segment === ".."))
    return "a .. segment; give a path inside the vault";
  if (segments.some((segment) => segment.startsWith(".")))
    return "a folder or file whose name starts with a dot (such as Obsidian's settings folder); give a path among the vault's notes";
  return null;
}

/** A saved folder or file setting, or `fallback` when it is not a string or points outside the vault. */
export function vaultPathOr(value: unknown, fallback: string): string {
  return typeof value === "string" && !unsafeVaultPath(value) ? value : fallback;
}

/**
 * Why a value cannot be the agent instructions file (a Markdown file at the
 * vault root, such as `AGENTS.md`), or null when it can. Empty is allowed:
 * the setting falls back to its default.
 */
export function unsafeAgentNoteFile(value: string): string | null {
  const v = value.trim();
  if (v === "") return null;
  const unsafe = unsafeVaultPath(v);
  if (unsafe) return unsafe;
  if (/[\\/]/.test(v) || /%2f|%5c/i.test(v)) return "a path with a folder; give a file name at the vault root, such as AGENTS.md";
  if (!/\.md$/i.test(v)) return "not a Markdown file; give a name ending in .md, such as AGENTS.md";
  return null;
}

/** A saved agent instructions file name, or `fallback` when it is not one (`unsafeAgentNoteFile`). */
export function agentNoteFileOr(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() !== "" && !unsafeAgentNoteFile(value) ? value : fallback;
}

export function dirname(path: string): string {
  const i = path.lastIndexOf("/");
  return i === -1 ? "" : path.slice(0, i);
}

export function basename(path: string): string {
  const i = path.lastIndexOf("/");
  return i === -1 ? path : path.slice(i + 1);
}

export function joinPath(...parts: string[]): string {
  return parts
    .filter((p) => p !== "")
    .join("/")
    .replace(/\/{2,}/g, "/");
}

/**
 * The folder the comments folder sits in for `docPath` (its home): the vault
 * root (""), the document's own folder, or the nearest ancestor folder named
 * `rootFolder`, else the vault root (never beside the document: one folder
 * per stray document would scatter comment folders across the vault).
 */
export function threadsHomeFor(
  docPath: string,
  settings: PathSettings = DEFAULT_PATH_SETTINGS,
): string {
  const dir = dirname(docPath);
  if (settings.threadsHome === "vault-root") return "";
  if (settings.threadsHome === "named-folder") {
    const segments = dir === "" ? [] : dir.split("/");
    const idx = settings.rootFolder ? segments.lastIndexOf(settings.rootFolder) : -1;
    return idx === -1 ? "" : segments.slice(0, idx + 1).join("/");
  }
  return dir;
}

/**
 * Vault-relative folder that holds `docPath`'s threads: the document's own
 * path from its home, file name and extension included, inside the comments
 * folder there (SPEC, "Where comment files live"). `notes/old/README.md` gets
 * `vfcomments/notes/old/README.md`; a path is unique, so the folder is.
 */
export function threadsDirFor(
  docPath: string,
  settings: PathSettings = DEFAULT_PATH_SETTINGS,
): string {
  const home = threadsHomeFor(docPath, settings);
  const fromHome = home === "" ? docPath : docPath.slice(home.length + 1);
  return joinPath(home, settings.threadsFolder, fromHome);
}

/**
 * The entry for Obsidian's Excluded files ("userIgnoreFilters") that covers
 * the comments folder: the folder path when it sits at the vault root (a
 * path prefix), else a pattern, written between slashes as Obsidian reads
 * one, matching a folder of that name anywhere.
 */
export function excludedFilesEntry(settings: PathSettings = DEFAULT_PATH_SETTINGS): string {
  const folder = settings.threadsFolder.replace(/\/+$/, "");
  if (settings.threadsHome === "vault-root") return `${folder}/`;
  const escaped = folder.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  return `/(^|\\/)${escaped}\\//`;
}

/**
 * Obsidian's Excluded files as read (`userIgnoreFilters`): the list as it
 * is, every entry kept, including any that is not a string; an empty list
 * when the setting was never saved; null when it is something else, which
 * the plugin then never writes over (it would drop the user's entries).
 */
export function readExcludedFilters(value: unknown): unknown[] | null {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? [...(value as unknown[])] : null;
}

/** True when an Excluded files entry, of whatever type, is `entry`. */
export function isExcludedEntry(f: unknown, entry: string): boolean {
  return typeof f === "string" && sameExcludedEntry(f, entry);
}

/** True when two Excluded files entries are the same (a folder written with or without its trailing slash). */
export function sameExcludedEntry(a: string, b: string): boolean {
  const plain = (s: string) => (s.startsWith("/") ? s : s.replace(/\/+$/, ""));
  return plain(a) === plain(b);
}

/** Vault-relative path of the comment file for `id` on `docPath`. */
export function threadFilePath(
  docPath: string,
  id: string,
  settings: PathSettings = DEFAULT_PATH_SETTINGS,
): string {
  return joinPath(threadsDirFor(docPath, settings), `${id}.md`);
}

/**
 * `toPath` relative to the folder of `fromPath`, the one base every Markdown
 * reader honours (`../../threads/x/t-….md` from `design/stories/drafts/x.md`).
 */
export function relativePath(fromPath: string, toPath: string): string {
  const fromParts =
    dirname(fromPath) === "" ? [] : dirname(fromPath).split("/");
  const toParts = toPath.split("/");
  let common = 0;
  while (
    common < fromParts.length &&
    common < toParts.length &&
    fromParts[common] === toParts[common]
  )
    common++;
  const ups = fromParts.length - common;
  const rel = [...Array<string>(ups).fill(".."), ...toParts.slice(common)];
  return rel.join("/");
}

/** Resolve a document-relative link back to a vault-relative path. */
export function resolveRelative(fromPath: string, link: string): string {
  const parts = dirname(fromPath) === "" ? [] : dirname(fromPath).split("/");
  for (const seg of link.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/");
}

/** Percent-encode the characters that break a Markdown link destination (spaces, parentheses). */
export function encodeLinkPath(path: string): string {
  return path.replace(
    /[ ()]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/**
 * Obsidian's "Default location for new attachments" in words, as it applies to
 * an image pasted into a comment. `setting` is the vault's
 * `attachmentFolderPath` value: `/` or empty for the vault root, `./` for the
 * note's own folder, `./name` for a subfolder beside the note, anything else a
 * fixed vault folder.
 */
export function describeAttachmentFolder(setting: string | undefined): string {
  const value = (setting ?? "").trim();
  if (value === "" || value === "/") return "the vault's root folder";
  if (value === "." || value === "./")
    return "the same folder as the comment file";
  if (value.startsWith("./"))
    return `a “${value.slice(2)}” folder beside the comment file`;
  return `the vault folder “${value}”`;
}

export function decodeLinkPath(link: string): string {
  try {
    return decodeURIComponent(link);
  } catch {
    return link;
  }
}

/** The folder, beside a comment's comment file, that images pasted into it go in. */
export const COMMENT_ATTACHMENTS_FOLDER = "_attachments";

/** Where pasted images go: beside the comment, or wherever Obsidian's attachment setting says. */
export type PastedImagesSetting = "with-comment" | "obsidian";
export function isPastedImagesSetting(v: unknown): v is PastedImagesSetting {
  return v === "with-comment" || v === "obsidian";
}

/** A pasted image's file name from the time it was pasted: `comment-YYYYMMDDHHMM`. */
export function commentImageStem(stamp: string): string {
  return `comment-${stamp.replace(/[^0-9]/g, "")}`;
}

/**
 * The path for an image pasted into the comment whose comment file is
 * `threadPath`: `<thread folder>/_attachments/comment-YYYYMMDDHHMM.ext`, or,
 * when that is taken, the same name with ` 1`, ` 2` … before the extension
 * (the way Obsidian numbers its own attachments). `exists` is asked about
 * each candidate; an existing file is never chosen, so never overwritten.
 */
export function commentImagePath(
  threadPath: string,
  stamp: string,
  extension: string,
  exists: (path: string) => boolean,
): string {
  const folder = joinPath(dirname(threadPath), COMMENT_ATTACHMENTS_FOLDER);
  const stem = commentImageStem(stamp);
  const ext = extension.replace(/^\./, "") || "png";
  for (let n = 0; ; n++) {
    const path = joinPath(folder, `${stem}${n === 0 ? "" : ` ${n}`}.${ext}`);
    if (!exists(path)) return path;
  }
}
