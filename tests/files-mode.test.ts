import assert from "node:assert/strict";
import test from "node:test";

import { type FilesValues, PRE_6_ROOT_FOLDER, applyFilesMode, keepPre6RootFolder, keepPre8ThreadsHome, setFilesMode, syncFilesCustom } from "../src/core/files-mode";
import { DEFAULT_PATH_SETTINGS } from "../src/core/paths";

const DEFAULTS: FilesValues = {
  threadsHome: "named-folder",
  rootFolder: "design",
  threadsFolder: "vfcomments",
  pastedImages: "with-comment",
  keepFileOnDelete: false,
  idDate: false,
  idWords: false,
};

test("a vault saved before the switch: the defaults put it on Defaults, anything else on Custom with it kept", () => {
  const plain: Record<string, unknown> = { rootFolder: "design", author: "x" };
  applyFilesMode(plain, DEFAULTS);
  assert.equal(plain.filesUseCustom, false);
  assert.equal(plain.filesCustom, null);
  assert.equal(plain.threadsFolder, "vfcomments");

  const mine: Record<string, unknown> = { rootFolder: "", idDate: true };
  applyFilesMode(mine, DEFAULTS);
  assert.equal(mine.filesUseCustom, true);
  assert.equal(mine.rootFolder, "");
  assert.equal(mine.idDate, true);
  assert.deepEqual(mine.filesCustom, { ...DEFAULTS, rootFolder: "", idDate: true });
});

test("on Defaults the defaults are in use, so a later change to a default reaches the vault", () => {
  const saved: Record<string, unknown> = { filesUseCustom: false, filesCustom: null, threadsFolder: "vfcomments" };
  applyFilesMode(saved, { ...DEFAULTS, threadsFolder: "comments" });
  assert.equal(saved.threadsFolder, "comments");
});

test("turning Custom off keeps the reader's values; turning it on again brings them back", () => {
  const s: Record<string, unknown> = { ...DEFAULTS, filesUseCustom: true, filesCustom: null };
  applyFilesMode(s, DEFAULTS);
  s.rootFolder = "notes";
  s.idWords = true;
  syncFilesCustom(s, DEFAULTS);
  setFilesMode(s, false, DEFAULTS);
  assert.equal(s.filesUseCustom, false);
  assert.equal(s.rootFolder, "design");
  assert.equal(s.idWords, false);
  assert.deepEqual(s.filesCustom, { ...DEFAULTS, rootFolder: "notes", idWords: true });
  // Reloading on Defaults keeps the kept set.
  applyFilesMode(s, DEFAULTS);
  assert.equal(s.rootFolder, "design");
  setFilesMode(s, true, DEFAULTS);
  assert.equal(s.rootFolder, "notes");
  assert.equal(s.idWords, true);
});

test("turning Custom on with nothing kept starts from the defaults; off again keeps nothing over them", () => {
  const s: Record<string, unknown> = { ...DEFAULTS, filesUseCustom: false, filesCustom: null };
  setFilesMode(s, true, DEFAULTS);
  assert.equal(s.filesUseCustom, true);
  assert.deepEqual(s.filesCustom, DEFAULTS);
  setFilesMode(s, false, DEFAULTS);
  assert.deepEqual(s.filesCustom, DEFAULTS);
  assert.equal(s.rootFolder, "design");
});

test("a kept custom set is checked like any loaded setting: no path outside the vault, no wrong types", () => {
  for (const bad of ["../x", "/abs", "a/../../b", "C:\\\\x"]) {
    for (const use of [true, false]) {
      const s: Record<string, unknown> = {
        ...DEFAULTS,
        filesUseCustom: use,
        filesCustom: { ...DEFAULTS, rootFolder: bad, threadsFolder: bad },
      };
      applyFilesMode(s, DEFAULTS);
      assert.equal(s.rootFolder, "design", `${bad} in use=${use}`);
      assert.equal(s.threadsFolder, "vfcomments");
      const kept = s.filesCustom as Record<string, unknown>;
      assert.equal(kept.rootFolder, "design");
      assert.equal(kept.threadsFolder, "vfcomments");
      setFilesMode(s, true, DEFAULTS);
      assert.equal(s.rootFolder, "design");
    }
  }
  const typed: Record<string, unknown> = {
    filesUseCustom: true,
    filesCustom: { rootFolder: 7, idDate: "yes", keepFileOnDelete: null, pastedImages: "elsewhere", idWords: true },
  };
  applyFilesMode(typed, DEFAULTS);
  assert.equal(typed.rootFolder, "design");
  assert.equal(typed.idDate, false);
  assert.equal(typed.keepFileOnDelete, false);
  assert.equal(typed.pastedImages, "with-comment");
  assert.equal(typed.idWords, true);
  // The values in use are checked too, before the switch first settles.
  const live: Record<string, unknown> = { rootFolder: "/etc" };
  applyFilesMode(live, DEFAULTS);
  assert.equal(live.rootFolder, "design");
  assert.equal(live.filesUseCustom, false);
});

