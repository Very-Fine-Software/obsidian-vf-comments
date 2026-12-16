#!/usr/bin/env bash
#
# install-to-vault.sh — build this plugin and install it into one or more
# Obsidian vaults.
#
# Copies main.js, manifest.json and styles.css into
# VAULT/.obsidian/plugins/vf-comments/ and adds the plugin id to that vault's
# community-plugins.json (merged, never duplicated, nothing else touched,
# written the way Obsidian writes it so git sees no churn). Obsidian loads a
# newly copied plugin only after a reload of that vault (Cmd/Ctrl-R, or close
# and reopen it); the script says so at the end.
#
# Usage:
#   scripts/install-to-vault.sh /path/to/vault [/another/vault ...]
#   scripts/install-to-vault.sh --no-build /path/to/vault   # reuse the last build

set -euo pipefail

PLUGIN_ID="vf-comments"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

build=1
if [ "${1:-}" = "--no-build" ]; then build=0; shift; fi
if [ "$#" -eq 0 ]; then
  echo "usage: $0 [--no-build] /path/to/vault [/another/vault ...]" >&2
  exit 2
fi
for vault in "$@"; do
  if [ ! -d "$vault/.obsidian" ]; then
    echo "ERROR: $vault has no .obsidian/ directory; is it an Obsidian vault?" >&2
    exit 1
  fi
done
command -v node >/dev/null 2>&1 || { echo "ERROR: node is required." >&2; exit 1; }

cd "$REPO_ROOT"
if [ "$build" = 1 ]; then
  echo "==> Building $PLUGIN_ID (about 5 seconds)"
  [ -d node_modules ] || npm ci
  VF_BUILD_LABEL=1 npm run build
fi
for f in main.js manifest.json styles.css; do
  [ -f "$REPO_ROOT/$f" ] || { echo "ERROR: missing build output: $f" >&2; exit 1; }
done

for vault in "$@"; do
dest="$vault/.obsidian/plugins/$PLUGIN_ID"
echo "==> Installing into $dest"
mkdir -p "$dest"
cp "$REPO_ROOT/main.js" "$REPO_ROOT/manifest.json" "$REPO_ROOT/styles.css" "$dest/"

echo "==> Enabling $PLUGIN_ID in $vault/.obsidian/community-plugins.json"
node - "$vault/.obsidian/community-plugins.json" "$PLUGIN_ID" <<'NODE'
const fs = require("fs");
const [file, id] = process.argv.slice(2);
let arr = [];
try {
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  if (Array.isArray(parsed)) arr = parsed;
} catch {}
if (!arr.includes(id)) {
  arr.push(id);
  // Obsidian writes this file with two-space indent and no trailing newline;
  // matching it keeps a git-tracked copy from showing a diff on every save.
  fs.writeFileSync(file, JSON.stringify(arr, null, 2));
  console.log(`    added ${id}`);
} else {
  console.log(`    already enabled`);
}
NODE
done

echo "==> Done. Reload each vault in Obsidian (Cmd/Ctrl-R) to load the plugin."
