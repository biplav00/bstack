// Routing eval for biplav-mode: does the router pick the right playbook and skills for a request?
// Runs real Claude headless with the plugin loaded, so it costs model calls. Run by hand: `npm run eval`.
// Usage: node evals/route.mjs [--model <model>] [--only <substring>] [--jobs 4]
// Exit code: 0 all routed right, 1 a wrong route, 2 a run errored (rerun it).
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const plugin = join(here, "..", "plugins", "bstack");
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

/** Pass when the playbook matches, every expected skill was named, and `brief` matches if the case sets it. */
export function score(c, route) {
  if (!route) return { pass: false, why: "no PLAYBOOK line" };
  if (route.playbook !== c.playbook) return { pass: false, why: `playbook ${route.playbook}, want ${c.playbook}` };
  if ("brief" in c && route.brief !== c.brief) return { pass: false, why: `brief ${route.brief}, want ${c.brief}` };
  const missing = c.skills.filter((s) => !route.skills.includes(s));
  return missing.length ? { pass: false, why: `missing skill ${missing.join(", ")}` } : { pass: true, why: "" };
}

const ask = (prompt, model) => runClaude(`/bstack:biplav-mode ${prompt}${ASK}`, model);

/** Run headless Claude with the plugin loaded, no edit tools, in an empty temp folder. */
export function runClaude(fullPrompt, model, pluginDir = plugin) {
  const cwd = mkdtempSync(join(tmpdir(), "bstack-eval-"));
  const args = ["-p", fullPrompt, "--plugin-dir", pluginDir, "--disallowedTools", "Bash", "Write", "Edit", "NotebookEdit"];
  if (model) args.push("--model", model);
  return new Promise((done) => {
    const p = spawn("claude", args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    const t = setTimeout(() => p.kill(), 180_000);
    p.on("close", (code) => { clearTimeout(t); rmSync(cwd, { recursive: true, force: true }); done({ out, code }); });
    p.on("error", (e) => { clearTimeout(t); done({ out: `spawn failed: ${e.message}`, code: -1 }); });
  });
}

async function main(argv) {
  const opt = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined);
  const cases = loadCases().filter((c) => !opt("--only") || c.prompt.includes(opt("--only")));
  const jobs = Number(opt("--jobs") ?? 4);
  const results = new Array(cases.length);
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (next < cases.length) {
      const i = next++;
      const { out, code } = await ask(cases[i].prompt, opt("--model"));
      const route = parseRoute(out);
      // A crash, timeout, or usage limit is not a routing failure: report it apart.
      const error = !route && code !== 0;
      results[i] = { ...cases[i], reply: out.trim(), error, ...(error ? { pass: false, why: out.trim().split("\n")[0] } : score(cases[i], route)) };
      const tag = error ? "ERROR" : results[i].pass ? "PASS " : "FAIL ";
      console.log(`${tag} ${cases[i].prompt}${results[i].why ? `  (${results[i].why})` : ""}`);
    }
  }));
  const passed = results.filter((r) => r.pass).length;
  const errors = results.filter((r) => r.error).length;
  const log = join(tmpdir(), `bstack-route-eval-${Date.now()}.json`);
  writeFileSync(log, JSON.stringify(results, null, 2));
  console.log(`\n${passed}/${results.length - errors} routed correctly${errors ? `, ${errors} errored (not scored)` : ""}. Replies: ${log}`);
  process.exitCode = errors ? 2 : passed === results.length ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
