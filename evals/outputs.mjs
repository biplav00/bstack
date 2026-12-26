// Output eval: does a skill's output say what it must? Checks case tables for boundaries, roles, and negative
// cases, and checks the router brief, sharpen, and review proof (regexes in outputs.jsonl). A case may set its own
// `ask` (the eval instructions), `mustNot` (regexes that must not match) and `judge` (checks on meaning that a regex
// can't make: a second Claude call without the plugin reads the reply and gives a verdict; it runs only when the regexes
// pass). Costs model calls: `npm run eval:outputs`.
// Usage: node evals/outputs.mjs [--model <model>] [--only <name>] [--changed] [--runs 2] [--jobs 4] [--base <git ref>]
// --runs: one result can be luck, so a case passes only when every run passes. --base: also run the plugin as it
// was at that git ref (for example main or HEAD~1), to see whether a change helped. Exit code: 0 all pass, 1 a miss,
// 2 every run of a case errored. The base runs never change the exit code.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { changes, selectCases } from "./changed.mjs";
import { loadCases, plugin, pool, runClaude, tally } from "./route.mjs";

const ASK = "Show only the test case table. Do not ask questions, do not read files, do not write code.";

/** The prompt that runs a skill on a request. A skill that is not in the `/` menu has no slash command, so its text goes
 * into the prompt, as a slash command does. Only naming the skill is not enough: Claude may answer without loading it. */
export function skillPrompt(skill, request, pluginDir = plugin) {
  const dir = join(pluginDir, "skills", skill);
  const text = readFileSync(join(dir, "SKILL.md"), "utf8");
  if (!/^user-invocable: false$/m.test(text)) return `/bstack:${skill} ${request}`;
  return `Follow this skill (its folder is ${dir}):\n<skill name="${skill}">\n${text.replace(/^---\n[\s\S]*?\n---\n/, "").trim()}\n</skill>\n\nThe request: ${request}`;
}

/** The judge's prompt: the case's checks and the reply, asking for one verdict line. */
export function judgePrompt(c, reply) {
  return `You grade the answer of an AI QA assistant. The user asked:\n<<<\n${c.prompt}\n>>>\nThe answer:\n<<<\n${reply}\n>>>\n` +
    `Check each of these. The answer passes only if all of them hold:\n${c.judge.map((j, i) => `${i + 1}. ${j}`).join("\n")}\n\n` +
    "Judge only what the answer says. Do not read files or use tools. End with exactly one line: `VERDICT: pass` or `VERDICT: fail: <check number>: <why, in one sentence>`.";
}

/** The judge's last verdict line: { pass, why }, or null when it gave none (counted as an error, not a fail). */
export function parseVerdict(text) {
  const m = [...String(text).matchAll(/^\W*VERDICT:\W*(pass|fail)\b[:\s]*(.*)$/gim)].pop();
  return m ? { pass: m[1].toLowerCase() === "pass", why: m[2].replace(/[`*]+$/, "").trim() } : null;
}

/** Pass when every `must` regex matches and no `mustNot` regex matches (case-insensitive). */
export function scoreOutput(c, text) {
  const hit = (re) => new RegExp(re, "i").test(String(text));
  const missing = [...c.must.filter((re) => !hit(re)), ...(c.mustNot ?? []).filter(hit).map((re) => `not: ${re}`)];
  return { pass: missing.length === 0, missing };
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

async function main(argv) {
  const opt = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined);
  const all = loadCases(join(fileURLToPath(new URL(".", import.meta.url)), "outputs.jsonl")).filter((c) => !opt("--only") || c.name.includes(opt("--only")));
  const cases = argv.includes("--changed") ? selectCases("outputs", all, changes()) : all;
  const runs = Math.max(1, Number(opt("--runs") ?? 2));
  const base = opt("--base") ? pluginAt(opt("--base")) : null;
  const jobs = [];
  for (const c of cases) for (const variant of base ? ["new", "base"] : ["new"]) for (let i = 0; i < runs; i++) jobs.push({ c, variant });
  const done = await pool(jobs, Math.max(1, Number(opt("--jobs") ?? 4)), async ({ c, variant }) => {
    const dir = variant === "base" ? base : plugin;
    const { out, code } = await runClaude(skillPrompt(c.skill, `${c.prompt}\n\nEVAL MODE: ${c.ask ?? ASK}`, dir), opt("--model"), dir);
    const error = code !== 0 && !out.includes("|");
    const r = { name: c.name, variant, reply: out.trim(), error, ...(error ? { pass: false, missing: [] } : scoreOutput(c, out)) };
    if (r.error || !r.pass || !c.judge?.length) return r;
    const j = await runClaude(judgePrompt(c, r.reply), opt("--model"), null);
    const v = parseVerdict(j.out);
    if (!v) return { ...r, error: true, pass: false, judge: j.out.trim() };
    return { ...r, pass: v.pass, missing: v.pass ? [] : [`judge: ${v.why}`], judge: j.out.trim() };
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
