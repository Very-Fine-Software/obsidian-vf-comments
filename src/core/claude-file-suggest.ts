/**
 * The Claude Code helper behind "Hide comment files from Claude Code": the
 * `fileSuggestion` command (tools/claude-file-suggest, copied here word for
 * word; a test keeps the two the same) and the settings entry that runs it.
 * Claude Code reads `fileSuggestion` from a project's .claude/settings.json
 * or .claude/settings.local.json as well as the user's (settings reference,
 * scope "Any file"); the helper writes only the local one, inside the vault.
 */

export const CLAUDE_FILE_SUGGEST_SCRIPT = "#!/usr/bin/env -S python3 -I\n# claude-file-suggest: a Claude Code `fileSuggestion` command. The @ file picker, minus VF Comments folders.\n#\n# Claude Code's @ picker lists every tracked file, including each comment thread\n# under `vfcomments/`, which nobody @-mentions directly (they are read with their\n# document). Claude Code has no ignore-pattern setting for the picker: the one\n# documented hook is `fileSuggestion`, which replaces the picker's file source.\n# Put it anywhere and wire it in ~/.claude/settings.json:\n#\n#   \"fileSuggestion\": {\"type\": \"command\", \"command\": \"/path/to/claude-file-suggest\"}\n#\n# Contract (code.claude.com settings reference): JSON on stdin with a \"query\"\n# field; print newline-separated paths, at most 15 are shown; 5 s timeout;\n# runs with CLAUDE_PROJECT_DIR set. The command must do its own matching.\n#\n# Source: `git ls-files --cached --others --exclude-standard` (so .gitignore\n# still applies), else a bounded walk outside a git repo; plus the directories\n# those files are in, with a trailing slash, as the built-in picker shows them.\n# Hidden: any path with a `vfcomments` folder in it. Add more names to\n# HIDDEN_DIRS below. Matching: the query's characters in order (case-insensitive),\n# ranked: basename starts with it, basename contains it, path contains it, then\n# a scattered match; shorter paths first within a rank.\nimport json, os, subprocess, sys\n\nHIDDEN_DIRS = {\"vfcomments\"}\nLIMIT = 15\nWALK_CAP = 50000\n\ndef files(root):\n    try:\n        out = subprocess.run([\"git\", \"-C\", root, \"ls-files\", \"-z\", \"--cached\", \"--others\", \"--exclude-standard\"],\n                             capture_output=True, text=True, timeout=3)\n        if out.returncode == 0:\n            return [x for x in out.stdout.split(\"\\0\") if x]\n    except Exception:\n        pass\n    found = []\n    for d, dirs, names in os.walk(root):\n        dirs[:] = [x for x in dirs if not x.startswith(\".\") and x != \"node_modules\"]\n        rel = os.path.relpath(d, root)\n        found += [n if rel == \".\" else f\"{rel}/{n}\" for n in names]\n        if len(found) > WALK_CAP:\n            break\n    return found\n\ndef hidden(path):\n    return any(part in HIDDEN_DIRS for part in path.split(\"/\"))\n\ndef candidates(paths):\n    seen = set()\n    for p in paths:\n        if hidden(p):\n            continue\n        yield p\n        parts = p.split(\"/\")[:-1]\n        for i in range(1, len(parts) + 1):\n            d = \"/\".join(parts[:i]) + \"/\"\n            if d not in seen:\n                seen.add(d)\n                yield d\n\ndef rank(path, q):\n    lp = path.lower()\n    base = lp.rstrip(\"/\").rsplit(\"/\", 1)[-1]\n    if base.startswith(q): return 0\n    if q in base: return 1\n    if q in lp: return 2\n    i = 0\n    for ch in lp:\n        if i < len(q) and ch == q[i]:\n            i += 1\n    return 3 if i == len(q) else None\n\ndef main():\n    try:\n        query = (json.load(sys.stdin).get(\"query\") or \"\").strip().lower()\n    except Exception:\n        query = \"\"\n    root = os.environ.get(\"CLAUDE_PROJECT_DIR\") or os.getcwd()\n    scored = []\n    for p in candidates(files(root)):\n        r = rank(p, query) if query else 0\n        if r is not None:\n            scored.append((r, len(p), p))\n    scored.sort()\n    print(\"\\n\".join(p for _, _, p in scored[:LIMIT]))\n\nmain()\n";

