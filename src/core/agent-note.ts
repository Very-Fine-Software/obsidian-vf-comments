/**
 * The note that tells an agent (or a person) how threads in this vault are
 * written, so a session that never saw the plugin can read and append one
 * without breaking the format. Written into the vault's AGENTS.md between
 * markers, or copied out for any other agent setup. Generated from the current
 * settings so the folder names are the real ones.
 */

import { DECLINE, DO_AS_RECOMMENDED } from "./answer-box";
import { type PathSettings, basename } from "./paths";
import { SEEN_BODY } from "./review-state";
import { FYI_MARK } from "./thread-file";
import { THREAD_LINK_ACTION, THREAD_LINK_PARAM, threadLink } from "./thread-link";

export const NOTE_BEGIN = "<!-- vf-comments:begin -->";
export const NOTE_END = "<!-- vf-comments:end -->";

/**
 * What an agent does once it has done what a comment asked: reply FYI and
 * leave resolving to the reader, or resolve the thread itself. Only the note
 * changes; the plugin behaves the same either way.
 */
export type AgentWhenDone = "fyi" | "resolve";
export const AGENT_WHEN_DONE: readonly AgentWhenDone[] = ["fyi", "resolve"];
export function isAgentWhenDone(v: unknown): v is AgentWhenDone {
  return v === "fyi" || v === "resolve";
}

/** What the note tells an agent to do when the work a comment asked for is done. */
export function whenDoneSentence(whenDone: AgentWhenDone): string {
  return whenDone === "resolve"
    ? `When you have done what a comment asked, resolve the thread in the entry that reports it: one entry that says what you did, with \` · resolved\` after the time (not \` · ${FYI_MARK}\`); then set \`state: resolved\` in the frontmatter. Do not add a second entry just to resolve. The reader can reopen it.`
    : `When you have done what a comment asked, reply with an entry marked \` · ${FYI_MARK}\` that says what you did, and leave the thread open: resolving it is the reader's call.`;
}

/** The vault's id settings ("Date in comment ids", "Passage words in comment ids"). */
export interface IdShapeSettings {
  date: boolean;
  words: boolean;
}

/** A new id's shape as the note spells it, e.g. `t-YYYYMMDD-xxxxxx`. */
export function idShapeExample(ids: IdShapeSettings): string {
  return ["t", ...(ids.date ? ["YYYYMMDD"] : []), ...(ids.words ? ["words"] : []), "xxxxxx"].join("-");
}

function idShapeSentence(ids: IdShapeSettings): string {
  const parts = [
    ...(ids.date ? ["`YYYYMMDD` is the date you open it"] : []),
    ...(ids.words
      ? ["`words` is up to three words of the passage, lowercase ASCII letters and digits joined by `-`, at most 24 characters (left out, with its `-`, when the passage has none)"]
      : []),
    "`xxxxxx` is six random lowercase letters and digits with at least one digit (draw again if that file already exists)",
  ];
  return parts.join("; ");
}

/**
 * The word a heading ends in for each item state, as the note spells them:
 * the first word of each row of the vault's item table.
 */
export interface ItemWords {
  open: string;
  review: string;
  fyi: string;
  closed: string;
}
export const DEFAULT_ITEM_WORDS: ItemWords = { open: "open", review: "review", fyi: "fyi", closed: "seen" };

/**
 * What the note tells an agent about tracked headings: the four states and exactly what
 * each one means. Review and FYI block nothing; a decision is an open heading.
 */
export function itemInstructions(words: ItemWords = DEFAULT_ITEM_WORDS): string {
  return `#### Tracked headings: open, review, FYI, closed

A tracked heading is a heading in a document that asks the reader for something or tells them something. Its state is the word after the heading's last \` · \`, and it means exactly this:

- **Open** (\`### D3. Title · ${words.open}\`): you need the reader's decision before going on. Write it as a decision record (below the heading: question, options, recommendation, the two boxes). This is the only state that waits on the reader.
- **Review** (\`## Title · ${words.review}\`): you did this, and the reader should know, because it is complicated, interesting or debatable. It blocks nothing: the work is done and you carry on.
- **FYI** (\`## Title · ${words.fyi}\`): you did this. Nothing more is meant, and nothing is needed. A call you made on your own, for the reader to correct only if they care, is FYI too: \`· bet\` says that.
- **Closed**: decided, or seen by the reader.

Choose by what you need from the reader, not by how important the work feels. If you need a decision, write an open heading, never a review heading: neither review nor FYI is ever a question, and you never wait for one to be looked at. When you report work in a document (a log of what you did, a day's section, a finished step), end the heading with \` · ${words.review}\` when the reader should look at it and \` · ${words.fyi}\` when it is only for the record. The mark goes on headings only, after the heading's last \` · \`; words after it on the same heading are allowed (\`### D3. Title · decided 2026-11-18\`).

Under a review or FYI heading you may put one box, \`- [ ] ${words.closed}\`, for the reader to tick. A ticked box anywhere under a tracked heading closes it. Closing a review or FYI heading is the reader's to do: never tick that box or change the heading's word yourself.`;
}

