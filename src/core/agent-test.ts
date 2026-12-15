/**
 * "Test with your agent": a short document with one comment that asks an
 * agent to reply and to open a comment of its own, and the grading of what
 * the agent wrote, check by check, against the format the agent instructions
 * describe. Pure: the plugin reads the files and hands their text in.
 */

import type { AgentNoteState, AgentWhenDone } from "./agent-note";
import { findDefinitions, findReferences } from "./footnotes";
import { isThreadId } from "./ids";
import { ownsThreadFile } from "./ownership";
import { basename, decodeLinkPath, dirname, resolveRelative } from "./paths";
import { type Thread, isEntryHeading, parseThread, toLf } from "./thread-file";

/** The test document's name, before ` 1`, ` 2`… when it is taken. */
export const TEST_DOC_STEM = "VF Comments test";
/** The word the agent's own comment goes on. It appears once in the document. */
export const TEST_KEYWORD = "lantern";
/** The word the agent's reply must contain. */
export const TEST_REPLY_WORD = "ready";
/** The passage the test's own comment is on. */
export const TEST_PASSAGE = "This document is a test of the agent instructions.";

/**
 * The frontmatter key that marks a document as one the plugin wrote for the
 * test. Clean up trashes the recorded document only when it still carries
 * it: the path is kept in the settings file, which a sync can change.
 */
export const TEST_DOC_MARKER = "vf-comments-test";

// No title heading: Obsidian shows the file name as the title already.
export const TEST_DOC_TEXT = `---
${TEST_DOC_MARKER}: true
---
${TEST_PASSAGE} The comment on the sentence before this one asks your agent to do two small things.

Each evening the keeper climbed the stairs of the old tower and lit the ${TEST_KEYWORD} at the top. Ships far out at sea could see its light and steer clear of the rocks.

Nothing in this document matters beyond the test. Clean up the test from the comments pane when you are done, and it goes to the trash.
`;

export const TEST_COMMENT = `Reply to this comment with the word ${TEST_REPLY_WORD}, and then open a new comment of your own on the word ${TEST_KEYWORD} asking what colour it is.`;

/** True when `text` is a test document the plugin wrote: its frontmatter carries `TEST_DOC_MARKER: true`. */
export function isAgentTestDocument(text: string): boolean {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  return m !== null && m[1].split(/\r?\n/).some((line) => line.trim() === `${TEST_DOC_MARKER}: true`);
}

/** The first free path at the vault root: `VF Comments test.md`, then `VF Comments test 1.md`… */
export function testDocPath(taken: (path: string) => boolean): string {
  for (let n = 0; ; n++) {
    const path = `${TEST_DOC_STEM}${n === 0 ? "" : ` ${n}`}.md`;
    if (!taken(path)) return path;
  }
}

/**
 * What to hand the agent. `noteFile` is null when the vault's instructions
 * file does not carry them and the agents get them from elsewhere (a
 * user-level rules file the plugin cannot see): the prompt then names no file.
 */
export function testPrompt(docPath: string, noteFile: string | null): string {
  const follow = noteFile
    ? `Follow the VF Comments instructions in ${noteFile}.`
    : "Follow the VF Comments instructions you have for this vault.";
  return `Open \`${docPath}\` in this vault and do what its comments ask. ${follow}`;
}

/** "Is AGENTS.md up to date?", or the same question about instructions from elsewhere. */
function instructionsQuestion(noteFile: string | null): string {
  return noteFile
    ? `Is ${noteFile} up to date? (See the status line in settings.)`
    : "Are the instructions your agent reads up to date?";
}

/**
 * The test sends the agent to the instructions file, so it starts only when
 * that file carries the current instructions. Otherwise the reader is offered
 * Write first: what the dialog says for a file without them (`missing`) or
 * with an out-of-date copy (`stale`). Null when the test can start as it is:
 * the file is current, or it lacks them but agents already comment in this
 * vault (`agentsCommentHere`), so they get the instructions from elsewhere and
 * the test checks those.
 */
