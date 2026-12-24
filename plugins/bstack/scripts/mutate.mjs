// Mutation check: make small, deliberate breaks in a TEMPORARY COPY of the project and run the tests.
// A test suite that still passes after a break is weak. The real project is never changed.
// Zero dependencies. Node >= 20.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";

/** Each operator breaks one thing. All results are still valid syntax. */
export const OPERATORS = [
  { id: "eq-flip", re: /===/g, to: "!==" },
  { id: "neq-flip", re: /!==/g, to: "===" },
  { id: "and-or", re: /&&/g, to: "||" },
  { id: "or-and", re: /\|\|/g, to: "&&" },
  { id: "gte-boundary", re: />=/g, to: ">" },
  { id: "lte-boundary", re: /<=/g, to: "<" },
  { id: "true-false", re: /\btrue\b/g, to: "false" },
  { id: "false-true", re: /\bfalse\b/g, to: "true" },
  { id: "plus-minus", re: / \+ /g, to: " - " },
  { id: "status-ok", re: /\b(200|201|204)\b/g, to: "500" },
];

export const TEST_FILE = /\.(spec|e2e|test|cy)\.(ts|tsx|js|jsx|mjs|cjs)$/;
const SKIP_DIRS = new Set([".git", "node_modules", "test-results", "playwright-report", "coverage"]);
// Native and framework build caches: often gigabytes, and unit tests never read them.
const SKIP_COPY = new Set(["Pods", "DerivedData", ".gradle", ".next", ".turbo", ".expo"]);
const NATIVE_BUILD = /^(android|ios)([\\/]app)?[\\/]build$/;

/** True when `index` sits inside a string or after a `//` comment start on its line. Rough, on purpose. */
function inStringOrComment(line, col) {
  let q = null;
  for (let i = 0; i < col; i++) {
    const c = line[i];
    if (q) {
      if (c === "\\") i++;
      else if (c === q) q = null;
    } else if (c === '"' || c === "'" || c === "`") q = c;
    else if (c === "/" && line[i + 1] === "/") return true;
  }
  return q !== null;
}

/** All places in `text` that can be mutated. */
export function findMutants(text) {
  const out = [];
  const lines = text.split("\n");
  let offset = 0;
  lines.forEach((line, li) => {
    const trimmed = line.trim();
    const skip = /^(import|export\s+\*|export\s+\{[^}]*\}\s+from)\b/.test(trimmed) || trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*");
    if (!skip) {
      for (const op of OPERATORS) {
        for (const m of line.matchAll(op.re)) {
          if (inStringOrComment(line, m.index)) continue;
          out.push({ op: op.id, line: li + 1, index: offset + m.index, from: m[0], to: op.to });
        }
      }
    }
    offset += line.length + 1;
  });
  return out.sort((a, b) => a.index - b.index);
}

export const applyMutant = (text, m) => text.slice(0, m.index) + m.to + text.slice(m.index + m.from.length);

/** Pick `max` candidates, spread evenly and deterministically across all files. */
export function pick(candidates, max) {
  if (candidates.length <= max) return candidates;
  const out = [];
  for (let i = 0; i < max; i++) out.push(candidates[Math.floor((i * candidates.length) / max)]);
  return out;
}