/**
 * The part of the instructions that covers only what SPEC.md defines: thread
 * files and where they live, entries, `fyi`, `seen`, opening a thread,
 * whole-document comments, drawings, PDFs and moves. Filled from the vault's settings.
 */
export function coreInstructions(
  paths: PathSettings,
  whenDone: AgentWhenDone = "fyi",
  ids: IdShapeSettings = { date: false, words: false },
): string {
  const id = idShapeExample(ids);
  // The folder a thread file must sit inside, by name: the setting may be a path (`Notes/vfcomments`).
  const folderName = basename(paths.threadsFolder.replace(/\/+$/, ""));
  const where =
    paths.threadsHome === "named-folder" && paths.rootFolder
      ? `the nearest ancestor folder named \`${paths.rootFolder}\` (so \`${paths.rootFolder}/stories/plan.md\` keeps its threads in \`${paths.rootFolder}/${paths.threadsFolder}/stories/plan.md/\`), else the vault root (so \`notes/plan.md\`, with no \`${paths.rootFolder}\` folder above it, keeps its threads in \`${paths.threadsFolder}/notes/plan.md/\`), never beside the document`
      : paths.threadsHome === "vault-root" || paths.threadsHome === "named-folder"
        ? "the vault root (so `notes/plan.md` keeps its threads in `" + paths.threadsFolder + "/notes/plan.md/`)"
        : "the document's own folder (so `notes/plan.md` keeps its threads in `notes/" + paths.threadsFolder + "/plan.md/`)";
  return `Documents in this vault carry comment threads as plain Markdown. A footnote reference \`[^${id}]\` in the text marks where a thread attaches; the matching definition at the end of the document links to the thread file; the thread file holds the conversation. A \`[^t-…]\` inside a fenced code block or inline code is example text, not a thread: never add a definition after one. Threads live in \`${paths.threadsFolder}/<document path>/\` under ${where}: the document's path from there, file name and extension included, so the comment folders mirror the vault's. When you rename or move a document, move its thread folder to match and rewrite \`doc:\` and the links to the thread files.

When you read a document, read its threads, whatever their state: the thread files its footnote definitions link to, and any other thread file whose \`doc:\` is the document (a comment on the whole document has no marker). They are the conversation about it, including questions addressed to you. Write only to a real thread file: one named \`<id>.md\` inside a \`${folderName}\` folder, whose \`thread:\` is that id and whose \`doc:\` is the document. If a definition links to any other file, do not write to it.

To reply, append to the thread file. Never edit or delete an existing entry, never reorder, never rewrite the title line. In a thread file, the only in-place edits allowed are the frontmatter's \`state:\` (flipped by an entry carrying \`resolved\` or \`reopened\`), and \`doc:\` or \`anchor:\` when repairing after a move. An entry is exactly:

\`\`\`
## YOUR-NAME · YYYY-MM-DD HH:MM
Your text, any Markdown, as many paragraphs as needed.
\`\`\`

If a line of your text would itself read as an entry heading (quoting one, say), put a backslash before it (\`\\## NAME · YYYY-MM-DD HH:MM\`) so it stays part of your entry.

Separate one entry from the next with one blank line. Inside an entry heading, the separator between its parts is space, U+00B7 middle dot, space (\` · \`). Add \` · resolved\` or \` · reopened\` after the time to change the thread's state, and set \`state:\` in the frontmatter to match (the entries decide; \`state:\` repeats them).

YOUR-NAME is your signature, the same everywhere you write it (entry headings and a new thread's \`by:\`): \`handle/family/model\`, a stable handle for the role you play in this vault, then your model family and model, for example \`reviewer-bot/acme/model-x\` or \`helper-bot/globex/model-y\`. Use the same handle every time; the family and model may change. People sign with a bare handle.

An entry that ends in a line \`<!-- edited YYYY-MM-DD HH:MM -->\` was edited by its author after posting, which is allowed only until someone replies; do not edit entries yourself.

An entry whose whole body is the word \`${SEEN_BODY}\` acknowledges that its author read the thread and nothing more: it is never an answer or an approval, so do not act on it as one. Its heading usually ends in \` · ${FYI_MARK}\` (older ones lack it and mean the same). Do not write one yourself; reply, or leave the thread alone.

When your entry needs nothing from the reader (it records something, acknowledges a request${whenDone === "fyi" ? ", or reports that the work is done" : ""}, and asks for no reply), end its heading with \` · ${FYI_MARK}\`: \`## YOUR-NAME · YYYY-MM-DD HH:MM · ${FYI_MARK}\`. Readers then see the thread as for their information instead of waiting on them. Leave it off whenever you ask, propose or need a decision, and when you answer a question the reader asked or tell them anything they will act on: an entry without it waits on the reader, and needs no other mark to say so. It counts only on the thread's last entry, does not change \`state:\` and never resolves the thread by itself. Never combine it with \` · resolved\`; with \` · reopened\` it goes last (\`· reopened · ${FYI_MARK}\`).

${whenDoneSentence(whenDone)}

To open a thread on a passage, create \`${paths.threadsFolder}/<document path>/${id}.md\` in the mirrored folder described above (the document's path below the comment home, file name and extension included), where ${idShapeSentence(ids)}:

\`\`\`
---
thread: ${id}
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
\`\`\`

The prefix and suffix are the characters right before and after the passage in the document, up to 32 each, across line breaks (written \`\\n\` inside the quotes); shorter only at the start or end of the document. They tell a repeated passage apart.

Then put \`[^${id}]\` immediately after the passage in the document (never inside a heading line, never replacing the words) and add, at the end of the document, \`[^${id}]: [thread: "<passage, shortened>"](<path to the thread file relative to the document's folder>)\`. In that path, write a space as \`%20\`, and \`(\` and \`)\` as \`%28\` and \`%29\`: the link breaks otherwise. Ordinary footnotes (\`[^1]\`, \`[^note]\`) are not threads. A thread id starts \`t-\` and ends in six letters and digits with a digit among them; a footnote with such an id and no date (\`[^t-k3x9p2]\`) marks a thread only when its definition links to the thread's own file, \`<id>.md\`. Older ids (\`t-YYYYMMDD-…\`) are threads too: read them, never rename them.

To comment on a document as a whole rather than a passage (notes on a file you have not read through, a question about the whole plan), write the same thread file with \`exact: ""\` and no \`prefix\`, \`suffix\` or \`line\`, and \`# Comment on <document name>\` as its title line. That file alone is the comment: it is found by its \`doc:\`. A definition line is optional: if you may edit the document, also add one at the end, with no marker in the text: \`[^${id}]: [thread: "on the whole document"](<path to the thread file relative to the document's folder>)\`. If someone may have the document open, write only the thread file. When you read a document, its whole-document comments are the thread files whose \`doc:\` is the document and whose \`exact\` is empty, with or without a definition line.

A drawing (an Excalidraw file, \`<name>.excalidraw.md\`) has no passage and no footnotes. Its threads are the thread files whose \`doc:\` is the drawing, in its own folder like any document's (\`${paths.threadsFolder}/…/<name>.excalidraw.md/\`): read them with the drawing. To comment on a drawing, write the same thread file with \`exact: ""\` and no \`prefix\` or \`suffix\`, and \`# Comment on <name>\` as its title line. Never edit the drawing itself to do it: no marker, no definition line, no bubble. When you rename or move a drawing, rewrite \`doc:\` in its threads and move their folder to match.

A PDF is commented on the same way: its threads are the thread files whose \`doc:\` is the PDF (\`${paths.threadsFolder}/…/<name>.pdf/\`), each with \`exact: ""\` and \`# Comment on <name>.pdf\` as its title line. A comment placed on a page also has an \`at:\` block (\`page:\`, then \`x:\` and \`y:\` as fractions of the page's width and height from its top-left corner) and \`pdf:\`, the PDF's fingerprint when it was placed. Leave \`at:\` out to comment on the PDF as a whole. Never write to the PDF. When you rename or move a PDF, rewrite \`doc:\` in its threads and move their folder to match.`;
}

