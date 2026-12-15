import assert from "node:assert/strict";
import test from "node:test";

import {
  NOTE_BEGIN,
  NOTE_END,
  agentInstructions,
  agentSummaryState,
  agentSectionStatus,
  agentAuthorsHere,
  AGENT_SUMMARY_TEXT,
  agentNoteProblem,
  agentNoteState,
  agentNoteStateText,
  appendClaudeImport,
  applyAgentNote,
  claudeFileToImportInto,
  claudeWarningText,
  coreInstructions,
  findAgentNoteBlock,
  hasAgentNote,
  importsFile,
  pluginInstructions,
  rewriteForSettings,
} from "../src/core/agent-note";
import { DEFAULT_PATH_SETTINGS } from "../src/core/paths";

const DESIGN = { ...DEFAULT_PATH_SETTINGS, threadsHome: "named-folder" as const, rootFolder: "design" };

test("the agent note names the real folders and is delimited", () => {
  const note = agentInstructions(DESIGN);
  assert.ok(note.startsWith(NOTE_BEGIN) && note.endsWith(NOTE_END));
  assert.ok(note.includes("`vfcomments/<document path>/`"));
  assert.ok(note.includes("`design/vfcomments/stories/plan.md/`"));
  const beside = agentInstructions({ threadsFolder: "comments", threadsHome: "beside-document", rootFolder: "" });
  assert.ok(beside.includes("the document's own folder") && beside.includes("`comments/<document path>/`"));
});

test("applyAgentNote appends once and replaces in place afterwards", () => {
  const note = agentInstructions(DESIGN);
  const empty = applyAgentNote("", note);
  assert.equal(empty, note + "\n");
  const appended = applyAgentNote("# AGENTS\n\nRead this first.\n", note);
  assert.ok(appended.startsWith("# AGENTS\n\nRead this first.\n\n" + NOTE_BEGIN));
  assert.ok(hasAgentNote(appended));
  const newer = note.replace("## Comment threads (VF Comments)", "## Comment threads (VF Comments, v2)");
  const replaced = applyAgentNote(appended + "\nTrailing text.\n", newer);
  assert.equal(replaced.split(NOTE_BEGIN).length, 2, "one block");
  assert.ok(replaced.includes("v2)") && replaced.endsWith("\nTrailing text.\n"));
  assert.ok(replaced.startsWith("# AGENTS\n\nRead this first."));
});

test("the agent note says how to comment on a drawing without editing it", () => {
  const note = agentInstructions(DESIGN);
  assert.ok(note.includes("`vfcomments/…/<name>.excalidraw.md/`"));
  assert.ok(note.includes('`exact: ""`'));
  assert.ok(note.includes("Never edit the drawing itself"));
});

test("the agent note asks agents to sign with handle, family and model", () => {
  assert.ok(agentInstructions(DESIGN).includes("`handle/family/model`"));
});

test("the agent note says a seen entry acknowledges reading and is never an answer", () => {
  const note = agentInstructions(DESIGN);
  assert.ok(note.includes("whose whole body is the word `seen`"));
  assert.ok(note.includes("never an answer or an approval"));
});

test("the agent note says when to end a heading in · fyi, and that it never resolves", () => {
  const note = agentInstructions(DESIGN);
  assert.ok(note.includes("`## YOUR-NAME · YYYY-MM-DD HH:MM · fyi`"));
  assert.ok(note.includes("reports that the work is done"));
  assert.ok(note.includes("an entry without it waits on the reader"));
  assert.ok(note.includes("never resolves the thread"));
  assert.ok(note.includes("Never combine it with ` · resolved`"));
});

test("the agent note says how decision records are written, read and closed", () => {
  const note = agentInstructions(DESIGN);
  assert.ok(note.includes("#### Decision records"));
  assert.ok(note.includes("`- [ ] do as recommended`") && note.includes("`- [ ] decline`"));
  assert.ok(note.includes("Read all of those threads before acting on a tick"));
  assert.ok(note.includes("`**Decided YYYY-MM-DD:**"));
  assert.ok(note.includes("`· decided YYYY-MM-DD`"));
  assert.ok(note.includes("Never rewrite or delete the record's earlier lines"));
});

