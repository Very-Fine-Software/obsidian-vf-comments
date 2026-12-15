/**
 * The defaults / custom switch on the Comment files and IDs
 * pane (settings-text D3, 2026-11-26). Changes there have lasting effects
 * (where new comment files go, what new ids look like), so the pane sits on
 * its defaults unless the reader turns Custom on; their own values are kept
 * while the defaults are in use, never lost.
 */

import { isPastedImagesSetting, isThreadsHome, vaultPathOr } from "./paths";

export const FILES_SETTING_KEYS = [
  "threadsHome",
  "rootFolder",
  "threadsFolder",
  "pastedImages",
  "keepFileOnDelete",
  "idDate",
  "idWords",
] as const;
export type FilesSettingKey = (typeof FILES_SETTING_KEYS)[number];
export type FilesValues = Record<FilesSettingKey, unknown>;

/**
 * The pane's values out of a settings object, each checked as the settings
 * check it when typed or loaded: a folder must be a string inside the vault,
 * a switch a boolean, the image place a known one. A missing or refused value
 * is taken from `defaults`. Both the values in use and the kept custom set go
 * through here, so a hand-edited or synced `filesCustom` cannot carry a path
 * outside the vault past the checks.
 */
export function pickFiles(values: Record<string, unknown>, defaults: FilesValues): FilesValues {
  const out = {} as FilesValues;
  for (const k of FILES_SETTING_KEYS) {
    const v = values[k];
    const fallback = defaults[k];
    switch (k) {
      case "rootFolder":
      case "threadsFolder":
        out[k] = vaultPathOr(v, typeof fallback === "string" ? fallback : "");
        break;
      case "pastedImages":
        out[k] = isPastedImagesSetting(v) ? v : fallback;
        break;
      case "threadsHome":
        out[k] = isThreadsHome(v) ? v : fallback;
        break;
      default:
        out[k] = typeof v === "boolean" ? v : fallback;
    }
  }
  return out;
}

export function sameFiles(a: FilesValues, b: FilesValues): boolean {
  return FILES_SETTING_KEYS.every((k) => a[k] === b[k]);
}

/**
 * Settle the switch on a settings object, in place. A vault saved before the
 * switch existed starts on Custom when any of the pane's values differs from
 * the defaults, keeping them, and otherwise on the defaults. On the defaults,
 * the pane's values are the defaults (so a later change to a default reaches
 * the vault) and the reader's own, if any, wait in `filesCustom`. On Custom,
 * the values in use are the reader's and `filesCustom` mirrors them.
 */
export function applyFilesMode(out: Record<string, unknown>, defaults: FilesValues): void {
  const current = pickFiles(out, defaults);
  if (typeof out.filesUseCustom !== "boolean") {
    const custom = !sameFiles(current, defaults);
    out.filesUseCustom = custom;
    out.filesCustom = custom ? current : null;
  }
  const kept =
    out.filesCustom && typeof out.filesCustom === "object"
      ? pickFiles(out.filesCustom as Record<string, unknown>, defaults)
      : null;
  if (out.filesUseCustom) {
    Object.assign(out, kept ?? current);
    out.filesCustom = kept ?? current;
  } else {
    Object.assign(out, defaults);
    out.filesCustom = kept;
  }
}

/** Turn Custom on or off, in place, losing neither the reader's values nor the defaults. */
export function setFilesMode(out: Record<string, unknown>, custom: boolean, defaults: FilesValues): void {
  if (!custom) {
    const mine = pickFiles(out, defaults);
    // Keep only a set that differs from the defaults: never write the defaults over a kept set.
    if (!sameFiles(mine, defaults)) out.filesCustom = mine;
  }
  out.filesUseCustom = custom;
  applyFilesMode(out, defaults);
}

/** After a change on Custom, the kept copy follows the values in use. */
export function syncFilesCustom(out: Record<string, unknown>, defaults: FilesValues): void {
  if (out.filesUseCustom) out.filesCustom = pickFiles(out, defaults);
}

/** The Root folder default before settings version 6, kept by every vault saved before it. */
export const PRE_6_ROOT_FOLDER = "design";

/**
 * Version 6 (2026-11-26, settings-text "Root folder default"): the default
 * Root folder became empty, threads beside each document, which is what an
 * outside vault without a `design` folder got anyway. A vault saved before
 * then keeps `design`, so its new comment files keep landing where its old ones
 * are. Run on saved settings from before version 6, before applyFilesMode:
 * one on the defaults moves to Custom holding the old defaults; one from
 * before the switch existed has `design` filled in when it saved no Root
 * folder, so applyFilesMode starts it on Custom. One that chose the defaults
 * while holding a custom set of its own keeps that choice and follows the new
 * default; its own set is still there behind the switch.
 */
export function keepPre6RootFolder(out: Record<string, unknown>, defaults: FilesValues): void {
  if (out.filesUseCustom === false && !out.filesCustom) {
    out.filesUseCustom = true;
    out.filesCustom = { ...pickFiles(out, defaults), rootFolder: PRE_6_ROOT_FOLDER };
  } else if (out.filesUseCustom === undefined && out.rootFolder === undefined) {
    out.rootFolder = PRE_6_ROOT_FOLDER;
  }
}

/**
 * Where a vault saved before version 8 put its threads folder: under the
 * nearest folder named by its Root folder when it had one, else beside each
 * document. Version 8 had no Where setting; the Root folder alone decided.
 */
export function pre8ThreadsHome(rootFolder: unknown): "named-folder" | "beside-document" {
  return typeof rootFolder === "string" && rootFolder.trim() !== "" ? "named-folder" : "beside-document";
}

/**
 * Version 8 (2026-12-05, open-spec D7 as amended): the default became one
 * comments folder at the vault root. A vault saved before then keeps putting
 * new comment files where its old ones are. Run on saved settings from before
 * version 8, after keepPre6RootFolder and before applyFilesMode, the same way
 * that one works: a vault on the defaults moves to Custom holding the place
 * it had; a vault on Custom has the place its Root folder implied filled in,
 * in use and in the kept set; one that chose the defaults while holding a
 * custom set of its own keeps that choice and follows the new default, its
 * own set filled in behind the switch; one from before the switch existed has
 * the place filled in, so applyFilesMode starts it on Custom.
 */
export function keepPre8ThreadsHome(out: Record<string, unknown>, defaults: FilesValues): void {
  const kept = out.filesCustom && typeof out.filesCustom === "object" ? (out.filesCustom as Record<string, unknown>) : null;
  if (out.filesUseCustom === false && !kept) {
    out.filesUseCustom = true;
    out.filesCustom = { ...pickFiles(out, defaults), threadsHome: pre8ThreadsHome(out.rootFolder) };
    return;
  }
  if (kept && !isThreadsHome(kept.threadsHome)) kept.threadsHome = pre8ThreadsHome(kept.rootFolder);
  if (out.filesUseCustom !== false && !isThreadsHome(out.threadsHome)) out.threadsHome = pre8ThreadsHome(out.rootFolder);
}