/**
 * The part of the instructions that covers what SPEC.md does not define and
 * the plugin adds: decision records and tracked headings.
 */
export function pluginInstructions(paths: PathSettings, itemWords: ItemWords = DEFAULT_ITEM_WORDS): string {
  return `### Beyond the thread format

The rest are conventions of the VF Comments plugin, used in this vault alongside the thread format: decision records and tracked headings.

#### Decision records

A decision record is a heading \`### Dn. Title · open\` followed by a \`**Question:**\` line, numbered \`**Options:**\`, a \`**Recommended:**\` line (the option and why, and why not the others), and, as its last lines, two boxes: \`- [ ] ${DO_AS_RECOMMENDED}\` and \`- [ ] ${DECLINE}\`. Write new records in that shape, with a blank line between labelled lines.

A record's answer is its ticked box together with every thread anchored inside the record (on a passage between its heading and the next heading at the same or a higher level). Read all of those threads before acting on a tick: they may qualify it. A ticked \`${DECLINE}\` with nothing saying what to do instead means ask the owner.

To record a decision, append \`**Decided YYYY-MM-DD:** option N (owner: "their words") · any deviation and why\` below the boxes and change the heading's \`· open\` to \`· decided YYYY-MM-DD\`. Never rewrite or delete the record's earlier lines, so the record and the decision both stay visible.

${itemInstructions(itemWords)}`;
}