test("the agent note says to escape a body line that reads as an entry heading", () => {
  const note = agentInstructions(DESIGN);
  assert.ok(note.includes("put a backslash before it (`\\## NAME · YYYY-MM-DD HH:MM`)"));
});

test("by default the note has agents reply FYI when done and leave resolving to the reader", () => {
  const note = agentInstructions(DESIGN);
  assert.equal(note, agentInstructions(DESIGN, "fyi"));
  assert.ok(note.includes("leave the thread open: resolving it is the reader's call"));
  assert.ok(!note.includes("resolve the thread: append"));
});

test("set to resolve, the note has agents resolve the thread when done, and nothing says otherwise", () => {
  const note = agentInstructions(DESIGN, "resolve");
  assert.ok(note.includes("When you have done what a comment asked, resolve the thread"));
  assert.ok(note.includes("set `state: resolved`"));
  assert.ok(!note.includes("reports that the work is done"));
  assert.ok(!note.includes("the reader resolves it"));
  assert.ok(!note.includes("resolving it is the reader's call"));
  // What · fyi means is unchanged.
  assert.ok(note.includes("`## YOUR-NAME · YYYY-MM-DD HH:MM · fyi`"));
  assert.ok(note.includes("Never combine it with ` · resolved`"));
});

test("the agent note says how to write a space or parenthesis in a link path", () => {
  const note = agentInstructions(DESIGN);
  assert.ok(note.includes("write a space as `%20`, and `(` and `)` as `%28` and `%29`: the link breaks otherwise."));
});

test("the agent note says how to comment on a whole document, with or without its line", () => {
  const note = agentInstructions(DESIGN);
  assert.ok(note.includes("To comment on a document as a whole"));
  assert.ok(note.includes('[thread: "on the whole document"]'));
  assert.ok(note.includes("write only the thread file"));
});

test("the note names the vault's id shape", () => {
  assert.ok(agentInstructions(DESIGN).includes("[^t-xxxxxx]"));
  const dated = agentInstructions(DESIGN, "fyi", { date: true, words: false });
  assert.ok(dated.includes("/t-YYYYMMDD-xxxxxx.md"));
  const both = agentInstructions(DESIGN, "fyi", { date: true, words: true });
  assert.ok(both.includes("t-YYYYMMDD-words-xxxxxx"));
  assert.ok(both.includes("up to three words of the passage"));
});

test("the agent note says exactly what each tracked-heading state means, and that review and FYI block nothing", () => {
  const note = agentInstructions(DESIGN);
  assert.ok(note.includes("#### Tracked headings: open, review, FYI, closed"));
  assert.ok(note.includes("**Open** (`### D3. Title · open`): you need the reader's decision before going on."));
  assert.ok(note.includes("**Review** (`## Title · review`): you did this, and the reader should know, because it is complicated, interesting or debatable. It blocks nothing"));
  assert.ok(note.includes("**FYI** (`## Title · fyi`): you did this. Nothing more is meant, and nothing is needed."));
  assert.ok(note.includes("If you need a decision, write an open heading, never a review heading"));
  assert.ok(note.includes("- [ ] seen"));
  // A vault with its own words gets them in the note.
  const own = agentInstructions(DESIGN, "fyi", { date: false, words: false }, {
    open: "todo", review: "look", fyi: "note", closed: "read",
  });
  assert.ok(own.includes("`## Title · look`") && own.includes("`- [ ] read`"));
});

