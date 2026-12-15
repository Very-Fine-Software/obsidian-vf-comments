# AGENTS

Durable context for tools and agents working in this repository. Read this, then `README.md`, then `SPEC.md`. `DECISIONS.md` describes the two companion conventions beside the spec: items (headings in one of four states: open, review, FYI, closed) and the decision-record format the open-item defaults, "Comment: agree with recommendation" and "Comment: insert decision record" are built around.

## Project

- Repo: `obsidian-vf-comments` (this repository); written as a public, general-purpose plugin
- Plugin name: `VF Comments`
- Plugin id: `vf-comments` (the GitHub repo name and the plugin id differ on purpose)
- Scope: comment threads on Markdown documents as plain Markdown (footnote marker + thread file), with an Obsidian plugin that makes them behave like document comments while editing

## Guardrails

- `SPEC.md` is the contract. A change to the grammar is a change to every file already written in it; prefer additions that older readers ignore.
- The convention must keep working with the plugin absent. Never make a reader depend on plugin-only state.
- Append-only: the plugin never edits an existing entry's words. The in-place writes to a thread file are the `state:` line, `doc:` and `anchor:` as repair (SPEC rule 1), and, when the file moves, the destination of a link in an entry that would otherwise no longer reach its file.
- Markers go after the selected words, never replace them, and never into a heading line.
- `examples/` is part of the test suite (`tests/examples.test.ts` parses every thread there and re-finds every anchor); a change to the grammar updates the examples in the same commit.
- Nothing is written with no author: the plugin asks for a name first and aborts the action if none is given.
- Anchors are computed and re-found on text with the markers stripped (`stripMarkers` in `src/core/footnotes.ts`).
- A drawing's threads are found by their `doc:`, never through the drawing: the bubble is a pointer and may be gone. Nothing is ever written into a drawing's Markdown; bubbles go through the Excalidraw plugin's own API, and `src/obsidian/drawing-bridge.ts` is the only file that touches it.
- A PDF is never written, read as text, moved or trashed by the plugin: its threads are found by their `doc:`, a bubble's place is `at:` (page and fractions) in the thread file, and `mayEditDocumentText` in `src/core/pdf.ts` guards every edit of a document's text (`tests/pdf.test.ts` holds `main.ts` to it). `src/obsidian/pdf-bridge.ts` is the only file that touches Obsidian's PDF viewer internals, through `pdfInternals`, which answers null when anything is missing.
- Nothing in this repository names a specific person, machine, vault or path outside the examples in `SPEC.md`; it is written as a public, general-purpose plugin.
- No network, no index, no state outside the vault's files.

## Layout

- `src/core/` — the convention as pure TypeScript, no Obsidian imports; this is what `tests/` cover.
- `src/obsidian/` — CodeMirror extension (`editor-ext.ts`), the pane (`pane-view.ts`), settings.
- `main.ts` — the plugin class: commands, file writes, anchor reveal.
- `tools/excalidraw-fix-ids.mjs [--apply] FILE...` — gives every element of a drawing an 8-character id so the Excalidraw plugin can pair its Text Elements lines (dry run by default). Drawings written by scripts with shorter ids break the first time a bubble or any native element is added.
- `scripts/install-to-vault.sh VAULT` — build and install into one named vault; it never scans for vaults.

## Commands

- `npm install`
- `npm run dev` / `npm run build`
- `npm run check` (tsc) · `npm run test` (node:test over `build-tests/`) · `npm run validate` (all three plus a production build)
- `npm run install:vault -- /path/to/vault`

`main.js` is a release artifact and is not committed. The settings tab shows the installed build as `<version> · build <count> · <time> · <sha>`: the version is manifest.json's, read at runtime; the rest is baked by `esbuild.config.mjs` from git (`+` on the sha means a dirty tree).

## Release

1. `npm version <x.y.z> --no-git-tag-version`: bumps `package.json` and `package-lock.json`, and its `version` script mirrors the version into `manifest.json` and `versions.json`. Without the flag npm would tag `v<x.y.z>`, which the Release workflow rejects.
2. `npm run validate`, then commit the four files as `chore: <x.y.z>` and push.
3. Tag the commit with the bare version and push the tag: `git tag <x.y.z> && git push origin <x.y.z>`. The Release workflow checks that the tag equals the manifest version, then builds and attaches `manifest.json`, `main.js` and `styles.css` to a GitHub release of that name.
4. The community directory: the first submission is made at community.obsidian.md (sign in with an Obsidian account, connect GitHub, add the repository). After that the directory reads `manifest.json` at the head of the default branch and installs from the release whose tag equals its version, so later releases need only steps 1 to 3.
