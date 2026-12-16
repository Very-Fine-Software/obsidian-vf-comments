import esbuild from "esbuild";
import process from "process";
import { execSync } from "child_process";

const prod = process.argv[2] === "production";

// Build identity, baked into the bundle and shown on the settings tab after the
// release version (read from manifest.json at runtime) as `build <count> · <time>
// · <sha>` (sha gets a `+` when the tree is dirty). Each part is omitted rather
// than faked when git cannot answer. A production build bakes none of it unless
// VF_BUILD_LABEL=1 (scripts/install-to-vault.sh sets it), so a release's main.js
// is the same bytes whoever builds it from the same commit and lockfile.
const label = !prod || process.env.VF_BUILD_LABEL === "1";
function git(cmd) {
  try {
    return execSync(`git ${cmd}`, { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "";
  }
}
const buildInfo = {};
if (label) {
  const count = git("rev-list --count HEAD");
  if (count && /^\d+$/.test(count)) buildInfo.count = Number(count);
  const sha = git("rev-parse --short HEAD");
  if (sha) {
    const dirty = git("status --porcelain") !== "";
    buildInfo.sha = sha + (dirty ? "+" : "");
  }
  buildInfo.time = new Date().toISOString();
}

const buildOptions = {
  entryPoints: ["main.ts"],
  bundle: true,
  external: [
    "obsidian",
    "electron",
    "@codemirror/autocomplete",
    "@codemirror/collab",
    "@codemirror/commands",
    "@codemirror/language",
    "@codemirror/lint",
    "@codemirror/search",
    "@codemirror/state",
    "@codemirror/view",
    "@lezer/common",
    "@lezer/highlight",
    "@lezer/lr",
  ],
  define: {
    __BUILD_INFO__: JSON.stringify(buildInfo),
  },
  format: "cjs",
  target: "es2020",
  logLevel: "info",
  minify: prod,
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  outfile: "main.js",
  platform: "browser",
};

if (prod) {
  await esbuild.build(buildOptions);
} else {
  const context = await esbuild.context(buildOptions);
  await context.watch();
}
