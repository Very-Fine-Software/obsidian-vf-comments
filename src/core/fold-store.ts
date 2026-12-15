/**
 * The pane's folded outline headings, kept per vault on this device (local
 * storage, like the pane's other view state) so they survive a restart.
 * Stored as { documentPath: headingKey[] }; a heading key is level, text and
 * occurrence (see headingKeys in outline.ts), so a fold survives edits above
 * the heading. Pure; no Obsidian imports.
 */

export const FOLD_STORAGE_KEY = "vf-comments:folds";

export type Folds = Map<string, Set<string>>;

/** The valid part of a stored value; anything malformed is dropped. */
export function readFolds(stored: unknown): Folds {
  const folds: Folds = new Map();
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return folds;
  for (const [path, keys] of Object.entries(stored as Record<string, unknown>)) {
    if (!Array.isArray(keys)) continue;
    const valid = keys.filter((k): k is string => typeof k === "string");
    if (valid.length > 0) folds.set(path, new Set(valid));
  }
  return folds;
}

/** The value to store; documents with nothing folded are left out. */
export function writeFolds(folds: Folds): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [path, keys] of folds) if (keys.size > 0) out[path] = [...keys];
  return out;
}

/**
 * Move folds when a file or folder is renamed: the document itself, or every
 * document under a renamed folder. True when anything moved.
 */
export function renameFolds(folds: Folds, oldPath: string, newPath: string): boolean {
  let moved = false;
  for (const [path, keys] of [...folds]) {
    let next: string | null = null;
    if (path === oldPath) next = newPath;
    else if (path.startsWith(`${oldPath}/`)) next = newPath + path.slice(oldPath.length);
    if (next === null) continue;
    folds.delete(path);
    folds.set(next, keys);
    moved = true;
  }
  return moved;
}

/** Drop the folds of documents that no longer exist. True when any went. */
export function pruneFolds(folds: Folds, exists: (path: string) => boolean): boolean {
  let pruned = false;
  for (const path of [...folds.keys()])
    if (!exists(path)) {
      folds.delete(path);
      pruned = true;
    }
  return pruned;
}
