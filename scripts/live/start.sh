#!/usr/bin/env bash
# Run this checkout's build in a real Obsidian without touching any real vault:
# a throwaway vault and a throwaway Obsidian profile under a scratch directory,
# with the DevTools port open so scripts/live/drive.mjs can drive it.
#
#   scripts/live/start.sh [--profile DIR] [scratch-dir]   (default: $TMPDIR/vfc-live)
#
# --profile DIR (or VFC_LIVE_PROFILE) makes the scratch vault look like a real
# one: the theme, community plugins, config and snippets that DIR describes
# (format in scripts/live/profile.mjs). Plugins and themes are downloaded
# through Obsidian's own installer the first time and cached under
# ${XDG_CACHE_HOME:-~/.cache}/obsidian-live-profile, so a first start takes a
# minute or so and later ones a few seconds.
#
# Obsidian runs until stopped: Ctrl-C, or kill the pid the "ready" line prints
# (or this script's own pid). The separate --user-data-dir matters: Obsidian's
# normal profile is never opened, so no vault registry appears for other tools
# to find on a host where Obsidian is not otherwise used.
set -euo pipefail

repo="$(cd "$(dirname "$0")/../.." && pwd)"
live="$repo/scripts/live"
profile="${VFC_LIVE_PROFILE:-}"
if [ "${1:-}" = "--profile" ]; then
  [ -n "${2:-}" ] || { echo "start.sh: --profile needs a directory" >&2; exit 2; }
  profile="$2"; shift 2
fi
scratch="${1:-${TMPDIR:-/tmp}/vfc-live}"
port="${VFC_LIVE_PORT:-9333}"
app="${OBSIDIAN_APP:-/Applications/Obsidian.app/Contents/MacOS/Obsidian}"
vault="$scratch/vault"

[ -x "$app" ] || { echo "start.sh: no Obsidian at $app (set OBSIDIAN_APP)" >&2; exit 1; }
for f in main.js manifest.json styles.css; do
  [ -f "$repo/$f" ] || { echo "start.sh: $f missing; run npm run build first" >&2; exit 1; }
done
if [ -n "$profile" ] && [ ! -f "$profile/profile.json" ]; then
  echo "start.sh: no profile.json in $profile" >&2; exit 1
fi
own_id="$(node -p 'require(process.argv[1]).id' "$repo/manifest.json")"
plugin="$vault/.obsidian/plugins/$own_id"

mkdir -p "$scratch/profile" "$plugin" "$vault/design/notes"
cp "$repo/main.js" "$repo/manifest.json" "$repo/styles.css" "$plugin/"
# Seed a name only, stamped with the current settings version so the vault
# gets a new install's defaults, not the migration an old vault gets.
settings_version="$(grep -o 'SETTINGS_VERSION = [0-9]*' "$repo/src/obsidian/settings.ts" | grep -o '[0-9]*$')"
[ -f "$plugin/data.json" ] || echo "{\"author\":\"Tester\",\"settingsVersion\":${settings_version:-0}}" > "$plugin/data.json"
printf '["%s"]\n' "$own_id" > "$vault/.obsidian/community-plugins.json"
if [ ! -f "$vault/design/notes/report.md" ]; then
  cat > "$vault/design/notes/report.md" <<'DOC'
# Report

Intro paragraph with some words to comment on.

## Table

| # | Item | Notes | Your call |
|---|---|---|---|
| 1 | First item | Probably a skip-back interval. | |
| 2 | Second item | The daemon already has this shape. | |

## After

Closing paragraph.
DOC
fi
if [ -n "$profile" ]; then
  node "$live/profile.mjs" prepare "$profile" "$vault" "$own_id"
fi
printf '{"vaults":{"vfclive000000001":{"path":"%s","ts":%s000,"open":true}}}\n' \
  "$vault" "$(date +%s)" > "$scratch/profile/obsidian.json"

echo "start.sh: starting Obsidian on $vault, DevTools port $port (a few seconds; longer when plugins have to download)"
"$app" --user-data-dir="$scratch/profile" --remote-debugging-port="$port" &
obsidian=$!
trap 'kill "$obsidian" 2>/dev/null; exit 0' INT TERM

for _ in $(seq 1 120); do
  kill -0 "$obsidian" 2>/dev/null || { echo "start.sh: Obsidian exited before its DevTools port opened" >&2; exit 1; }
  curl -s "http://127.0.0.1:$port/json/list" 2>/dev/null | grep -q '"app://' && break
  sleep 0.5
done

if VFC_LIVE_PORT="$port" VFC_LIVE_VAULT="$vault" VFC_LIVE_OWN_ID="$own_id" VFC_LIVE_PROFILE="$profile" \
  node "$live/drive.mjs" "$live/finish-start.mjs"; then
  echo "start.sh: ready. Obsidian pid $obsidian, DevTools port $port."
else
  echo "start.sh: Obsidian is up (pid $obsidian) but the finishing step failed; see the ERR line above." >&2
fi
wait "$obsidian"
