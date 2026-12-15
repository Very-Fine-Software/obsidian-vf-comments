# Example vaults

Four folders, each shaped like a small vault, with documents that carry comments. Open one as a vault in Obsidian (File → Open folder as vault) and install the plugin into it (`scripts/install-to-vault.sh examples/complex`) to see how everything renders; the unit tests in `tests/examples.test.ts` parse every comment file here and re-find every anchor, so these files are also the regression suite for the convention. Except in `custom-folders`, the comment files sit where the default settings put them: in `vfcomments/` at the vault root, mirroring each document's path.

All names are fictional: `alice` and `bo` are people, `reviewer-bot` and `summarizer-bot` are agents. Set the plugin's **Agent authors** pattern to `-bot$` to see the agent marking.

## simple

One document, two passage comments, one person and one agent. One comment is open, one resolved. It also has two comments on the document as a whole: one the person opened from the pane, which added a definition line with no marker, and one an agent wrote as a comment file alone, which nothing in the document links to. Both are listed first, under **This document**, and the strip at the top of the editor counts them.

## complex

One document with nine comments and two ordinary footnotes (`[^1]`, `[^src]`), which the plugin leaves alone. The comments cover: several replies with Markdown bodies (lists, a code block); a same-day id collision (`-2`); resolved; resolved then reopened; an older-style comment with no context around its quote whose phrase appears twice (shown as **anchor ambiguous**); a passage that was deleted along with its marker, leaving only the definition line (**anchor not found**); text somebody typed straight into a comment file above the first reply (shown as an unattributed note); a comment with no replies yet (a draft); a comment opened by an agent.

It also holds one drawing, `design/notes/topology.excalidraw.md` (open it with the Excalidraw plugin installed), with two comments that quote nothing: one has a bubble on the drawing, one is about the drawing as a whole and carries an agent's reply. Nothing in the drawing links to them except the bubble; they are found by their `doc:`.

## custom-folders

A vault whose comment files are not where the defaults put them: comments for `docs/notes/retrospective.md` live in `docs/comments/notes/retrospective.md/` (the document's path from `docs`, mirrored). To view it, open the plugin's settings and, under **Comment files and IDs**, turn on **Use custom settings**, set **Comment files go** to "Under a named parent folder", and fill the **Folder** row with `docs` and `comments`. One comment's author changed their name in the settings part way through; earlier replies keep the old name, because replies are never rewritten. One comment has no `prefix` or `suffix` at all, as one written by hand or by an older tool would.

## decisions

One document with three decision records in the shape [DECISIONS.md](../DECISIONS.md) describes, under a `## Decisions` index: D1 is open, D2 is decided (its box ticked, a Decided line appended and its heading's status word changed), and D3 is open with a comment anchored inside the record. That comment holds a question from the document's owner, a reply, and an agent's report ending in ` · fyi`, so the comment shows as FYI while the record stays open for the owner to answer. Turn on **Show tracked headings**, then open it to see the open records marked in the pane's outline, walk them with "Jump: to the next thing that needs you", and try "Comment: agree with recommendation" and "Comment: insert decision record".
