/**
 * "Hide comment files from Claude Code": writes the file-suggestion script and
 * names it in .claude/settings.local.json, both inside the vault and nowhere
 * else (src/core/claude-file-suggest.ts holds the script and the merge).
 */
import type { App } from "obsidian";
import {
  CLAUDE_HELPER_SCRIPT_PATH,
  CLAUDE_LOCAL_SETTINGS_PATH,
  fileSuggestCommand,
  fileSuggestScriptFor,
  isOwnHelperScript,
  mergeFileSuggestion,
  runsFileSuggest,
} from "../core/claude-file-suggest";

/** The command for this vault's script, or null where the vault is not on disk (mobile). */
function helperCommand(app: App): string | null {
  const adapter = app.vault.adapter as unknown as { getBasePath?: () => string };
  return typeof adapter.getBasePath === "function"
    ? fileSuggestCommand(`${adapter.getBasePath()}/${CLAUDE_HELPER_SCRIPT_PATH}`)
    : null;
}

async function localSettings(app: App): Promise<string | null> {
  const adapter = app.vault.adapter;
  return (await adapter.exists(CLAUDE_LOCAL_SETTINGS_PATH)) ? adapter.read(CLAUDE_LOCAL_SETTINGS_PATH) : null;
}

/** True when the helper is on; a command written by an earlier build (without -I) is upgraded in place. */
export async function claudeHelperOn(app: App): Promise<boolean> {
  const command = helperCommand(app);
  if (command === null) return false;
  const text = await localSettings(app);
  if (!runsFileSuggest(text, command)) return false;
  const merged = mergeFileSuggestion(text, command);
  if (merged.ok && merged.changed) await app.vault.adapter.write(CLAUDE_LOCAL_SETTINGS_PATH, merged.text);
  return true;
}

/**
 * Turn the helper on or off. A fileSuggestion of the user's own, or a
 * settings file that is not a JSON object, is never replaced. `notice` says
 * why nothing changed, when that needs saying.
 */
export async function setClaudeHelper(
  app: App,
  on: boolean,
  threadsFolder: string,
): Promise<{ changed: boolean; notice?: string }> {
  const command = helperCommand(app);
  if (!command) return { changed: false, notice: "Claude Code's file picker can only be set up on a desktop." };
  const adapter = app.vault.adapter;
  const existing = await localSettings(app);
  // A file at the script's path that VF Comments did not write is never
  // overwritten or removed.
  const scriptText = (await adapter.exists(CLAUDE_HELPER_SCRIPT_PATH)) ? await adapter.read(CLAUDE_HELPER_SCRIPT_PATH) : null;
  const scriptIsOurs = scriptText === null || isOwnHelperScript(scriptText);
  if (on) {
    if (!scriptIsOurs)
      return { changed: false, notice: `left ${CLAUDE_HELPER_SCRIPT_PATH} alone: it is not a file VF Comments wrote. Rename or remove it, then try again.` };
    const merged = mergeFileSuggestion(existing, command);
    if (!merged.ok) return { changed: false, notice: `left Claude Code's settings alone: ${merged.reason}.` };
    if (!(await adapter.exists(".claude"))) await adapter.mkdir(".claude");
    await adapter.write(CLAUDE_HELPER_SCRIPT_PATH, fileSuggestScriptFor(threadsFolder));
    if (merged.changed) await adapter.write(CLAUDE_LOCAL_SETTINGS_PATH, merged.text);
    return { changed: true };
  }
  if (existing === null || !runsFileSuggest(existing, command)) return { changed: false };
  const settings = JSON.parse(existing) as Record<string, unknown>;
  delete settings.fileSuggestion;
  await adapter.write(CLAUDE_LOCAL_SETTINGS_PATH, `${JSON.stringify(settings, null, 2)}\n`);
  if (scriptText !== null && scriptIsOurs) await adapter.remove(CLAUDE_HELPER_SCRIPT_PATH);
  return { changed: true };
}
