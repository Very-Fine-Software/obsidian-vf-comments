# vf-comments, format 1

_Very Fine Comments, a Very Fine Software production._

vf-comments keeps comment threads on documents in plain Markdown. A thread on a passage is two things: a **footnote reference** in the document where the comment attaches, and a **thread file** holding the conversation. No Markdown parser needs to learn anything: the marker is a footnote, and the thread is a note with frontmatter. Readers that support footnotes (GitHub, Obsidian, Pandoc, most static-site generators) show a superscript and a link to the thread; plain CommonMark shows the marker as its literal text, `[^t-k3x9p2]`, and the definition line at the end of the document still reads as a working link.

This page is the whole format: a person, or a program they point at it, can implement a reader or a writer from it alone. The VF Comments Obsidian plugin in this repository is one reader and writer, never a requirement: a document with threads and no plugin loses nothing. What the plugin does beyond the format is in [docs/reference.md](docs/reference.md).

## Format version

This is format 1, and it is frozen: a change to anything here is a new format version, and every later version keeps format-1 files readable, so nobody's files ever have to be migrated. A thread file carries no version field; a file without one is format 1. A later version that a format-1 reader would misread adds a `format:` line to the frontmatter; one that only adds what a format-1 reader ignores (rule 14) does not.

**Compatibility.** Files written before format 1 was frozen are format 1 too, and readers accept two things writers no longer produce: ids of the shape `t-YYYYMMDD-slug`, with `-2` on a clash (`t-20261107-too-formal`; rule 5), and a `seen` entry without ` · fyi` (rule 11).

## Requirements the form meets