/** Where the helper writes, relative to the vault root. */
export const CLAUDE_HELPER_SCRIPT_PATH = ".claude/vf-comments-file-suggest.py";
export const CLAUDE_LOCAL_SETTINGS_PATH = ".claude/settings.local.json";

/** The script with the comments folder's name as the one hidden folder. */
/** The line every script VF Comments writes carries; a file without it is the user's own. */
export const CLAUDE_HELPER_SCRIPT_MARK = "# claude-file-suggest: a Claude Code `fileSuggestion` command.";

/** True when `text` is a file-suggestion script VF Comments wrote (any version, edited or not). */
export function isOwnHelperScript(text: string): boolean {
  return text.includes(CLAUDE_HELPER_SCRIPT_MARK);
}

export function fileSuggestScriptFor(threadsFolder: string): string {
  const name = threadsFolder.replace(/\/+$/, "").split("/").pop() || "vfcomments";
  return CLAUDE_FILE_SUGGEST_SCRIPT.replace('HIDDEN_DIRS = {"vfcomments"}', `HIDDEN_DIRS = {${JSON.stringify(name)}}`);
}

/**
 * The shell command Claude Code runs: python3 in isolated mode (-I: no
 * script folder, user site or PYTHON* variables on the import path, so a
 * module planted beside the script cannot run) on the script's absolute
 * path, quoted.
 */
export function fileSuggestCommand(absoluteScriptPath: string): string {
  return `python3 -I '${absoluteScriptPath.replace(/'/g, "'\\''")}'`;
}

/** The command an earlier build wrote, without -I; recognised so it is upgraded. */
function legacyCommand(command: string): string {
  return command.replace(/^python3 -I /, "python3 ");
}

export type MergeResult =
  | { ok: true; text: string; changed: boolean }
  | { ok: false; reason: string };

/**
 * settings.local.json with `fileSuggestion` set to run `command`. Another
 * `fileSuggestion` already there is left alone (the user's own picker), as
 * is a file that is not a JSON object.
 */
export function mergeFileSuggestion(existing: string | null, command: string): MergeResult {
  let settings: Record<string, unknown> = {};
  if (existing !== null && existing.trim() !== "") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(existing);
    } catch {
      return { ok: false, reason: `${CLAUDE_LOCAL_SETTINGS_PATH} is not valid JSON` };
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
      return { ok: false, reason: `${CLAUDE_LOCAL_SETTINGS_PATH} is not a JSON object` };
    settings = parsed as Record<string, unknown>;
  }
  const current = settings.fileSuggestion as { type?: unknown; command?: unknown } | undefined;
  if (current !== undefined) {
    if (current && current.type === "command" && current.command === command)
      return { ok: true, text: existing ?? "", changed: false };
    if (!(current && current.type === "command" && current.command === legacyCommand(command)))
      return { ok: false, reason: `${CLAUDE_LOCAL_SETTINGS_PATH} already has its own fileSuggestion` };
  }
  settings.fileSuggestion = { type: "command", command };
  return { ok: true, text: `${JSON.stringify(settings, null, 2)}\n`, changed: true };
}

/** True when settings.local.json runs this helper. */
export function runsFileSuggest(existing: string | null, command: string): boolean {
  if (!existing) return false;
  try {
    const s = JSON.parse(existing) as { fileSuggestion?: { command?: unknown } };
    return s.fileSuggestion?.command === command || s.fileSuggestion?.command === legacyCommand(command);
  } catch {
    return false;
  }
}
