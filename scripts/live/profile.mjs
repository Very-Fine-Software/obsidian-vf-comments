// A profile makes the scratch vault look like a real one: the same theme,
// community plugins, config files, snippets and plugin settings. start.sh
// --profile DIR uses this file twice: `prepare` before Obsidian starts (plain
// file copies, including anything already in the download cache) and
// finish-start.mjs after (whatever is still missing is installed through
// Obsidian's own installer, then cached).
//
// A profile directory holds:
//   profile.json        { format: 1,
//                         theme: { name, version } | null,
//                         plugins: [{ id, version, enabled }],
//                         install_but_disable: [id, …] }
//                       A null version means "the latest release".
//   config/*.json       copied into .obsidian/ (hotkeys.json, appearance.json, …)
//   snippets/*.css      copied into .obsidian/snippets/
//   plugin-data/<id>/data.json   copied into .obsidian/plugins/<id>/
//
// Plugin and theme binaries never live in a profile. They are downloaded once
// and kept under the cache directory, by id and version.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const PROFILE_FORMAT = 1;
export const PLUGIN_FILES = ["main.js", "manifest.json", "styles.css"];
export const THEME_FILES = ["theme.css", "manifest.json"];

export const cacheRoot = () =>
  process.env.VFC_LIVE_CACHE ??
  path.join(
    process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), ".cache"),
    "obsidian-live-profile",
  );

export function readProfile(dir) {
  const file = path.join(dir, "profile.json");
  let profile;
  try {
    profile = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    throw new Error(`cannot read ${file}: ${err.message}`);
  }
  if (profile.format !== PROFILE_FORMAT)
    throw new Error(
      `${file} is format ${profile.format}; this harness reads format ${PROFILE_FORMAT}`,
    );
  profile.plugins ??= [];
  profile.install_but_disable ??= [];
  return profile;
}

const versionParts = (v) =>
  String(v)
    .split(/[.-]/)
    .map((p) => (/^\d+$/.test(p) ? Number(p) : p));
export function compareVersions(a, b) {
  const [x, y] = [versionParts(a), versionParts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === y[i]) continue;
    if (x[i] === undefined) return -1;
    if (y[i] === undefined) return 1;
    return x[i] < y[i] ? -1 : 1;
  }
  return 0;
}

/** The cached copy of `name` to use: the asked-for version, or the newest cached when none is asked for. */
export function cachedDir(kind, name, version) {
  const base = path.join(cacheRoot(), kind, name);
  if (version)
    return fs.existsSync(path.join(base, version))
      ? path.join(base, version)
      : null;
  let versions = [];
  try {
    versions = fs.readdirSync(base);
  } catch {}
  versions.sort(compareVersions);
  return versions.length
    ? path.join(base, versions[versions.length - 1])
    : null;
}

function copyFiles(from, to, names) {
  fs.mkdirSync(to, { recursive: true });
  for (const name of names)
    if (fs.existsSync(path.join(from, name)))
      fs.copyFileSync(path.join(from, name), path.join(to, name));
}

/** Keep a freshly installed plugin or theme for the next start. */
export function storeInCache(kind, name, installedDir, names) {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(installedDir, "manifest.json"), "utf8"),
  );
  copyFiles(
    installedDir,
    path.join(cacheRoot(), kind, name, manifest.version),
    names,
  );
  return manifest.version;
}

/** The ids the scratch vault should have enabled: the profile's, minus the never-enable list, plus the plugin under test. */
export function wantedEnabled(profile, ownId) {
  const off = new Set(profile.install_but_disable);
  const ids = profile.plugins
    .filter((p) => p.enabled && !off.has(p.id) && p.id !== ownId)
    .map((p) => p.id);
  return [...ids, ownId];
}

/** Everything that can be done before Obsidian starts. Returns what is still to fetch. */
export function prepare(profileDir, vaultDir, ownId) {
  const profile = readProfile(profileDir);
  const dot = path.join(vaultDir, ".obsidian");
  const copyTree = (sub, to) => {
    const from = path.join(profileDir, sub);
    if (!fs.existsSync(from)) return;
    fs.mkdirSync(to, { recursive: true });
    for (const name of fs.readdirSync(from))
      fs.copyFileSync(path.join(from, name), path.join(to, name));
  };
  copyTree("config", dot);
  copyTree("snippets", path.join(dot, "snippets"));
  const dataRoot = path.join(profileDir, "plugin-data");
  if (fs.existsSync(dataRoot))
    for (const id of fs.readdirSync(dataRoot))
      copyTree(path.join("plugin-data", id), path.join(dot, "plugins", id));

  const missing = [];
  let cached = 0;
  for (const plugin of profile.plugins) {
    if (plugin.id === ownId) continue; // the plugin under test comes from this checkout's build
    const from = cachedDir("plugins", plugin.id, plugin.version);
    if (!from) {
      missing.push(plugin.id);
      continue;
    }
    copyFiles(from, path.join(dot, "plugins", plugin.id), PLUGIN_FILES);
    cached++;
  }
  if (profile.theme) {
    const from = cachedDir("themes", profile.theme.name, profile.theme.version);
    if (from)
      copyFiles(
        from,
        path.join(dot, "themes", profile.theme.name),
        THEME_FILES,
      );
    else missing.push(`theme ${profile.theme.name}`);
  }
  const onDisk = (id) =>
    fs.existsSync(path.join(dot, "plugins", id, "main.js"));
  fs.writeFileSync(
    path.join(dot, "community-plugins.json"),
    JSON.stringify(wantedEnabled(profile, ownId).filter(onDisk), null, 2),
  );
  return { cached, missing };
}

if (
  process.argv[1] === new URL(import.meta.url).pathname &&
  process.argv[2] === "prepare"
) {
  const [profileDir, vaultDir, ownId] = process.argv.slice(3);
  try {
    const { cached, missing } = prepare(profileDir, vaultDir, ownId);
    console.log(
      `start.sh: profile ${profileDir}: ${cached} plugin(s) from the cache` +
        (missing.length
          ? `; to download once Obsidian is up: ${missing.join(", ")}`
          : "; nothing to download"),
    );
  } catch (err) {
    console.error(`start.sh: ${err.message}`);
    process.exit(1);
  }
}
