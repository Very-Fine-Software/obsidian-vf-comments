/**
 * Waiting out Obsidian's own link update after a rename, before a rename
 * follow edits the moved document.
 *
 * With "Automatically update internal links" off, Obsidian asks "Update
 * links?" in a dialog and waits for a click. The edits it then makes were
 * worked out when the file moved, as positions in the old text: if the
 * document was edited in between (a rename follow rewriting its definition
 * lines), Obsidian splices its new link into the wrong place and the line
 * comes out garbled, `(t-abc123.md)3.md)`. A fixed wait cannot cover a click
 * that comes late, so the follow waits until no dialog is open and only then
 * gives Obsidian its settle time. Pure; the plugin hands in the checks.
 */

/** How often an open dialog is looked at again. */
export const LINK_PROMPT_POLL_MS = 250;
/**
 * The longest a follow waits on an open dialog. Past it the follow leaves the
 * document alone (Repair comment links does it later) rather than risk the
 * collision.
 */
export const LINK_PROMPT_MAX_WAIT_MS = 10 * 60 * 1000;

export type LinkUpdateWait = "clear" | "timed-out";

/**
 * Wait until `promptOpen()` is false, then `settleMs` more (Obsidian writes
 * its updates just after the click). A dialog that opens again during the
 * settle is waited out too. "timed-out" when the dialog stays open past
 * `maxWaitMs`.
 */
export async function waitForLinkUpdate(options: {
  promptOpen: () => boolean;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  settleMs: number;
  pollMs?: number;
  maxWaitMs?: number;
}): Promise<LinkUpdateWait> {
  const poll = options.pollMs ?? LINK_PROMPT_POLL_MS;
  const max = options.maxWaitMs ?? LINK_PROMPT_MAX_WAIT_MS;
  const start = options.now();
  for (;;) {
    while (options.promptOpen()) {
      if (options.now() - start >= max) return "timed-out";
      await options.sleep(poll);
    }
    await options.sleep(options.settleMs);
    if (!options.promptOpen()) return "clear";
  }
}