test("with the default, the note puts every document's threads in one folder at the vault root", () => {
  const note = agentInstructions(DEFAULT_PATH_SETTINGS);
  assert.equal(DEFAULT_PATH_SETTINGS.threadsHome, "vault-root");
  assert.ok(note.includes("Threads live in `vfcomments/<document path>/` under the vault root (so `notes/plan.md` keeps its threads in `vfcomments/notes/plan.md/`): the document's path from there"));
  assert.ok(!note.includes("ancestor folder named"));
  const beside = agentInstructions({ ...DEFAULT_PATH_SETTINGS, threadsHome: "beside-document" });
  assert.ok(beside.includes("under the document's own folder (so `notes/plan.md` keeps its threads in `notes/vfcomments/plan.md/`):"));
});

test("agentNoteState: missing without the file or its markers, current when it matches, stale otherwise", () => {
  const block = agentInstructions(DESIGN);
  assert.equal(agentNoteState(null, block), "missing");
  assert.equal(agentNoteState("# AGENTS\n\nNothing of ours.\n", block), "missing");
  assert.equal(agentNoteState(NOTE_END + "\n" + NOTE_BEGIN, block), "missing");
  const written = applyAgentNote("# AGENTS\n\nRead this first.\n", block);
  assert.equal(agentNoteState(written, block), "current");
  assert.equal(agentNoteState(written.replace(/\n/g, "\r\n"), block), "current", "line endings do not count");
  assert.equal(agentNoteState(written, agentInstructions(DESIGN, "resolve")), "stale");
  assert.equal(agentNoteState(written.replace("Decision records", "Decisions"), block), "stale");
});

test("the status lines name the configured file", () => {
  assert.equal(agentNoteStateText("missing", "AGENTS.md"), "Not in AGENTS.md yet.");
  assert.equal(agentNoteStateText("current", "AI.md"), "In AI.md and up to date.");
  assert.equal(
    agentNoteStateText("stale", "AGENTS.md"),
    "In AGENTS.md, but out of date: the settings or the plugin changed since it was written.",
  );
  assert.equal(
    claudeWarningText("CLAUDE.md", "AGENTS.md"),
    "Claude Code won't read it: this vault has a CLAUDE.md. (Add @AGENTS.md to CLAUDE.md so it does.)",
  );
});

test("a CLAUDE.md without the import is named; with it, or with none, nothing is", () => {
  assert.equal(claudeFileToImportInto([], "AGENTS.md"), null);
  const bare = { name: "CLAUDE.md", text: "# Project\n\nRules.\n" };
  assert.equal(claudeFileToImportInto([bare], "AGENTS.md"), bare);
  assert.equal(claudeFileToImportInto([{ name: "CLAUDE.md", text: "Rules.\n\n@AGENTS.md\n" }], "AGENTS.md"), null);
  assert.equal(claudeFileToImportInto([{ name: "CLAUDE.md", text: "  @./AGENTS.md  \n" }], "AGENTS.md"), null);
  // The import names the configured file, not AGENTS.md.
  assert.equal(claudeFileToImportInto([{ name: "CLAUDE.md", text: "@AGENTS.md\n" }], "AI.md")?.name, "CLAUDE.md");
  // Only CLAUDE.local.md: that is the one named; with both, CLAUDE.md; an import in either is enough.
  const local = { name: "CLAUDE.local.md", text: "Mine.\n" };
  assert.equal(claudeFileToImportInto([local], "AGENTS.md"), local);
  assert.equal(claudeFileToImportInto([local, bare], "AGENTS.md"), bare);
  assert.equal(claudeFileToImportInto([{ ...local, text: "@AGENTS.md" }, bare], "AGENTS.md"), null);
  // A mention inside a sentence is not an import.
  assert.ok(!importsFile("Read @AGENTS.md first.\n", "AGENTS.md"));
});

test("appendClaudeImport adds one line after a blank line and rewrites nothing", () => {
  assert.equal(appendClaudeImport("# Project\n\nRules.\n", "AGENTS.md"), "# Project\n\nRules.\n\n@AGENTS.md\n");
  assert.equal(appendClaudeImport("Rules.", "AGENTS.md"), "Rules.\n\n@AGENTS.md\n");
  assert.equal(appendClaudeImport("Rules.\n\n\n", "AGENTS.md"), "Rules.\n\n\n@AGENTS.md\n");
  assert.equal(appendClaudeImport("Rules.\r\n", "AGENTS.md"), "Rules.\r\n\r\n@AGENTS.md\r\n");
  assert.equal(appendClaudeImport("", "AI.md"), "@AI.md\n");
  const done = "Rules.\n\n@AGENTS.md\n";
  assert.equal(appendClaudeImport(done, "AGENTS.md"), done);
});

