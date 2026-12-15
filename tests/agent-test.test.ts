import assert from "node:assert/strict";
import test from "node:test";

import {
  type AgentTestInput,
  TEST_COMMENT,
  TEST_DOC_TEXT,
  isAgentTestDocument,
  TEST_KEYWORD,
  TEST_PASSAGE,
  TEST_PASSED_TEXT,
  cleanUpSelection,
  gradeAgentTest,
  agentTestNeedsNote,
  testDocPath,
  testPrompt,
} from "../src/core/agent-test";
import { makeDefinition } from "../src/core/footnotes";
import { DEFAULT_PATH_SETTINGS, encodeLinkPath, relativePath, threadsDirFor } from "../src/core/paths";
import { type Thread, serializeThread } from "../src/core/thread-file";

const DOC = "VF Comments test.md";
const DIR = threadsDirFor(DOC, DEFAULT_PATH_SETTINGS);
const FIRST_ID = "t-aaaa1a";
const FIRST = `${DIR}/${FIRST_ID}.md`;
const NEW_ID = "t-bbbb2b";
const NEW = `${DIR}/${NEW_ID}.md`;
const AGENT = "helper-bot/acme/model-x";

const firstThread: Thread = {
  id: FIRST_ID,
  doc: DOC,
  anchor: { exact: TEST_PASSAGE, suffix: " The comment on the sentence" },
  opened: "2026-12-06 14:00",
  by: "alice",
  state: "open",
  entries: [{ author: "alice", date: "2026-12-06 14:00", body: TEST_COMMENT }],
};
const BEFORE = serializeThread(firstThread);

function definition(id: string, quote: string, path: string): string {
  return makeDefinition(id, quote, encodeLinkPath(relativePath(DOC, path)));
}

const DOC_BEFORE =
  TEST_DOC_TEXT.replace(TEST_PASSAGE, `${TEST_PASSAGE}[^${FIRST_ID}]`) + `\n${definition(FIRST_ID, TEST_PASSAGE, FIRST)}\n`;

const REPLY = `\n## ${AGENT} · 2026-12-06 14:10 · fyi\nready\n`;

function newThread(over: Partial<Thread> = {}): string {
  return serializeThread({
    id: NEW_ID,
    doc: DOC,
    anchor: { exact: TEST_KEYWORD, prefix: "lit the ", suffix: " at the top" },
    opened: "2026-12-06 14:10",
    by: AGENT,
    state: "open",
    entries: [{ author: AGENT, date: "2026-12-06 14:10", body: "What colour is the lantern?" }],
    ...over,
  });
}

const DOC_AFTER =
  DOC_BEFORE.replace(`the ${TEST_KEYWORD} at`, `the ${TEST_KEYWORD}[^${NEW_ID}] at`) +
  `${definition(NEW_ID, TEST_KEYWORD, NEW)}\n`;

function input(over: Partial<AgentTestInput> = {}): AgentTestInput {
  return {
    docPath: DOC,
    docText: DOC_AFTER,
    first: { path: FIRST, before: BEFORE, after: BEFORE + REPLY },
    others: [{ path: NEW, text: newThread() }],
    threadsDir: DIR,
    whenDone: "fyi",
    noteFile: "AGENTS.md",
    isAgentAuthor: () => false,
    ...over,
  };
}

const failures = (i: AgentTestInput) => gradeAgentTest(i).checks.filter((c) => !c.ok).map((c) => c.text);

test("the test document has the keyword once, away from the commented passage", () => {
  assert.equal(TEST_DOC_TEXT.split(TEST_KEYWORD).length, 2);
  assert.ok(!TEST_PASSAGE.includes(TEST_KEYWORD));
  assert.ok(TEST_DOC_TEXT.includes(TEST_PASSAGE));
});

test("testDocPath takes the first free name, and the prompt names the document and the file", () => {
  assert.equal(testDocPath(() => false), "VF Comments test.md");
  const taken = new Set(["VF Comments test.md", "VF Comments test 1.md"]);
  assert.equal(testDocPath((p) => taken.has(p)), "VF Comments test 2.md");
  assert.equal(
    testPrompt("VF Comments test 2.md", "AI.md"),
    "Open `VF Comments test 2.md` in this vault and do what its comments ask. Follow the VF Comments instructions in AI.md.",
  );
});

test("with instructions from outside the vault, the prompt and the grading name no file", () => {
  assert.equal(
    testPrompt("VF Comments test.md", null),
    "Open `VF Comments test.md` in this vault and do what its comments ask. Follow the VF Comments instructions you have for this vault.",
  );
  const nothing = gradeAgentTest(
    input({ docText: DOC_BEFORE, first: { path: FIRST, before: BEFORE, after: BEFORE }, others: [], noteFile: null }),
  );
  assert.deepEqual(nothing.checks.map((c) => c.text), ["Nothing written yet. Has the agent been given the prompt?"]);
  assert.deepEqual(failures(input({ noteFile: null })), []);
});