function runCmd(cmd, cwd, timeoutMs) {
  // Own process group: the timeout stops only the shell, so the programs it started are killed below.
  // shortcut: if bstack-learn itself is killed, the current test run finishes alone; use async spawn with signal handlers if that hurts.
  const detached = process.platform !== "win32";
  const r = spawnSync(cmd, { cwd, shell: true, detached, encoding: "utf8", timeout: timeoutMs, maxBuffer: 20 * 1024 * 1024, env: { ...process.env, CI: "1" } });
  if (r.error && r.pid && detached) {
    try {
      process.kill(-r.pid, "SIGKILL");
    } catch {}
  }
  return { ok: r.status === 0, timedOut: r.error?.code === "ETIMEDOUT", tail: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n").slice(-6).join("\n") };
}

/** Recreate a symlink in the copy. A target inside the project points at the copy, so tests see the mutated file. */
function link(src, dest, root, tmp) {
  let real;
  try {
    real = realpathSync(src);
  } catch {
    return; // dangling link
  }
  const rel = relative(root, real);
  const inside = !rel.startsWith("..") && !isAbsolute(rel) && !rel.split(sep).includes("node_modules");
  symlinkSync(inside && existsSync(join(tmp, rel)) ? join(tmp, rel) : real, dest);
}

/** Link each package on its own: workspace packages are links back into the project. */
function linkModules(src, dest, root, tmp) {
  mkdirSync(dest);
  for (const name of readdirSync(src)) {
    const [from, to] = [join(src, name), join(dest, name)];
    if (name.startsWith("@")) linkModules(from, to, root, tmp);
    else link(from, to, root, tmp);
  }
}

/** Remove copies left by a run that was killed (for example by the Bash tool timeout), so `finally` never ran. */
function sweepStale(maxAgeMs = 60 * 60 * 1000) {
  for (const n of readdirSync(tmpdir())) {
    if (!n.startsWith("bstack-mutate-")) continue;
    const d = join(tmpdir(), n);
    try {
      if (Date.now() - statSync(d).mtimeMs > maxAgeMs) rmSync(d, { recursive: true, force: true });
    } catch {}
  }
}

/**
 * The whole check stops inside `budgetSec`, so it fits in one Bash tool call (max 600 s).
 * @param {{project:string, cmd:string, files:string[], max?:number, timeoutSec?:number, budgetSec?:number}} o
 * @returns result object. Never changes `project`. Always removes its temporary copy.
 */
export function mutationCheck({ project, cmd, files, max = 8, timeoutSec = 120, budgetSec = 540 }) {
  const root = resolve(project);
  if (!cmd?.trim()) return { error: "need --cmd: the command that runs the tests" };
  if (!files?.length) return { error: "need --files: the product source files that the tests cover" };
  const rels = [];
  for (const f of files) {
    const abs = resolve(root, f);
    const rel = relative(root, abs);
    if (rel.startsWith("..") || rel.split(sep).some((p) => SKIP_DIRS.has(p))) return { error: `file is outside the project or in an ignored folder: ${f}` };
    if (TEST_FILE.test(rel)) return { error: `${f} is a test file. Pass product source files, not tests.` };
    if (!existsSync(abs)) return { error: `file not found: ${f}` };
    rels.push(rel);
  }

  sweepStale();
  const started = Date.now();
  const tmp = mkdtempSync(join(tmpdir(), "bstack-mutate-"));
  try {
    const realRoot = realpathSync(root);
    const realTmp = realpathSync(tmp);
    const links = [];
    const modules = [];
    cpSync(root, tmp, {
      recursive: true,
      filter: (src, dest) => {
        const name = basename(src);
        if (name === "node_modules") return modules.push([src, dest]) && false;
        if (src !== root && lstatSync(src).isSymbolicLink()) return links.push([src, dest]) && false;
        return !SKIP_DIRS.has(name) && !SKIP_COPY.has(name) && !NATIVE_BUILD.test(relative(root, src));
      },
    });
    // Link every node_modules, not only the root one: monorepo packages have their own.
    for (const [src, dest] of modules) linkModules(src, dest, realRoot, realTmp);
    for (const [src, dest] of links) link(src, dest, realRoot, realTmp);
    for (const r of rels) {
      if (!realpathSync(join(tmp, r)).startsWith(realTmp + sep)) return { error: `${r} is a link to a file outside the project, so a mutation would change the real file` };
    }
    const budgetMs = budgetSec * 1000;
    const timeoutMs = Math.min(timeoutSec * 1000, budgetMs);

    const baseStart = Date.now();
    const base = runCmd(cmd, tmp, timeoutMs);
    const baseMs = Date.now() - baseStart;
    if (!base.ok) return { baseline: base.timedOut ? "timeout" : "fail", note: "The tests do not pass before any change, so a mutation check is not possible here.", output: base.tail, mutants: [] };

    const originals = new Map(rels.map((r) => [r, readFileSync(join(tmp, r), "utf8")]));
    const candidates = rels.flatMap((r) => findMutants(originals.get(r)).map((m) => ({ ...m, file: r })));
    if (!candidates.length) return { baseline: "pass", note: "No mutable code found in the given files.", mutants: [], score: null };

    const mutants = [];
    const chosen = pick(candidates, max);
    let stopped = null;
    for (const m of chosen) {
      // A mutant run takes about as long as the baseline. Do not start one that cannot finish in the budget.
      const left = budgetMs - (Date.now() - started);
      if (left < baseMs * 1.5 + 1000) {
        stopped = `time budget of ${budgetSec}s reached: ran ${mutants.length} of ${chosen.length} mutants`;
        break;
      }
      const file = join(tmp, m.file);
      writeFileSync(file, applyMutant(originals.get(m.file), m));
      const r = runCmd(cmd, tmp, Math.min(timeoutMs, left));
      writeFileSync(file, originals.get(m.file));
      mutants.push({ file: m.file, line: m.line, op: m.op, change: `${m.from} -> ${m.to}`, result: r.timedOut ? "killed (timeout)" : r.ok ? "survived" : "killed" });
    }
    const killed = mutants.filter((m) => m.result.startsWith("killed")).length;
    const score = mutants.length ? Math.round((killed / mutants.length) * 100) : null;
    return { baseline: "pass", candidates: candidates.length, mutants, killed, survived: mutants.length - killed, score, ...(stopped ? { stopped } : {}) };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