- **Append-only.** A thread grows at the end. Nobody edits an entry they did not write.
- **Anchored by quote, not position.** A thread records the exact passage it is about, with a little context on each side (the W3C Web Annotation [TextQuoteSelector](https://www.w3.org/TR/annotation-model/#text-quote-selector)). When the passage is edited it follows its marker; when the marker is gone too it says "anchor not found", rather than attaching to whatever text now sits there.
- **Attributed and dated.** Every entry carries an author and a date to the minute.
- **Clean in every reader.** Where footnotes render, a superscript and a link; elsewhere, a short label and one short line per thread at the end of the document.
- **Standard-leaning.** Footnotes are in GitHub's Markdown, Pandoc, MultiMarkdown and Obsidian; the anchor vocabulary is the W3C's; the thread file is frontmatter plus headings.

## Grammar

Placeholders are in CAPS.

```
; in the document
marker      = "[^" thread-id "]"                   ; a footnote reference, right after the passage
footnote    = "[^" thread-id "]: " link             ; at the end of the document, one per thread
link        = "[" label "](" thread-path ")"
label       = "thread: " QUOTED-ANCHOR-SHORT         ; the passage, shortened; for readers without a plugin
thread-id   = "t-" [ YYYYMMDD "-" ] [ words "-" ] random   ; rule 5
words       = 1*( lower-alnum ) *( "-" 1*( lower-alnum ) )   ; at most 3 words, 24 characters
random      = 6( lower-alnum )                     ; at least one of them a digit
thread-path = PATH-TO-THREAD-FILE                  ; relative to the document's folder, percent-encoded

; the thread file
thread      = frontmatter NL title NL *entry
frontmatter = "---" NL
              "thread: " thread-id NL
              "doc: " QUOTED NL                      ; the document's path from the vault root
              "anchor:" NL "  exact: " QUOTED NL ["  prefix: " QUOTED NL] ["  suffix: " QUOTED NL]
                          ["  line: " 1*DIGIT NL]    ; the line the marker was on, 1-based; a hint
              [ "at:" NL 1*( "  " KEY ": " VALUE NL ) ]   ; a position in a file that is not text (Comments on any file)
              [ "pdf: " QUOTED NL ]                  ; a PDF's fingerprint when the comment was placed
              "opened: " DATE NL
              "by: " QUOTED NL                       ; the NAME that opened the thread
              "state: " ( "open" / "resolved" ) NL   ; repeats the entries (rule 1)
              *other-key                             ; kept and ignored (rule 14)
              "---"
title       = "# " QUOTED-ANCHOR                     ; or "# Comment on " FILE-NAME when exact is empty
other-key   = KEY ":" [ " " VALUE ] NL *( "  " TEXT NL )
entry       = "## " NAME " · " DATE [ " · " verb ] [ " · fyi" ] NL body NL [ edited NL ]
edited      = "<!-- edited " DATE " -->"             ; rule 12
verb        = "resolved" / "reopened"
DATE        = YYYY-MM-DD " " HH:MM                   ; the writer's local time, no time zone
NAME        = any characters but a line break, never containing " · "
```

- **Quoted values** are YAML double-quoted scalars, written as JSON strings. The frontmatter is a fixed line grammar that is also valid YAML: a reader need not accept other YAML styles (block scalars, flow mappings), but accepts a value plain or single-quoted, as an editor may rewrite it. Keys may come in any order.
- **The separator** in entry headings is ` · ` (space, U+00B7, space).
- **The link** is percent-encoded: a writer encodes at least a space as `%20` and `(` and `)` as `%28` and `%29`; a reader decodes before resolving.
- **The anchor** is the document's raw Markdown source with thread markers removed. A line break inside it is `\n` in the quoted string. `prefix` and `suffix` are the characters just before and after `exact`, up to 32 each by a writer's default; readers accept any length.
- **Dates** carry no time zone, so entries written in two time zones do not sort reliably across them; within a thread, entries are in the order written, top to bottom.

## A document with one thread

`notes/Launch plan.md`, with threads kept in one `vfcomments/` folder at the vault root (the default):

```markdown
We open the waitlist on 3 March[^t-k3x9p2], two weeks before launch. Invites go out in batches.

[^t-k3x9p2]: [thread: "on 3 March"](../vfcomments/notes/Launch%20plan.md/t-k3x9p2.md)
```

Its thread file, `vfcomments/notes/Launch plan.md/t-k3x9p2.md`:

```markdown
---
thread: t-k3x9p2
doc: "notes/Launch plan.md"
anchor:
  exact: "on 3 March"
  prefix: "We open the waitlist "
  suffix: ", two weeks before launch. Invit"
  line: 1
opened: 2026-11-07 14:02
by: "alice"
state: resolved
---

# "on 3 March"

## alice · 2026-11-07 14:02
3 March is a Tuesday. Can we open on the Monday?

## reviewer-bot/acme/model-x · 2026-11-07 14:30 · fyi
Moved to 2 March in the schedule and the press note. Nothing needed from you.

## alice · 2026-11-07 15:10 · resolved
Thanks.
```

The agent's entry ends in ` · fyi` because it needs nothing back (rule 13); alice resolved the thread with an entry, and `state:` repeats it (rule 1).

## Where thread files live

**Readers never need the folder rule.** A reader finds a passage's thread by its definition line's link, and a file's other threads (whole-file comments, a drawing's or a PDF's) by their `doc:`.

**`doc:` is the document's path from the vault root**, with `/` between folders and no leading `/`. The vault root is the folder opened as the vault, the one holding `.obsidian/`; a writer outside Obsidian looks for the nearest such folder above the document, even inside a larger repository. Files not yet in a vault (an example folder) are written as if their top folder were one.

**A writer puts a document's threads in `HOME/THREADS-FOLDER/DOC-PATH/`.**

- `THREADS-FOLDER` is `vfcomments` unless the writer is set otherwise.
- `HOME` is the vault root by default, so a vault holds one comments folder however many documents have comments. A writer may instead use the document's own folder, or the nearest folder above the document with a given name (`design/`, say, falling back to the vault root when there is none). That last layout stays valid and readers must handle it, but the reference plugin no longer offers it to a vault not already using it.
- `DOC-PATH` is the document's path from `HOME`, file name and extension included, so the comment folders mirror the vault's: `notes/old/README.md` keeps its threads in `vfcomments/notes/old/README.md/`. A path is unique, so two documents never share a folder, and the extension keeps `notes/foo.md`'s apart from a folder `notes/foo/`.

**The folder moves with its document.** A writer that renames or moves a document moves its thread folder to match, and rewrites `doc:` in its threads and the links that point at them (rule 1). Thread files found elsewhere (written under another setting) are still the document's: readers find them by link and `doc:`, and a writer may move them into place.

## Comments on any file

Any file in the vault can have threads: a Markdown document, a drawing, a PDF, an image. A thread records its position in one of three kinds, named after the W3C Web Annotation selectors; a drawing is the one exception, and keeps the position inside itself (Drawings, below).

| Kind | Stored as | Web Annotation | Status |
| --- | --- | --- | --- |
| Text | `anchor:` `exact`, `prefix`, `suffix` | TextQuoteSelector | Markdown documents |
| Point | `at:` with `page` (1-based, for a paged file), `x`, `y`: fractions of the page or image from its top-left corner, to 4 decimals | FragmentSelector (`xywh=percent:`, PDF `page=`) | PDFs |
| Time | `at:` with `t`, in seconds | FragmentSelector (media `t=`) | reserved |

A region (`w`, `h` beside `x`, `y`) and the time kind are reserved: their shape is fixed here, and no reader or writer uses them yet. The formats implemented and tested are Markdown, Excalidraw drawings and PDFs. Others may follow, or may not.

**Whole-file comments are the fallback.** A thread whose `exact` is empty is about its file as a whole, or about a position given by an `at:` the reader does not understand, which it lists as a whole-file comment. A new format therefore costs nothing in the format.

- **The thread file** lives where the folder rule puts it, its `doc:` names the file, and its anchor is `exact: ""` with no `prefix`, `suffix` or `line`. Its title line is `# Comment on FILE-NAME`, since there is no quote.
- **It is found by `doc:`**, never by a marker, so it is never an orphan. Whoever renames or moves the file rewrites `doc:` in its threads.
- **A Markdown document may carry its definition line**, with no marker in the text: `[^t-k3x9p2]: [thread: "on the whole document"](../vfcomments/notes/plan.md/t-k3x9p2.md)`. A writer that may not edit the document (someone may have it open) writes only the thread file.
- **A file can have any number of them**, each its own conversation, with its own state. One can later be moved onto a passage: the anchor gets its quote and the document its marker.

**PDFs.** A thread placed on a page carries a point `at:` and `pdf:`, the PDF's fingerprint (pdf.js's) when it was placed. When the file is later a different PDF, the position may no longer match, and a reader says so rather than moving it. Nothing is ever written to the PDF.

```
at:
  page: 3
  x: 0.6012
  y: 0.2117
pdf: "5f1d2c3b4a5968778695a4b3c2d1e0f9"
```

**Drawings.** An [Excalidraw](https://github.com/zsviczian/obsidian-excalidraw-plugin) drawing (`NAME.excalidraw.md`) keeps a thread's position inside the drawing, so that it follows its shape: a **bubble**, one element whose link is the thread file (`[[path/to/THREAD-ID]]`) and whose `customData` is `{"vfComments": {"thread": "THREAD-ID"}}`, plus `"anchor": {"shape": "ELEMENT-ID"}` when it follows a shape. The thread file is the thread; the bubble only points at it. A thread with no bubble is a comment on the whole drawing, and a drawing never carries definition lines. A writer that cannot edit drawings writes the thread file and nothing else.

## Rules

1. **Append-only.** New entries go at the end of the thread file; entries and the title line are never rewritten, except as rule 12 allows. The frontmatter may change in two ways. **`state:`** repeats the entries: a thread is resolved when its last entry carrying a verb is `resolved`, and open otherwise. A writer that appends an entry sets `state:` to match, and when the two disagree, the entries win. **`doc:` and `anchor:`** may be rewritten as repair after a move or by re-anchoring on new words. When a thread file moves, a link in an entry that no longer reaches its target (an image pasted into the entry) may have its destination rewritten, and nothing else in the entry. A thread that no document points at any more may be deleted whole by a person; that is removing a thread, not editing one.
2. **The body carries conclusions; the thread carries the conversation.** When a thread resolves, the sentence it hangs on may be rewritten to state the outcome. The footnote stays as the audit link.
3. **Anchor by quote.** `exact` is re-found in the document on every read, told apart by `prefix` and `suffix` when the passage repeats; a run of spaces and tabs in the context matches a run of any length. `line` is a hint that goes stale: it decides between passages the context cannot tell apart, and is where to look when the quote is gone. When `exact` is gone but the thread's marker remains, the passage was edited: the thread stays on the text just before the marker, and a reader shows that it was edited since. The thread file is not rewritten. Only when neither `exact` nor its marker is in the text is the thread "anchor not found".
4. **Markers never sit in headings.** A marker in a heading changes the heading's text, breaks links to it and shows in outlines. A writer asked to comment on a heading makes it a comment on the whole document instead, and may quote the heading in the first entry.
5. **Ids end in six random characters.** A new id is `t-`, then optionally the date it was opened (`YYYYMMDD-`), then optionally up to three words of the passage (lowercase ASCII letters and digits, joined by `-`, at most 24 characters), then six characters from `[a-z0-9]` with at least one digit: `t-k3x9p2`, `t-20261124-k3x9p2`, `t-dog-was-lazy-k3x9p2`. The random six alone keep two machines from picking the same id before they sync; a writer that sees its fresh id already in use draws again. The words are a label for people and never updated or read. **Recognising an id:** a footnote label is a thread id when it starts `t-`, holds only `[a-z0-9-]`, and ends in six letters and digits, at least one a digit, after `t-` or `-`. An id without a date could also be an author's own footnote label, so it counts as a thread only when its definition links to a file named `ID.md`. `[^t-review]` and `[^t-1]` are never threads.
6. **A thread is a note.** Searchable, linkable and queryable with no plugin. Any reader parses the frontmatter and the `## ` headings.
7. **Zero entries is a draft.** A writer may create the thread file before the first entry is typed, so the anchor is captured at once; a file with a frontmatter and a title but no entries is a thread being written.
8. **Text outside the grammar is kept.** Text between the title line and the first entry is an unattributed note: readers show it, nothing rewrites it. A `## ` line that is not `## NAME · DATE` is ordinary text. So no line of an entry's body may itself read as an entry heading: a writer quoting one puts a backslash before it, `\## alice · 2026-11-07 14:02`.
9. **Names are labels.** An author changing their name does not change earlier entries; the file is the record of who signed what, when. Agents sign as `handle/family/model` (`reviewer-bot/acme/model-x`): a stable handle for the role, then the model family and model, which may change. People sign with a bare handle. The format carries no human-or-agent flag.
10. **Markers and definitions are outside code.** Only `[^id]:` at the start of a line is a definition; a marker followed by a colon mid-line is still a marker. A `[^t-…]` in a fenced code block (` ``` ` or `~~~`, closed by the same character at least as long, or running to the end of the document) or an inline code span is example text. A writer adding a definition puts it after the last definition outside code.
11. **`seen` is an acknowledgement.** An entry with no verb whose whole body is `seen` says its author read the thread, and nothing more. It is never an answer or an approval, whatever the entry above it proposed. It is written as an FYI entry (rule 13).
12. **An author may edit their own last entry until someone replies.** Only the thread's last entry, only by the name that signed it, and not a resolve, reopen or `seen` entry. The edit replaces the body and ends it with one `<!-- edited DATE -->` line (a later edit replaces the line). Once anyone has replied, the entry is fixed. Agents do not edit, so that comments stay as written.
13. **` · fyi` says nothing is needed.** An entry heading may end in ` · fyi` (`## NAME · DATE · fyi`, or `· reopened · fyi`) when the entry records something or reports work done and asks nothing of the reader. It counts only on the thread's last entry: an entry without it is waiting on whoever reads it. It never changes the state and never resolves; it is never written on a resolving entry, and readers ignore it there.
14. **Unknown frontmatter keys are kept and ignored.** A reader ignores a key it does not know; a writer that edits the frontmatter rewrites only the lines it changes. A thread may be **carried** to another document by copying it: a new id, `doc:` set to the new document, every entry kept as written. The original stays as it is, apart from an ordinary entry pointing at the copy if wanted.
15. **A writer touches only real thread files.** A link, a `thread:` line or a `doc:` line can be written by anyone, so before writing to, moving or deleting a file as document D's thread X, a writer checks, at the moment of the write, that it is a Markdown file named `X.md` inside a comments folder, whose `thread:` is X and whose `doc:` is D. It leaves any other file alone, and deletes a folder only when it is a comments folder, or inside one, and empty.

## Mapping to the W3C Web Annotation model

Positions map as the table in Comments on any file shows. The rest:

| Here | Web Annotation |
| --- | --- |
| `doc` | the target `source` |
| first entry's author and date | `creator`, `created` |
| later entries | annotations with `motivation: replying` |
| `state` | no direct equivalent (an application-level flag) |

A JSON-LD export is a straightforward later addition; the files already carry every field it needs.

---

This specification is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): anyone may copy, adapt and build on it, implement it, or write their own version of it, with credit. The plugin's code is under the MIT licence in [LICENSE](LICENSE).
