// PreToolUse(Bash): deterministic rules that must not depend on the model remembering them.
// Built-ins are below. /bstack:reflect adds learned guards to .bstack/guards.json.
import { customGuards, firstMatch, installed, isMain, paths, preToolDecision, projectDir, readInput } from "./lib.mjs";

/** Blank out quoted text, so a commit message like "handle -n" is not read as a flag. */
const unquote = (s) => s.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, '""');
const RM_FLAGS = String.raw`(?:-[a-zA-Z]*[rRf][a-zA-Z]*\s+|--(?:recursive|force)\s+)+`;

/** [regex or function, decision, reason]. First match wins. Deny rules come first. */
export const BUILTIN = [
  [/\bgit\b[^|;&]*\s--no-verify\b/, "deny", "Never bypass git hooks with --no-verify. Fix what the hook reports."],
  [(c) => /\bgit\b[^|;&]*\scommit\b[^|;&]*\s-[a-zA-Z]*n[a-zA-Z]*\b/.test(unquote(c)), "deny", "`git commit -n` skips hooks. Fix what the hook reports."],
  [new RegExp(String.raw`\brm\s+${RM_FLAGS}(["']?)(\/|~|\$HOME|\$\{HOME\}|\.\.)(\/?\*?)\1(\s|$|[;&|])`), "deny", "Refusing a recursive delete of /, ~, $HOME, or a parent folder."],
  [new RegExp(String.raw`\brm\s+${RM_FLAGS}(\.\/?\*?|\*)(\s|$)`), "ask", "This deletes everything in the current folder. Confirm first."],
  [/\bgit\s+push\b[^|;&]*(\s--force(-with-lease)?\b|\s-[a-zA-Z]*f[a-zA-Z]*\b|\s\+\S)/, "ask", "Force-push rewrites remote history. Confirm with the user first."],
  [/\bgit\s+reset\s+--hard\b/, "ask", "git reset --hard discards uncommitted work. Confirm first."],
  [/\bgit\s+clean\s+-[a-zA-Z]*f/, "ask", "git clean -f deletes untracked files. Confirm first."],
  [/\bgit\s+(checkout|restore)\s+(--\s+)?\.(\s|$)/, "ask", "This discards all working-tree changes. Confirm first."],
  [/\bgit\s+branch\s+-D\b/, "ask", "Force-deleting a branch can lose unmerged commits. Confirm first."],
  [/\b(playwright|jest|vitest)\b[^|;&]*\s(--update-snapshots|--updateSnapshot|-u)\b/, "ask", "Updating snapshot baselines can hide a real visual or output bug. Confirm with the user first."],
];

export function check(command, p = paths()) {
  return firstMatch([...BUILTIN, ...customGuards(p, "bash")], command);
}

if (isMain(import.meta.url)) {
  try {
    const input = await readInput();
    const project = projectDir(input);
    if (!installed(project)) process.exit(0);
    const command = input?.tool_input?.command;
    // No input (stdin timed out or was garbled): the guard can't check, so ask rather than allow.
    if (typeof command !== "string") preToolDecision("ask", "[bstack guard] Could not read this command, so it was not checked. Confirm first.");
    const hit = check(command, paths(project));
    if (hit) preToolDecision(hit.decision, `[bstack guard] ${hit.reason}`);
  } catch {}
  process.exit(0);
}