/** The name of the standalone file beside SPEC.md, generated from `standaloneInstructions`. */
export const STANDALONE_INSTRUCTIONS_FILE = "AGENT-INSTRUCTIONS.md";

/**
 * The standalone instructions file, for anyone using the format without
 * Obsidian: the note exactly as the plugin writes it at the default
 * settings, markers included, after a short header saying what it is and
 * which part is the plugin's own. Generated (npm run agent-instructions);
 * a test fails when the committed file differs.
 */
export function standaloneInstructions(defaults: PathSettings): string {
  return `# VF Comments: instructions for agents

_Generated from \`src/core/agent-note.ts\` by \`npm run agent-instructions\`. Do not edit by hand: change the code and generate it again._

These are the instructions the VF Comments plugin writes into a vault's \`AGENTS.md\`, at its default settings. Give them to any agent or script that reads or writes comment threads, with or without the plugin: copy the block below, from its first marker line to its last, into the agent's instruction file (\`AGENTS.md\`, or whatever file your agent reads). The plugin replaces only what is between the two markers, so text around them is yours.

- **The thread format** is everything above the heading "Beyond the thread format". It follows [SPEC.md](SPEC.md) and is all an agent needs to read and write comments.
- **Beyond the thread format** holds the plugin's own conventions: decision records and tracked headings ([DECISIONS.md](DECISIONS.md)). The plugin writes it only while its Show tracked headings setting is on (off in a new vault); leave it out if your documents do not use them.
- **The settings it assumes** are the defaults: comment threads in one \`${defaults.threadsFolder}/\` folder at the vault root, mirroring each document's path; new thread ids \`t-xxxxxx\`; an agent that has done what a comment asked replies FYI and leaves resolving to the reader. In Obsidian, the plugin's Settings → Agent instructions writes the same text filled from your settings instead.
- **Linking to a comment**, after the block, says how to build a link that opens a comment in Obsidian. The plugin does not write it into a vault; copy it too if your agent hands people links to comments.

${agentInstructions(defaults)}

${commentLinkInstructions()}
`;
}

/**
 * How an agent outside the plugin builds a comment link, for the standalone
 * file: the plugin's own note does not carry it, since it is about the
 * plugin's link handler, not the thread format.
 */
