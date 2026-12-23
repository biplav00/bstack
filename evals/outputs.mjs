// Output eval: does a skill's output say what it must? Checks case tables for boundaries, roles, and negative
// cases, and checks the router brief, sharpen, and review proof (regexes in outputs.jsonl). A case may set its own
// `ask` (the eval instructions) and `mustNot` (regexes that must not match). Costs model calls: `npm run eval:outputs`.
// Usage: node evals/outputs.mjs [--model <model>] [--only <name>]. Exit code: 0 all pass, 1 a miss, 2 a run errored.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCases, runClaude } from "./route.mjs";

const ASK = "Show only the test case table. Do not ask questions, do not read files, do not write code.";

/** Pass when every `must` regex matches and no `mustNot` regex matches (case-insensitive). */
export function scoreOutput(c, text) {
  const hit = (re) => new RegExp(re, "i").test(String(text));
  const missing = [...c.must.filter((re) => !hit(re)), ...(c.mustNot ?? []).filter(hit).map((re) => `not: ${re}`)];
  return { pass: missing.length === 0, missing };
}

async function main(argv) {
  const opt = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined);
  const cases = loadCases(join(fileURLToPath(new URL(".", import.meta.url)), "outputs.jsonl")).filter((c) => !opt("--only") || c.name.includes(opt("--only")));
  const results = await Promise.all(cases.map(async (c) => {
    const { out, code } = await runClaude(`/bstack:${c.skill} ${c.prompt}\n\nEVAL MODE: ${c.ask ?? ASK}`, opt("--model"));
    const error = code !== 0 && !out.includes("|");
    const r = { ...c, reply: out.trim(), error, ...(error ? { pass: false, missing: [] } : scoreOutput(c, out)) };
    console.log(`${error ? "ERROR" : r.pass ? "PASS " : "FAIL "} ${c.name}${r.missing.length ? `  (missing: ${r.missing.join(", ")})` : ""}`);
    return r;
  }));
  const errors = results.filter((r) => r.error).length;
  const passed = results.filter((r) => r.pass).length;
  const log = join(tmpdir(), `bstack-output-eval-${Date.now()}.json`);
  writeFileSync(log, JSON.stringify(results, null, 2));
  console.log(`\n${passed}/${results.length - errors} outputs covered everything${errors ? `, ${errors} errored` : ""}. Replies: ${log}`);
  process.exitCode = errors ? 2 : passed === results.length ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
