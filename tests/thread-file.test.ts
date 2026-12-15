import assert from "node:assert/strict";
import test from "node:test";

import {
  appendEntry,
  authorNameProblem,
  derivedState,
  entryHeading,
  escapeEntryHeadings,
  formatAuthor,
  parseAuthor,
  parseThread,
  serializeThread,
  setAnchor,
  setDoc,
  setState,
  setThreadId,
  type Thread,
  entryHeadingAuthor,
} from "../src/core/thread-file";

const thread: Thread = {
  id: "t-20261107-too-formal",
  doc: "design/stories/drafts/newsletter.md",
  anchor: { exact: "Hilltop Bulletin, with Briefs as Sections", prefix: "D1 recommends " },
  opened: "2026-11-07 14:02",
  by: "alice",
  state: "resolved",
  entries: [
    {
      author: "alice",
      date: "2026-11-07 14:02",
      body: "Bulletin feels stiff for a monthly letter from five people. What about Porchlight?",
    },
    {
      author: "reviewer-bot",
      date: "2026-11-07 14:30",
      body: 'Taking "stiff" to mean the newsletter\'s name, not the section names.\n\nI\'ll list a few alternatives.',
    },
    {
      author: "alice",
      date: "2026-11-07 15:10",
      verb: "resolved",
      body: "Going with Porchlight.",
    },
  ],
};

const expectedText = `---
thread: t-20261107-too-formal
doc: "design/stories/drafts/newsletter.md"
anchor:
  exact: "Hilltop Bulletin, with Briefs as Sections"
  prefix: "D1 recommends "
opened: 2026-11-07 14:02
by: "alice"
state: resolved
---

# "Hilltop Bulletin, with Briefs as Sections"

## alice · 2026-11-07 14:02
Bulletin feels stiff for a monthly letter from five people. What about Porchlight?

## reviewer-bot · 2026-11-07 14:30
Taking "stiff" to mean the newsletter's name, not the section names.

I'll list a few alternatives.

## alice · 2026-11-07 15:10 · resolved
Going with Porchlight.
`;

test("serializeThread writes the grammar exactly", () => {
  assert.equal(serializeThread(thread), expectedText);
});

test("parseThread reads every field back from the text, against the domain object", () => {
  const parsed = parseThread(expectedText);
  assert.ok(parsed);
  assert.equal(parsed.id, thread.id);
  assert.equal(parsed.doc, thread.doc);
  assert.deepEqual(parsed.anchor, thread.anchor);
  assert.equal(parsed.opened, thread.opened);
  assert.equal(parsed.by, thread.by);
  assert.equal(parsed.state, "resolved");
  assert.equal(parsed.entries.length, 3);
  assert.deepEqual(parsed.entries[0], thread.entries[0]);
  assert.deepEqual(parsed.entries[1], thread.entries[1]);
  assert.deepEqual(parsed.entries[2], thread.entries[2]);
});

test("parseThread handles quotes and backslashes inside the anchor", () => {
  const tricky: Thread = {
    ...thread,
    anchor: { exact: 'He said "no" \\ twice', suffix: ") and" },
    entries: [],
    state: "open",
  };
  const parsed = parseThread(serializeThread(tricky));
  assert.ok(parsed);
  assert.deepEqual(parsed.anchor, tricky.anchor);
  assert.equal(parsed.state, "open");
  assert.deepEqual(parsed.entries, []);
});

test("parseThread returns null for a note that is not a thread", () => {
  assert.equal(parseThread("# Just a note\n\nwith text"), null);
  assert.equal(parseThread("---\ntitle: x\n---\n# h\n"), null);
  assert.ok(parseThread(expectedText));
});

test("appendEntry adds at the end and leaves earlier lines untouched", () => {
  const before = serializeThread({
    ...thread,
    state: "open",
    entries: thread.entries.slice(0, 2),
  });
  const after = appendEntry(before, thread.entries[2]);
  assert.ok(
    after.includes(
      before.replace(/^state: open$/m, "state: resolved").trimEnd(),
    ),
  );
  assert.equal(after, expectedText);
  const parsed = parseThread(after);
  assert.ok(parsed);
  assert.equal(parsed.entries.length, 3);
  assert.equal(parsed.state, "resolved");
});

