// --changed: run only the eval cases that the difference from main can affect. When in doubt, run more.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const git = (...args) => spawnSync("git", ["-C", repo, ...args], { encoding: "utf8" });
const description = (text) => text.match(/^description: .*$/m)?.[0] ?? "";

/** Files that differ from main (committed or not, plus new files), and how to read a file in both versions. */
export function changes(ref = "main") {
  const diff = git("diff", "--name-only", "--no-renames", ref);
  if (diff.status !== 0) throw new Error(`git diff ${ref} failed: ${diff.stderr}`);
  const files = `${diff.stdout}${git("ls-files", "--others", "--exclude-standard").stdout}`.split("\n").filter(Boolean);
  const before = (f) => git("show", `${ref}:${f}`).stdout ?? "";
  const after = (f) => { try { return readFileSync(join(repo, f), "utf8"); } catch { return ""; } };
  return { files, before, after };
}

/** `kind` is "routing" or "outputs". Returns the cases to run. */
export function selectCases(kind, cases, { files, before, after }) {
  // Hooks, agents, the eval scripts, and test-structure can change any result.
  const shared = /^(evals\/.*\.mjs|plugins\/bstack\/(hooks|agents|scripts|bin|\.claude-plugin)\/|plugins\/bstack\/skills\/test-structure\/)/;
  if (files.some((f) => shared.test(f))) return cases;
  const skill = (f) => f.match(/^plugins\/bstack\/skills\/([^/]+)\//)?.[1];
  // The router sees every skill's description.
  if (kind === "routing" && files.some((f) => skill(f) === "biplav-mode" || (f.endsWith("/SKILL.md") && description(before(f)) !== description(after(f))))) return cases;
  const file = `evals/${kind}.jsonl`;
  const old = new Set(before(file).split("\n").filter((l) => l.trim()).map((l) => JSON.stringify(JSON.parse(l))));
  const touched = new Set(files.map(skill));
  return cases.filter((c) => !old.has(JSON.stringify(c)) || (kind === "outputs" && touched.has(c.skill)));
}
