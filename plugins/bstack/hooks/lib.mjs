// Shared helpers for bstack hooks and the `bstack-learn` CLI. Zero dependencies. Node >= 20.
// The learning loop is limited to project scope. See the README for the design.
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

export const HOME = process.env.BSTACK_HOME || homedir();

/** Plugin data root. BSTACK_DATA (tests and the CLI's --data) wins over the plugin env var. */
export function dataRoot() {
  if (process.env.BSTACK_DATA) return process.env.BSTACK_DATA;
  if (process.env.CLAUDE_PLUGIN_DATA) return process.env.CLAUDE_PLUGIN_DATA;
  const d = join(HOME, ".claude", "plugins", "data");
  const names = existsSync(d) ? readdirSync(d).filter((n) => n.startsWith("bstack")) : [];
  const hit = names.find((n) => !n.endsWith("-inline")) ?? names[0];
  return hit ? join(d, hit) : join(HOME, ".claude", "bstack");
}

/** Same scheme Claude Code uses for ~/.claude/projects/<slug>. */
export const slug = (dir) => dir.replace(/[/.]/g, "-");

export function projectDir(input) {
  return process.env.BSTACK_PROJECT || process.env.CLAUDE_PROJECT_DIR || input?.cwd || process.cwd();
}

export function paths(project = projectDir()) {
  const root = dataRoot();
  const base = join(root, "projects", slug(project));
  return {
    project,
    root,
    base,
    inbox: join(base, "inbox.jsonl"),
    archive: join(base, "archive.jsonl"),
    state: join(base, "state.json"),
    dreams: join(base, "dreams"),
    evidence: join(base, "evidence"),
    config: join(project, ".bstack", "config.json"),
    conventions: join(project, ".bstack", "conventions.md"),
    guards: join(project, ".bstack", "guards.json"),
    rules: join(project, ".claude", "rules", "bstack-learned.md"),
    playbooks: join(project, ".claude", "playbooks"),
    transcripts: join(HOME, ".claude", "projects", slug(project)),
  };
}

export function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

export function writeJson(file, value) {
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

/** The loop runs only in projects set up with /bstack:init, and only if the hook is not turned off. */
export function enabled(project) {
  const cfg = readJson(join(project, ".bstack", "config.json"), null);
  return !!cfg && typeof cfg === "object" && cfg.learn?.hook !== false;
}

export async function readInput() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  try {
    const v = JSON.parse(raw || "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export function truncate(s, n = 1000) {
  s = typeof s === "string" ? s : JSON.stringify(s ?? "");
  return s.length > n ? `${s.slice(0, n)}…[+${s.length - n}]` : s;
}

export function readJsonl(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .flatMap((l) => {
      try {
        return [JSON.parse(l)];
      } catch {
        return [];
      }
    });
}

export function appendSignal(p, signal) {
  mkdirSync(p.base, { recursive: true });
  const entry = { id: randomUUID().slice(0, 8), ts: new Date().toISOString(), project: p.project, ...signal };
  appendFileSync(p.inbox, `${JSON.stringify(entry)}\n`);
  return entry;
}

/**
 * Learned guards from .bstack/guards.json, merged after the built-ins.
 * Entry: { "tool": "bash" | "file", "pattern": "<regex>", "decision": "deny" | "ask", "reason": "..." }
 * Invalid entries are skipped, so a bad edit never breaks a hook.
 */
export function customGuards(p, tool) {
  const out = [];
  const list = readJson(p.guards, []);
  if (!Array.isArray(list)) return out;
  for (const g of list) {
    if (g?.tool !== tool || !["deny", "ask"].includes(g.decision) || typeof g.pattern !== "string") continue;
    try {
      out.push([new RegExp(g.pattern), g.decision, `${g.reason ?? "Blocked by a learned guard."} (.bstack/guards.json)`]);
    } catch {}
  }
  return out;
}

/** Playbooks are .md files with frontmatter `when: ...`. Returns [{ path, title, when }]. */
export function listPlaybooks(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md") && f.toLowerCase() !== "readme.md")
    .map((f) => {
      const path = join(dir, f);
      const text = readFileSync(path, "utf8").slice(0, 2000);
      return {
        path,
        title: text.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? basename(f, ".md"),
        when: text.match(/^when:\s*(.+)$/m)?.[1]?.trim() ?? "",
      };
    });
}

export function emit(obj) {
  process.stdout.write(JSON.stringify(obj));
  process.exit(0);
}

export function preToolDecision(permissionDecision, reason) {
  emit({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision, permissionDecisionReason: reason } });
}

export function firstMatch(rules, subject) {
  for (const [test, decision, reason] of rules) {
    if (typeof test === "function" ? test(subject) : test.test(subject)) return { decision, reason };
  }
  return null;
}

/** True when the module is run directly (not imported by tests). */
export const isMain = (metaUrl) => metaUrl === pathToFileURL(process.argv[1] ?? "").href;
