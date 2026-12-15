import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import test from "node:test";

import { findAnchor } from "../src/core/anchor";
import { bubbleLink, isDrawingPath, isQuoteless } from "../src/core/drawing";
import { findDefinitions, findReferences, stripMarkers } from "../src/core/footnotes";
import { decodeLinkPath, resolveRelative } from "../src/core/paths";
import { parseThread } from "../src/core/thread-file";

const EXAMPLES = resolve(__dirname, "../../examples");

/** Threads whose anchor is meant not to re-find cleanly; everything else must. */
const EXPECTED: Record<string, "ambiguous" | "missing"> = {
  "t-20261103-waves-ambiguous": "ambiguous",
  "t-20261104-gone-passage": "missing",
};

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (p.endsWith(".md")) out.push(p);
  }
  return out;
}

for (const vault of readdirSync(EXAMPLES).filter((n) =>
  statSync(join(EXAMPLES, n)).isDirectory(),
)) {
  const vaultDir = join(EXAMPLES, vault);
  const files = walk(vaultDir);
  const docs = files.filter((f) => findDefinitions(readFileSync(f, "utf8")).length > 0);
  const threadFiles = new Set(
    files.filter((f) => parseThread(readFileSync(f, "utf8")) !== null),
  );
  const linked = new Set<string>();

  test(`examples/${vault}: every definition resolves to a thread whose anchor behaves as documented`, () => {
    assert.ok(docs.length > 0, "a document with threads");
    for (const docFile of docs) {
      const text = readFileSync(docFile, "utf8");
      const docPath = relative(vaultDir, docFile);
      const stripped = stripMarkers(text).text;
      const defs = findDefinitions(text);
      const refs = new Set(findReferences(text).map((r) => r.id));
      for (const def of defs) {
        assert.ok(def.link, `${def.id} has a link`);
        const threadPath = resolveRelative(docPath, decodeLinkPath(def.link));
        const threadFile = join(vaultDir, threadPath);
        assert.ok(threadFiles.has(threadFile), `${threadPath} exists and parses`);
        linked.add(threadFile);
        const thread = parseThread(readFileSync(threadFile, "utf8"));
        assert.ok(thread);
        assert.equal(thread.id, def.id, "file id matches the definition");
        assert.equal(thread.doc, docPath, `${def.id} names its document`);
        if (isQuoteless(thread)) {
          // A comment on the whole document: its definition line has no marker.
          assert.ok(!refs.has(def.id), `${def.id} has no marker in the text`);
          continue;
        }
        const hit = findAnchor(stripped, thread.anchor);
        const expected = EXPECTED[def.id];
        if (expected === "missing") {
          assert.equal(hit, null, `${def.id} anchor is gone`);
          assert.ok(!refs.has(def.id), `${def.id} reference is gone too`);
        } else if (expected === "ambiguous") {
          assert.ok(hit?.ambiguous, `${def.id} anchor is ambiguous`);
        } else {
          assert.ok(hit, `${def.id} anchor found`);
          assert.equal(hit.ambiguous, false, `${def.id} anchor unambiguous`);
          assert.ok(refs.has(def.id), `${def.id} has a reference in the body`);
        }
      }
    }
  });

  test(`examples/${vault}: no thread file is orphaned`, () => {
    for (const f of threadFiles) {
      const thread = parseThread(readFileSync(f, "utf8"));
      // A drawing's threads, and a document's comments on itself as a whole,
      // are found by their `doc:`; nothing needs to link to them.
      if (thread && (isDrawingPath(thread.doc) || isQuoteless(thread))) continue;
      assert.ok(linked.has(f), `${relative(vaultDir, f)} is linked from a document`);
    }
  });
}

test("examples/complex: a drawing's threads quote nothing, name the drawing, and one has a bubble", () => {
  const vaultDir = join(EXAMPLES, "complex");
  const drawingPath = "design/notes/topology.excalidraw.md";
  const drawing = readFileSync(join(vaultDir, drawingPath), "utf8");
  assert.equal(findDefinitions(drawing).length, 0, "no definition line in a drawing");
  assert.equal(findReferences(drawing).length, 0, "no marker in a drawing");
  const dir = join(vaultDir, "vfcomments/design/notes/topology.excalidraw.md");
  const threads = readdirSync(dir).map((name) => ({
    path: `vfcomments/design/notes/topology.excalidraw.md/${name}`,
    thread: parseThread(readFileSync(join(dir, name), "utf8")),
  }));
  assert.equal(threads.length, 2);
  for (const { thread } of threads) {
    assert.ok(thread);
    assert.equal(thread.doc, drawingPath);
    assert.equal(isQuoteless(thread), true);
  }
  const placed = threads.filter(({ path }) => drawing.includes(bubbleLink(path)));
  assert.deepEqual(
    placed.map(({ thread }) => thread?.id),
    ["t-20261118-drawing"],
  );
  assert.ok(drawing.includes('"thread": "t-20261118-drawing"'), "the bubble names its thread");
});

test("examples/complex: ordinary footnotes are not threads, and the hand-typed note survives", () => {
  const text = readFileSync(
    join(EXAMPLES, "complex/design/stories/drafts/launch-plan.md"),
    "utf8",
  );
  assert.equal(findDefinitions(text).length, 9);
  assert.ok(text.includes("[^1]:") && text.includes("[^src]:"));
  const typed = parseThread(
    readFileSync(
      join(EXAMPLES, "complex/vfcomments/design/stories/drafts/launch-plan.md/t-20261105-typed-by-hand.md"),
      "utf8",
    ),
  );
  assert.ok(typed);
  assert.ok(typed.preamble?.startsWith("Someone opened this file"));
  assert.equal(typed.entries.length, 2);
  const draft = parseThread(
    readFileSync(
      join(EXAMPLES, "complex/vfcomments/design/stories/drafts/launch-plan.md/t-20261106-draft.md"),
      "utf8",
    ),
  );
  assert.equal(draft?.entries.length, 0);
});

test("examples/complex: an agent's closing note is marked · fyi and stays open", () => {
  const thread = parseThread(
    readFileSync(
      join(EXAMPLES, "complex/vfcomments/design/stories/drafts/launch-plan.md/t-20261107-summary-bot.md"),
      "utf8",
    ),
  );
  assert.ok(thread);
  assert.equal(thread.state, "open");
  assert.equal(thread.entries.length, 3);
  assert.equal(thread.entries[2].fyi, true);
  assert.equal(thread.entries[1].fyi, undefined);
});

test("examples/simple: comments on the whole document quote nothing, and only one has a definition line", () => {
  const vaultDir = join(EXAMPLES, "simple");
  const docPath = "design/stories/hiring-plan.md";
  const text = readFileSync(join(vaultDir, docPath), "utf8");
  const dir = join(vaultDir, "vfcomments/design/stories/hiring-plan.md");
  const whole = readdirSync(dir)
    .map((name) => parseThread(readFileSync(join(dir, name), "utf8")))
    .filter((t) => t !== null && isQuoteless(t));
  assert.deepEqual(
    whole.map((t) => t?.id).sort(),
    ["t-20261105-agent-notes", "t-20261105-whole-plan"],
  );
  for (const t of whole) assert.equal(t?.doc, docPath);
  const refs = new Set(findReferences(text).map((r) => r.id));
  const defs = new Set(findDefinitions(text).map((d) => d.id));
  assert.ok(defs.has("t-20261105-whole-plan") && !refs.has("t-20261105-whole-plan"));
  assert.ok(!defs.has("t-20261105-agent-notes"), "the agent wrote the thread file alone");
});
