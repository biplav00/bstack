// Shared helpers for bstack hooks and the `bstack-learn` CLI. Zero dependencies. Node >= 20.
// The learning loop is limited to project scope. See the README for the design.
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const HOME = process.env.BSTACK_HOME || homedir();

/** Opt-in hook timing: set BSTACK_HOOK_TIMING to a file path. Each line is a hook, a phase, and ms since Node started.
 * A hook with a "loaded" line but no "exit" line was killed by Claude Code's timeout. */
export function timing(phase) {
  const file = process.env.BSTACK_HOOK_TIMING;
  if (!file) return;
  try {
    appendFileSync(file, `${new Date().toISOString()}\t${basename(process.argv[1] ?? "?")}\t${phase}\t${Math.round(process.uptime() * 1000)}\n`);
  } catch {}
}
if (process.env.BSTACK_HOOK_TIMING) {
  timing("loaded");
  process.on("exit", () => timing("exit"));
}

/** Report a hook error on stderr without blocking: hooks fail open, but not silently. */
export const warn = (hook, e) => process.stderr.write(`[bstack] ${hook}: ${e?.message ?? e}\n`);

/** Plugin data root. BSTACK_DATA (tests and the CLI's --data) wins over the plugin env var. */
export function dataRoot() {
  if (process.env.BSTACK_DATA) return process.env.BSTACK_DATA;
  if (process.env.CLAUDE_PLUGIN_DATA) return process.env.CLAUDE_PLUGIN_DATA;
  const d = join(HOME, ".claude", "plugins", "data");
  const names = existsSync(d) ? readdirSync(d).filter((n) => n.startsWith("bstack")) : [];
  const hit = names.find((n) => !n.endsWith("-inline")) ?? names[0];
  return hit ? join(d, hit) : join(HOME, ".claude", "bstack");
}

/** Same scheme Claude Code uses for ~/.claude/projects/<slug>. Windows: `C:\a.b` → `C--a-b`. */
export const slug = (dir) => dir.replace(/[\\/:.]/g, "-");

export function projectDir(input) {
  return process.env.BSTACK_PROJECT || process.env.CLAUDE_PROJECT_DIR || findProject(input?.cwd || process.cwd());
}

const hasConfig = (dir) => existsSync(join(dir, ".bstack", "config.json"));

/** Folder that holds the bstack files: the project itself, or the same folder in the main checkout when
 * `project` is in a git worktree. The files are kept out of git, so a new worktree does not have them. */
export function setupDir(project) {
  if (hasConfig(project)) return project;
  const hit = findExclude(project);
  const gitDir = hit && dirname(dirname(hit.file));
  if (!gitDir || basename(gitDir) !== ".git") return project;
  const main = join(dirname(gitDir), relative(hit.root, resolve(project)));
  return hasConfig(main) ? main : project;
}

/** Nearest folder with .bstack/config.json (see setupDir), from `start` up to the git root. Falls back to `start`.
 * Bash commands get no CLAUDE_PROJECT_DIR, and Claude's `cd` persists, so the CLI may start in a subfolder. */
export function findProject(start) {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    if (hasConfig(setupDir(dir))) return dir;
    if (existsSync(join(dir, ".git")) || dirname(dir) === dir) return resolve(start);
  }
}

export function paths(project = projectDir()) {
  const root = dataRoot();
  const home = setupDir(project);
  const base = join(root, "projects", slug(home));
  return {
    project,
    home,
    root,
    base,
    inbox: join(base, "inbox.jsonl"),
    archive: join(base, "archive.jsonl"),
    dreams: join(base, "dreams"),
    evidence: join(base, "evidence"),
    config: join(home, ".bstack", "config.json"),
    conventions: join(home, ".bstack", "conventions.md"),
    guards: join(home, ".bstack", "guards.json"),
    rules: join(home, ".claude", "rules", "bstack-learned.md"),
    playbooks: join(home, ".claude", "playbooks"),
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

/** bstack is set up in this project (/bstack:init made .bstack/config.json). Guards and lint need only this. */
export function installed(project) {
  const cfg = readJson(join(setupDir(project), ".bstack", "config.json"), null);
  return !!cfg && typeof cfg === "object";
}

/** The learning loop (failure capture, session notice) runs only if bstack is set up and learn.hook is not turned off. */
export function enabled(project) {
  return installed(project) && readJson(join(setupDir(project), ".bstack", "config.json"), {})?.learn?.hook !== false;
}

/** Hook JSON from stdin. Gives up after `ms` if stdin never closes, so a hook can't hang until Claude's timeout. */
export async function readInput(ms = 2000) {
  const raw = await new Promise((done) => {
    let s = "";
    const finish = () => {
      clearTimeout(timer);
      process.stdin.destroy();
      done(s);
    };
    const timer = setTimeout(finish, ms);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => (s += c)).on("end", finish).on("error", finish);
  });
  timing("input");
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

/** True when the module is run directly (not imported by tests). Node resolves links in metaUrl, so resolve argv too. */
export const isMain = (metaUrl) => {
  try {
    return metaUrl === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
};

// ---- keep bstack files out of git ----
// bstack is a personal tool. Its files go in `.git/info/exclude` (local, never committed), so the
// team repository never sees them and `.gitignore` stays untouched.
export const IGNORE_FILES = [".bstack/", ".claude/rules/bstack-learned.md", ".claude/playbooks/", "CLAUDE.local.md"];
const IGNORE_MARK = "# bstack (personal files, added by bstack)";

/** Find the repo root and its exclude file. Handles worktrees. Returns null when there is no git repo. */
export function findExclude(project) {
  for (let dir = resolve(project); ; dir = dirname(dir)) {
    const g = join(dir, ".git");
    try {
      const st = statSync(g);
      let gitDir = g;
      if (st.isFile()) {
        const m = readFileSync(g, "utf8").match(/^gitdir:\s*(.+)$/m);
        if (!m) return null;
        gitDir = resolve(dir, m[1].trim());
        const common = join(gitDir, "commondir");
        if (existsSync(common)) gitDir = resolve(gitDir, readFileSync(common, "utf8").trim());
      }
      return { root: dir, file: join(gitDir, "info", "exclude") };
    } catch {}
    if (dirname(dir) === dir) return null;
  }
}

/** Add missing bstack lines to .git/info/exclude. Returns "added", "present", or "no-git". Never throws. */
export function ensureIgnored(project) {
  try {
    const hit = findExclude(project);
    if (!hit) return "no-git";
    const rel = relative(hit.root, resolve(project));
    const prefix = rel ? `/${rel.split("\\").join("/")}/` : "/";
    const want = IGNORE_FILES.map((f) => `${prefix}${f}`);
    const have = existsSync(hit.file) ? readFileSync(hit.file, "utf8") : "";
    const lines = new Set(have.split("\n").map((s) => s.trim()));
    const missing = want.filter((w) => !lines.has(w));
    if (!missing.length) return "present";
    mkdirSync(dirname(hit.file), { recursive: true });
    const sep = have && !have.endsWith("\n") ? "\n" : "";
    appendFileSync(hit.file, `${sep}${lines.has(IGNORE_MARK) ? "" : `${IGNORE_MARK}\n`}${missing.join("\n")}\n`);
    return "added";
  } catch {
    return "no-git";
  }
}
