// Routing eval for biplav-mode: does the router pick the right playbook and skills for a request?
// Runs real Claude headless with the plugin loaded, so it costs model calls. Run by hand: `npm run eval`.
// A --model with a slash (opencode/<name>) runs on opencode, so it uses no Claude tokens. It tests that model, not Claude.
// Usage: node evals/route.mjs [--model <model>] [--only <substring>] [--changed] [--runs 2] [--jobs 4] [--batch]
// --batch: send every case in one call (one run by default). Much cheaper, but the model sees the cases together, so
// treat it as a smoke check.
// A case passes only when every run routes right: one run can be luck.
// Exit code: 0 all routed right, 1 a wrong route, 2 a run errored (rerun it).
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { changes, selectCases } from "./changed.mjs";

const here = dirname(fileURLToPath(import.meta.url));
export const plugin = join(here, "..", "plugins", "bstack");
const books = readdirSync(join(plugin, "skills", "biplav-mode", "playbooks")).filter((f) => f.endsWith(".md")).map((f) => f.replace(/\.md$/, ""));

// The eval asks only for the routing decision, so no work is done and no files are touched.
const ASK = `\n\nEVAL MODE: Only route this task. Do not do the work, do not ask questions, do not read files.
Reply with exactly one line:
PLAYBOOK: <${books.join(" | ")} | none | fallback> | SKILLS: <bstack skills you would use, comma-separated, in order> | BRIEF: <yes | no>
Use "none" when a skill fits but no playbook does. Use "fallback" when no bstack skill fits.
BRIEF is "yes" when Step 1 calls this a vague request, and "no" when it is a clear request.`;

export const loadCases = (file = join(here, "routing.jsonl")) =>
  readFileSync(file, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));

/** Find the route line anywhere in a reply. Returns null when the reply has none. */
export function parseRoute(text) {
  const m = String(text).match(/PLAYBOOK:\s*`?([a-z-]+)`?\s*\|\s*SKILLS:\s*([^|\n]*)(?:\|\s*BRIEF:\s*[`*]*(yes|no))?/i);
  if (!m) return null;
  const skills = m[2].split(",").map((s) => s.trim().replace(/[`*]/g, "").replace(/^\/?bstack:/, "")).filter(Boolean);
  return { playbook: m[1].toLowerCase(), skills, brief: m[3] ? m[3].toLowerCase() === "yes" : null };
}

export const batchPrompt = (cases) =>
  `/bstack:biplav-mode EVAL MODE: Below are ${cases.length} separate requests. Route each one on its own, as if it were the only one. Do not do the work, do not ask questions, do not read files.
Reply with exactly one line for each request, starting with its number:
<number>. PLAYBOOK: <${books.join(" | ")} | none | fallback> | SKILLS: <bstack skills you would use, comma-separated, in order> | BRIEF: <yes | no>
Use "none" when a skill fits but no playbook does. Use "fallback" when no bstack skill fits.
BRIEF is "yes" when Step 1 calls a request vague, and "no" when it is clear.

${cases.map((c, i) => `${i + 1}. ${c.prompt}`).join("\n")}`;

/** One route (or null) for each of `count` numbered requests. */
export function parseBatch(text, count) {
  const lines = String(text).split("\n");
  return Array.from({ length: count }, (_, i) => parseRoute(lines.find((l) => new RegExp(`^\\W*${i + 1}[.)]`).test(l)) ?? ""));
}

/** Pass when the playbook matches, every expected skill was named, and `brief` matches if the case sets it. */
export function score(c, route) {
  if (!route) return { pass: false, why: "no PLAYBOOK line" };
  if (route.playbook !== c.playbook) return { pass: false, why: `playbook ${route.playbook}, want ${c.playbook}` };
  if ("brief" in c && route.brief !== c.brief) return { pass: false, why: `brief ${route.brief}, want ${c.brief}` };
  const missing = c.skills.filter((s) => !route.skills.includes(s));
  return missing.length ? { pass: false, why: `missing skill ${missing.join(", ")}` } : { pass: true, why: "" };
}

const ask = (prompt, model) => runClaude(`/bstack:biplav-mode ${prompt}${ASK}`, model);

/** opencode can't load the plugin, so put the text of a `/bstack:<skill>` command into the prompt. The router also
 * gets every skill's description, which Claude Code would show it. */
export function inlineSkill(prompt, pluginDir) {
  const m = prompt.match(/^\/bstack:([a-z-]+)\s*([\s\S]*)$/);
  if (!m) return prompt;
  const [, name, request] = m;
  const read = (s) => readFileSync(join(pluginDir, "skills", s, "SKILL.md"), "utf8");
  const list = name !== "biplav-mode" ? "" : `\n\nThe bstack skills:\n${readdirSync(join(pluginDir, "skills")).map((s) => `- ${s}: ${read(s).match(/^description: (.*)$/m)?.[1]}`).join("\n")}`;
  return `Follow this skill (its folder is ${join(pluginDir, "skills", name)}):\n<skill name="${name}">\n${read(name).replace(/^---\n[\s\S]*?\n---\n/, "").trim()}\n</skill>${list}\n\nThe request: ${request}`;
}

