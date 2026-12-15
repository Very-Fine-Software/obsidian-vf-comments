# Decision records

A decision record is a heading in a document that asks the reader one question and recommends an answer. It is the default kind of tracked heading: VF Comments marks an unanswered one as open in the comments pane, and the jump commands walk to it. This page is a template for writing them, and covers how they get answered and closed and how to use a layout of your own instead. A worked example is in [`examples/decisions/`](examples/decisions/).

Decision records are one use of a more general convention, [tracked headings](#tracked-headings-open-review-fyi-closed): headings that carry a state word. Both are companion conventions to the comment format in [SPEC.md](SPEC.md), not part of it: a program that reads and writes comments and knows nothing of tracked headings or records still conforms to the spec.

## Contents

- [The template](#the-template)
- [Why each part is there](#why-each-part-is-there)
- [Answering a record](#answering-a-record)
- [Closing a record](#closing-a-record)
- [Several records in one document](#several-records-in-one-document)
- [Tracked headings: open, review, FYI, closed](#tracked-headings-open-review-fyi-closed)
- [How the plugin reads records](#how-the-plugin-reads-records)
- [Using your own layout](#using-your-own-layout)

## The template

Copy this, or run the command **Comment: insert decision record**, which numbers the new record for you.

```markdown
### Dn. <Title> · open

**Question:** <one sentence that a reader without the context can follow>

<The owner's words on it, verbatim and introduced as theirs, when there are any>

**Options:**

1. **<Label>** — what it is; what it costs.
2. **<Label>** — what it is; what it costs.

**Recommended:** option N, because <one sentence>. Rejected: M because <why>; …

- [ ] do as recommended
- [ ] decline
```

Once it is decided, the record gains one line at the end and its heading changes from `· open` to `· decided <date>`:

```markdown
### Dn. <Title> · decided YYYY-MM-DD

…the record above, unchanged…

- [x] do as recommended
- [ ] decline

**Decided YYYY-MM-DD:** option N (owner: "<their words>") · <any deviation from the recommendation, and why>
```

Three rules hold the shape together:

- An open record ends at `**Recommended:**` and its two answer boxes, which are always its last lines.
- Each labelled line (`**Question:**`, `**Options:**`, `**Recommended:**`, `**Decided …:**`) is its own paragraph, with a blank line before and after, so a Markdown formatter can never join two of them into one.
- Deciding adds a line and changes the status word. Nothing above the `**Decided**` line is rewritten, so the record and the decision both stay visible.

## Why each part is there

- **`Dn.` number**: a short, stable name to say in conversation ("D3 is still open") and for the plugin to recognise. Records are always numbered D (D1, D2, …), whatever the document is about; a record numbered with another letter (`O1.`, `W1.`) is a slip, and a reader should rename it when it next touches the document, along with anything that cites it.
- **Status word after the last `·`**: the record's state is readable in the heading, in the outline and in any Markdown reader, without opening the record.
- **Question**: someone arriving cold, or an agent with no history, can tell what is being asked.
- **The owner's words**: what the person who decides has already said, kept verbatim so a later summary cannot drift from it.
- **Options with their costs**: the reader judges the choice, not just the conclusion; costs are where options really differ.
- **Recommended, with the rejected options**: the reader can agree in one tick, and can see why the others lost.
- **Two answer boxes**: agreeing is one click, and declining is explicit rather than silence.
- **Decided line**: when, what, and in whose words, plus any deviation, without erasing the reasoning that led there.

## Answering a record

A person or an agent answers in one of two ways, or both:

- **Tick a box.** `do as recommended` agrees with the recommendation. `decline` turns it down.
- **Comment inside the record.** Select words in the record and add a comment (a VF Comments comment). Use this to agree with a condition, pick a different option, or ask a question.

The answer is the ticked box together with every comment anchored inside the record. Whoever acts on a record reads all of those comments first, because a comment can qualify a tick ("yes, but not before March"). A bare `decline` with nothing saying what to do instead means: ask the owner what they want.

A ticked `decline` is still an answer, so the record stops waiting on the owner. Whoever acts on it next asks what to do instead, in a comment on the record, and that comment is what waits on the owner.

An entry that answers nothing and only reports, such as an agent saying it has rechecked a number, ends its heading in ` · fyi` (see [SPEC.md](SPEC.md), rule 13). The comment then shows as for the reader's information rather than waiting on them, and the record stays open for the owner to decide.

## Closing a record

Whoever records the decision (the owner, or an agent acting on the owner's answer):

1. Appends `**Decided YYYY-MM-DD:** option N (owner: "their words") · any deviation, and why` below the boxes.
2. Changes the heading's `· open` to `· decided YYYY-MM-DD`.
3. Appends a reply to each open comment anchored in the record, naming the decision and saying to reopen the comment to revisit it, and resolves the comment. A record only partly decided keeps its comments open. This keeps an open comment meaning one thing: something still needs the owner.

Nothing else in the record changes. If the decision differs from the recommendation, the Decided line says how; the recommendation stays as written.

## Several records in one document

For a document with several records, a recommended layout is a short index near the top and the full records further down:

```markdown
## Decisions

- **D1. Where backups go** · open · recommended: managed snapshots plus an off-site copy · [record](#…)
- **D2. Which database** · decided 2026-11-10 · PostgreSQL, as recommended · [record](#…)

## Decision records

### D1. Where backups go · open
…
```

A second group of records in the same document (a later round of questions, say) continues the count, D7, D8, …, rather than starting again or taking a new letter, so every number names one record.

One line per record: its status, the recommendation or the decision, and a link to the record. It is a convenience, not a requirement; the plugin reads only the record headings. Update the line when a record is decided: a heading link includes the status word, so it changes too.

## Tracked headings: open, review, FYI, closed

A tracked heading is a heading that asks the reader for something or tells them something. This section is the whole convention: each rule is a plain sentence, followed by a regular expression a program can use. Nothing here needs the plugin; a script that reads Markdown can follow it.

### The four states

| State | What the writer is saying | Does it wait on the reader? |
| --- | --- | --- |
| **open** | "I need your decision." | Yes |
| **review** | "I did this, and you should know: it is complicated, interesting or debatable." | No |
| **fyi** | "I did this." Also "I decided this myself; correct it if you care" (`bet`). | No |
| **closed** | Decided, or seen. | No |

Review and FYI never block anything: the work is already done, and the writer carries on. Something that needs a decision is an open heading, never a review heading.

### Rule 1: the state is the word after the heading's last "·"

A heading is tracked when its last ` · ` (space, U+00B7 middle dot, space) is followed by a state word. The word may be followed by more text, such as a date, but not by another `·`. Case is ignored.

```markdown
## 2026-11-23 · review
## 2026-11-22 · fyi
### D3. Where it lives · open
### D3. Where it lives · decided 2026-11-18
```

The words:

| State | Words |
| --- | --- |
| open | open, recommended, reopened |
| review | review |
| fyi | fyi, bet |
| closed | decided, done, declined, resolved, closed, agreed, taken, built, deferred, dropped, moot, superseded, direction set, seen, reviewed, noted |

Reference, matched against the heading's text with its `#`s removed (`WORDS` is the state's words joined by `|`; flags `i` and `u`):

```
·\s*(?:WORDS)\b[^·]*$
```

For review, that is `·\s*(?:review)\b[^·]*$`. The `\b` is why `· reviewed` is a closed word and not the review word.

### Rule 2: a ticked box under the heading closes it

A tracked heading is closed when any task-list box in its section is ticked. The section runs from the heading to the next heading of the same or a higher level. This is how a reader says "seen" in any editor: tick `- [ ] seen`, or add `- [x] seen` under the heading. The heading is left alone, so links to it keep working.

Reference, for one line of the section (the captured character is anything but a space when the box is ticked):

```
^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[(.)\]
```

### Rule 3: the box wins over the word

A ticked box closes a tracked heading whatever its word: `## 2026-11-23 · review` with a ticked box under it is closed.

### Rule 4: where headings are not tracked

Headings inside fenced code are not headings. Headings are never tracked in a comment's file (a file whose frontmatter has `thread:` and `doc:`), because its entry headings end in the same words (`## alice · 2026-11-07 15:10 · fyi`).

### Writing them

- End a heading with ` · review` or ` · fyi` when you report work done; put the word last.
- Under it, optionally, one box for the reader: `- [ ] seen`.
- Only the reader closes a review or FYI heading. A writer never ticks that box.
- To ask for a decision, write a [decision record](#the-template).

### What the plugin adds

The convention above reads state words only. The plugin's shipped settings are narrower for open and closed headings, and wider through patterns:

- **Open and closed need a recognised layout.** With the default settings a heading is tracked as open when it is a `Dn.` or `Dn:` record, a `Qn.`, `Qn:` or `Qn ·` question, a numbered `NN · … · word` heading, or a heading numbered with another letter (`O1. … · word`) that ends in a state word; a closing word closes one of those, but does not by itself make an ordinary heading such as `## Notes · done` tracked. Review and FYI headings need only the word.
- **Patterns for other layouts.** Each state has a list of regular expressions in the settings, so a layout the convention does not cover (see [Using your own layout](#using-your-own-layout)) can be read too. Since a heading can then match more than one state's patterns, the plugin has an order: review wins over FYI, both win over open, and closed wins over all three. Those patterns are settings of one program, not part of the convention.

## How the plugin reads records

- **Tracked headings.** A heading is tracked when a pattern in the Open, Review or FYI row of the plugin's table matches it. With the default settings the open ones are `Dn.` and `Dn:` records, `Qn.`, `Qn:` and `Qn ·` questions, numbered `NN · … · state` headings, and, as a safety net for a stray letter, a record numbered with any other capital (`O1. … · open`) when its heading ends in a state word, so `A1. Appendix` stays an ordinary heading; review and FYI ones are headings that end `· review` or `· fyi`. A tracked heading is closed when its heading ends in a closing word after its last `·` (decided, done, seen, and others), or when any box in its section is ticked.
- **The pane.** In the layouts that show headings, each tracked heading carries a mark in its state's colour, with a shape of its own so the colour is not the only signal: ● open, ◆ review, ■ FYI, ✓ closed (and dimmed). An open or review heading whose newest comment is yours shows a hollow mark and "waiting on them". A line under the comment counts says how many stand ("Tracked headings ● 2 open ◆ 3 review ■ 5 FYI"); they are not added to the comment counts.
- **Mark seen.** A review or FYI heading has a small box at the left of its row. Clicking it ticks a box under the heading (one labelled with a closing word such as `seen` if there is one, else the first unticked box), or adds `- [x] seen` there when the heading has none; the command "Comment: mark the review or FYI heading at the cursor seen" does the same. The heading line is never changed. A `do as recommended` or `decline` box is never ticked this way.
- **The jumps.** "Jump: to the next thing that needs attention" walks the open and review headings and the comments waiting for your review together, or the comments only, by the "Needs attention scope" setting; the pane's arrow follows the same scope. FYI headings are marked and counted but never walked. No jump has a default key; bind them under Settings → Hotkeys.
- **Comment: agree with recommendation.** With the cursor anywhere in a record, this command ticks `do as recommended` and offers a comment box. Anything typed there becomes a comment on the ticked words, so the answer and its reasoning stay inside the record. It refuses when `decline` is already ticked.
- **Comment: insert decision record.** Inserts the open template at the cursor as `### Dn. Title · open`, where `n` is one more than the highest `D` number in the document, and selects `Title` for typing over. On a line with text, the record goes after that paragraph, with blank lines around it.
- **Agent instructions.** The settings button that writes the plugin's section of a vault's `AGENTS.md` includes a short version of these rules, so agents write records in this shape and read a record's comments before acting on its tick. It also says exactly what each state means, and that neither review nor FYI blocks anything.

A ticked `decline` also counts as a ticked box, so the pane shows that record as closed even though it still needs the owner's next word. Turn off **A ticked box closes the heading** if you would rather a record stay open until its heading changes.

## Using your own layout

If your documents already have a decision format, point the plugin at it instead. The settings are under **Tracked headings** (turn on its switch first; it is off in a new vault): one table with a row for each state (Open, Review, FYI, Closed), and each row has the state's words and its heading patterns. The whole rule is three lines:

1. A heading is tracked when it matches a pattern in the Open, Review or FYI row.
2. If more than one of those rows matches, Review wins, then FYI, then Open.
3. A tracked heading is closed instead when it also matches a pattern in the Closed row, or a box under it is ticked.

- **Heading patterns**: regular expressions, one per line, case ignored, matched against the heading without its `#`s.
- **Its words**: a comma-separated list. In a pattern, `{open}`, `{review}`, `{fyi}` and `{closed}` each stand for any word of that row, and `{state}` for any word in the table, so adding a word needs no regular expression.
- **A ticked box closes the heading**: turn it off if your records hold ordinary checklists. The pane's seen boxes go with it.
- **Try a heading**: type or paste a heading line, with or without its `#`s, and the line under it says which state the table gives it and which row, word and pattern decided, including when a lower row matched too and lost. It uses the plugin's own matching and follows edits to the table as you make them; a ticked box under a heading also closes it, which one line cannot show. What you type there is not saved.

Reset puts all of it back to the defaults. Settings saved by an earlier version move into the table as they were: the old heading patterns and open words are the Open row, and the old closed patterns and closing words the Closed row.

### Worked example: architecture decision records

A team writes headings like these:

```markdown
## ADR-007: Use PostgreSQL [accepted]
## ADR-008: Nightly off-site backups [proposed]
## ADR-009: Drop the cache [rejected]
```

To make the plugin treat `proposed` ones as open and the rest as closed:

- **Open row, heading patterns**: replace the list with `^ADR-\d+:` (or add it, to keep the defaults too).
- **Closed row, heading patterns**: replace the list with `\[{closed}\]\s*$`, which means a closing word in square brackets at the end of the heading.
- **Closed row, words**: add `accepted, rejected`.
- **Open row, words**: add `proposed`. Open words matter only to patterns that use `{open}` or `{state}`, but listing them keeps the vocabulary in one place.

ADR-008 is then an open heading, ADR-007 and ADR-009 are closed, and an ADR heading with no bracket at all is open. "Comment: agree with recommendation" works in any layout whose records end with the `- [ ] do as recommended` and `- [ ] decline` boxes; without them, answer by ticking whatever your format uses, or by commenting.

---

This companion convention is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): anyone may copy, adapt and build on it, with credit.