test("appendEntry without a verb keeps the state", () => {
  const before = serializeThread({
    ...thread,
    state: "open",
    entries: thread.entries.slice(0, 1),
  });
  const after = appendEntry(before, {
    author: "cc",
    date: "2026-11-08 09:00",
    body: "noted",
  });
  assert.ok(/^state: open$/m.test(after));
  assert.equal(parseThread(after)?.entries.length, 2);
});

test("the entries decide the state; state: only repeats them (rule 1)", () => {
  const resolvedByEntry = serializeThread({ ...thread, state: "open" });
  assert.equal(parseThread(resolvedByEntry)?.state, "resolved", "a forgotten state: line does not hide the resolve");
  const flippedByHand = serializeThread({ ...thread, state: "resolved", entries: thread.entries.slice(0, 1) });
  assert.equal(parseThread(flippedByHand)?.state, "open", "a state: line with no resolving entry is not believed");
  const healed = appendEntry(resolvedByEntry, { author: "cc", date: "2026-11-08 09:00", body: "noted" });
  assert.ok(/^state: resolved$/m.test(healed), "the next append puts the line right");
  const reopened = appendEntry(healed, { author: "cc", date: "2026-11-08 09:01", body: "again", verb: "reopened" });
  assert.ok(/^state: open$/m.test(reopened));
});

test("authorNameProblem: anything on one line without the separator", () => {
  assert.equal(authorNameProblem("Dana Reviewer"), null);
  assert.equal(authorNameProblem("Ann: QA"), null);
  assert.equal(authorNameProblem("reviewer-bot/acme/model-x"), null);
  assert.ok(authorNameProblem("   "));
  assert.ok(authorNameProblem("a\nb"));
  assert.ok(authorNameProblem("dana · qa"));
  assert.ok(authorNameProblem("dana·qa"));
});

test("by: is written quoted, so any name is valid YAML, and read back", () => {
  const text = serializeThread({ ...thread, by: "Ann: QA" });
  assert.ok(text.includes('by: "Ann: QA"'));
  assert.equal(parseThread(text)?.by, "Ann: QA");
  assert.equal(parseThread(text.replace('by: "Ann: QA"', "by: alice"))?.by, "alice", "an unquoted name still reads");
});

test("setState flips only the state line", () => {
  const flipped = setState(expectedText, "open");
  assert.ok(/^state: open$/m.test(flipped));
  assert.equal(
    flipped.replace(/^state: open$/m, "state: resolved"),
    expectedText,
  );
});

test("derivedState follows the last verb and defaults to open", () => {
  assert.equal(derivedState(thread.entries), "resolved");
  assert.equal(derivedState(thread.entries.slice(0, 2)), "open");
  assert.equal(
    derivedState([
      ...thread.entries,
      { author: "alice", date: "2026-11-08 08:00", verb: "reopened", body: "" },
    ]),
    "open",
  );
});

test("entryHeading renders author, date and verb with the middle dot", () => {
  assert.equal(
    entryHeading({ author: "alice", date: "2026-11-07 14:02" }),
    "## alice · 2026-11-07 14:02",
  );
  assert.equal(
    entryHeading({
      author: "reviewer-bot",
      date: "2026-11-07 14:30",
      verb: "reopened",
    }),
    "## reviewer-bot · 2026-11-07 14:30 · reopened",
  );
});

test("text typed before the first entry is kept as an unattributed preamble", () => {
  const text = `---
thread: t-20261108-by-hand
doc: "notes/plan.md"
anchor:
  exact: "ship it"
opened: 2026-11-08 09:00
by: "alice"
state: open
---

# "ship it"

I opened the file and just typed here.
## not an entry heading

## alice · 2026-11-08 09:05
First real entry.
`;
  const parsed = parseThread(text);
  assert.ok(parsed);
  assert.equal(
    parsed.preamble,
    "I opened the file and just typed here.\n## not an entry heading",
  );
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].body, "First real entry.");
  // Round trip keeps the preamble in place, ahead of the entries.
  const again = parseThread(serializeThread(parsed));
  assert.ok(again);
  assert.equal(again.preamble, parsed.preamble);
  assert.deepEqual(again.entries, parsed.entries);
  assert.equal(parseThread(serializeThread(thread))?.preamble, undefined);
});