test("version 6: the Root folder default is empty, and a vault saved before it keeps design", () => {
  assert.equal(DEFAULT_PATH_SETTINGS.rootFolder, "");
  const NEW: FilesValues = { ...DEFAULTS, rootFolder: "" };
  const load = (saved: Record<string, unknown>) => {
    const out = { ...saved };
    keepPre6RootFolder(out, NEW);
    applyFilesMode(out, NEW);
    return out;
  };
  // On the defaults (the D3 build): moves to Custom with the old defaults.
  const onDefaults = load({ rootFolder: "design", threadsFolder: "vfcomments", filesUseCustom: false, filesCustom: null });
  assert.equal(onDefaults.filesUseCustom, true);
  assert.equal(onDefaults.rootFolder, PRE_6_ROOT_FOLDER);
  assert.equal((onDefaults.filesCustom as FilesValues).rootFolder, PRE_6_ROOT_FOLDER);
  assert.equal(onDefaults.threadsFolder, "vfcomments");
  // Before the switch existed, Root folder saved: kept, on Custom.
  const old = load({ rootFolder: "design", author: "x" });
  assert.equal(old.filesUseCustom, true);
  assert.equal(old.rootFolder, "design");
  // Before the switch, no Root folder saved: design filled in.
  assert.equal(load({ author: "x" }).rootFolder, "design");
  // Already Custom: untouched.
  const mine = load({ rootFolder: "notes", filesUseCustom: true, filesCustom: { ...DEFAULTS, rootFolder: "notes" } });
  assert.equal(mine.rootFolder, "notes");
  // Chose the defaults while holding a set of its own: follows the new default, set kept.
  const chose = load({ rootFolder: "design", filesUseCustom: false, filesCustom: { ...DEFAULTS, rootFolder: "notes" } });
  assert.equal(chose.filesUseCustom, false);
  assert.equal(chose.rootFolder, "");
  assert.equal((chose.filesCustom as FilesValues).rootFolder, "notes");
});

test("version 8: the default is one folder at the vault root, and a vault saved before it keeps its place", () => {
  assert.equal(DEFAULT_PATH_SETTINGS.threadsHome, "vault-root");
  const NEW: FilesValues = { ...DEFAULTS, threadsHome: "vault-root", rootFolder: "" };
  const load = (saved: Record<string, unknown>) => {
    const out = { ...saved };
    keepPre8ThreadsHome(out, NEW);
    applyFilesMode(out, NEW);
    return out;
  };
  // On the version-7 defaults (beside each document): moves to Custom, still beside.
  const onDefaults = load({ rootFolder: "", threadsFolder: "vfcomments", filesUseCustom: false, filesCustom: null });
  assert.equal(onDefaults.filesUseCustom, true);
  assert.equal(onDefaults.threadsHome, "beside-document");
  assert.equal((onDefaults.filesCustom as FilesValues).threadsHome, "beside-document");
  // Custom with a Root folder (a "design" folder): the named folder, in use and kept.
  const rooted = load({ rootFolder: "design", filesUseCustom: true, filesCustom: { ...DEFAULTS, threadsHome: undefined, rootFolder: "design" } });
  assert.equal(rooted.filesUseCustom, true);
  assert.equal(rooted.threadsHome, "named-folder");
  assert.equal(rooted.rootFolder, "design");
  // Custom with an empty Root folder: beside each document.
  const mine = load({ rootFolder: "", idDate: true, filesUseCustom: true, filesCustom: { ...DEFAULTS, threadsHome: undefined, rootFolder: "", idDate: true } });
  assert.equal(mine.threadsHome, "beside-document");
  // Before the switch existed, Root folder saved: kept, on Custom, named.
  const old = load({ rootFolder: "design", author: "x" });
  assert.equal(old.filesUseCustom, true);
  assert.equal(old.threadsHome, "named-folder");
  // Chose the defaults while holding a set of its own: follows the new default, its set filled in.
  const chose = load({ rootFolder: "", filesUseCustom: false, filesCustom: { ...DEFAULTS, threadsHome: undefined, rootFolder: "notes" } });
  assert.equal(chose.filesUseCustom, false);
  assert.equal(chose.threadsHome, "vault-root");
  assert.equal((chose.filesCustom as FilesValues).threadsHome, "named-folder");
  // A fresh vault (nothing saved) is never run through this, and gets the vault root.
});
