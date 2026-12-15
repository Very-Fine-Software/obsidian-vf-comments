import assert from "node:assert/strict";
import test from "node:test";

import { type ForkSteps, runFork } from "../src/core/fork";

function steps(over: Partial<ForkSteps> & { log?: string[] } = {}) {
  const log = over.log ?? [];
  const s: ForkSteps = {
    planEdits: async () => (log.push("plan"), 2),
    createThread: async () => void log.push("create"),
    editNote: async () => (log.push("edit"), 2),
    removeThread: async () => void log.push("remove"),
    ...over,
  };
  return { s, log };
}

test("fork writes the thread file, then edits the note", async () => {
  const { s, log } = steps();
  assert.equal(await runFork(s), "forked");
  assert.deepEqual(log, ["plan", "create", "edit"]);
});

test("a note that no longer has the marker or link line gets no file", async () => {
  const log: string[] = [];
  const { s } = steps({ log, planEdits: async () => (log.push("plan"), 0) });
  assert.equal(await runFork(s), "nothing-to-fork");
  assert.deepEqual(log, ["plan"]);
});

test("a thread file that cannot be written leaves the note alone", async () => {
  const log: string[] = [];
  const { s } = steps({
    log,
    createThread: async () => {
      throw new Error("exists");
    },
  });
  assert.equal(await runFork(s), "create-failed");
  assert.deepEqual(log, ["plan"]);
});

test("a note that cannot be edited, or changed under it, gets the new file removed", async () => {
  for (const editNote of [
    async () => 0,
    async () => {
      throw new Error("gone");
    },
  ]) {
    const log: string[] = [];
    const { s } = steps({ log, editNote });
    assert.equal(await runFork(s), "edit-failed");
    assert.deepEqual(log, ["plan", "create", "remove"]);
  }
});

test("when the new file cannot be removed either, the outcome says it is left", async () => {
  const { s } = steps({
    editNote: async () => 0,
    removeThread: async () => {
      throw new Error("locked");
    },
  });
  assert.equal(await runFork(s), "edit-failed-file-left");
});
