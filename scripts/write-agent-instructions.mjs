// Write AGENT-INSTRUCTIONS.md from the compiled core (npm run agent-instructions
// compiles it first). tests/agent-instructions-file.test.ts fails while the
// committed file differs from what this writes.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STANDALONE_INSTRUCTIONS_FILE, standaloneInstructions } from "../build-tests/src/core/agent-note.js";
import { DEFAULT_PATH_SETTINGS } from "../build-tests/src/core/paths.js";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(repo, STANDALONE_INSTRUCTIONS_FILE);
writeFileSync(file, standaloneInstructions(DEFAULT_PATH_SETTINGS));
console.log(`wrote ${STANDALONE_INSTRUCTIONS_FILE}`);
