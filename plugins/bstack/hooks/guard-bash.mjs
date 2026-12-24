// PreToolUse(Bash): deterministic rules that must not depend on the model remembering them.
// Built-ins are below. /bstack:reflect adds learned guards to .bstack/guards.json.
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { customGuards, firstMatch, HOME, installed, isMain, paths, preToolDecision, projectDir, readInput } from "./lib.mjs";

/** Blank out quoted text, so a commit message like "handle -n" is not read as a flag. */
const unquote = (s) => s.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, '""');
/** `git <subcommand>` with any global options between, such as `git -C sub push`. REST is the rest of that command. */
const REST = String.raw`[^|;&\n]*`;
const git = (rest) => new RegExp(String.raw`\bgit(?:\s+-[Cc]\s+(?:"[^"]*"|'[^']*'|\S+)|\s+--?[\w-]+(?:=\S+)?)*\s+` + rest);
const commitNoVerify = git(String.raw`commit\b${REST}\s-[aeiopqsvz]*n`);

const RM = /(?<![\w.-])rm((?:[ \t]+(?:"[^"]*"|'[^']*'|[^\s|;&()"'])+(?=[\s|;&()]|$))+)/g;
const TMP = ["/tmp", "/private/tmp", "/var/folders", "/private/var/folders", tmpdir()];
const within = (dir, path) => path.startsWith(dir.endsWith("/") ? dir : `${dir}/`);

/** Each target of every `rm -r` or `rm -f` in the command: { target, recursive }. */
function rmTargets(command) {
  return [...command.matchAll(RM)].flatMap(([, args]) => {
    const words = args.replace(/\d*>>?\s*[^\s>]+/g, "").match(/(?:"[^"]*"|'[^']*'|[^\s"'])+/g) ?? [];
    const recursive = words.some((w) => /^(-[a-zA-Z]*[rR]|--recursive$)/.test(w));
    if (!recursive && !words.some((w) => /^(-[a-zA-Z]*f|--force$)/.test(w))) return [];
    return words.filter((w) => !w.startsWith("-")).map((w) => ({ target: w.replace(/["']/g, "").replace(/^(~|\$HOME|\$\{HOME\})(?=\/|\*|$)/, HOME), recursive }));
  });
}
const isRoot = (t) => /^(\/|\.\.(\/\.\.)*\/?)\*?$/.test(t) || (t.startsWith(HOME) && /^\/?\*?$/.test(t.slice(HOME.length)));
function isOutside(target, p) {
  if (!/^(\/|\.\.\/)/.test(target)) return false;
  const path = resolve(p.cwd ?? p.project ?? process.cwd(), target);
  return ![p.project ?? process.cwd(), ...TMP].some((dir) => within(dir, path));
}

/** [regex or function, decision, reason]. First match wins. Deny rules come first. */
export const builtin = (p) => [
  [(c) => /\bgit\b[^|;&\n]*\s--no-verify\b/.test(unquote(c)), "deny", "Never bypass git hooks with --no-verify. Fix what the hook reports."],
  [(c) => commitNoVerify.test(unquote(c)), "deny", "`git commit -n` skips hooks. Fix what the hook reports."],
  [(c) => rmTargets(c).some((r) => isRoot(r.target)), "deny", "Refusing a recursive delete of /, ~, $HOME, or a parent folder."],
  [(c) => rmTargets(c).some((r) => /^(\.\/?\*?|\*)$/.test(r.target)), "ask", "This deletes everything in the current folder. Confirm first."],
  [(c) => rmTargets(c).some((r) => r.recursive && isOutside(r.target, p)), "ask", "This deletes a folder outside the project. Confirm first."],
  [git(String.raw`push\b${REST}(\s--force(-with-lease)?\b|\s-[a-zA-Z]*f[a-zA-Z]*\b|\s\+\S)`), "ask", "Force-push rewrites remote history. Confirm with the user first."],
  [git(String.raw`reset\b${REST}\s--hard\b`), "ask", "git reset --hard discards uncommitted work. Confirm first."],
  [git(String.raw`clean\b${REST}\s(-[a-zA-Z]*f|--force\b)`), "ask", "git clean -f deletes untracked files. Confirm first."],
  [git(String.raw`(checkout|restore)\s+(--\s+)?\.(\s|$)`), "ask", "This discards all working-tree changes. Confirm first."],
  [git(String.raw`branch\s+-D\b`), "ask", "Force-deleting a branch can lose unmerged commits. Confirm first."],
  [/\b(playwright|jest|vitest)\b[^|;&\n]*\s(--update-snapshots|--updateSnapshot|-u)\b/, "ask", "Updating snapshot baselines can hide a real visual or output bug. Confirm with the user first."],
];

export function check(command, p = paths()) {
  // A backslash at the end of a line continues the command.
  return firstMatch(builtin(p), command.replace(/\\\r?\n/g, " ")) ?? firstMatch(customGuards(p, "bash"), command);
}

if (isMain(import.meta.url)) {
  try {
    const input = await readInput();
    const project = projectDir(input);
    if (!installed(project)) process.exit(0);
    const command = input?.tool_input?.command;
    // No input (stdin timed out or was garbled): the guard can't check, so ask rather than allow.
    if (typeof command !== "string") preToolDecision("ask", "[bstack guard] Could not read this command, so it was not checked. Confirm first.");
    const hit = check(command, { ...paths(project), cwd: input.cwd });
    if (hit) preToolDecision(hit.decision, `[bstack guard] ${hit.reason}`);
  } catch {}
  process.exit(0);
}