// Ported from the security review's reproductions (F3).
test("a begin marker quoted inside other text is not a marker: Update replaces only the real block", () => {
  const block = `${NOTE_BEGIN}\nNEW BLOCK\n${NOTE_END}`;
  const existing = [
    "# Project rules",
    `<!-- an agent wrote this: ${NOTE_BEGIN} -->`,
    "USER RULE 1: never push to main",
    "USER RULE 2: keep secrets out of git",
    `${NOTE_BEGIN}`,
    "old block",
    `${NOTE_END}`,
    "",
  ].join("\n");
  const out = applyAgentNote(existing, block);
  assert.ok(out.includes("USER RULE 1"), "the user's text above the real block is kept");
  assert.ok(out.includes("USER RULE 2"));
  assert.ok(out.includes("NEW BLOCK") && !out.includes("old block"));
});

test("markers count only as whole lines, spaces and CRLF allowed", () => {
  assert.deepEqual(findAgentNoteBlock("# A\n\nText.\n"), { kind: "none" });
  assert.deepEqual(findAgentNoteBlock(`see ${NOTE_BEGIN} and ${NOTE_END} in prose`), { kind: "none" });
  const text = `# A\r\n  ${NOTE_BEGIN}  \r\nold\r\n${NOTE_END}\r\ntail\r\n`;
  const found = findAgentNoteBlock(text);
  assert.equal(found.kind, "found");
  const out = applyAgentNote(text, `${NOTE_BEGIN}\nnew\n${NOTE_END}`);
  assert.ok(out.startsWith("# A\r\n") && out.endsWith("\r\ntail\r\n") && out.includes("new") && !out.includes("old"));
});

test("two begin or end markers, or markers out of order, write nothing", () => {
  const block = `${NOTE_BEGIN}\nNEW\n${NOTE_END}`;
  const cases = [
    [NOTE_BEGIN, "mine", NOTE_BEGIN, "old", NOTE_END].join("\n"),
    [NOTE_BEGIN, "old", NOTE_END, "mine", NOTE_END].join("\n"),
    [NOTE_END, "mine", NOTE_BEGIN].join("\n"),
    ["mine", NOTE_BEGIN, "old"].join("\n"),
    ["old", NOTE_END, "mine"].join("\n"),
  ];
  for (const text of cases) {
    assert.ok(agentNoteProblem(text), text);
    assert.equal(applyAgentNote(text, block), text, "unchanged");
    assert.equal(hasAgentNote(text), false);
    assert.equal(agentNoteState(text, block), "missing");
  }
  assert.match(agentNoteProblem(cases[0]) ?? "", /2 begin markers/);
  assert.match(agentNoteProblem(cases[2]) ?? "", /before its begin marker/);
  assert.equal(agentNoteProblem(applyAgentNote("# A\n", block)), null);
});

test("the note never tells an agent to file a thread under the document's name alone", () => {
  for (const paths of [DEFAULT_PATH_SETTINGS, DESIGN, { ...DEFAULT_PATH_SETTINGS, threadsHome: "beside-document" as const }]) {
    const note = agentInstructions(paths);
    assert.ok(!note.includes("<document name>/"), "no <document name>/ path");
    assert.ok(note.includes(`${paths.threadsFolder}/<document path>/`), "the mirrored path");
  }
});

