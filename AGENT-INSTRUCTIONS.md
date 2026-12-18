# VF Comments: instructions for agents

_Generated from `src/core/agent-note.ts` by `npm run agent-instructions`. Do not edit by hand: change the code and generate it again._

These are the instructions the VF Comments plugin writes into a vault's `AGENTS.md`, at its default settings. Give them to any agent or script that reads or writes comment threads, with or without the plugin: copy the block below, from its first marker line to its last, into the agent's instruction file (`AGENTS.md`, or whatever file your agent reads). The plugin replaces only what is between the two markers, so text around them is yours.

- **The thread format** is everything above the heading "Beyond the thread format". It follows [SPEC.md](SPEC.md) and is all an agent needs to read and write comments.
- **Beyond the thread format** holds the plugin's own conventions: decision records and tracked headings ([DECISIONS.md](DECISIONS.md)). The plugin writes it only while its Show tracked headings setting is on (off in a new vault); leave it out if your documents do not use them.
- **The settings it assumes** are the defaults: comment threads in one `vfcomments/` folder at the vault root, mirroring each document's path; new thread ids `t-xxxxxx`; an agent that has done what a comment asked replies FYI and leaves resolving to the reader. In Obsidian, the plugin's Settings → Agent instructions writes the same text filled from your settings instead.
- **Linking to a comment**, after the block, says how to build a link that opens a comment in Obsidian. The plugin does not write it into a vault; copy it too if your agent hands people links to comments.

<!-- vf-comments:begin -->
## Comment threads (VF Comments)

Documents in this vault carry comment threads as plain Markdown. A footnote reference `[^t-xxxxxx]` in the text marks where a thread attaches; the matching definition at the end of the document links to the thread file; the thread file holds the conversation. A `[^t-…]` inside a fenced code block or inline code is example text, not a thread: never add a definition after one. Threads live in `vfcomments/<document path>/` under the vault root (so `notes/plan.md` keeps its threads in `vfcomments/notes/plan.md/`): the document's path from there, file name and extension included, so the comment folders mirror the vault's. When you rename or move a document, move its thread folder to match and rewrite `doc:` and the links to the thread files.

When you read a document, read its threads, whatever their state: the thread files its footnote definitions link to, and any other thread file whose `doc:` is the document (a comment on the whole document has no marker). They are the conversation about it, including questions addressed to you. Write only to a real thread file: one named `<id>.md` inside a `vfcomments` folder, whose `thread:` is that id and whose `doc:` is the document. If a definition links to any other file, do not write to it.

To reply, append to the thread file. Never edit or delete an existing entry, never reorder, never rewrite the title line. In a thread file, the only in-place edits allowed are the frontmatter's `state:` (flipped by an entry carrying `resolved` or `reopened`), and `doc:` or `anchor:` when repairing after a move. An entry is exactly:

```
## YOUR-NAME · YYYY-MM-DD HH:MM
Your text, any Markdown, as many paragraphs as needed.
```

If a line of your text would itself read as an entry heading (quoting one, say), put a backslash before it (`\## NAME · YYYY-MM-DD HH:MM`) so it stays part of your entry.

Separate one entry from the next with one blank line. Inside an entry heading, the separator between its parts is space, U+00B7 middle dot, space (` · `). Add ` · resolved` or ` · reopened` after the time to change the thread's state, and set `state:` in the frontmatter to match (the entries decide; `state:` repeats them).