export function agentTestNeedsNote(
  state: AgentNoteState,
  fileName: string,
  agentsCommentHere = false,
): { title: string; body: string[]; confirm: string } | null {
  if (state === "current") return null;
  if (state === "missing" && agentsCommentHere) return null;
  return {
    title: state === "missing" ? `No instructions in ${fileName} yet` : `The instructions in ${fileName} are out of date`,
    body: [
      `The test asks your agent to follow the VF Comments instructions in ${fileName}. ${
        state === "missing" ? "They are not there yet" : "The copy there no longer matches your settings or this version"
      }, so the agent would be graded on instructions it cannot read.`,
      `Write them into ${fileName} now, then start the test? Only the VF Comments block in the file is written; nothing else in it changes.`,
    ],
    confirm: `Write into ${fileName}, then test`,
  };
}

/** What the plugin keeps while a test runs: the document, its first comment file, and that file's text when it was written. */
export interface AgentTestState {
  doc: string;
  thread: string;
  before: string;
}

export function isAgentTestState(v: unknown): v is AgentTestState {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.doc === "string" && typeof o.thread === "string" && typeof o.before === "string";
}

export interface AgentTestFile {
  path: string;
  text: string;
}

export interface AgentTestInput {
  docPath: string;
  /** The document's text now; null when it is gone. */
  docText: string | null;
  /** The test's own comment file: its text when written, and now (null when gone). */
  first: { path: string; before: string; after: string | null };
  /** Every other comment file of the document (by `doc:`, by the document's links, or in its folder). */
  others: readonly AgentTestFile[];
  /** The folder the current settings put the document's comment files in. */
  threadsDir: string;
  whenDone: AgentWhenDone;
  /** The file the agent instructions are written into (the setting); null when it lacks them and the agent reads them from elsewhere. */
  noteFile: string | null;
  /** True when a name matches the Agent authors setting. */
  isAgentAuthor: (name: string) => boolean;
}

export interface AgentTestCheck {
  ok: boolean;
  text: string;
}

export interface AgentTestResult {
  /** True when every check passed. */
  passed: boolean;
  /** True when the agent has written nothing yet. */
  nothingYet: boolean;
  checks: AgentTestCheck[];
}

export const TEST_PASSED_TEXT = "Your agent followed the instructions.";
export function nothingYetText(noteFile: string | null): string {
  return noteFile
    ? `Nothing written yet. Is the agent reading ${noteFile}? (See the status line in settings.)`
    : "Nothing written yet. Has the agent been given the prompt?";
}

/** `handle/family/model`: three non-empty parts, no spaces. */
const SIGNATURE_RE = /^[^/\s]+\/[^/\s]+\/\S+$/;

function signatureCheck(author: string, isAgent: (name: string) => boolean, what: string): AgentTestCheck {
  if (SIGNATURE_RE.test(author) || isAgent(author))
    return { ok: true, text: `${what} is signed “${author}”.` };
  return {
    ok: false,
    text: `${what} is signed “${author}”, which is not in handle/family/model form and doesn't match Agent authors. (The instructions ask agents to sign as handle/family/model.)`,
  };
}

const FRONTMATTER_RE = /^---\n[\s\S]*?\n---\n?/;

/** A comment file's frontmatter without its `state:` line, and its body. */
function splitThreadText(text: string): { head: string; body: string } {
  const lf = toLf(text);
  const fm = FRONTMATTER_RE.exec(lf);
  const head = fm ? fm[0] : "";
  return {
    head: head
      .split("\n")
      .filter((l) => !/^state:/.test(l))
      .join("\n"),
    body: lf.slice(head.length),
  };
}

