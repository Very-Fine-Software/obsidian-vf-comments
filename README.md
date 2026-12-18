# VF Comments

_Very Fine Comments, a Very Fine Software production._

**[Add to Obsidian](https://community.obsidian.md/plugins/vf-comments)** · **[Read or implement the spec](https://github.com/Very-Fine-Software/obsidian-vf-comments/blob/main/SPEC.md)**: vf-comments is a general format for comments on Markdown that any editor or tool can read and write; this plugin is one implementation of it.

![A document with the comments pane open beside it](docs/screenshot-pane.png)

## What's all this then?

VF Comments ("Very Fine Comments") is a plugin to add comments to Markdown (and Excalidraw and PDF) documents in Obsidian, kept as plain Markdown in the vault.   It is an implementation of a more general prospective "vf-comments" spec (see [SPEC.md](SPEC.md)).

Each comment is a footnote reference in the document plus one Markdown file holding the conversation, so any Markdown reader can follow it. [SPEC.md](SPEC.md) has the format and its rules; [examples/](examples/) has small vaults you can open to see every case.

## [...and why?](https://www.youtube.com/watch?v=5Bcw8Lpo36g)

I started building this because I wanted a way to easily mark up documents with comments in a way that was "just Markdown", and I couldn't find anything that suited my needs, so decided to roll my own. 

As I developed it, I realized it was very useful for several different purposes:

* Interacting with multiple collaborators on a document, a la a Word or Google Doc.
* Adding comments/to-do's to your own work in a simple, easy to manage way (I use this for writing and other creative documents).
* **Interacting and collaborating with Agents/LLMs on Markdown Documents.**

That last has been the killer feature for me, as it enables ongoing work through conversations with an Agent in Markdown documents (specs, plans, etc) in a very clean fashion.  I am hoping it will be useful for others, too.

See [How does it work?](#how-does-it-work) and [Details](#details) below for more.

## Contents

- [Install](#install)
- [First run](#first-run)
- [How does it work?](#how-does-it-work)
- [Details](#details)
- [Excalidraw / PDFs](#excalidraw--pdfs)
- [Tracked headings](#tracked-headings)
- [Moving, copying and deleting](#moving-copying-and-deleting)
- [Working with AI agents](#working-with-ai-agents)
- [Disclosures](#disclosures)
- [Contributing, license and credit](#contributing-license-and-credit)

## Install

### From the community plugin list

Open [VF Comments in Obsidian's community directory](https://community.obsidian.md/plugins/vf-comments) and choose **Add to Obsidian**, or search for it under Settings → Community plugins → Browse.

### With BRAT

1. Install and enable the [BRAT](https://github.com/TfTHacker/obsidian42-brat) community plugin.
2. In BRAT's settings, choose **Add beta plugin** and enter `Very-Fine-Software/obsidian-vf-comments`.
3. Enable **VF Comments** under Settings → Community plugins.

BRAT installs from this repository's GitHub releases and keeps the plugin up to date.

### By hand

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/Very-Fine-Software/obsidian-vf-comments/releases/latest).
2. In your vault, put them in `.obsidian/plugins/vf-comments/`.
3. Reload Obsidian and enable **VF Comments** under Settings → Community plugins.

Desktop only for now: on a phone or tablet the plugin stays off unless you turn on **Run on this phone or tablet (experimental)** in its settings on that device. That switch is why the plugin is not marked desktop-only.

### VF Comments Settings
The plugin is highly configurable - we've tried to assign sensible defaults everywhere, but since that just means "sensible to me", YMMV.  I'm not going to go through every setting below in the hopes that they are mostly self explanatory, but will hit on a few key ones in "First run".

## First run

### Set your name

Open Settings → VF Comments and fill in **Your name**, which will be used for your comments (and for the plugin to work out things that are waiting for your response).  If you post before setting it, the plugin will ask for it.

### Assign the suggested hotkeys

VF Comments ships with no default hotkeys, per Obsidian guidelines. In its settings, under **Hotkeys**, press **Assign suggested hotkeys** to bind the defaults:

| Key                  | Command                                  |
| -------------------- | ---------------------------------------- |
| Cmd/Ctrl-Shift-M     | Comment: new comment on the selection    |
| Cmd/Ctrl-Shift-;     | Jump: to the next thing that needs you       |
| Cmd/Ctrl-Shift-Enter | Comment: mark the current comment seen   |

You can pop up VF Comment hotkeys from the VF Comments settings pane as well to see all assignable commands.

By default in the Comments field, Enter is a newline and Cmd/Ctrl-Enter posts.  This can be changed in the settings with **Post a comment or reply with** (rather than Hotkeys).

### Open the comments pane

Click the speech-bubble icon in the ribbon, or run **Comment: open the comments pane** from the command palette. The pane follows the active document.

## How does it work?

VF Comments uses footnotes[^1] to connect to a set of Markdown comment files that sit inside your vault (location/layout configurable in settings). The comments pane reads those, and can also mark headings in the document that ask something of you (see [Tracked headings](#tracked-headings), below).

Because every comment is just a Markdown file, people and AI agents can read and write the same comments, and they travel with your vault to every machine it syncs to.

From here, you can just start using it, but if you are interested here are some...

## Details

- **_Restrictions_**: Comments can't go on heading lines, so the command will offer a "Whole Document" comment instead. (They do work inside table cells, but can be a bit finicky. There may be other finicky formatting items, let us know if so.)
- _Undo_: one undo removes both the reference and its link line (creating a comment is atomic).
- _Images_: the comment box can accept pasted/dropped images.  You can say where these are saved in Settings (by default they go next to the comment file).
- _Navigation_: 
	- Click a card to jump to its passage and highlight it. 
	- Cmd/Ctrl-click a highlighted passage in the editor to open its comment. 
	- There are other navigation options, many hotkey-able.
- _Settings_: has a lot of other configurable stuff, mostly documented there.

### "What do I actually need to look at?"

VF Comments tries to highlight places you actually need to do something, and keep places you don't out of the way. There are a number of tools around this:

* You can jump to the next "Needs you" item using the pane's jump button or a keystroke.  What counts as "Needs you" is configurable in Settings (**Needs you scope**). 
* VF Comments has a function called "Tracked headings" which allows for certain kinds of headings to be highlighted and be jumped to in the same fashion.  See [Tracked headings](#tracked-headings), below.

### Comment actions and states

In general, any action taken on a comment is kept as a reply in its comment file, so the pane can display it (and history is clear). Each comment will show the state it is in, usually indicating "[whose turn is it](https://youtu.be/yJbMdo0NyQw?t=96)". Actions and states include:

- **open**: the last reply is yours (or there is none yet).
	- Note that cancelling the first comment after opening it also deletes the (still empty) comment file.
- **review**: the last reply is someone else's. It is waiting on you.
- **fyi**: the last reply is someone else's and marked FYI. Nothing is needed from you; the comment can likely be resolved. Mostly for AIs replying but not resolving, but **FYI** also posts your reply like this.
- **Mark seen** appends an FYI reply marking the comment as seen (so that the previous commenter - human or AI - knows you read it, but doesn't currently require further action).
- **resolved**: the comment is done. You can **Resolve** or **Reopen** a comment at any time.
- **⚠ problem**: this usually indicates a comment that has lost its place for some reason. The card says what is wrong and offers the fix where there is one (restoring a missing link line, putting back a missing reference).

The pane header shows a count bubble for each state. Click one to jump to the next comment in that state (Shift-click: previous); Cmd/Ctrl-click shows or hides that state; Cmd/Ctrl-Option/Alt-click hides the other states, and again brings them back.

## Excalidraw / PDFs

VF Comments allows commenting on [Excalidraw](https://community.obsidian.md/plugins/obsidian-excalidraw-plugin) diagrams and PDFs. You can comment on the entire diagram, or drop a comment bubble in a specific location. (Note that these are both a [little experimental](https://youtu.be/FnblmZdTbYs?t=12).)

## Tracked headings

Tracked headings are headings in a document that ask something of you: a decision to make, or work to look at. Turn on **Show tracked headings** in Settings, and the pane marks them in its outline and counts them, and the jump button stops on them. Tick a box under one, or end it with a word such as "decided", to close it.

The default kind of tracked heading is the **Decision Record**, a format VF Comments ships with (a heading such as "D3. Where it lives · open", with options to tick below it), along with instructions you can hand to AI agents so they write them. You can use your own format instead: the words and regular expressions that match each state are in Settings.

See [DECISIONS.md](DECISIONS.md) for details.

## Moving, copying and deleting

- **Moving a document** inside Obsidian brings its comments along.  If it was moved some other way (a file manager, a script, a sync), the pane says the comments point at the old location and offers **Repair**.
- **Moving a comment** to a different passage: select the new passage, then **Move to the selection** in the card's **…** menu.
-  **Delete comment…**: in the card's **…** menu removes its marker and moves its file to the trash.
- **"Copy without comments"**: in the editor's right-click menu (or **Copy document without comments** in the pane's **…** menu) copies the selection, or the whole document, with the comment markers and link lines taken out.
- **Copying a note**: the copy shows the original's comments read-only, so it can't change or take them. **Fork to this note** in the card's **…** menu gives the copy its own.

The pane's other buttons do other stuff.  Mouse over them for details. 

## Working with AI agents

**Agent instructions** (see the pane's **…** menu, or Settings) writes the format's rules, with your folder names, into `AGENTS.md` at the vault root between two marker comments, so agents such as Codex and Claude Code reply in the right shape.

## Disclosures

- No network access and no telemetry: nothing leaves your vault.
- **Agent instructions** writes a marked block into `AGENTS.md` at the vault root, and changes nothing outside the markers. **Add to CLAUDE.md** appends `@AGENTS.md` to `CLAUDE.md` or `CLAUDE.local.md`, only when you press it.
- **Hide comment files from search** adds the comments folder to Obsidian's Excluded files (Settings → Files and links). A new vault gets this on first start; an existing one is asked once. Obsidian has no public way to change that list, so the plugin uses the one Obsidian's own settings use (`vault.setConfig`).
- **Hide comment files from Claude Code** writes `.claude/vf-comments-file-suggest.py` and one entry in `.claude/settings.local.json` in the vault, only when you turn it on.
- Deleting a comment, and moving comment files, send comment files, their pasted images and emptied comment folders to the trash (wherever Obsidian's Deleted files setting puts them).

## Contributing, license and credit

Issues and pull requests are welcome at [Very-Fine-Software/obsidian-vf-comments](https://github.com/Very-Fine-Software/obsidian-vf-comments). This is a side project, so replies can be slow; best effort, no promises on timing. To build: `npm install`, then `npm run build`; `npm run validate` type-checks, runs the tests and builds.

MIT license, copyright Very Fine Hat LLC. See [LICENSE](LICENSE). The format specification ([SPEC.md](SPEC.md)) and its companion convention ([DECISIONS.md](DECISIONS.md)) are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

*Very Fine Comments, a Very Fine Software production (Built by VFS using AI tools).*

[^1]: Apologies if you use footnotes heavily for other things - this may make commenting in those documents a bit messy.  But after a bunch of testing different approaches, this came out on top as the cleanest and least obtrusive approach.