test("setDoc and setAnchor repair the frontmatter and leave the title and entries alone", () => {
  const text = serializeThread(thread);
  const moved = setDoc(text, "design/stories/ready/newsletter.md");
  assert.equal(parseThread(moved)?.doc, "design/stories/ready/newsletter.md");
  const re = setAnchor(moved, {
    exact: "Hilltop Bulletin, with Briefs",
    suffix: " as Sections",
  });
  const parsed = parseThread(re);
  assert.ok(parsed);
  assert.deepEqual(parsed.anchor, { exact: "Hilltop Bulletin, with Briefs", suffix: " as Sections" });
  assert.deepEqual(parsed.entries, thread.entries);
  assert.ok(re.includes('# "Hilltop Bulletin, with Briefs as Sections"'), "title line kept");
  assert.equal(parsed.state, "resolved");
  // A file written without an anchor block gets one.
  const bare = "---\nthread: t-1-x\ndoc: \"a.md\"\nopened: 2026-01-01 00:00\nby: alice\nstate: open\n---\n\n# \"x\"\n";
  assert.deepEqual(parseThread(setAnchor(bare, { exact: "x" }))?.anchor, { exact: "x" });
  assert.equal(parseThread(setAnchor(bare, { exact: "x" }))?.line, undefined);
  assert.equal(parseThread(setAnchor(bare, { exact: "x" }, 12))?.line, 12);
  // Moving again without a line drops the old one instead of keeping a wrong hint.
  assert.equal(
    parseThread(setAnchor(setAnchor(bare, { exact: "x" }, 12), { exact: "y" }))?.line,
    undefined,
  );
});

test("an author is a handle with optional family and model", () => {
  assert.deepEqual(parseAuthor("alice"), { handle: "alice" });
  assert.deepEqual(parseAuthor("reviewer-bot/acme/model-x"), {
    handle: "reviewer-bot",
    family: "acme",
    model: "model-x",
  });
  assert.deepEqual(parseAuthor("bot/globex"), { handle: "bot", family: "globex" });
  assert.equal(formatAuthor(parseAuthor("reviewer-bot/acme/model-x")), "reviewer-bot/acme/model-x");
  // The heading grammar is untouched: the whole string is the name.
  assert.equal(
    entryHeading({ author: "reviewer-bot/acme/model-x", date: "2026-11-10 09:00" }),
    "## reviewer-bot/acme/model-x · 2026-11-10 09:00",
  );
});