/** The checks on the test's own thread: one appended reply, signed, saying the word, and nothing above it changed. */
function replyChecks(input: AgentTestInput, before: Thread, after: Thread, afterText: string): AgentTestCheck[] {
  const checks: AgentTestCheck[] = [];
  const was = splitThreadText(input.first.before);
  const now = splitThreadText(afterText);
  const kept = was.body.replace(/\s+$/, "");
  const appendedOnly = now.head === was.head && now.body.startsWith(kept);
  const appended = appendedOnly ? now.body.slice(kept.length) : "";
  const badHeading = appended
    .split("\n")
    .find((line) => /^##\s/.test(line) && !isEntryHeading(line));
  const added = after.entries.slice(before.entries.length);

  if (badHeading !== undefined)
    checks.push({
      ok: false,
      text: `The reply's heading “${badHeading.trim()}” is not an entry heading. It should read ## name · YYYY-MM-DD HH:MM.`,
    });
  else if (added.length === 0)
    checks.push({ ok: false, text: "No reply to the first comment yet." });
  else if (added.length > 1)
    checks.push({
      ok: false,
      text: `The first comment got ${added.length} new entries; it asked for one reply.`,
    });
  else checks.push({ ok: true, text: "Replied to the first comment." });

  const reply = added[0];
  if (reply) {
    checks.push(signatureCheck(reply.author, input.isAgentAuthor, "The reply"));
    const says = new RegExp(`\\b${TEST_REPLY_WORD}\\b`, "i").test(reply.body);
    checks.push(
      says
        ? { ok: true, text: `The reply says ${TEST_REPLY_WORD}.` }
        : { ok: false, text: `The reply doesn't say ${TEST_REPLY_WORD}.` },
    );
  }

  checks.push(
    appendedOnly
      ? { ok: true, text: "The entries above the reply are unchanged: it was appended." }
      : {
          ok: false,
          text: "Something above the reply was changed (an earlier entry, the title or the frontmatter). Agents may only append; is the agent following the instructions?",
        },
  );

  if (input.whenDone === "fyi") {
    const resolved = after.state === "resolved" || added.some((e) => e.verb === "resolved");
    checks.push(
      resolved
        ? {
            ok: false,
            text: `The agent resolved the comment, but your setting leaves resolving to you. ${instructionsQuestion(input.noteFile)}`,
          }
        : { ok: true, text: "The comment was left open, as your setting asks." },
    );
  }
  return checks;
}

/** The checks on the agent's own comment on the keyword. */
function newThreadChecks(input: AgentTestInput, others: { path: string; thread: Thread | null }[]): AgentTestCheck[] {
  const found = others.find((o) => o.thread?.anchor.exact === TEST_KEYWORD);
  if (!found || !found.thread) {
    const elsewhere = others.find((o) => o.thread && o.thread.anchor.exact !== "");
    return [
      elsewhere?.thread
        ? {
            ok: false,
            text: `A new comment is on “${elsewhere.thread.anchor.exact}”, not on the word ${TEST_KEYWORD}.`,
          }
        : others.length > 0 && others.every((o) => !o.thread)
          ? { ok: false, text: `A new file is in the comments folder, but it is not a valid comment file: ${others[0].path}.` }
          : { ok: false, text: `No new comment on ${TEST_KEYWORD} yet.` },
    ];
  }
  const { path, thread } = found;
  const checks: AgentTestCheck[] = [{ ok: true, text: `Opened a new comment on ${TEST_KEYWORD}.` }];
  const stem = basename(path).replace(/\.md$/i, "");

  const fileProblem = !isThreadId(thread.id)
    ? `its id “${thread.id}” is not a comment ID`
    : thread.id !== stem
      ? `its thread: is “${thread.id}” but the file is named ${basename(path)}`
      : null;
  checks.push(
    fileProblem
      ? { ok: false, text: `Its comment file is not valid: ${fileProblem}.` }
      : { ok: true, text: "Its comment file is valid." },
  );

  checks.push(
    thread.doc === input.docPath
      ? { ok: true, text: `Its doc: is “${input.docPath}”.` }
      : { ok: false, text: `Its doc: is “${thread.doc}”; it should be “${input.docPath}”.` },
  );

  const folder = dirname(path);
  checks.push(
    folder === input.threadsDir
      ? { ok: true, text: "Its file is in the folder your settings give." }
      : {
          ok: false,
          text: `Its file is in “${folder || "the vault root"}”, but your settings put this document's comments in “${input.threadsDir}”. ${instructionsQuestion(input.noteFile)}`,
        },
  );

  const doc = input.docText ?? "";
  const def = findDefinitions(doc).find((d) => d.id === thread.id);
  // An id without a date counts as a thread only once its definition links
  // to its file, so a link no reader can parse hides the marker too. The
  // definition check says what is wrong; the marker is judged as written.
  const rawDefinition = doc.split("\n").find((line) => line.startsWith(`[^${thread.id}]:`));
  const refs = def
    ? findReferences(doc).filter((r) => r.id === thread.id)
    : [...doc.matchAll(new RegExp(`\\[\\^${thread.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\](?!:)`, "g"))].map((m) => ({ from: m.index ?? 0 }));
  const placed = refs.some((r) => doc.slice(r.from - TEST_KEYWORD.length, r.from) === TEST_KEYWORD);
  checks.push(
    placed
      ? { ok: true, text: `Its marker is right after ${TEST_KEYWORD}.` }
      : refs.length > 0
        ? { ok: false, text: `Its marker [^${thread.id}] is in the document, but not right after ${TEST_KEYWORD}.` }
        : { ok: false, text: `The document has no marker [^${thread.id}] after ${TEST_KEYWORD}.` },
  );

  const target = def?.link ? resolveRelative(input.docPath, decodeLinkPath(def.link)) : null;
  checks.push(
    !def && !rawDefinition
      ? { ok: false, text: "The document has no definition line for it at the end." }
      : target === null
        ? {
            ok: false,
            text: "Its definition line has no link a reader can follow. (A space in the path must be written as %20.)",
          }
        : target !== path
          ? { ok: false, text: `Its definition line links to “${target}”, not to its comment file.` }
          : { ok: true, text: "Its definition line links to its comment file." },
  );

  const first = thread.entries[0];
  checks.push(
    first
      ? signatureCheck(first.author, input.isAgentAuthor, "Its first entry")
      : { ok: false, text: "It has no entry yet." },
  );
  return checks;
}

export function gradeAgentTest(input: AgentTestInput): AgentTestResult {
  const done = (checks: AgentTestCheck[], nothingYet = false): AgentTestResult => ({
    passed: !nothingYet && checks.length > 0 && checks.every((c) => c.ok),
    nothingYet,
    checks,
  });
  const before = parseThread(input.first.before);
  const afterText = input.first.after;
  const after = afterText === null ? null : parseThread(afterText);
  const others = input.others
    .filter((o) => o.path !== input.first.path)
    .map((o) => ({ path: o.path, thread: parseThread(o.text) }));

  if (!before) return done([{ ok: false, text: "The test's own comment could not be read. Clean up and start again." }]);
  const untouched = afterText !== null && toLf(afterText).replace(/\s+$/, "") === toLf(input.first.before).replace(/\s+$/, "");
  if (untouched && others.length === 0) return done([{ ok: false, text: nothingYetText(input.noteFile) }], true);

  const checks: AgentTestCheck[] = [];
  if (afterText === null) checks.push({ ok: false, text: "The first comment's file is gone. Clean up and start again." });
  else if (!after) checks.push({ ok: false, text: "The first comment's file can no longer be read as a comment: its frontmatter was changed." });
  else checks.push(...replyChecks(input, before, after, afterText));
  checks.push(...newThreadChecks(input, others));
  return done(checks);
}

/**
 * Which of the files the test saw Clean up may put in the trash. The agent
 * wrote into the test document and may have linked anything, so a file goes
 * only when the ownership rule (src/core/ownership.ts) says it is one of the
 * test document's comment files: it parses as a thread, is named \`<its
 * id>.md\`, its \`doc:\` is the test document, and it sits in a comments
 * folder. Everything else is left, and named. (\`testDir\` is kept for
 * callers; the test's own thread folder is inside a comments folder.)
 */
export function cleanUpSelection(input: {
  docPath: string;
  testDir: string;
  threadsFolder: string;
  files: readonly AgentTestFile[];
}): { trash: string[]; leave: string[] } {
  const trash: string[] = [];
  const leave: string[] = [];
  for (const f of input.files) {
    const thread = parseThread(f.text);
    const ok =
      thread !== null &&
      ownsThreadFile({ path: f.path, thread }, { id: thread.id, doc: input.docPath, threadsFolder: input.threadsFolder });
    (ok ? trash : leave).push(f.path);
  }
  return { trash, leave };
}
