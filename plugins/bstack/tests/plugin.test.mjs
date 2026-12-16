// Structure tests: every skill and agent is well formed and every reference points at something real.
// Also tests the evidence command. Fully sandboxed (fake data folder and project).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(root, "..", "..");
const skillsDir = join(root, "skills");
const agentsDir = join(root, "agents");
const skills = readdirSync(skillsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const agents = readdirSync(agentsDir).filter((f) => f.endsWith(".md")).map((f) => f.replace(/\.md$/, ""));

function frontmatter(file) {
  const m = readFileSync(file, "utf8").match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(m, `${file} needs frontmatter`);
  const out = {};
  for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

test("every skill has SKILL.md, a matching name, and a short description", () => {
  assert.ok(skills.length >= 14, "expected the full skill set");
  for (const s of skills) {
    const f = join(skillsDir, s, "SKILL.md");
    assert.ok(existsSync(f), `${s} needs SKILL.md`);
    const fm = frontmatter(f);
    assert.equal(fm.name, s, `${s}: name must match the folder`);
    assert.ok(fm.description && fm.description.length >= 30, `${s}: description too short`);
    assert.ok(fm.description.length <= 400, `${s}: description too long (${fm.description.length})`);
  }
});

test("every agent has a matching name, tools, and a model", () => {
  for (const a of agents) {
    const fm = frontmatter(join(agentsDir, `${a}.md`));
    assert.equal(fm.name, a);
    assert.ok(fm.description, `${a}: description`);
    assert.ok(fm.tools, `${a}: tools`);
    assert.ok(["opus", "sonnet", "haiku", "inherit"].includes(fm.model), `${a}: model ${fm.model}`);
    assert.ok(!/\b(Write|Edit)\b/.test(fm.tools), `${a}: reviewers and drafters must not edit`);
  }
});

test("the router names only skills that exist, and routes every task skill", () => {
  const text = readFileSync(join(skillsDir, "biplav-mode", "SKILL.md"), "utf8");
  const table = text.slice(text.indexOf("## Step 2"), text.indexOf("## Step 3"));
  const named = [...table.matchAll(/`([a-z-]+)`/g)].map((m) => m[1]).filter((n) => !agents.includes(n));
  for (const n of named) assert.ok(skills.includes(n), `router names missing skill: ${n}`);
  for (const must of ["test-cases", "test-plan", "exploratory-notes", "bug-report", "playwright-tests", "detox-tests", "api-tests", "repro-first", "review-tests"]) {
    assert.ok(named.includes(must), `router does not route ${must}`);
  }
  for (const a of ["bstack-drafter", "bstack-reviewer"]) {
    assert.ok(agents.includes(a) && text.includes(a), `router must use agent ${a}`);
  }
});

test("docs mention only real /bstack: commands", () => {
  for (const f of [join(repo, "README.md"), join(skillsDir, "help", "SKILL.md"), join(skillsDir, "init", "SKILL.md")]) {
    for (const m of readFileSync(f, "utf8").matchAll(/\/bstack:([a-z-]+)/g)) {
      assert.ok(skills.includes(m[1]), `${f} mentions missing command /bstack:${m[1]}`);
    }
  }
  const help = readFileSync(join(skillsDir, "help", "SKILL.md"), "utf8");
  for (const s of skills.filter((n) => !["help", "init", "biplav-mode"].includes(n))) {
    assert.ok(help.includes(`/bstack:${s}`) || ["learn", "dream", "test-structure"].includes(s), `help does not list ${s}`);
  }
});

test("manifests agree: versions, names, and license", () => {
  const plugin = JSON.parse(readFileSync(join(root, ".claude-plugin", "plugin.json"), "utf8"));
  const market = JSON.parse(readFileSync(join(repo, ".claude-plugin", "marketplace.json"), "utf8"));
  assert.match(plugin.version, /^\d+\.\d+\.\d+$/);
  assert.equal(plugin.name, "bstack");
  assert.ok(market.plugins.some((p) => p.name === "bstack" && p.source === "./plugins/bstack"));
  assert.equal(plugin.license, "MIT");
  assert.ok(existsSync(join(repo, "LICENSE")));
});

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), "bstack-ev-"));
  const env = { ...process.env, BSTACK_HOME: join(dir, "home"), BSTACK_DATA: join(dir, "data"), CLAUDE_PROJECT_DIR: join(dir, "project"), BSTACK_PROJECT: "", CLAUDE_PLUGIN_DATA: "" };
  mkdirSync(env.CLAUDE_PROJECT_DIR, { recursive: true });
  return env;
}
const cli = (args, env, input) => spawnSync("node", [join(root, "bin", "bstack-learn"), ...args], { env, encoding: "utf8", input });

test("evidence: save writes a file outside the project, list shows it, empty input fails", () => {
  const env = sandbox();
  assert.equal(cli(["evidence", "list"], env).stdout.trim(), "(no evidence)");
  const a = cli(["evidence", "save", "--title", "Flaky: Login test!"], env, "# Login\nBefore: 3 of 10 failed\n");
  assert.equal(a.status, 0, a.stderr);
  const file = a.stdout.trim();
  assert.ok(file.startsWith(env.BSTACK_DATA), "evidence must live in the plugin data folder");
  assert.ok(!file.startsWith(env.CLAUDE_PROJECT_DIR), "evidence must not land in the project");
  assert.match(file, /-flaky-login-test\.md$/);
  assert.match(readFileSync(file, "utf8"), /3 of 10 failed/);
  const b = cli(["evidence", "save", "--title", "Flaky: Login test!"], env, "second run\n");
  assert.notEqual(b.stdout.trim(), file, "same title must not overwrite");
  assert.equal(cli(["evidence", "list"], env).stdout.trim().split("\n").length, 2);
  assert.equal(cli(["evidence", "list", "--last", "1"], env).stdout.trim().split("\n").length, 1);
  assert.equal(cli(["evidence", "save"], env, "  \n").status, 1);
  assert.equal(cli(["evidence", "wat"], env).status, 1);
});