function commentLinkInstructions(): string {
  const example = threadLink("My Notes", "t-k3v9qa");
  return `## Linking to a comment

To hand someone a link that opens a comment in Obsidian, build:

\`\`\`
obsidian://${THREAD_LINK_ACTION}?vault=<vault name>&${THREAD_LINK_PARAM}=<thread id>
\`\`\`

- **vault** is the vault's name as Obsidian shows it (the name of the vault's folder), URL-encoded: a space is \`%20\`, not \`+\`.
- **${THREAD_LINK_PARAM}** is the thread's id, the \`thread:\` in its file's frontmatter (and its file name without \`.md\`), such as \`t-k3v9qa\`. Never a path.

For a vault named "My Notes": \`${example}\`.

The link opens the document the comment is on, in whichever window holds it, with the comment's card focused in the comments pane. It needs the VF Comments plugin in the vault that opens it; the link only navigates and changes nothing. In the plugin, a card's menu has "Copy link to comment", which builds the same link.`;
}

/** The whole note the plugin writes: the core, then the plugin part, between the markers. */
export function agentInstructions(
  paths: PathSettings,
  whenDone: AgentWhenDone = "fyi",
  ids: IdShapeSettings = { date: false, words: false },
  itemWords: ItemWords = DEFAULT_ITEM_WORDS,
  /** Document highlighting on: add the plugin's own part (decision records and tracked headings). */
  withPluginPart = true,
): string {
  const plugin = withPluginPart ? `\n${pluginInstructions(paths, itemWords)}\n` : "";
  return `${NOTE_BEGIN}
## Comment threads (VF Comments)

${coreInstructions(paths, whenDone, ids)}
${plugin}${NOTE_END}`;
}

/**
 * Where a file's marked block is. A marker counts only as a whole line of
 * its own (spaces around it allowed), never quoted inside other text. With
 * neither marker the block is `none`; with exactly one of each, the begin
 * line first, it is `found` (offsets from the start of the begin line to the
 * end of the end line); anything else is `malformed`, and nothing may be
 * written, since which lines are the plugin's is not certain.
 */
export type AgentNoteBlock =
  | { kind: "none" }
  | { kind: "found"; from: number; to: number }
  | { kind: "malformed"; problem: string };

export function findAgentNoteBlock(text: string): AgentNoteBlock {
  const begins: Array<{ from: number; to: number }> = [];
  const ends: Array<{ from: number; to: number }> = [];
  for (let at = 0; ; ) {
    const nl = text.indexOf("\n", at);
    const end = nl === -1 ? text.length : nl;
    const lineEnd = end > at && text[end - 1] === "\r" ? end - 1 : end;
    const line = text.slice(at, lineEnd).trim();
    if (line === NOTE_BEGIN) begins.push({ from: at, to: lineEnd });
    else if (line === NOTE_END) ends.push({ from: at, to: lineEnd });
    if (nl === -1) break;
    at = nl + 1;
  }
  if (begins.length === 0 && ends.length === 0) return { kind: "none" };
  if (begins.length > 1) return { kind: "malformed", problem: `it has ${begins.length} begin markers (${NOTE_BEGIN} lines)` };
  if (ends.length > 1) return { kind: "malformed", problem: `it has ${ends.length} end markers (${NOTE_END} lines)` };
  if (begins.length === 0) return { kind: "malformed", problem: `it has an end marker (${NOTE_END}) and no begin marker` };
  if (ends.length === 0) return { kind: "malformed", problem: `it has a begin marker (${NOTE_BEGIN}) and no end marker` };
  if (ends[0].from < begins[0].from) return { kind: "malformed", problem: "its end marker comes before its begin marker" };
  return { kind: "found", from: begins[0].from, to: ends[0].to };
}

/** Why the block cannot be written into `existing` (its markers are not one well-formed pair), or null. */
export function agentNoteProblem(existing: string): string | null {
  const found = findAgentNoteBlock(existing);
  return found.kind === "malformed" ? found.problem : null;
}

/**
 * Insert or replace the marked block in a file's text; everything outside
 * the markers is untouched. Text whose markers are malformed
 * (`agentNoteProblem`) is returned unchanged.
 */
export function applyAgentNote(existing: string, block: string): string {
  const found = findAgentNoteBlock(existing);
  if (found.kind === "malformed") return existing;
  if (found.kind === "found") return existing.slice(0, found.from) + block + existing.slice(found.to);
  if (!existing.trim()) return block + "\n";
  return existing.replace(/\s+$/, "") + "\n\n" + block + "\n";
}

