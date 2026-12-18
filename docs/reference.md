# VF Comments reference

The overview, a first comment and installing are in [README.md](../README.md). This page describes every feature in detail.

- [The comments pane](#the-comments-pane)
- [States: review, open, FYI, resolved](#states-review-open-fyi-resolved)
- [Count chips](#count-chips)
- [Markers and comment footnotes](#markers-and-comment-footnotes)
- [Reading view](#reading-view)
- [Highlighting](#highlighting)
- [Layouts and the outline](#layouts-and-the-outline)
- [Images](#images)
- [Tables](#tables)
- [A card's menu](#a-cards-menu)
- [Deleting and moving comments](#deleting-and-moving-comments)
- [Repair](#repair-missing-markers-missing-link-lines-missing-files-orphaned-files-files-that-are-not-comment-files)
- [Moving and renaming documents, and where comment files go](#moving-and-renaming-documents-and-where-comment-files-go)
- [Search](#search)
- [Collapse](#collapse)
- [Needs you](#needs-you)
- [Tracked headings](#tracked-headings)
- [Decision records and agreeing with a recommendation](#decision-records-and-agreeing-with-a-recommendation)
- [Drawings (Excalidraw)](#drawings-excalidraw)
- [PDFs](#pdfs)
- [Agents](#agents)
- [Settings](#settings)
- [Keyboard and commands](#keyboard-and-commands)
- [Edited passages](#edited-passages)
- [Examples](#examples)

## The comments pane

### Starting a comment

"Comment: new comment on the selection" (command palette, or the editor's right-click menu) adds a comment on the selected words. The selection is never replaced; the reference goes right after it. The pane opens on the new card.

A comment cannot start in a heading, since a marker there would break links to it. When the selection is in one, the command offers a comment on the whole document instead, with the heading quoted in its reply box; Cancel leaves everything as it was.

Creating a comment is one edit, so one undo takes its marker and comment footnote out again. When nothing has been posted or typed in the new comment yet, its empty file then goes to the trash, as Cancel would send it; a redo puts the marker back and writes the file back as it was. A comment with text in its box is kept, and listed under Orphaned comment files.

### The pane

Open the pane from the ribbon icon or the command "Comment: open the comments pane". It shows the active document's comments as cards. Each card's first line is its state and the passage it is on, cut to one line.

Comments on the whole document are listed first, under "This document". Start one with the pane's speech-bubble-plus button or "Comment: new comment on this document" (no selection needed); it writes the comment file and adds its definition line. With the pane closed, a strip at the top of the editor ("2 comments on this document · 1 waiting on you") and a count in the status bar (every comment on the active document, those waiting on you set apart) show that they are there; either opens the pane.

When the document has no comments, the pane says how to start: select some words, then press the key bound to "Comment: new comment on the selection" (named as your keyboard shows it), or, when none is bound, right-click → Comment on selection or run the command from the command palette, with a "Set up hotkeys" link to the Hotkeys tab.

The pane can sit in a popout window too, beside a document there; it follows the document last used in whichever window. The pane's title, counts and buttons stay pinned at its top while the cards scroll under them. Each button has a short tooltip label; what each one does is described on this page.

Click anywhere on a card (not its reply box or buttons) to jump to and highlight the passage. Dragging across a card's text, or double-clicking a word, selects it to copy instead.

### Replying

Type in the box and press **Reply**. Under the box is one row of buttons, shown even while the empty box rests as one line:

- The expand button, at the row's left.
- **Seen**, on a comment waiting on you, while the box is empty.
- **Cancel**, once there is text. It throws the draft away, asking first when the draft is long, and puts the keyboard back in the document. Esc leaves the box and keeps the draft.
- **FYI** and **Reply**, on the right. They wait until there is text.

On a new comment whose first words have not been posted, Cancel is always there and takes the comment away again. Its marker and comment footnote leave the document in one edit, or its bubble comes off the drawing; its file goes to the trash; and the words you selected are selected again.

**Resolve** (the check at the card's top right, or the card's **…** menu) and **Reopen** (the arrow in the same place on a resolved card) append an entry carrying that verb, with the reply box's text when there is any. A plain **Reply** on a resolved comment reopens it too, so an agent reading open comments sees it; FYI is not offered there.

### Posting keys

Cmd/Ctrl-Enter posts and Enter is a new line. The setting "Post a reply with" makes Enter post instead, with Shift-Enter the new line. Cmd/Ctrl-Shift-Enter never posts, and neither does Enter while an input method is composing.

### Back to your reply

Scroll away from a reply you have not sent and a thin bar, "↑ Back to your reply" or "↓ Back to your reply", appears at the pane's top or bottom edge. Click it, or run "Jump: to the comment I'm replying in", to scroll back with the cursor in the box. The target is the comment whose reply or edit box last had the keyboard, else one holding unsent text.

### Editing your last reply

Your own last reply can be edited until someone replies. The pencil by its byline, or **Edit your last reply** in the card's **…** menu, opens it in a box. Save or the posting key writes it back and the byline says "edited". Cancel or Esc leaves it.

Older entries, others' entries and resolve, reopen or seen entries are not editable.

### Size of the reply box

The box grows with its text up to about 40% of the pane, then scrolls. The pane scrolls with it, so the line being typed and the buttons under the box stay clear of Obsidian's status bar.

The expand button (or the command "Comment: cycle the size of the reply box") makes the box bigger (about 60% of the pane), then gives it the whole panel, with the passage it replies on above it and a Back button (or Esc) to return. The draft survives every size change; posting from the whole panel returns to the thread.

## States: review, open, FYI, resolved

Each state says whose move it is.

- **review**: an open comment whose last reply is not yours. It is waiting on you.
- **open**: an open comment whose last reply is yours, or that has no reply yet. It is waiting on someone else.
- **FYI**: an open comment whose last reply is someone else's and ends its heading in ` · fyi`, or is a `seen` entry (with or without ` · fyi`). It is recorded and nothing is needed from you. It stays open until someone resolves it, and its card's check resolves it in one click.
- **resolved**: closed with a resolve entry. A reopen entry opens it again.

Nothing is stored for the state; it is worked out from the entries and the name you sign with, so each reader of the same files sees their own. With no name set nothing can be told apart, and every open comment is open.

Post your own reply as FYI with the reply box's **FYI** button.

Replying moves a comment from review to open. So does clicking **review** on the card, clicking **Seen** under its reply box, or running the command "Comment: mark the current comment seen". The command works on the comment whose passage the cursor is in, or the one the last jump landed on.

Marking seen appends an FYI entry signed with your name whose whole body is the word `seen`. It says you read the comment and nothing more, it asks nothing of the others in the comment, and the pane shows it as a single faint line.

The command stands aside while a reply box has the keyboard, so its key does nothing there; Cmd/Ctrl-Enter posts.

## Count chips

Under the document's name the pane shows one coloured count per group: to review, open, FYI and resolved. Each chip carries its group's shape with its number ("◆ 3" to review, "● 2" open, "■ 1" FYI, "✓ 4" resolved), the same shapes tracked headings carry in the outline, so the groups are not told apart by colour alone. Hover a chip for what it counts and what each click does.

Click a chip to jump to the next comment in that group, in document order, wrapping at the end; click again to keep going, and Shift-click to go back. The place shows beside the jump button ("review 2 of 5"). A click on a hidden group's chip shows the group first.

Cmd-click (Ctrl-click on Windows and Linux) hides that group's comments, and again shows them; a hidden group's chip turns hollow. Cmd-Option-click (Ctrl-Alt-click) hides the other groups; do it again on the same chip to bring back the groups that were shown before. Hiding resolved comments also stops drawing their markers and passage marks. The command "Display: show or hide resolved comments" does the same. Nothing is deleted. The hidden groups are kept per vault on this device.

A comment with a problem (anchor not found or ambiguous, a marker or comment footnote missing) carries a **⚠ problem** badge beside its state instead, whatever the state. A missing comment file is listed as its own row. Problems are not a group and cannot be hidden.

## Markers and comment footnotes

Markers show as a small glyph by default, dimmed when the comment is resolved. The command "Display: cycle comment markers in the text" switches glyph, hidden, then source.

While editing, the comment footnotes at the end of the document are folded to one line, "💬 N comment footnotes", in the open colour. Click it, or move the cursor into them, to show them.

The setting "Comment footnotes" picks Shown, Folded to one line (the default) or Hidden, and "Display: cycle comment footnotes" steps through them.

Marker display and footnote display are per vault on this device, not part of the settings file, so a settings file shared between vaults does not carry them.

New markers are always footnotes.

### Copy without comments

To paste a document somewhere that knows nothing of comments, right-click in it and choose "Copy without comments", or run "Comment: copy without comments". It copies the selection, or the whole document when nothing is selected, with the comment markers and comment footnotes taken out. Ordinary footnotes and anything in code stay. The pane's "…" menu has "Copy document without comments" for the whole document.

## Reading view

A comment's footnote shows as the same clickable glyph as in the editor. Click it to open the comment in the pane.

The comment's line is left out of the footnote list at the end, so the list holds only the document's own footnotes, each keeping the number its superscript shows. Comments on the whole document get the same strip at the top.

The marker display and hide-resolved settings apply. With "Show VF Comments in documents" off, Reading view is Obsidian's own.

## Highlighting

Every commented passage is marked in the editor, open comments stronger than resolved. Clicking a card highlights its one passage stronger still. Turn highlighting off and on with the pane's highlighter button or the command "Display: highlighting of commented passages on or off", which can take a hotkey.

Cmd/Ctrl-click a marked passage to open its comment.

## Layouts and the outline

Each card names the heading its passage sits under.

The pane's layout button, or the command "Display: cycle pane layout", steps through three layouts:

- **Comments only**: the cards alone, what waits on you first.
- **Headings with decisions/comments**: the cards in document order under their headings, showing only the headings that lead to a comment or an open tracked heading. It also keeps every open, review and FYI tracked heading, and a folded heading counts the open and review headings it hides.
- **Full outline**: the same with every heading shown.

A heading row jumps to that heading. The choice is kept per vault on this device.

The heading rows work like Obsidian's Outline panel, so the pane can stand in for it:

- Long headings wrap.
- The heading of the section the cursor is in is highlighted. Once you scroll away from the cursor, the top of the view is highlighted instead.
- A heading with anything under it has a chevron that folds it.

A folded heading hides its subheadings and comments and says what it hides that still needs someone ("· 2 waiting · 1 open"). A jump to a comment under it unfolds it.

Folds are kept per document, per vault on this device, across restarts, and follow a renamed document. They are keyed by heading level, text and occurrence, so they survive edits above the heading. In Full outline with no comments, the pane shows only the outline.

## Images

Paste or drop an image into a compose box and it is saved with the comment, in `_attachments/` beside the comment's file, with its embed inserted at the caret.

The default path is `vfcomments/<document path>/_attachments/comment-YYYYMMDDHHMM.png`, numbered ` 1`, ` 2` when the name is taken. Nothing is overwritten.

The setting "Save images" can put them where Obsidian's own attachment setting says instead.

Right-click an image in a card to open it in a new tab, open it in your default app, or show it in Finder or your system's file explorer (the last two in the desktop app).

## Tables

Comments work in table cells. Obsidian draws a Live Preview table itself and shows a footnote reference there as its bare id run into the text ("notet-20261117-note"). The plugin replaces that with the same clickable glyph as elsewhere.

While a cell is being edited it shows its source, marker included.

## A card's menu

The card's **…** button, or a right-click anywhere on the card outside a text box and outside selected text, opens its menu:

- Move to the selection (or, on a drawing, to a bubble).
- Edit your last reply.
- "Open comment file", in a new tab, in Reading view.
- "Copy comment ID".
- "Copy link to comment" (see Linking to a comment).
- Delete.
- On a copy of a note, "Fork to this note" (see Repair).

## Deleting and moving comments

### Deleting one comment

"Delete comment…" in a card's **…** menu asks first. It then takes the comment's marker and comment footnote out of the document in one edit (one undo puts both back) and moves its file to the trash. "The trash" here and below is wherever Obsidian's Files and links › Deleted files setting sends a deleted file.

A setting keeps the file instead; it is then listed under Orphaned comment files, where it can be re-attached.

Images pasted into the comment's replies are ordinary attachments and are left where they are.

### Deleting all comments on a document

"Delete all comments on this document…" in the pane header's **…** menu, or the command "Comment: delete all comments on this document", does the same for every comment on the document at once, resolved ones included.

It asks once, with a confirmation that counts the comments by kind and says how many replies they hold. Then:

- Every marker and comment footnote leaves the document in one edit; one undo puts them all back. Markers whose comment files are missing are taken out in the same edit and counted in the confirmation.
- A drawing's bubbles come off.
- The files go to the trash (a passage comment's file is kept when the setting says so), with any comment folder left empty.

Comments that belong to another document (a duplicate carried them here) are left alone and named, and so are the orphaned files listed at the foot of the pane. A file that cannot be trashed does not stop the others.

### Moving a comment to another passage

Select the new passage, then choose "Move to the selection" in the card's **…** menu, or run the command "Comment: move a comment to the selection". The marker moves in one edit of the document (one undo), and the comment file's `anchor:` is rewritten separately. `doc:` is repaired when it names a path that no longer exists; one that names another existing document is left to Repair.

## Repair: missing markers, missing comment footnotes, missing files, orphaned files, files that are not comment files

Repair is offered on the card or in the pane whenever the document and its comment files disagree. Each case below says what the pane shows and what it does.

### A marker with no comment footnote

When the document has a comment's marker but its footnote definition line is gone, the card still shows, flagged. Click the flag and the line is put back.

Creating a comment is one edit, so one undo removes the marker and the line together.

### A comment footnote with no marker

A comment whose marker is gone from the text is flagged "marker missing". Click the flag and the marker is put back after its passage when the passage can still be told. Otherwise "Move to the selection" in the card's **…** menu attaches it to a selection.

### Comment files missing

When a document's markers point at comment files that are gone (deleted by hand, or moved outside Obsidian), the pane lists them under "Comment files missing (N)".

A file found in a comments folder elsewhere in the vault under the comment's id, naming this document, is not missing: the pane offers Repair comment links instead.

Each missing row has a "remove marker" button, and "Remove these N markers" takes them all out. Either way the markers and their footnote lines leave the document in one edit, and one undo puts them back. Nothing asks first, since the file is already gone. "Delete all comments on this document…" removes them too.

### Orphaned comment files

Comment files of the document that nothing in it points at (after an undo of a comment that had something in it, after deleting the text they were on, or after a deletion that kept the file) are listed in a closed section at the foot of the pane. Each can be opened, re-attached (to the editor's selection, or to the passage it was on) or moved to the trash.

### Files that are not comment files

A comment's link that leads to a file that is not one of this document's comment files is listed under "Not comment files (N)" with no buttons. That covers any note with a `thread:` property, a file outside every comments folder, and one named for another comment. Nothing is ever written to, moved or trashed in such a file.

The plugin acts only on a file that is Markdown, named `X.md` with X a comment id, inside a comments folder, whose `thread:` is X and whose `doc:` is this document. It checks again at the moment of every write. A folder is trashed only when it is a comments folder or inside one and is empty on disk, hidden files (`.git/`, `.env`) included.

A comment file whose `doc:` names another document is still listed, but replies, edits and deletes wait until Repair comment links hands it over. Repair asks first when that other document still exists, naming the file and both documents; Repair of the whole vault leaves it and names it.

### Repair comment links

After a document is moved or renamed where Obsidian could not follow it (outside Obsidian, by a script or a sync), the pane shows "These comments still point at the document's old location · Repair" above its comments.

Repair fixes the `doc:` fields and points each footnote link at its comment file's real relative path. A move in Obsidian does both at once, whatever Obsidian's own link updating did. A comment file that cannot be written does not stop the others, and a notice names it. Repair moves the comment files to the folder the document's path gives only when their folder holds only this document's comments.

When a link leads nowhere, the comment is still found by its id: the file named for it whose `doc:` is this document, else the only one whose `doc:` names a path that no longer exists. The pane offers the same Repair. When only the links are wrong, the pane says so and offers Repair too.

The same repair, for this document or the whole vault, is in the pane header's **…** menu. A vault-wide Repair comment links button is also in the settings, under Advanced.

### Duplicates and "Fork to this note"

A duplicated note (Obsidian's "Make a copy", or a copied file) carries the original's markers. Its pane shows those comments with a "belongs to another document" badge and refuses to reply, resolve, mark seen, edit, move, delete or repair them from the copy. The check is the one that finds a moved document: a `doc:` path that no longer exists is a move, one that exists and links back is a copy.

"Fork to this note" in the card's **…** menu gives the copy its own comment, replies and all, under a new id, points the copy's marker and comment footnote at it, and leaves the original alone.

If a duplicate and a move outside Obsidian leave two documents linking to one comment, Repair never guesses an owner: only the one document whose link resolves as a relative path may take it. With none or several, Repair leaves the comment, names the documents sharing it, and "Fork to this note" in the copy settles it.

## Moving and renaming documents, and where comment files go

Rename or move a document in Obsidian and its comments follow: its comment folder moves with it, links included. For a document moved some other way, Repair comment links does the same.

### The folder layout

Each document's comment files sit in a folder named after the document's path, inside the comments folder. By default the comments folder is at the top of the vault, so `notes/plan.md` has `vfcomments/notes/plan.md/`.

The setting "Comment files go" chooses where the comments folder sits:

- **In a specific folder** (the default): one folder, at a path from the vault root. `vfcomments` by default; `design/vfcomments` puts it inside `design/`, so `notes/plan.md` has `design/vfcomments/notes/plan.md/`.
- **Beside each document**: a comments folder in every folder that has a commented document.
- **Under a named parent folder** (deprecated: offered only to a vault already using it, where it keeps working as below; a vault on another choice does not see it): for a vault that holds several projects. With `design` and `vfcomments`, a document gets its comments in `vfcomments` inside the nearest folder named `design` above it, so each project keeps its own (`design/stories/plan.md` has `design/vfcomments/stories/plan.md/`). A document with no such folder above it (a README at the top, a note in `diary/`) gets its comments in `vfcomments` at the vault root (`vfcomments/diary/note.md/`), never beside it, so comment folders don't scatter.

### Move comment files to match the settings

"Move comment files to match the settings" brings existing comment files into this layout, for example after a change of the setting. It is in the pane header's **…** menu (for this document or the whole vault), as two commands, and as a button in the settings.

It does the following:

- Handles any folder named as the folder setting says, however arranged: it merges a document's comments that were split across folders and splits a folder shared by several documents by their `doc:`.
- Moves pasted images with their comments (an image that several comments use, or that another note links to, stays where it is).
- Rewrites the comment footnotes in one edit per document (one undo in an open document); `doc:` is unchanged.
- Never overwrites a file; a document that would is left as it is and named, and so is one whose `doc:` names a document that does not exist.
- Trashes the comment folders it empties. Only folders inside a comments folder are trashed; a folder of your own never is.

The vault-wide run asks first, with the counts.

Only comment files inside a comments folder move. After renaming the folder setting, rename the existing folders to match.

## Search

"Comment: search comments in the vault" (no default key), or the pane's magnifier, opens a box that finds comments by their words: every word you type must appear in the commented passage, a reply, an author's name or the document's path. Results list the passage, a piece of the text around the first word and the document, most recently answered first; choosing one opens its document with its card. It reads the comment files itself, so it works while they are hidden from Obsidian's search.

## Linking to a comment

`obsidian://vf-comments?vault=<vault>&thread=<id>` opens the document a comment is on, in whichever window it is open in, scrolled to the comment's passage (or bubble) as a card click does, with the comment's card focused in the pane; a card's menu has "Copy link to comment". Without `vault=`, Obsidian sends the link to the vault last used. The id is matched against the names of the vault's comment files and never read as a path, and the link only navigates. A comment whose document no longer points at it opens the pane's "Orphaned comment files" at it; one whose document is gone opens the comment file; an id that is not in the vault says so. The same id on two documents asks which one.

## Collapse

Each card has a chevron. Resolved comments start collapsed (a setting), except one you are writing in: a comment resolved by someone else while you type a reply stays open with your draft.

One button in the pane collapses every card while any is open and expands them all otherwise. Its icon and tooltip say which it will do.

Collapse all and expand all are also commands. Expand all also unfolds every heading.

## Needs you

Needs you is one walk through this document, in one of two scopes set by "“Needs you” scope":

- **Everything that needs you** (the default): comments waiting for your review, and open and review tracked headings, in document order.
- **Comments only**: comments where someone else made the last comment.

"Jump: to the next thing that needs you" and "Jump: to the previous thing that needs you" follow the scope, and "Jump: switch the “Needs you” scope" flips it. None has a default key; bind them under Settings → Hotkeys (search for "jump").

### The pane's arrow

The pane's Needs you arrow, the down-arrow left of the counts, takes the same scope. It is filled with the accent colour when its walk has somewhere to go and greyed when nothing does (a click then says so). Shift-click goes back along the same walk.

### How a walk goes

Each walk wraps round at the end, steps on from where it last went (or from the cursor when you have moved it), and says where you are ("Open heading 3 of 7", "3 of 9 needing you: an open heading").

From the pane's button, "3 of 9" appears beside the button instead, since a notice would land on the button and catch the next click.

A comment is scrolled to and lit, the cursor put at its start and its card brought into view. If its group is hidden by its chip, the jump shows it again.

On a drawing a jump goes through the cards and selects the bubble, if the comment has one.

## Tracked headings

Tracked headings are headings in a document that ask you for something or tell you something. They show only while **Show tracked headings** is on (see [Settings](#tracked-headings-1)). They come in four states, the same four words comments use:

- **open**: needs your decision, such as a decision record ("### D3. Where it lives · open").
- **review**: work already done that its writer thinks you should look at ("## 2026-11-23 · review"). It blocks nothing.
- **FYI**: work already done ("## 2026-11-22 · fyi"). It blocks nothing.
- **closed**: decided or seen.

Headings are never tracked in a comment's file, whose reply headings end in the same words.

### How a heading becomes tracked

The settings (under Tracked headings) are one table with a row per state, each with the state's words and its heading patterns. The rule is three lines:

- A heading is tracked when it matches a pattern in the Open, Review or FYI row.
- If more than one of those matches, Review wins, then FYI, then Open.
- A tracked heading is closed instead when it also matches a pattern in the Closed row, or a task box in its section is ticked (a switch). A ticked box counts only within the heading's section, which runs to the next heading of the same or a higher level.

### The defaults

- Open headings follow a common decision-record format: "D3." or "D3:" records, "### Q1 · route these?" questions, and "### 01 · four sparks → #rpg · likely · open" numbered headings. A numbered heading counts only when the heading ends in a state word, so a routed "· certain" memo or a "## 1 · Day one" chapter is not one.
- The default words are, per row, Open: open, recommended, reopened; Review: review; FYI: fyi.
- Review and FYI headings are any heading that ends "· review" or "· fyi".
- A tracked heading is closed by a closing word after the heading's last "·": decided, done, declined, resolved, closed, agreed, taken, built, deferred, dropped, moot, superseded, direction set, seen, reviewed, noted.

### Patterns

Patterns are regular expressions, one per line, case ignored.

A bad pattern is shown and ignored, and so is one over 200 characters or one that repeats a group holding a choice or a part that varies, such as `(a+)+` or `(a|aa){10}`, or that has more than 3 open-ended repeats (`*`, `+`, `{n,}`; the defaults are exempt) or more than 8 optional, repeated or alternative parts, any of which could hang on a long heading. No pattern is run on a heading over 500 characters, which is never an item. If matching one document still takes over 50 ms, the rest of its headings are skipped and a notice names the slowest pattern.

A pattern names a row's words as `{open}`, `{review}`, `{fyi}` or `{closed}`, and any word in the table as `{state}`, so adding a word needs no regular expression.

"Try a heading" says which state a heading gets and which row, word and pattern decided. Reset puts all of it back to the defaults.

### Tracked headings in the pane

In the pane's outline each tracked heading carries a mark in its state's colour and a shape of its own: ● open, ◆ review, ■ FYI, ✓ closed and dimmed.

An open or review heading whose newest comment is yours shows a hollow mark and "waiting on them". The heading jump still stops on it, but the jump to the next thing that needs you passes it. "Waiting on them" is judged on the newest reply among the comments under the heading's own section (not its subheadings'). With no name set, no comments under it, or another author's reply in the same newest minute, the heading is waiting on the reader. It still counts either way.

A line under the comment counts gives the tracked headings by state ("Tracked headings ● 2 open ◆ 3 review ■ 5 FYI"). They are not added to the comment counts.

### Marking a heading seen

A review or FYI heading has a small box at the left of its row. Clicking it marks the heading seen by ticking a box under its heading: one labelled with a closing word such as "seen" first, else the first unticked one. When the heading has no box it adds `- [x] seen` there, and it never ticks a "do as recommended" or "decline" box.

The heading line is never changed, so links to it keep working. "Comment: mark the review or FYI heading at the cursor seen" does the same. Nothing else about tracked headings is written to any file.

### Jumping to tracked headings

The heading jumps stop on open and review headings. FYI headings are marked and counted but never walked.

A jump to a tracked heading lands on it, scrolled near the top of the view so its section reads downward, and lights its row in the pane. From Comments only, which shows no headings, it switches the pane to Headings with decisions/comments, and the pane stays there as if the layout button had been clicked.

## Decision records and agreeing with a recommendation

A decision record is a heading that asks one question, lays out the options and recommends one, and ends with `- [ ] do as recommended` and `- [ ] decline` boxes. They are the default kind of tracked heading: the plugin treats unanswered ones as open.

[DECISIONS.md](../DECISIONS.md) has a template to copy, how a record is answered and closed, and how to point the plugin at a layout of your own. [examples/decisions](../examples/decisions/) is a small document with an open record, a decided one and one with a comment inside it.

The command "Comment: insert decision record" puts a numbered, empty record at the cursor.

### Agreeing with a recommendation

In a document whose decision records end with a `- [ ] do as recommended` / `- [ ] decline` pair, put the cursor anywhere in a record and run "Comment: agree with recommendation". The record is the section under the nearest heading above the cursor.

The command ticks `do as recommended` in that record and offers a comment box. Leave it empty and nothing else is written. Type something and it becomes a new comment anchored on the ticked words, so the answer and its reasoning stay inside the record.

It refuses when the record has no box or when `decline` is already ticked.

## Drawings (Excalidraw)

The pane lists a drawing's comments too. The list works without the Excalidraw plugin; the bubbles need it.

### Starting a comment on a drawing

Two buttons at the top of the pane start one: a comment on the drawing as a whole, or a comment with a 💬 bubble placed where you click next.

After the bubble button the cursor turns to a crosshair and the drawing waits for one click (zoom and pan still work). Esc, the button again, another tab becoming active or the drawing closing cancels with nothing written: the comment file is written only when the click comes. A click on an existing bubble opens its comment instead.

Three commands do the same and can take a hotkey:

- "Comment: new comment on this document", the same command as for a note, for a comment on the drawing as a whole.
- "Excalidraw: place a comment bubble by clicking on the drawing".
- "Excalidraw: drop a comment bubble at once", which skips the click for keyboard use: over the top-right corner of what is selected, else at the pointer.

### Bubbles and cards

Select a bubble and its card lights up. Cmd/Ctrl-click a bubble (or click its link icon) and the pane opens on its comment. Click a card and its bubble is selected and scrolled to.

A card's **…** menu places a bubble for a comment that has none (click where it goes), or removes it. The comment stays either way, and so it does when you delete the bubble in the drawing or redraw the drawing from scratch.

A resolved comment's bubble is drawn faint. Rename or move the drawing in Obsidian and its comments follow.

Deleting a comment on a drawing always trashes its file, since a kept file would still be the comment: the keep-the-file setting cannot apply. A bubble whose comment file is gone is listed as a problem, with a click to remove it. The passage commands refuse on a drawing and say what to use.

### Bubbles that follow shapes

A new bubble goes on top of the drawing and follows the shape it lands on: the selected one for the instant drop, else the topmost element under the bubble's centre that is not a bubble, line or arrow. A text inside a shape counts as the shape.

A bubble placed on a shape follows it: drag the shape and the bubble moves with it, and one undo puts both back.

Drag the bubble itself (deselect the shape first, or Excalidraw drags the shape) and it follows whatever it lands on, or nothing on empty canvas. Delete the shape and the bubble stays where it was, still naming the shape, so undoing the delete restores the link.

## PDFs

The pane lists a PDF's comments as well. Each comment is a file, like any other comment. A bubble's place is kept in that file, as a page number and a point on the page, and the PDF itself is never changed. Text selected in a PDF can't be commented on yet; a comment goes on a point on a page, or on the PDF as a whole.

### Starting a comment on a PDF

Two buttons at the top of the pane start one: a comment on the PDF as a whole, or a comment with a 💬 bubble placed where you click next on a page.

After the bubble button the cursor turns to a crosshair and the PDF waits for one click. Esc, the button again or switching tabs cancels with nothing written. A click on an existing bubble opens its comment instead.

Two commands do the same and can take a hotkey: "Comment: new comment on this document" and "Comment: place a comment bubble by clicking on a PDF page".

### Bubbles and cards

A card says which page its comment is on ("on page 3") or "on the whole PDF". Click a card and the PDF scrolls to that page and selects its bubble. Click a bubble and its card lights up and the pane opens on it. Bubbles keep their place through zoom and scrolling, and text can still be selected everywhere but on a bubble itself.

A resolved comment's bubble is drawn faint. Rename or move the PDF in Obsidian and its comments follow. Deleting a comment takes its bubble away with it.

### A replaced PDF

Each placed comment records which PDF it was placed on. Save a different PDF over the same file, and its cards say "the PDF has changed since this comment". The bubbles stay where they were put, since nothing says where that spot went.

### When bubbles can't be drawn

The bubbles use parts of Obsidian's PDF viewer that are not a published interface. If a later Obsidian changes them, or on a phone where they differ, no bubbles are drawn and the bubble button is not shown. The comments are still listed, each saying which page it is on, and a comment on the PDF as a whole still works.

## Agents

### Agent instructions

"Agent instructions" (the pane header's **…** menu, or the button in settings) shows how comments and decision records are written, generated from your settings. It has Copy and a button that writes it into `AGENTS.md` at the vault root between two marker comments and touches nothing else.

The text includes what an agent does once it has done what a comment asked. By default it replies FYI and leaves resolving to you; the setting "When an agent has done what a comment asked" can have it resolve the comment instead.

The instructions have two parts: the thread format ([SPEC.md](../SPEC.md)), drawings and PDFs included, and, under "Beyond the thread format", the plugin's own conventions for decision records and tracked headings. The same text at the default settings is [AGENT-INSTRUCTIONS.md](../AGENT-INSTRUCTIONS.md), for agents working without the plugin.

### The Instructions file row

The Instructions file row in settings (Agents, under Agent instructions) says, live, whether the instructions are installed:

- "Not in AGENTS.md yet."
- When the file has no block but agents have commented in the vault (the Agents row at the top then says "Agents have commented here; …"): that their instructions come from outside the vault, and that writing them into AGENTS.md is only needed for agents that don't have them.
- "In AGENTS.md and up to date."
- "In AGENTS.md, but out of date: the settings or the plugin changed since it was written." This comes with a **Write again** button.

The file is the one the row's file name setting names.

Changing a setting the instructions are written from (what an agent does when done, the folders, the comment ID shape, the tracked-heading words, Reset to defaults) rewrites the block already in the file to match, between its markers only, a moment after the last change, with a short notice.

A file with no block is left alone. Markers that are not one well-formed pair are refused with a notice, as the Write button refuses them.

Nothing is rewritten when the plugin loads: a block that is out of date only because the plugin's own text changed is left for Write again.

### Claude Code and other agents

Codex and others read `AGENTS.md` directly. Claude Code reads it only when no `CLAUDE.md` or `CLAUDE.local.md` sits beside it or above it, unless one of those imports it with a line `@AGENTS.md`.

So when the vault root has a `CLAUDE.md` without that line, the row (and the modal) adds "Claude Code won't read it: this vault has a CLAUDE.md." and a button that appends `@AGENTS.md` at the end of that file and changes nothing else in it. While AGENTS.md has no block, the row says this quietly, as a step for once the instructions are written, with the same button.

The plugin sees only the vault and its folders: a `CLAUDE.md` in a folder above the vault is not checked.

### Test with your agent

To see whether an agent actually follows the instructions, click **Test with your agent** on the Instructions file row, or run "Comment: test the agent instructions".

It first checks the instructions file. When the file has no current VF Comments block, it offers to write the instructions first, or to cancel, before starting the test. The exception is a vault where agents already sign comments but the file has no block: their instructions come from somewhere the plugin cannot see (a user-level rules file, say), so the test starts as it is, and its prompt asks the agent to follow the instructions it has for this vault rather than naming the file.

It then writes a short document, `VF Comments test.md` at the vault root (` 1`, ` 2`… when the name is taken), with one comment, signed by you, asking the agent to reply with the word ready and then open a comment of its own on the word lantern. It shows the prompt to hand your agent, with Copy.

A second click on Test with your agent while a test runs goes back to it instead of starting another.

### Grading the test

While the test document is open, a "Test of the agent instructions" box at the top of the pane grades what the agent writes, as it writes it.

For the reply:

- One reply, appended, with the entries above it unchanged.
- Signed `handle/family/model` (or matching Agent authors).
- Saying ready.
- Not resolving the comment, unless your setting has agents resolve.

For the new comment on lantern:

- A valid comment file with `doc:` set.
- Its marker right after the word.
- A definition line whose link reaches the file.
- The file in the folder your settings give.
- A signed first entry.

Each check is a ✓ or a ✗ with one plain line that says what was wrong and what to try. When all pass it says "Your agent followed the instructions."

### Cleaning up the test

**Clean up the test** (in the box and the prompt's window) puts the test document and its comment files in the trash.

The document goes only while it still carries the `vf-comments-test: true` property the plugin wrote into it. The path is kept in the settings file, which a sync can change, so without the property nothing is trashed and a notice says so.

Since the agent may have linked anything, a file goes only when it is plainly one of the test's comment files: a comment file named for its id, whose `doc:` is the test document, in a comments folder. Anything else is left alone and the notice names it.

### Who wrote it

Agents sign as `handle/family/model`. The pane shows the handle with the family and model after it; "Show agents' models" hides them.

## Settings

The settings tab is in groups. Key names follow the machine: `⇧⌘M` on macOS, `Ctrl-Shift-M` elsewhere. In Obsidian 1.13 and later, the search box at the top of Settings finds each VF Comments setting by its name; a hit opens the tab at that row.

### Your name and Hotkeys

Your name is asked for the first time you post, if unset, and nothing is written until a name is given.

Hotkeys says whether the suggested keys are assigned, with a note when another command already holds one. One button assigns them and then opens the hotkeys page on VF Comments; another only opens it.

### The Agents row

The last row of the top box says in one line whether agents in this vault get the instructions, and links down to the Agents section:

- "Not currently configured for use with agents." when the instructions file has no VF Comments block. The plugin works without agents, so this stays quiet.
- "Agents have commented here; their instructions may live outside this vault. You can test this in Agents, below." when the file has no block but some comment in the vault is signed by an agent (a `handle/family/model` name, or one matching Agent authors). Also quiet: the plugin cannot see instructions kept outside the vault, so it says what it knows.
- "Agent configuration active" when the block is there and up to date.
- "Agent configuration needs attention" when the block is out of date, or the vault root has a `CLAUDE.md` that does not import the file.

### Display

- **Marker display**: small glyph, glyph with comment count, hidden, or raw Markdown. A sample sentence is shown as written in Markdown and as a document shows it.
- **Colors**: one row with a dropdown for the scheme (Default, Color-blind safe or Custom) and a swatch each for open, review, FYI, resolved and problems. Each swatch's caption is drawn as that status looks in the text, so the five fit on one line.
- **Show all comment status colors in documents**: off by default. Off, every unresolved comment shows in the Open color in documents; on, review and FYI comments show in their own.
- **Highlighting**.
- **Comment footnotes**: shown, folded to one line, or hidden, with an example.
- **Collapse resolved**.

In both presets Resolved is a muted grey, the quietest, and FYI a green. Default and Color-blind safe are fixed sets. Clicking one of their swatches switches to Custom starting from that set, asking first if that would replace custom colors you made.

Under Custom each swatch opens a color picker and has a reset to the Default color. The first time you pick Custom it starts from the scheme you were on, and your custom colors are kept while you use a preset.

### Replying and navigation

- The key that posts ("Post a reply with").
- "“Needs you” scope", what the Needs you arrow walks.

### Comment files and IDs

One pane. It opens with a short note on what comment files are.

**Use custom settings** is a switch, off by default. Off, the pane shows its defaults read-only. On, the values are yours, and they are kept if you turn it off again.

The custom values are:

- Comment files go: in a specific folder or beside each document (and, for a vault already using it, the deprecated named parent folder).
- Folder: one row showing the path, with the parts you choose as fields (the comments folder, a path when it is the specific folder; and the parent folder's name for the named parent).
- Where pasted images are saved.
- Whether a deleted comment's file is kept. Off, the file, and the images pasted into it that nothing else links to, go to the trash.

A worked example for a made-up `Some Document.md` shows where its comment files and a pasted image go, redrawn as you type.

"Move comment files to match these settings" says how many documents' comment files are somewhere else and moves them into place. It is also offered in a notice when the folder setting changes.

"Hide comment files from search", a switch, adds the comments folder to Obsidian's Excluded files, so comment files stay out of search, the quick switcher and the graph while staying in the file explorer. "Search comments" still finds them. It is on by default, in the one way that does not change a setting of yours unasked: in a vault where the plugin is new, the folder goes into Excluded files when the plugin first starts, with a notice saying so; in a vault that already had the plugin, a notice offers it once ("Hide them" or "Not now"). Either way this happens once per vault, and the switch changes it later. When the folder settings change, the entry the plugin wrote follows the comment files. Obsidian has no public call for Excluded files, so the plugin uses the one its own settings use (`vault.setConfig("userIgnoreFilters")`); if a later Obsidian refuses it, a notice says to add the folder in Settings → Files and links.

"Hide comment files from Claude Code" (desktop only), a switch, keeps comment files out of Claude Code's @ file picker when Claude Code runs in this vault. Claude Code has no ignore list for that picker; it has a `fileSuggestion` setting that names a command to list files instead, and reads it from a project's `.claude/settings.local.json` as well as from your own settings. On, the plugin writes `.claude/vf-comments-file-suggest.py` (the same script as `tools/claude-file-suggest` in this repository, hiding folders named like your comments folder) and adds `fileSuggestion` to `.claude/settings.local.json` in the vault. Nothing outside the vault changes. A `fileSuggestion` you already have is left alone, and so is a settings file that is not valid JSON. Off takes both out again. The script needs `python3`. To use it for every project instead, copy `tools/claude-file-suggest` anywhere and name it in `~/.claude/settings.json` (its header says how).

Other editors: VS Code and Cursor hide the folder with one line in the workspace's `.vscode/settings.json`: `"files.exclude": { "**/vfcomments": true }` (use your comments folder's name).

Changing these never loses a comment: comments are found through the document's comment footnotes and their `doc:` wherever they sit, and a document that already has comment files keeps adding new ones beside them.

Under "Comment IDs": the random six are always there, and a tick each adds the date and a slug of up to three passage words. Both are off by default. The four shapes are `t-k3x9p2`, `t-20261124-k3x9p2`, `t-dog-was-lazy-k3x9p2` and `t-20261124-dog-was-lazy-k3x9p2`; every shape is always read.

The pane then shows the ID, the inline marker and the footnote line a comment on "You and your very fine hat." would get, and a reset for the whole pane.

### Tracked headings

The settings for tracked headings. A short intro whose word "DECISIONS" links to [DECISIONS.md](../DECISIONS.md), then the switch "Show tracked headings".

The switch is off in a new vault. A vault whose settings were saved before the switch existed (settings version 9) keeps it on, since it already used them. While it is off:

- no heading is tracked: none is marked in the pane, counted in Needs you or walked by the arrow;
- the agent instructions leave out "Beyond the thread format" (decision records and tracked headings);
- the top of the tab shows "Tracked headings are off", a link down to the switch;
- the rest of the section is hidden, and its values are kept.

While it is on, the rest of the section shows:

- **Use custom settings**, as in Comment files and IDs. Off, the table and the ticked-box switch are the defaults, shown read-only, and a later change to a default reaches the vault. On, they are yours, and they are kept if you turn it off again. A vault saved before this switch existed starts on Custom when its table or ticked-box switch differs from the defaults, so its headings read the same.
- The table described under [Tracked headings](#tracked-headings): a row per state with its words and heading patterns. How a pattern is read is in DECISIONS.md.
- "A ticked box closes the heading", with an example under it: a review heading and three boxes. Ticking any one shows the heading closed, while the switch is on.
- "Try a heading": a box that reads a typed heading with the plugin's own matching, shows it as the pane marks it (its mark and colour, dimmed when closed), and says which state it gets and which row, word and pattern decided. It is not saved. Under it, "Try: open · review · fyi · closed" drops a sample heading for that state into the box, built from the row's first word.

### Agents

"Agent authors" is a pattern for marking agents' comments; names in the form `handle/family/model` are marked anyway, so it can stay empty. The pattern is refused on the same terms as a tracked-heading pattern, and is not run on a name over 100 characters. "Show agents' models" shows or hides the family and model. A line under them says what they do in this vault: which names count as agents', and whether an agent has commented here yet, naming one.

Under **Agent instructions**: what agents do once they have done what a comment asked, and "Instructions file", with Show, Test with your agent, and the status line described under Agents.

### Advanced

- **No network, no index, no state outside the files**: fold state and hidden groups are kept on the device, not in a comment file.
- **Show VF Comments in documents**: off shows each document with normal rendering, as without the plugin, while the pane keeps working. The command "Display: Toggle plugin document processing (show normal rendering)" flips it.
- **Show the version in the pane**: off by default. On, a small label after the document name in the pane shows the installed version (hover for the build number, time and commit), to tell whether Obsidian has loaded a new build. Clicking it opens these settings, and so does "Open VF Comments settings" in the pane header's … menu.
- **Repair comment links** for the whole vault.
- **Reset to defaults**, which keeps your name.
- **Run on this phone or tablet (experimental)**: the plugin is off on mobile unless this is on. The choice is kept on the device, not in the settings file.

## Keyboard and commands

The commands are grouped in the command palette by their first word: "Jump:" (the walks, and back to your reply), "Comment:", "Display:" and "Excalidraw:".

No command has a default key.

### Assign suggested hotkeys

The button in the plugin's settings binds:

- Cmd/Ctrl-Shift-M to "Comment: new comment on the selection".
- Cmd/Ctrl-Shift-; to "Jump: to the next thing that needs you".
- Cmd/Ctrl-Shift-Enter to "Comment: mark the current comment seen". It is not Cmd/Ctrl-Enter, which is Obsidian's own "Open link in new tab".

A key another command already holds is skipped and named, never taken, and a command that already has a key of yours keeps it. The hotkeys page then opens on VF Comments so you can see the result.

Settings → Hotkeys binds any command by hand.

### The posting key

The key that posts in a compose box (Cmd/Ctrl-Enter, or Enter by the setting) is the box's own key, not a hotkey, so it never collides with Obsidian's. "Comment: post the reply being written in the pane" exists as a command only for binding a different key.

## Edited passages

An edited passage keeps its comment. When the words a comment was made on are changed but its marker is still after them, the comment stays on the text before the marker, highlighted as before. The card says "passage edited since this comment began", a quiet note and not a problem; hover it for the original words.

The format only requires that outcome; this is how the plugin finds the edited passage. It is the text before the marker, starting where the old passage's beginning is still recognisable: the longest run of the original words' first characters (four or more), nearest to where it would start; else just after the longest run of the saved context before it (its last characters, eight or more); else the start of the sentence. It never reaches back past the start of the marker's block (a blank line, a heading or code fence, a list bullet, a table cell's bar), and is never longer than twice the original words or the original words plus 200 characters, whichever is more, up to 2000. When the original words spanned paragraphs, only their last paragraph is matched.

The comment file keeps the original words. "Move to the selection" re-anchors the comment on the words you choose and clears the note.

Only when the marker is gone as well does clicking the card show "anchor not found" instead of jumping to the wrong place. The card carries the same badge.

### The line hint

A comment file records the line its marker was on. When the passage is gone, clicking the card shows that line instead, and says so. When the passage appears more than once, the line picks the nearest.

## Examples

`examples/` holds four small vault-shaped folders that show every variation the plugin handles:

- simple
- complex
- complex with non-default settings
- decision records

Open one as a vault and install the plugin into it. See [examples](../examples/).