test("the note is the core, filled from the settings, then the plugin part", () => {
  const ids = { date: true, words: false };
  const core = coreInstructions(DESIGN, "resolve", ids);
  const plugin = pluginInstructions(DESIGN);
  const note = agentInstructions(DESIGN, "resolve", ids);
  assert.ok(note.includes(`${core}\n\n${plugin}`));
  assert.ok(note.indexOf(core) < note.indexOf(plugin));
  // The core covers what SPEC.md defines (drawings and PDFs included); the plugin part the rest.
  assert.doesNotMatch(core, /decision record|### Tracked headings/i);
  assert.match(core, /Excalidraw/);
  assert.match(core, /`at:` block/);
  assert.doesNotMatch(plugin, /Excalidraw|PDF/);
  assert.match(plugin, /#### Decision records/);
  assert.match(plugin, /^### Beyond the thread format\n/);
  assert.match(plugin, /#### Tracked headings/);
  assert.match(core, /` · fyi`/);
  assert.match(core, /resolve the thread/);
  assert.match(core, /t-YYYYMMDD-xxxxxx/);
});

test("a settings change rewrites only a well-formed block, between its markers", () => {
  const before = agentInstructions(DESIGN, "fyi");
  const after = agentInstructions(DESIGN, "resolve");
  const file = `# Our agents\n\nHouse rules.\n\n${before}\n\nMore of ours.\n`;
  const out = rewriteForSettings(file, before, after);
  assert.equal(out.kind, "rewrite");
  if (out.kind !== "rewrite") return;
  assert.equal(out.text, `# Our agents\n\nHouse rules.\n\n${after}\n\nMore of ours.\n`);
  assert.equal(out.replacedOther, false);
  // No block: nothing is written (the settings never add one).
  assert.deepEqual(rewriteForSettings("# Our agents\n", before, after), { kind: "none" });
  // Malformed markers: refused, as the Write button refuses.
  const broken = rewriteForSettings(`${NOTE_BEGIN}\nx\n${NOTE_BEGIN}\n${NOTE_END}\n`, before, after);
  assert.equal(broken.kind, "malformed");
  // Already the new block: nothing to do.
  assert.deepEqual(rewriteForSettings(file.replace(before, after), before, after), { kind: "same" });
});

test("a block edited by hand is still rewritten, and the rewrite says so", () => {
  const before = agentInstructions(DESIGN, "fyi");
  const after = agentInstructions(DESIGN, "resolve");
  const edited = before.replace("When you read a document", "Always, when you read a document");
  const out = rewriteForSettings(`${edited}\n`, before, after);
  assert.equal(out.kind, "rewrite");
  if (out.kind === "rewrite") {
    assert.equal(out.replacedOther, true);
    assert.equal(out.text, `${after}\n`);
  }
  // Windows line endings in the file do not count as an edit.
  const crlf = rewriteForSettings(`${before.replace(/\n/g, "\r\n")}\r\n`, before, after);
  assert.equal(crlf.kind === "rewrite" && crlf.replacedOther, false);
});

test("the Agents row at the top of settings says off, active or needs attention", () => {
  assert.equal(agentSummaryState("missing", null), "off");
  // No block outranks the import: there is nothing to import yet.
  assert.equal(agentSummaryState("missing", "CLAUDE.md"), "off");
  assert.equal(agentSummaryState("current", null), "active");
  assert.equal(agentSummaryState("current", "CLAUDE.md"), "attention");
  assert.equal(agentSummaryState("stale", null), "attention");
  assert.equal(AGENT_SUMMARY_TEXT.off, "Not currently configured for use with agents.");
  assert.equal(AGENT_SUMMARY_TEXT.active, "Agent configuration active");
  assert.equal(AGENT_SUMMARY_TEXT.attention, "Agent configuration needs attention");
});

test("with no block but agent-signed comments in the vault, the Agents row says the instructions may live elsewhere", () => {
  assert.equal(agentSummaryState("missing", null, true), "elsewhere");
  assert.equal(agentSummaryState("missing", "CLAUDE.md", true), "elsewhere");
  // A block in the file decides it, whoever has commented.
  assert.equal(agentSummaryState("current", null, true), "active");
  assert.equal(agentSummaryState("stale", null, true), "attention");
  assert.equal(
    AGENT_SUMMARY_TEXT.elsewhere,
    "Agents have commented here; their instructions may live outside this vault. You can test this in Agents, below.",
  );
});

test("the Instructions file row tells the same story as the Agents row at the top", () => {
  // Agents comment, no block, a CLAUDE.md: quiet, never a warning (the rcs case).
  const elsewhere = agentSectionStatus("missing", "CLAUDE.md", true, "AGENTS.md");
  assert.equal(elsewhere.some((l) => l.warning), false);
  assert.match(elsewhere[0].text, /^Not in AGENTS\.md, and agents have commented here/);
  assert.equal(elsewhere[1].action, "add-claude-import");
  assert.match(elsewhere[1].text, /once the instructions are in AGENTS\.md, add @AGENTS\.md to CLAUDE\.md/);
  // Nobody has commented and no block: the plain line, still no warning.
  const off = agentSectionStatus("missing", "CLAUDE.md", false, "AGENTS.md");
  assert.equal(off[0].text, "Not in AGENTS.md yet.");
  assert.equal(off.some((l) => l.warning), false);
  // A block that would not reach Claude Code: the warning, as the top row says "needs attention".
  const attention = agentSectionStatus("current", "CLAUDE.md", false, "AGENTS.md");
  assert.equal(agentSummaryState("current", "CLAUDE.md"), "attention");
  assert.equal(attention[1].warning, true);
  assert.equal(attention[1].text, claudeWarningText("CLAUDE.md", "AGENTS.md"));
  const stale = agentSectionStatus("stale", null, false, "AGENTS.md");
  assert.deepEqual(stale.map((l) => [l.warning, l.action]), [[true, "write-again"]]);
  assert.deepEqual(agentSectionStatus("current", null, true, "AGENTS.md").map((l) => l.warning), [false]);
});

test("the line under the Agents rows says which names count and whether an agent has commented", () => {
  assert.equal(
    agentAuthorsHere("", "reviewer-bot/acme/model-x"),
    "In this vault: Names in the form handle/family/model show as agents'. Agents have commented in this vault, such as reviewer-bot/acme/model-x.",
  );
  assert.match(agentAuthorsHere(" -bot$ ", null), /and names matching “-bot\$”, show as agents'\. No agent has commented in this vault yet\.$/);
});

test("the note settles what the cross-model runs read two ways", () => {
  const note = agentInstructions(DESIGN);
  // by: carries the same signature as the entries.
  assert.match(note, /YOUR-NAME is your signature, the same everywhere you write it \(entry headings and a new thread's `by:`\)/);
  // An answer the reader asked for waits on them: no fyi.
  assert.match(note, /when you answer a question the reader asked or tell them anything they will act on/);
  // Context runs across line breaks.
  assert.match(note, /up to 32 each, across line breaks/);
  // The two separators are told apart.
  assert.match(note, /Separate one entry from the next with one blank line\. Inside an entry heading, the separator/);
});

test("after an upgrade, the first settings change replaces the older version's block and says so", () => {
  // A block from an older plugin: the current generator's text with a sentence it no longer writes.
  const current = agentInstructions(DESIGN, "fyi");
  const older = current.replace("When you read a document, read its threads, whatever their state:", "When you read a document, read its threads:");
  const out = rewriteForSettings(`${older}\n`, current, agentInstructions(DESIGN, "resolve"));
  assert.equal(out.kind === "rewrite" && out.replacedOther, true);
});

test("set to resolve, the note says to resolve in the entry that reports the work, not in a second one", () => {
  const note = agentInstructions(DESIGN, "resolve");
  assert.match(note, /resolve the thread in the entry that reports it/);
  assert.match(note, /Do not add a second entry just to resolve\./);
});

test("the note tells agents to write only to real thread files", () => {
  const note = agentInstructions(DESIGN);
  assert.match(note, /Write only to a real thread file: one named `<id>\.md` inside a `vfcomments` folder/);
  assert.match(note, /If a definition links to any other file, do not write to it\./);
});