YOUR-NAME is your signature, the same everywhere you write it (entry headings and a new thread's `by:`): `handle/family/model`, a stable handle for the role you play in this vault, then your model family and model, for example `reviewer-bot/acme/model-x` or `helper-bot/globex/model-y`. Use the same handle every time; the family and model may change. People sign with a bare handle.

An entry that ends in a line `<!-- edited YYYY-MM-DD HH:MM -->` was edited by its author after posting, which is allowed only until someone replies; do not edit entries yourself.

An entry whose whole body is the word `seen` acknowledges that its author read the thread and nothing more: it is never an answer or an approval, so do not act on it as one. Its heading usually ends in ` · fyi` (older ones lack it and mean the same). Do not write one yourself; reply, or leave the thread alone.

When your entry needs nothing from the reader (it records something, acknowledges a request, or reports that the work is done, and asks for no reply), end its heading with ` · fyi`: `## YOUR-NAME · YYYY-MM-DD HH:MM · fyi`. Readers then see the thread as for their information instead of waiting on them. Leave it off whenever you ask, propose or need a decision, and when you answer a question the reader asked or tell them anything they will act on: an entry without it waits on the reader, and needs no other mark to say so. It counts only on the thread's last entry, does not change `state:` and never resolves the thread by itself. Never combine it with ` · resolved`; with ` · reopened` it goes last (`· reopened · fyi`).

When you have done what a comment asked, reply with an entry marked ` · fyi` that says what you did, and leave the thread open: resolving it is the reader's call.

To open a thread on a passage, create `vfcomments/<document path>/t-xxxxxx.md` in the mirrored folder described above (the document's path below the comment home, file name and extension included), where `xxxxxx` is six random lowercase letters and digits with at least one digit (draw again if that file already exists):

```
---
thread: t-xxxxxx
doc: "<vault-relative path of the document>"
anchor:
  exact: "<the passage, copied exactly>"
  prefix: "<up to 32 characters just before it>"
  suffix: "<up to 32 characters just after it>"
opened: YYYY-MM-DD HH:MM
by: "YOUR-NAME"
state: open
---

# "<the passage, copied exactly>"

## YOUR-NAME · YYYY-MM-DD HH:MM
Your first entry.
```

The prefix and suffix are the characters right before and after the passage in the document, up to 32 each, across line breaks (written `\n` inside the quotes); shorter only at the start or end of the document. They tell a repeated passage apart.

Then put `[^t-xxxxxx]` immediately after the passage in the document (never inside a heading line, never replacing the words) and add, at the end of the document, `[^t-xxxxxx]: [thread: "<passage, shortened>"](<path to the thread file relative to the document's folder>)`. In that path, write a space as `%20`, and `(` and `)` as `%28` and `%29`: the link breaks otherwise. Ordinary footnotes (`[^1]`, `[^note]`) are not threads. A thread id starts `t-` and ends in six letters and digits with a digit among them; a footnote with such an id and no date (`[^t-k3x9p2]`) marks a thread only when its definition links to the thread's own file, `<id>.md`. Older ids (`t-YYYYMMDD-…`) are threads too: read them, never rename them.

To comment on a document as a whole rather than a passage (notes on a file you have not read through, a question about the whole plan), write the same thread file with `exact: ""` and no `prefix`, `suffix` or `line`, and `# Comment on <document name>` as its title line. That file alone is the comment: it is found by its `doc:`. A definition line is optional: if you may edit the document, also add one at the end, with no marker in the text: `[^t-xxxxxx]: [thread: "on the whole document"](<path to the thread file relative to the document's folder>)`. If someone may have the document open, write only the thread file. When you read a document, its whole-document comments are the thread files whose `doc:` is the document and whose `exact` is empty, with or without a definition line.

A drawing (an Excalidraw file, `<name>.excalidraw.md`) has no passage and no footnotes. Its threads are the thread files whose `doc:` is the drawing, in its own folder like any document's (`vfcomments/…/<name>.excalidraw.md/`): read them with the drawing. To comment on a drawing, write the same thread file with `exact: ""` and no `prefix` or `suffix`, and `# Comment on <name>` as its title line. Never edit the drawing itself to do it: no marker, no definition line, no bubble. When you rename or move a drawing, rewrite `doc:` in its threads and move their folder to match.

A PDF is commented on the same way: its threads are the thread files whose `doc:` is the PDF (`vfcomments/…/<name>.pdf/`), each with `exact: ""` and `# Comment on <name>.pdf` as its title line. A comment placed on a page also has an `at:` block (`page:`, then `x:` and `y:` as fractions of the page's width and height from its top-left corner) and `pdf:`, the PDF's fingerprint when it was placed. Leave `at:` out to comment on the PDF as a whole. Never write to the PDF. When you rename or move a PDF, rewrite `doc:` in its threads and move their folder to match.

### Beyond the thread format

The rest are conventions of the VF Comments plugin, used in this vault alongside the thread format: decision records and tracked headings.

#### Decision records

A decision record is a heading `### Dn. Title · open` followed by a `**Question:**` line, numbered `**Options:**`, a `**Recommended:**` line (the option and why, and why not the others), and, as its last lines, two boxes: `- [ ] do as recommended` and `- [ ] decline`. Write new records in that shape, with a blank line between labelled lines.

A record's answer is its ticked box together with every thread anchored inside the record (on a passage between its heading and the next heading at the same or a higher level). Read all of those threads before acting on a tick: they may qualify it. A ticked `decline` with nothing saying what to do instead means ask the owner.

To record a decision, append `**Decided YYYY-MM-DD:** option N (owner: "their words") · any deviation and why` below the boxes and change the heading's `· open` to `· decided YYYY-MM-DD`. Never rewrite or delete the record's earlier lines, so the record and the decision both stay visible.

#### Tracked headings: open, review, FYI, closed

A tracked heading is a heading in a document that asks the reader for something or tells them something. Its state is the word after the heading's last ` · `, and it means exactly this:

- **Open** (`### D3. Title · open`): you need the reader's decision before going on. Write it as a decision record (below the heading: question, options, recommendation, the two boxes). This is the only state that waits on the reader.
- **Review** (`## Title · review`): you did this, and the reader should know, because it is complicated, interesting or debatable. It blocks nothing: the work is done and you carry on.
- **FYI** (`## Title · fyi`): you did this. Nothing more is meant, and nothing is needed. A call you made on your own, for the reader to correct only if they care, is FYI too: `· bet` says that.
- **Closed**: decided, or seen by the reader.

Choose by what you need from the reader, not by how important the work feels. If you need a decision, write an open heading, never a review heading: neither review nor FYI is ever a question, and you never wait for one to be looked at. When you report work in a document (a log of what you did, a day's section, a finished step), end the heading with ` · review` when the reader should look at it and ` · fyi` when it is only for the record. The mark goes on headings only, after the heading's last ` · `; words after it on the same heading are allowed (`### D3. Title · decided 2026-11-18`).

Under a review or FYI heading you may put one box, `- [ ] seen`, for the reader to tick. A ticked box anywhere under a tracked heading closes it. Closing a review or FYI heading is the reader's to do: never tick that box or change the heading's word yourself.
<!-- vf-comments:end -->

## Linking to a comment

To hand someone a link that opens a comment in Obsidian, build:

```
obsidian://vf-comments?vault=<vault name>&thread=<thread id>
```

- **vault** is the vault's name as Obsidian shows it (the name of the vault's folder), URL-encoded: a space is `%20`, not `+`.
- **thread** is the thread's id, the `thread:` in its file's frontmatter (and its file name without `.md`), such as `t-k3v9qa`. Never a path.

For a vault named "My Notes": `obsidian://vf-comments?vault=My%20Notes&thread=t-k3v9qa`.

The link opens the document the comment is on, in whichever window holds it, with the comment's card focused in the comments pane. It needs the VF Comments plugin in the vault that opens it; the link only navigates and changes nothing. In the plugin, a card's menu has "Copy link to comment", which builds the same link.