/** Run headless Claude with the plugin loaded (none when pluginDir is null), no edit tools, in an empty temp folder. */
export function runClaude(fullPrompt, model, pluginDir = plugin) {
  const cwd = mkdtempSync(join(tmpdir(), "bstack-eval-"));
  const opencode = model?.includes("/");
  const args = opencode
    ? ["run", "-m", model, pluginDir ? inlineSkill(fullPrompt, pluginDir) : fullPrompt]
    : ["-p", fullPrompt, ...(pluginDir ? ["--plugin-dir", pluginDir] : []), "--disallowedTools", "Bash", "Write", "Edit", "NotebookEdit", ...(model ? ["--model", model] : [])];
  // opencode allows edits and shell by default.
  if (opencode) writeFileSync(join(cwd, "opencode.json"), JSON.stringify({ permission: { edit: "deny", bash: "deny", webfetch: "deny" } }));
  return new Promise((done) => {
    const p = spawn(opencode ? "opencode" : "claude", args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    let err = "";
    // opencode prints a header on stderr that is not part of the reply; keep it only when the run fails.
    p.stderr.on("data", (d) => (opencode ? (err += d) : (out += d)));
    const t = setTimeout(() => p.kill(), 180_000);
    p.on("close", (code) => { clearTimeout(t); rmSync(cwd, { recursive: true, force: true }); done({ out: code === 0 ? out : out + err, code }); });
    p.on("error", (e) => { clearTimeout(t); done({ out: `spawn failed: ${e.message}`, code: -1 }); });
  });
}

/** Combine the runs of one case. Errored runs don't count; a case passes only when every counted run passed. */
export function tally(runs) {
  const done = runs.filter((r) => !r.error);
  const passes = done.filter((r) => r.pass).length;
  return { passes, counted: done.length, errors: runs.length - done.length, pass: done.length > 0 && passes === done.length };
}

/** Run fn over items with at most `jobs` at once, so many claude processes don't overload the machine. */
export async function pool(items, jobs, fn) {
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
  const all = loadCases().filter((c) => !opt("--only") || c.prompt.includes(opt("--only")));
  const cases = argv.includes("--changed") ? selectCases("routing", all, changes()) : all;
  const batch = argv.includes("--batch");
  const runs = Math.max(1, Number(opt("--runs") ?? (batch ? 1 : 2)));
  const jobs = Math.max(1, Number(opt("--jobs") ?? 4));
  // A crash, timeout, or usage limit is not a routing failure: report it apart.
  const result = (c, route, out, code) => {
    const error = !route && code !== 0;
    return { prompt: c.prompt, reply: out.trim(), error, ...(error ? { pass: false, why: out.trim().split("\n")[0] } : score(c, route)) };
  };
  const work = cases.flatMap((c) => Array.from({ length: runs }, () => c));
  const done = batch
    ? (await pool(Array.from({ length: runs }), jobs, async () => {
        const { out, code } = await runClaude(batchPrompt(cases), opt("--model"));
        const routes = parseBatch(out, cases.length);
        return cases.map((c, i) => result(c, routes[i], out, code));
      })).flat()
    : await pool(work, jobs, async (c) => {
        const { out, code } = await ask(c.prompt, opt("--model"));
        return result(c, parseRoute(out), out, code);
      });
  const results = cases.map((c) => {
    const mine = done.filter((r) => r.prompt === c.prompt);
    const t = tally(mine);
    const why = [...new Set(mine.filter((r) => !r.pass).map((r) => r.why).filter(Boolean))].join("; ");
    console.log(`${t.counted === 0 ? "ERROR" : t.pass ? "PASS " : "FAIL "} ${t.passes}/${t.counted} ${c.prompt}${why ? `  (${why})` : ""}`);
    return { ...c, ...t, runs: mine };
  });
  const errored = results.filter((r) => r.counted === 0).length;
  const passed = results.filter((r) => r.pass).length;
  const log = join(tmpdir(), `bstack-route-eval-${Date.now()}.json`);
  writeFileSync(log, JSON.stringify(results, null, 2));
  console.log(`\n${passed}/${results.length - errored} routed correctly on every run (${runs} run${runs === 1 ? "" : "s"} each)${errored ? `, ${errored} errored (not scored)` : ""}. Replies: ${log}`);
  process.exitCode = errored ? 2 : passed === results.length ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
