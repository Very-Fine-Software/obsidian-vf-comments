// The part of a scratch start that needs Obsidian running. start.sh runs this
// through drive.mjs once the DevTools port answers:
//
//   - turns community plugins on. A fresh vault opens in restricted mode behind
//     a "trust this vault" dialog, so the plugin under test is listed as
//     enabled but not loaded until this runs.
//   - with a profile (VFC_LIVE_PROFILE): installs whatever prepare() did not
//     find in the cache, through Obsidian's own installer (the same code path
//     as the Community plugins and Themes browsers), keeps a copy in the cache,
//     enables what the profile enables and switches the theme on.
import fs from "node:fs";
import path from "node:path";
import {
  PLUGIN_FILES,
  THEME_FILES,
  readProfile,
  storeInCache,
  wantedEnabled,
} from "./profile.mjs";

const PLUGIN_LIST =
  "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master/community-plugins.json";
const THEME_LIST =
  "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master/community-css-themes.json";
// A dialog's close button: Obsidian 1.15 calls it modal-header-button, earlier versions modal-close-button.
const CLOSE_BUTTONS = ".modal-container .modal-header-button, .modal-container .modal-close-button";
const latestManifest = (repo) =>
  `https://raw.githubusercontent.com/${repo}/HEAD/manifest.json`;

export default async ({ ev, sleep }) => {
  const vault = process.env.VFC_LIVE_VAULT;
  const ownId = process.env.VFC_LIVE_OWN_ID;
  const profileDir = process.env.VFC_LIVE_PROFILE || "";
  const dot = path.join(vault, ".obsidian");
  const js = (v) => JSON.stringify(v);

  for (
    let i = 0;
    i < 60 &&
    !(await ev(
      `return !!(window.app && app.workspace && app.workspace.layoutReady)`,
    ));
    i++
  )
    await sleep(500);
  await ev(`await app.plugins.setEnable(true);`);

  let wanted = [ownId];
  let disabled = [];
  let profile = null;
  if (profileDir) {
    profile = readProfile(profileDir);
    wanted = wantedEnabled(profile, ownId);
    disabled = profile.install_but_disable;

    const fetchJson = (url) =>
      ev(`return (await requestUrl({ url: ${js(url)} })).json`);
    const toFetch = profile.plugins.filter(
      (p) =>
        p.id !== ownId &&
        !fs.existsSync(path.join(dot, "plugins", p.id, "main.js")),
    );
    if (toFetch.length) {
      const list = await fetchJson(PLUGIN_LIST);
      for (const plugin of toFetch) {
        const entry = list.find((e) => e.id === plugin.id);
        if (!entry)
          throw new Error(
            `${plugin.id} is not in Obsidian's community plugin list`,
          );
        const version =
          plugin.version ??
          (await fetchJson(latestManifest(entry.repo))).version;
        const manifest = { id: plugin.id, name: entry.name, version };
        const ok = await ev(
          `return await app.plugins.installPlugin(${js(entry.repo)}, ${js(version)}, ${js(manifest)})`,
        );
        const dir = path.join(dot, "plugins", plugin.id);
        if (ok === false || !fs.existsSync(path.join(dir, "main.js")))
          throw new Error(`Obsidian could not install ${plugin.id} ${version}`);
        storeInCache("plugins", plugin.id, dir, PLUGIN_FILES);
        console.log(`start.sh: downloaded ${plugin.id} ${version}`);
      }
    }
    if (profile.theme) {
      const { name } = profile.theme;
      const dir = path.join(dot, "themes", name);
      if (!fs.existsSync(path.join(dir, "theme.css"))) {
        const entry = (await fetchJson(THEME_LIST)).find(
          (e) => e.name === name,
        );
        if (!entry)
          throw new Error(`${name} is not in Obsidian's community theme list`);
        const version =
          profile.theme.version ??
          (await fetchJson(latestManifest(entry.repo))).version;
        await ev(
          `await app.customCss.installTheme(${js({ name, repo: entry.repo })}, ${js(version)})`,
        );
        if (!fs.existsSync(path.join(dir, "theme.css")))
          throw new Error(`Obsidian could not install the theme ${name}`);
        storeInCache("themes", name, dir, THEME_FILES);
        console.log(`start.sh: downloaded theme ${name} ${version}`);
      }
      await ev(
        `await app.customCss.readThemes?.(); app.customCss.setTheme(${js(name)});`,
      );
    }
  }

  await ev(`await app.plugins.loadManifests();
            for (const id of ${js(disabled)}) if (app.plugins.enabledPlugins.has(id)) await app.plugins.disablePluginAndSave(id);
            for (const id of ${js(wanted)}) if (!app.plugins.plugins[id]) await app.plugins.enablePluginAndSave(id);`);
  // Some plugins greet a first install with a dialog a moment after loading
  // (Excalidraw's welcome); a scripted click would land on it, so wait them out.
  for (let quiet = 0, i = 0; quiet < 3 && i < 20; i++) {
    await sleep(500);
    const closed = await ev(`const open = [...document.querySelectorAll(${js(CLOSE_BUTTONS)})];
                             open.forEach((b) => b.click()); return open.length;`);
    quiet = closed ? 0 : quiet + 1;
  }

  const state = await ev(`return {
      theme: app.customCss.theme,
      loaded: Object.fromEntries(Object.entries(app.plugins.plugins).map(([id, p]) => [id, p.manifest.version])),
      installed: Object.fromEntries(Object.entries(app.plugins.manifests).map(([id, m]) => [id, m.version])),
    }`);
  const notLoaded = wanted.filter((id) => !(id in state.loaded));
  console.log(
    `start.sh: theme ${state.theme || "(default)"}; loaded ` +
      Object.entries(state.loaded)
        .map(([id, v]) => `${id} ${v}`)
        .join(", "),
  );
  const off = disabled.filter((id) => id in state.installed);
  if (off.length)
    console.log(`start.sh: installed but left disabled: ${off.join(", ")}`);
  if (notLoaded.length) throw new Error(`not loaded: ${notLoaded.join(", ")}`);
  if (profile?.theme && state.theme !== profile.theme.name)
    throw new Error(`theme is ${state.theme}, not ${profile.theme.name}`);
};