test("an entry heading ending in · fyi parses as an fyi entry and round-trips", () => {
  const text = serializeThread({
    ...thread,
    state: "open",
    entries: [
      { author: "alice", date: "2026-11-22 09:00", body: "Done: moved it." },
      { author: "bot/acme/model-x", date: "2026-11-22 09:05", fyi: true, body: "Recorded." },
    ],
  });
  assert.match(text, /^## bot\/acme\/model-x · 2026-11-22 09:05 · fyi$/m);
  const parsed = parseThread(text);
  assert.equal(parsed?.entries.length, 2);
  assert.equal(parsed?.entries[0].fyi, undefined);
  assert.equal(parsed?.entries[1].fyi, true);
  assert.equal(parsed?.entries[1].body, "Recorded.");
  assert.equal(serializeThread(parsed as Thread), text);
});

test("· fyi does not change state; on a resolving entry it is accepted, ignored and never written", () => {
  const base = serializeThread({ ...thread, state: "open", entries: [] });
  const appended = appendEntry(base, {
    author: "bob",
    date: "2026-11-22 10:00",
    fyi: true,
    body: "Noted.",
  });
  assert.equal(parseThread(appended)?.state, "open");
  assert.equal(
    entryHeading({ author: "bob", date: "2026-11-22 10:00", verb: "resolved", fyi: true }),
    "## bob · 2026-11-22 10:00 · resolved",
  );
  assert.equal(
    entryHeading({ author: "bob", date: "2026-11-22 10:00", verb: "reopened", fyi: true }),
    "## bob · 2026-11-22 10:00 · reopened · fyi",
  );
  const lenient = parseThread(
    base + "\n## bob · 2026-11-22 10:00 · resolved · fyi\nClosed.\n",
  );
  assert.equal(lenient?.entries.length, 1);
  assert.equal(lenient?.entries[0].verb, "resolved");
  assert.equal(lenient?.entries[0].body, "Closed.");
});

test("a heading with fyi before the verb, or another word, is ordinary text", () => {
  const base = serializeThread({ ...thread, state: "open", entries: [] });
  const parsed = parseThread(
    base + "\n## bob · 2026-11-22 10:00\nFirst.\n## bob · 2026-11-22 10:01 · fyi · resolved\nnot an entry\n",
  );
  assert.equal(parsed?.entries.length, 1);
  assert.match(parsed?.entries[0].body ?? "", /not an entry/);
});

test("a thread file with CRLF line endings parses, and edits keep its endings", () => {
  const crlf = expectedText.replace(/\n/g, "\r\n");
  const parsed = parseThread(crlf);
  assert.ok(parsed, "parsed");
  assert.deepEqual(parsed, parseThread(expectedText));

  const reopened = appendEntry(crlf, {
    author: "bo",
    date: "2026-11-08 09:00",
    verb: "reopened",
    body: "One more thought.",
  });
  assert.ok(!/[^\r]\n/.test(reopened), "every line still ends in CRLF");
  const after = parseThread(reopened);
  assert.equal(after?.state, "open", "state: flipped");
  assert.equal(after?.entries.length, 4);
  assert.equal(after?.entries[3].body, "One more thought.");

  const moved = setDoc(crlf, "design/stories/ready/newsletter.md");
  assert.ok(!/[^\r]\n/.test(moved));
  assert.equal(parseThread(moved)?.doc, "design/stories/ready/newsletter.md");
  const reanchored = setAnchor(crlf, { exact: "Hilltop Bulletin" }, 3);
  assert.ok(!/[^\r]\n/.test(reanchored));
  assert.deepEqual(parseThread(reanchored)?.anchor, { exact: "Hilltop Bulletin" });
  assert.ok(/^state: open\r$/m.test(setState(crlf, "open")), "the line flips and keeps its CRLF");
});

test("a body line shaped like an entry heading is escaped on write and stays in its entry", () => {
  const quoted = "As alice said:\n\n## alice · 2026-11-07 14:02 · resolved\nthat sounds too formal.";
  const text = appendEntry(expectedText, { author: "bo", date: "2026-11-08 09:00", body: quoted });
  assert.match(text, /^\\## alice · 2026-11-07 14:02 · resolved$/m);
  const after = parseThread(text)!;
  assert.equal(after.entries.length, 4, "still one new entry");
  assert.equal(after.entries[3].author, "bo");
  assert.ok(after.entries[3].body.includes("\\## alice · 2026-11-07 14:02 · resolved"));
  assert.equal(after.state, "resolved", "the quoted verb changed nothing");
  // Escaping is idempotent, and leaves other `## ` lines alone.
  const once = escapeEntryHeadings(quoted);
  assert.equal(escapeEntryHeadings(once), once);
  assert.equal(escapeEntryHeadings("## Notes\ntext"), "## Notes\ntext");
});

test("setThreadId changes only the frontmatter's thread: line", () => {
  const text = [
    "---",
    "thread: t-20261122-aaaaaa",
    'doc: "a.md"',
    "anchor:",
    '  exact: "x"',
    "opened: 2026-11-22 10:00",
    "by: bob",
    "state: open",
    "---",
    "",
    '# "x"',
    "",
    "## bob · 2026-11-22 10:00",
    "thread: t-20261122-aaaaaa is mentioned in the body",
    "",
  ].join("\n");
  const out = setDoc(setThreadId(text, "t-20261123-cccccc"), "a 1.md");
  assert.ok(out.includes("thread: t-20261123-cccccc\n"));
  assert.ok(out.includes('doc: "a 1.md"'));
  assert.ok(out.endsWith("## bob · 2026-11-22 10:00\nthread: t-20261122-aaaaaa is mentioned in the body\n"));
});

test("a single-quoted YAML value is read as YAML reads it ('' is one ')", () => {
  const text = [
    "---",
    "thread: t-20261123-abc123",
    'doc: "notes/a.md"',
    "anchor:",
    `  exact: '**FYI** says "don''t need you" here'`,
    "opened: 2026-11-23 10:13",
    "by: alice",
    "state: open",
    "---",
    "",
    '# "x"',
    "",
  ].join("\n");
  const thread = parseThread(text);
  assert.ok(thread);
  assert.equal(thread.anchor.exact, `**FYI** says "don't need you" here`);
});

test("entryHeadingAuthor reads the author from a heading's text as the metadata cache gives it", () => {
  assert.equal(entryHeadingAuthor("reviewer-bot/acme/model-x · 2026-12-10 14:06 · fyi"), "reviewer-bot/acme/model-x");
  assert.equal(entryHeadingAuthor("alice · 2026-12-10 13:31"), "alice");
  assert.equal(entryHeadingAuthor("A heading in a body"), null);
});
