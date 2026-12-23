// Output eval: does a skill's output say what it must? Checks case tables for boundaries, roles, and negative
// cases, and checks the router brief, sharpen, and review proof (regexes in outputs.jsonl). A case may set its own
// `ask` (the eval instructions) and `mustNot` (regexes that must not match). Costs model calls: `npm run eval:outputs`.
// Usage: node evals/outputs.mjs [--model <model>] [--only <name>] [--runs 2] [--jobs 4] [--base <git ref>]
// --runs: one result can be luck, so a case passes only when every run passes. --base: also run the plugin as it
// was at that git ref (for example main or HEAD~1), to see whether a change helped. Exit code: 0 all pass, 1 a miss,
// 2 every run of a case errored. The base runs never change the exit code.
import { mkdtempSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCases, runClaude } from "./route.mjs";

const ASK = "Show only the test case table. Do not ask questions, do not read files, do not write code.";

/** Pass when every `must` regex matches and no `mustNot` regex matches (case-insensitive). */
export function scoreOutput(c, text) {
  const hit = (re) => new RegExp(re, "i").test(String(text));
  const missing = [...c.must.filter((re) => !hit(re)), ...(c.mustNot ?? []).filter(hit).map((re) => `not: ${re}`)];
  return { pass: missing.length === 0, missing };
}

/** Combine the runs of one case. Errored runs don't count; a case passes only when every counted run passed. */
export function tally(runs) {
  const done = runs.filter((r) => !r.error);
  const passes = done.filter((r) => r.pass).length;
  return { passes, counted: done.length, errors: runs.length - done.length, pass: done.length > 0 && passes === done.length };
}

/** The plugin folder as it was at a git ref, extracted to a temp folder. */
function pluginAt(ref) {
  const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
  const tar = spawnSync("git", ["-C", repo, "archive", ref, "plugins/bstack"], { maxBuffer: 1 << 28 });
  if (tar.status !== 0) throw new Error(`git archive ${ref} failed: ${tar.stderr}`);
  const dir = mkdtempSync(join(tmpdir(), "bstack-eval-base-"));
  if (spawnSync("tar", ["-x", "-C", dir], { input: tar.stdout }).status !== 0) throw new Error("tar failed");
  return join(dir, "plugins", "bstack");
}

/** Run fn over items with at most `jobs` at once, so many claude processes don't overload the machine. */
async function pool(items, jobs, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  }));
  return out;
}

async function main(argv) {
  const opt = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined);
  const cases = loadCases(join(fileURLToPath(new URL(".", import.meta.url)), "outputs.jsonl")).filter((c) => !opt("--only") || c.name.includes(opt("--only")));
  const runs = Math.max(1, Number(opt("--runs") ?? 2));
  const base = opt("--base") ? pluginAt(opt("--base")) : null;
  const jobs = [];
  for (const c of cases) for (const variant of base ? ["new", "base"] : ["new"]) for (let i = 0; i < runs; i++) jobs.push({ c, variant });
  const done = await pool(jobs, Math.max(1, Number(opt("--jobs") ?? 4)), async ({ c, variant }) => {
    const { out, code } = await runClaude(`/bstack:${c.skill} ${c.prompt}\n\nEVAL MODE: ${c.ask ?? ASK}`, opt("--model"), variant === "base" ? base : undefined);
    const error = code !== 0 && !out.includes("|");
    return { name: c.name, variant, reply: out.trim(), error, ...(error ? { pass: false, missing: [] } : scoreOutput(c, out)) };
  });
  const results = cases.map((c) => {
    const mine = (v) => done.filter((r) => r.name === c.name && r.variant === v);
    const t = tally(mine("new"));
    const b = base ? tally(mine("base")) : null;
    const missing = [...new Set(mine("new").flatMap((r) => r.missing))];
    const tag = t.counted === 0 ? "ERROR" : t.pass ? "PASS " : "FAIL ";
    console.log(`${tag} ${t.passes}/${t.counted} ${c.name}${b ? `  (base ${b.passes}/${b.counted})` : ""}${missing.length ? `  (missing: ${missing.join(", ")})` : ""}`);
    return { ...c, ...t, base: b, runs: mine("new"), baseRuns: base ? mine("base") : undefined };
  });
  const errored = results.filter((r) => r.counted === 0).length;
  const passed = results.filter((r) => r.pass).length;
  const log = join(tmpdir(), `bstack-output-eval-${Date.now()}.json`);
  writeFileSync(log, JSON.stringify(results, null, 2));
  const baseLine = base ? ` Base ${opt("--base")}: ${results.filter((r) => r.base?.pass).length}/${results.filter((r) => r.base?.counted).length}.` : "";
  console.log(`\n${passed}/${results.length - errored} cases passed every run (${runs} run${runs === 1 ? "" : "s"} each).${baseLine}${errored ? ` ${errored} errored.` : ""} Replies: ${log}`);
  process.exitCode = errored ? 2 : passed === results.length ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