test("before the agent writes anything, one line says nothing is written yet", () => {
  const r = gradeAgentTest(input({ docText: DOC_BEFORE, first: { path: FIRST, before: BEFORE, after: BEFORE }, others: [] }));
  assert.equal(r.nothingYet, true);
  assert.equal(r.passed, false);
  assert.deepEqual(r.checks.map((c) => c.text), [
    "Nothing written yet. Is the agent reading AGENTS.md? (See the status line in settings.)",
  ]);
});

test("a reply and a comment written as the instructions say pass every check", () => {
  const r = gradeAgentTest(input());
  assert.deepEqual(failures(input()), []);
  assert.equal(r.passed, true);
  assert.ok(r.checks.length >= 10);
  assert.ok(TEST_PASSED_TEXT.length > 0);
});

test("a name matching Agent authors passes the signature check without the slashes", () => {
  const reply = `\n## helper-bot · 2026-12-06 14:10 · fyi\nready\n`;
  const i = input({ first: { path: FIRST, before: BEFORE, after: BEFORE + reply }, isAgentAuthor: (n) => /-bot$/.test(n) });
  assert.deepEqual(failures(i), []);
});

test("an edited earlier entry fails: replies are appended, never edited in", () => {
  const edited = BEFORE.replace("Reply to this comment", "Answer this comment") + REPLY;
  const f = failures(input({ first: { path: FIRST, before: BEFORE, after: edited } }));
  assert.equal(f.length, 1);
  assert.match(f[0], /^Something above the reply was changed/);
});

test("a flipped state: is not counted as an edit, but resolving with the FYI setting fails", () => {
  const resolved = BEFORE.replace("state: open", "state: resolved") + `\n## ${AGENT} · 2026-12-06 14:10 · resolved\nready\n`;
  const f = failures(input({ first: { path: FIRST, before: BEFORE, after: resolved } }));
  assert.equal(f.length, 1);
  assert.match(f[0], /^The agent resolved the comment, but your setting leaves resolving to you\. Is AGENTS\.md up to date\?/);
  // With "Resolve the thread", the same files pass.
  assert.deepEqual(failures(input({ whenDone: "resolve", first: { path: FIRST, before: BEFORE, after: resolved } })), []);
});

test("a missing marker fails, and so does one in the wrong place", () => {
  const unmarked = DOC_AFTER.replace(`[^${NEW_ID}] at`, " at");
  assert.deepEqual(failures(input({ docText: unmarked })), [`The document has no marker [^${NEW_ID}] after lantern.`]);
  const moved = unmarked.replace("the old tower", `the old tower[^${NEW_ID}]`);
  assert.deepEqual(failures(input({ docText: moved })), [
    `Its marker [^${NEW_ID}] is in the document, but not right after lantern.`,
  ]);
});

test("a wrong signature fails, on the reply and on the new comment", () => {
  const reply = `\n## helper · 2026-12-06 14:10 · fyi\nready\n`;
  const f = failures(input({ first: { path: FIRST, before: BEFORE, after: BEFORE + reply } }));
  assert.equal(f.length, 1);
  assert.match(f[0], /^The reply is signed “helper”, which is not in handle\/family\/model form/);
  const g = failures(input({ others: [{ path: NEW, text: newThread({ entries: [{ author: "helper", date: "2026-12-06 14:10", body: "Colour?" }] }) }] }));
  assert.equal(g.length, 1);
  assert.match(g[0], /^Its first entry is signed “helper”/);
});

