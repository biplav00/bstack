// Output eval: does a skill's output cover what a good QA would cover? Checks a test case table for
// required boundaries, roles, and negative cases (regexes in outputs.jsonl). Costs model calls: `npm run eval:outputs`.
// Usage: node evals/outputs.mjs [--model <model>] [--only <name>]. Exit code: 0 all pass, 1 a miss, 2 a run errored.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCases, runClaude } from "./route.mjs";

const ASK = "\n\nEVAL MODE: Show only the test case table. Do not ask questions, do not read files, do not write code.";

/** Pass when every `must` regex (case-insensitive) matches somewhere in the output. */
export function scoreOutput(c, text) {
  const missing = c.must.filter((re) => !new RegExp(re, "i").test(String(text)));
  return { pass: missing.length === 0, missing };
}

async function main(argv) {
  const opt = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined);
  const cases = loadCases(join(fileURLToPath(new URL(".", import.meta.url)), "outputs.jsonl")).filter((c) => !opt("--only") || c.name.includes(opt("--only")));
  const results = await Promise.all(cases.map(async (c) => {
    const { out, code } = await runClaude(`/bstack:${c.skill} ${c.prompt}${ASK}`, opt("--model"));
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