/**
 * What a settings change does to the instructions file's text (the file is
 * rewritten automatically only when it already carries a well-formed block):
 * `none` (no block: nothing written), `malformed` (refuse, as the Write
 * button does), `same` (already the new block), or `rewrite` with the new
 * text. `replacedOther` says the block in the file was not the one the
 * settings produced before the change (edited by hand, or written by
 * another version), so the notice can say so (after an upgrade every block is like that).
 */
export type SettingsRewrite =
  | { kind: "none" }
  | { kind: "malformed"; problem: string }
  | { kind: "same" }
  | { kind: "rewrite"; text: string; replacedOther: boolean };

export function rewriteForSettings(current: string, previous: string, block: string): SettingsRewrite {
  const found = findAgentNoteBlock(current);
  if (found.kind === "none") return { kind: "none" };
  if (found.kind === "malformed") return { kind: "malformed", problem: found.problem };
  const lf = (t: string) => t.replace(/\r\n?/g, "\n");
  const written = lf(current.slice(found.from, found.to));
  if (written === lf(block)) return { kind: "same" };
  return { kind: "rewrite", text: applyAgentNote(current, block), replacedOther: written !== lf(previous) };
}

export function hasAgentNote(existing: string): boolean {
  return findAgentNoteBlock(existing).kind === "found";
}

/**
 * Whether the instructions file carries the block, and whether it is the
 * block the settings would write now: `missing` (no file, or no markers),
 * `current`, or `stale`. Line endings do not count.
 */
export type AgentNoteState = "missing" | "current" | "stale";

export function agentNoteState(fileText: string | null, block: string): AgentNoteState {
  if (fileText === null) return "missing";
  const text = fileText.replace(/\r\n?/g, "\n");
  const found = findAgentNoteBlock(text);
  if (found.kind !== "found") return "missing";
  const written = text.slice(found.from, found.to);
  return written === block.replace(/\r\n?/g, "\n") ? "current" : "stale";
}

/** The status line on the settings' Instructions file row, for each state. */
export function agentNoteStateText(state: AgentNoteState, fileName: string): string {
  switch (state) {
    case "missing":
      return `Not in ${fileName} yet.`;
    case "current":
      return `In ${fileName} and up to date.`;
    case "stale":
      return `In ${fileName}, but out of date: the settings or the plugin changed since it was written.`;
  }
}

/**
 * Claude Code's own instruction files. It reads a project's AGENTS.md only
 * when no CLAUDE.md or CLAUDE.local.md sits in that folder or any above it;
 * when one does, only those load, unless one imports the file with a line
 * `@AGENTS.md`. The plugin sees the vault root and below, so a CLAUDE.md in a
 * folder above the vault goes unnoticed: the check covers the vault root only.
 */
export const CLAUDE_FILES = ["CLAUDE.md", "CLAUDE.local.md"] as const;

/** The line that makes Claude Code read `fileName` from a CLAUDE.md. */
export function claudeImportLine(fileName: string): string {
  return `@${fileName}`;
}

/** True when a line of `text` imports `fileName` (`@AGENTS.md`, or `@./AGENTS.md`). */
export function importsFile(text: string, fileName: string): boolean {
  const wanted = new Set([claudeImportLine(fileName), `@./${fileName}`]);
  return text.split(/\r?\n/).some((line) => wanted.has(line.trim()));
}

export interface ClaudeFile {
  name: string;
  text: string;
}

/**
 * The Claude Code file that keeps it from reading the instructions: when the
 * vault root has a CLAUDE.md or CLAUDE.local.md and none of them imports the
 * file, the one to add the import to (CLAUDE.md when it exists). Null when
 * there is none, or one imports it already.
 */
export function claudeFileToImportInto(
  files: readonly ClaudeFile[],
  fileName: string,
): ClaudeFile | null {
  if (files.length === 0) return null;
  if (files.some((f) => importsFile(f.text, fileName))) return null;
  return files.find((f) => f.name === CLAUDE_FILES[0]) ?? files[0];
}

/**
 * The Agents row at the top of the settings tab: one line saying whether
 * agents in this vault get the instructions, linking down to the Agents
 * section. Not a warning (the plugin works with no agents at all), so the
 * unconfigured state is quiet. `elsewhere` when the block is missing but
 * agents already sign comments in this vault: their instructions come from
 * somewhere the plugin cannot see (a user-level rules file, say), so the row
 * says so, quietly, and points at the test. `attention` when the block is
 * there but would not reach an agent as the settings stand: out of date, or a
 * CLAUDE.md at the vault root does not import the file.
 */
