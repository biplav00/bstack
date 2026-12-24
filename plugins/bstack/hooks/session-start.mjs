// SessionStart: tell Claude the loop is on, how much feedback waits, and which playbooks exist.
// Plugins cannot ship a CLAUDE.md, so this is how the loop reaches the model.
import { enabled, ensureIgnored, isMain, listPlaybooks, paths, projectDir, readInput, readJsonl } from "./lib.mjs";

export const MAX_PLAYBOOKS = 30;

export function buildContext(p) {
  const lines = [
    "[bstack] The self-improving loop is active. Read .bstack/conventions.md before QA work. " +
      "Failed commands are logged automatically. User corrections are not: /bstack:reflect reads them from the conversation. " +
      "When corrected, fix the problem and think about which check (lint rule, guard, helper) would have prevented it.",
  ];
  if (p.home !== p.project) {
    lines.push(`This is a git worktree. Its bstack files are in the main checkout: read ${p.conventions}, and ${p.rules} if it exists.`);
  }
  const inbox = readJsonl(p.inbox);
  if (inbox.length) {
    const n = (k) => inbox.filter((e) => e.kind === k).length;
    lines.push(
      `Pending feedback: ${inbox.length} signals (${n("lesson")} lessons, ${n("correction")} corrections, ${n("tool_failure")} tool failures; ` +
        `oldest ${String(inbox[0].ts).slice(0, 10)}). When the current task is done, suggest /bstack:reflect. Do not interrupt the work for it.`,
    );
  }
  const books = listPlaybooks(p.playbooks).slice(0, MAX_PLAYBOOKS);
  if (books.length) {
    lines.push("Playbooks (read the file before you start a matching task):");
    for (const b of books) lines.push(`- ${b.title}${b.when ? `: ${b.when}` : ""} → ${b.path}`);
  }
  return lines.join("\n");
}

if (isMain(import.meta.url)) {
  try {
    const input = await readInput();
    const project = projectDir(input);
    if (!enabled(project) || input.source === "compact") process.exit(0);
    ensureIgnored(project);
    console.log(buildContext(paths(project)));
  } catch {}
  process.exit(0);
}