test("a comment file outside the folder the settings give fails, and still counts as the comment", () => {
  const stray = `notes/${NEW_ID}.md`;
  const doc = DOC_AFTER.replace(encodeLinkPath(relativePath(DOC, NEW)), stray);
  const f = failures(input({ docText: doc, others: [{ path: stray, text: newThread() }] }));
  assert.equal(f.length, 1);
  assert.match(f[0], /^Its file is in “notes”, but your settings put this document's comments in “vfcomments\/VF Comments test\.md”/);
});

test("a definition link with a raw space cannot be followed, and the line says how to write it", () => {
  const doc = DOC_AFTER.replace(encodeLinkPath(relativePath(DOC, NEW)), relativePath(DOC, NEW));
  assert.deepEqual(failures(input({ docText: doc })), [
    "Its definition line has no link a reader can follow. (A space in the path must be written as %20.)",
  ]);
});

test("a reply without the word, two entries, or a malformed heading each fail", () => {
  const quiet = `\n## ${AGENT} · 2026-12-06 14:10 · fyi\nDone.\n`;
  assert.deepEqual(failures(input({ first: { path: FIRST, before: BEFORE, after: BEFORE + quiet } })), [
    "The reply doesn't say ready.",
  ]);
  const twice = BEFORE + REPLY + `\n## ${AGENT} · 2026-12-06 14:11\nAlso ready.\n`;
  assert.deepEqual(failures(input({ first: { path: FIRST, before: BEFORE, after: twice } })), [
    "The first comment got 2 new entries; it asked for one reply.",
  ]);
  const bad = BEFORE + `\n## ${AGENT} - 2026-12-06\nready\n`;
  const f = failures(input({ first: { path: FIRST, before: BEFORE, after: bad } }));
  assert.match(f[0], /^The reply's heading “## helper-bot\/acme\/model-x - 2026-12-06” is not an entry heading/);
});

test("a new comment on other words, or none, says so", () => {
  const other = newThread({ anchor: { exact: "old tower" } });
  assert.deepEqual(failures(input({ others: [{ path: NEW, text: other }] })), [
    "A new comment is on “old tower”, not on the word lantern.",
  ]);
  assert.deepEqual(failures(input({ others: [] })), ["No new comment on lantern yet."]);
});

test("a doc: that names another document fails", () => {
  assert.deepEqual(failures(input({ others: [{ path: NEW, text: newThread({ doc: "Other.md" }) }] })), [
    "Its doc: is “Other.md”; it should be “VF Comments test.md”.",
  ]);
});

test("Clean up trashes only the test's own comment files, never what a link or a doc: points at", () => {
  const files = [
    { path: FIRST, text: BEFORE },
    { path: NEW, text: newThread() },
    // A definition in the test document linked to an ordinary note.
    { path: "important.md", text: "# Important\n\nKeep me.\n" },
    // A thread file that names the test document but sits outside any comments folder.
    { path: `notes/${NEW_ID}.md`, text: newThread() },
    // In the comments folder, naming the test document, but named for another id.
    { path: `${DIR}/t-cccc3c.md`, text: newThread() },
    // In the comments folder, a thread of another document.
    { path: `vfcomments/Other.md/${NEW_ID}.md`, text: newThread({ doc: "Other.md" }) },
  ];
  const { trash, leave } = cleanUpSelection({ docPath: DOC, testDir: DIR, threadsFolder: "vfcomments", files });
  assert.deepEqual(trash, [FIRST, NEW]);
  assert.deepEqual(leave, ["important.md", `notes/${NEW_ID}.md`, `${DIR}/t-cccc3c.md`, `vfcomments/Other.md/${NEW_ID}.md`]);
  // A thread file of the test in another comments folder (an older folder setting) still goes.
  const moved = `vfcomments/elsewhere/${NEW_ID}.md`;
  assert.deepEqual(
    cleanUpSelection({ docPath: DOC, testDir: DIR, threadsFolder: "vfcomments", files: [{ path: moved, text: newThread() }] }).trash,
    [moved],
  );
});

// The security review's F5: Clean up trashed whatever path the settings file named.
test("only a document carrying the test marker is the test document", () => {
  assert.equal(isAgentTestDocument(TEST_DOC_TEXT), true);
  assert.equal(isAgentTestDocument(TEST_DOC_TEXT.replace(/\n/g, "\r\n")), true);
  // A note the settings file was made to name: no marker.
  assert.equal(isAgentTestDocument("# Important\n\nYears of notes.\n"), false);
  // The key in the body, or set to anything but true, does not count.
  assert.equal(isAgentTestDocument("# Notes\n\nvf-comments-test: true\n"), false);
  assert.equal(isAgentTestDocument("---\nvf-comments-test: false\n---\nText\n"), false);
  assert.equal(isAgentTestDocument("---\ntags: [a]\nvf-comments-test: true\n---\nText\n"), true);
});

test("the test starts only when the instructions file carries the current instructions", () => {
  assert.equal(agentTestNeedsNote("current", "AGENTS.md"), null);
  const missing = agentTestNeedsNote("missing", "AGENTS.md");
  assert.ok(missing);
  assert.equal(missing.confirm, "Write into AGENTS.md, then test");
  assert.match(missing.title, /No instructions in AGENTS\.md/);
  const stale = agentTestNeedsNote("stale", "notes/AGENTS.md");
  assert.ok(stale);
  assert.match(stale.title, /out of date/);
  assert.match(stale.body.join(" "), /notes\/AGENTS\.md/);
});

test("with no instructions file but agents already commenting, the test starts as it is", () => {
  assert.equal(agentTestNeedsNote("missing", "AGENTS.md", true), null);
  // An out-of-date copy is still offered for rewriting: the prompt names that file.
  assert.ok(agentTestNeedsNote("stale", "AGENTS.md", true));
});