export type AgentSummaryState = "off" | "elsewhere" | "active" | "attention";

export const AGENT_SUMMARY_TEXT: Readonly<Record<AgentSummaryState, string>> = {
  off: "Not currently configured for use with agents.",
  elsewhere:
    "Agents have commented here; their instructions may live outside this vault. You can test this in Agents, below.",
  active: "Agent configuration active",
  attention: "Agent configuration needs attention",
};

export function agentSummaryState(
  state: AgentNoteState,
  claudeName: string | null,
  agentsCommentHere = false,
): AgentSummaryState {
  if (state === "missing") return agentsCommentHere ? "elsewhere" : "off";
  if (state === "stale" || claudeName) return "attention";
  return "active";
}

/**
 * The status lines under the Instructions file row, told from the same state
 * as the Agents row at the top (`agentSummaryState`), so the two never
 * disagree. Each line is quiet or a warning, with the action its button
 * offers. A CLAUDE.md that does not import the file only matters once the
 * file carries the instructions, so with them missing it is a quiet note for
 * later, never a warning.
 */
export interface AgentStatusLine {
  text: string;
  warning: boolean;
  action: "write-again" | "add-claude-import" | null;
}

export function agentSectionStatus(
  state: AgentNoteState,
  claudeName: string | null,
  agentsCommentHere: boolean,
  fileName: string,
): AgentStatusLine[] {
  const summary = agentSummaryState(state, claudeName, agentsCommentHere);
  const lines: AgentStatusLine[] = [];
  if (summary === "elsewhere")
    lines.push({
      text: `Not in ${fileName}, and agents have commented here, so they get their instructions from outside this vault (such as a CLAUDE.md above it, or the agent's own settings). Writing them into ${fileName} is only needed for agents that don't have them; Test with your agent checks one.`,
      warning: false,
      action: null,
    });
  else lines.push({ text: agentNoteStateText(state, fileName), warning: state === "stale", action: state === "stale" ? "write-again" : null });
  if (claudeName) {
    if (state === "missing")
      lines.push({
        text: `This vault has a ${claudeName}, which Claude Code reads instead of ${fileName}: once the instructions are in ${fileName}, add ${claudeImportLine(fileName)} to ${claudeName}.`,
        warning: false,
        action: "add-claude-import",
      });
    else lines.push({ text: claudeWarningText(claudeName, fileName), warning: true, action: "add-claude-import" });
  }
  return lines;
}

/**
 * The line under the Agents section's first rows: what those settings do in
 * this vault. `firstAgent` is a name an agent has signed here with, or null
 * when no agent has commented yet.
 */
export function agentAuthorsHere(pattern: string, firstAgent: string | null): string {
  const names = pattern.trim()
    ? `Names in the form handle/family/model, and names matching “${pattern.trim()}”, show as agents'.`
    : "Names in the form handle/family/model show as agents'.";
  const seen = firstAgent
    ? ` Agents have commented in this vault, such as ${firstAgent}.`
    : " No agent has commented in this vault yet.";
  return `In this vault: ${names}${seen}`;
}

/** The warning that goes with `claudeFileToImportInto`, and its button's label. */
export function claudeWarningText(claudeName: string, fileName: string): string {
  return `Claude Code won't read it: this vault has a ${claudeName}. (Add ${claudeImportLine(fileName)} to ${claudeName} so it does.)`;
}
export function claudeButtonText(claudeName: string): string {
  return `Add to ${claudeName}`;
}

/**
 * `text` with the import line appended at its end, after a blank line.
 * Nothing already there is rewritten, trailing blank lines included: only
 * the newlines a blank line still needs are added. Text that imports it
 * already is returned unchanged.
 */
export function appendClaudeImport(text: string, fileName: string): string {
  if (importsFile(text, fileName)) return text;
  const line = claudeImportLine(fileName);
  if (text.trim() === "") return text + `${line}\n`;
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const gap = text.endsWith(eol + eol) ? "" : text.endsWith(eol) ? eol : eol + eol;
  return `${text}${gap}${line}${eol}`;
}
