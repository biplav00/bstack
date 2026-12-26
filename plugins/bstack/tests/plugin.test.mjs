// Structure tests: every skill and agent is well formed and every reference points at something real.
// Also tests the evidence command. Fully sandboxed (fake data folder and project).
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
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

test("skills ask with AskUserQuestion, not with a list of questions in chat", () => {
  for (const s of ["biplav-mode", "init", "test-cases", "test-plan", "bug-report", "test-impact", "ui-tests", "repro-first", "reflect"]) {
    assert.match(readFileSync(join(skillsDir, s, "SKILL.md"), "utf8"), /`AskUserQuestion`/, `${s}: name the tool where it asks`);
  }
  for (const s of skills) {
    assert.doesNotMatch(readFileSync(join(skillsDir, s, "SKILL.md"), "utf8"), /\b(ask|questions)\b[^.\n]* in one message/i, `${s}: ask with AskUserQuestion`);
  }
});

test("frontmatter values have no unquoted ': ' (invalid YAML)", () => {
  for (const f of [...skills.map((s) => join(skillsDir, s, "SKILL.md")), ...agents.map((a) => join(agentsDir, `${a}.md`))]) {
    for (const [k, v] of Object.entries(frontmatter(f))) assert.ok(!/: /.test(v) || /^["']/.test(v), `${f}: ${k} has an unquoted ': '`);
  }
});

test("routing: setup skills never start by themselves, test skills keep the gates", () => {
  for (const s of ["init", "help", "dream", "sharpen"]) {
    assert.equal(frontmatter(join(skillsDir, s, "SKILL.md"))["disable-model-invocation"], "true", `${s} must not start by itself`);
  }
  for (const s of ["ui-tests", "api-tests", "perf-tests", "security-tests"]) {
    const text = readFileSync(join(skillsDir, s, "SKILL.md"), "utf8");
    const { description } = frontmatter(join(skillsDir, s, "SKILL.md"));
    if (/^(ui|api)-/.test(s)) assert.match(description, /repro-first/, `${s}: failing tests start with repro-first`);
    assert.doesNotMatch(description, /\bor review\b/i, `${s}: reviews belong to review-tests`);
    assert.match(text, /`test-cases` first/, `${s}: cases before code`);
    assert.match(text, /run `review-tests`/, `${s}: review gate`);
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
  for (const must of ["test-cases", "test-plan", "exploratory-notes", "bug-report", "ui-tests", "api-tests", "perf-tests", "security-tests", "repro-first", "review-tests"]) {
    assert.ok(named.includes(must), `router does not route ${must}`);
  }
  for (const a of ["bstack-drafter", "bstack-reviewer"]) {
    assert.ok(agents.includes(a) && text.includes(a), `router must use agent ${a}`);
  }
});

test("router playbooks have a when line, name only real skills, and are all listed in the router", () => {
  const dir = join(skillsDir, "biplav-mode", "playbooks");
  const books = readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => f.replace(/\.md$/, ""));
  assert.ok(books.length >= 4, "expected the built-in playbooks");
  for (const b of books) {
    assert.ok(frontmatter(join(dir, `${b}.md`)).when, `${b}: when`);
    const body = readFileSync(join(dir, `${b}.md`), "utf8");
    for (const [, n] of body.matchAll(/`([a-z-]+)`/g)) {
      assert.ok(skills.includes(n) || agents.includes(n) || books.includes(n), `playbook ${b} names missing skill: ${n}`);
    }
  }
  const text = readFileSync(join(skillsDir, "biplav-mode", "SKILL.md"), "utf8");
  const listed = [...text.matchAll(/playbooks\/([a-z-]+)\.md/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(listed)].sort(), [...books].sort(), "router must list exactly the playbook files");
});

test("router report has a decision trace that cites real style rules", () => {
  const text = readFileSync(join(skillsDir, "biplav-mode", "SKILL.md"), "utf8");
  const rules = [...text.matchAll(/^\d+\. \*\*(.+?)\.\*\*/gm)].map((m) => m[1]);
  assert.ok(rules.length >= 8, "style rules not found");
  const report = text.slice(text.indexOf("### Report format"), text.indexOf("## Step 5"));
  for (const field of ["Playbook", "Decisions", "Ran", "Found", "Not tested", "Run again", "Evidence"]) {
    assert.ok(report.includes(`**${field}:**`), `report format misses ${field}`);
  }
  const cited = [...report.matchAll(/`([^`\n]+?) → /g)].map((m) => m[1]);
  assert.ok(cited.length > 0, "report format needs an example decision");
  for (const c of cited) assert.ok(rules.includes(c), `example cites unknown style rule: ${c}`);
});

/** Skills in the `/` menu. The others are picked by Claude and have no command. */
const commands = skills.filter((s) => frontmatter(join(skillsDir, s, "SKILL.md"))["user-invocable"] !== "false");

test("menu: skills that the router picks are hidden, and Claude can still use them", () => {
  const hidden = skills.filter((s) => !commands.includes(s));
  assert.deepEqual(hidden.sort(), ["api-tests", "perf-tests", "repro-first", "security-tests", "test-structure", "ui-tests"]);
  for (const s of hidden) assert.notEqual(frontmatter(join(skillsDir, s, "SKILL.md"))["disable-model-invocation"], "true", s);
});

test("docs mention only real /bstack: commands", () => {
  for (const f of [join(repo, "README.md"), join(skillsDir, "help", "SKILL.md"), join(skillsDir, "init", "SKILL.md")]) {
    for (const m of readFileSync(f, "utf8").matchAll(/\/bstack:([a-z-]+)/g)) {
      assert.ok(commands.includes(m[1]), `${f} mentions missing command /bstack:${m[1]}`);
    }
  }
  const help = readFileSync(join(skillsDir, "help", "SKILL.md"), "utf8");
  for (const s of commands.filter((n) => !["help", "init", "biplav-mode"].includes(n))) {
    assert.ok(help.includes(`/bstack:${s}`) || ["reflect", "dream"].includes(s), `help does not list ${s}`);
  }
});

test("router guide covers every playbook, routed skill, and style rule", () => {
  const guide = readFileSync(join(repo, "docs", "biplav-mode.md"), "utf8");
  const router = readFileSync(join(skillsDir, "biplav-mode", "SKILL.md"), "utf8");
  for (const [, b] of router.matchAll(/playbooks\/([a-z-]+)\.md/g)) assert.ok(guide.includes(`\n### ${b}\n`), `guide misses playbook ${b}`);
  const table = router.slice(router.indexOf("## Step 2"), router.indexOf("## Step 3"));
  for (const [, s] of table.matchAll(/`([a-z-]+)`/g)) assert.ok(guide.includes(`\`${s}\``), `guide misses skill ${s}`);
  for (const [, r] of router.matchAll(/^\d+\. \*\*(.+?)\.\*\*/gm)) assert.ok(guide.includes(`| ${r} |`), `guide misses style rule ${r}`);
  const report = router.match(/```\n(\*\*Playbook:[\s\S]*?)```/)[1];
  assert.ok(guide.includes(report), "guide report format differs from the router");
});

test("docs: commands and links are real", () => {
  for (const f of [join(repo, "docs", "biplav-mode.md"), join(repo, "README.md")]) {
    const text = readFileSync(f, "utf8");
    // The guide names the removed commands in its troubleshooting table.
    for (const [, c] of text.matchAll(/\/bstack:([a-z-]+)/g)) assert.ok(commands.includes(c) || ["learn", "update", "update-bstack"].includes(c), `${f}: missing command ${c}`);
    const anchors = [...text.matchAll(/^#+ (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^a-z0-9 -]/g, "").replace(/ /g, "-"));
    for (const [, link] of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (link.startsWith("#")) assert.ok(anchors.includes(link.slice(1)), `${f}: broken link ${link}`);
      else if (!link.startsWith("http")) assert.ok(existsSync(join(dirname(f), link.split("#")[0])), `${f}: broken link ${link}`);
    }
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

// ---- update check ----
import { createServer } from "node:http";
import { writeFileSync } from "node:fs";
const upd = await import("../hooks/update-check.mjs");
const installed = JSON.parse(readFileSync(join(root, ".claude-plugin", "plugin.json"), "utf8")).version;

test("update: isNewer compares numbers, not text, and rejects junk", () => {
  assert.equal(upd.isNewer("0.10.0", "0.9.0"), true);
  assert.equal(upd.isNewer("1.0.0", "0.99.99"), true);
  assert.equal(upd.isNewer("0.5.0", "0.5.0"), false);
  assert.equal(upd.isNewer("0.4.9", "0.5.0"), false);
  for (const bad of [null, undefined, "", "v1.0.0", "1.0", "1.0.0-beta", "<script>"]) assert.equal(upd.isNewer(bad, "0.5.0"), false);
  assert.equal(upd.isNewer("1.0.0", "nope"), false);
});

test("update: decide refreshes after a day and notices once per version", () => {
  const now = 10 * upd.DAY_MS;
  assert.deepEqual(upd.decide({ cache: null, current: "0.5.0", now }), { refresh: true, notice: false });
  assert.deepEqual(upd.decide({ cache: { checkedAt: now - 1000, latest: "0.6.0" }, current: "0.5.0", now }), { refresh: false, notice: true });
  assert.deepEqual(upd.decide({ cache: { checkedAt: now - 1000, latest: "0.6.0", notified: "0.6.0" }, current: "0.5.0", now }), { refresh: false, notice: false });
  assert.deepEqual(upd.decide({ cache: { checkedAt: now - 2 * upd.DAY_MS, latest: "0.5.0" }, current: "0.5.0", now }), { refresh: true, notice: false });
  assert.equal(upd.decide({ cache: { checkedAt: "x" }, current: "0.5.0", now }).refresh, true);
});

function hookEnv({ init = true, config = { version: 2, learn: { hook: true } } } = {}) {
  const env = sandbox();
  env.BSTACK_NO_UPDATE_REFRESH = "1"; // tests never start the background fetch
  if (init) {
    mkdirSync(join(env.CLAUDE_PROJECT_DIR, ".bstack"), { recursive: true });
    writeFileSync(join(env.CLAUDE_PROJECT_DIR, ".bstack", "config.json"), JSON.stringify(config));
  }
  return env;
}
const runUpdateHook = (env, input = { source: "startup" }) =>
  spawnSync("node", [join(root, "hooks", "update-check.mjs")], { input: JSON.stringify(input), env, encoding: "utf8" });
const writeCache = (env, cache) => {
  mkdirSync(env.BSTACK_DATA, { recursive: true });
  writeFileSync(join(env.BSTACK_DATA, "update.json"), JSON.stringify(cache));
};

test("update hook: shows one notice for a newer version, then stays silent", () => {
  const env = hookEnv();
  writeCache(env, { checkedAt: Date.now(), latest: "99.0.0" });
  const a = runUpdateHook(env);
  assert.equal(a.status, 0);
  const msg = JSON.parse(a.stdout).systemMessage;
  assert.match(msg, /99\.0\.0/);
  assert.match(msg, new RegExp(installed.replace(/\./g, "\\.")));
  assert.match(msg, /\/plugin update bstack@bstack-marketplace/);
  assert.equal(runUpdateHook(env).stdout, "", "second session must be silent");
});

test("update hook: silent when current, with no cache, in compact, opted out, or not initialized", () => {
  let env = hookEnv();
  writeCache(env, { checkedAt: Date.now(), latest: installed });
  assert.equal(runUpdateHook(env).stdout, "");
  assert.equal(runUpdateHook(hookEnv()).stdout, "");
  env = hookEnv();
  writeCache(env, { checkedAt: Date.now(), latest: "99.0.0" });
  assert.equal(runUpdateHook(env, { source: "compact" }).stdout, "");
  env = hookEnv({ config: { version: 2, learn: { hook: true }, update: { check: false } } });
  writeCache(env, { checkedAt: Date.now(), latest: "99.0.0" });
  assert.equal(runUpdateHook(env).stdout, "");
  env = hookEnv();
  writeCache(env, { checkedAt: Date.now(), latest: "99.0.0" });
  assert.equal(runUpdateHook({ ...env, BSTACK_NO_UPDATE_CHECK: "1" }).stdout, "");
  env = hookEnv({ init: false });
  writeCache(env, { checkedAt: Date.now(), latest: "99.0.0" });
  assert.equal(runUpdateHook(env).stdout, "");
});

test("update hook: bad input and a corrupt cache fail open", () => {
  const env = hookEnv();
  mkdirSync(env.BSTACK_DATA, { recursive: true });
  writeFileSync(join(env.BSTACK_DATA, "update.json"), "{not json");
  const r = spawnSync("node", [join(root, "hooks", "update-check.mjs")], { input: "garbage", env, encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
});

async function withServer(handler, fn) {
  const srv = createServer(handler);
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  try {
    return await fn(`http://127.0.0.1:${srv.address().port}/plugin.json`);
  } finally {
    srv.close();
  }
}

test("update: fetchLatest reads a version and rejects junk, errors, and slow servers", async () => {
  await withServer((q, s) => s.end(JSON.stringify({ version: "9.8.7", name: "x" })), async (url) => assert.equal(await upd.fetchLatest(url), "9.8.7"));
  await withServer((q, s) => s.end(JSON.stringify({ version: "9.8.7; rm -rf /" })), async (url) => assert.equal(await upd.fetchLatest(url), null));
  await withServer((q, s) => s.end("<html>"), async (url) => assert.equal(await upd.fetchLatest(url), null));
  await withServer((q, s) => { s.statusCode = 404; s.end("{}"); }, async (url) => assert.equal(await upd.fetchLatest(url), null));
  await withServer(() => {}, async (url) => assert.equal(await upd.fetchLatest(url, 200), null));
  assert.equal(await upd.fetchLatest("http://127.0.0.1:1/x", 500), null);
});

test("update: CLI check stores the answer, keeps it when GitHub fails, and reports status", async () => {
  const env = sandbox();
  const run = (args, extra = {}) => spawnSync("node", [join(root, "bin", "bstack-learn"), ...args], { env: { ...env, ...extra }, encoding: "utf8" });
  assert.equal(JSON.parse(run(["update", "status"]).stdout).latest, null);
  await withServer((q, s) => s.end(JSON.stringify({ version: "99.1.0" })), async (url) => {
    const out = JSON.parse(await new Promise((res) => {
      const c = spawn("node", [join(root, "bin", "bstack-learn"), "update", "check"], { env: { ...env, BSTACK_UPDATE_URL: url } });
      let o = "";
      c.stdout.on("data", (d) => (o += d));
      c.on("close", () => res(o));
    }));
    assert.equal(out.latest, "99.1.0");
    assert.equal(out.newer, true);
    assert.equal(out.current, installed);
  });
  const failed = JSON.parse(run(["update", "check"], { BSTACK_UPDATE_URL: "http://127.0.0.1:1/x" }).stdout);
  assert.equal(failed.latest, "99.1.0", "a failed check must keep the old answer");
  assert.ok(failed.checkedAt);
  assert.equal(run(["update", "wat"]).status, 1);
});

// ---- keep bstack files out of git ----
const lib = await import("../hooks/lib.mjs");
import { execFileSync } from "node:child_process";

function gitProject() {
  const dir = mkdtempSync(join(tmpdir(), "bstack-git-"));
  execFileSync("git", ["init", "-q", dir]);
  return dir;
}
const excludeOf = (dir) => readFileSync(join(dir, ".git", "info", "exclude"), "utf8");
const gitIgnored = (dir, f) => spawnSync("git", ["-C", dir, "check-ignore", "-q", f]).status === 0;

test("ignore: adds bstack files to .git/info/exclude once, and git ignores them", () => {
  const dir = gitProject();
  assert.equal(lib.ensureIgnored(dir), "added");
  assert.equal(lib.ensureIgnored(dir), "present");
  const text = excludeOf(dir);
  for (const f of lib.IGNORE_FILES) assert.equal(text.split("\n").filter((l) => l === `/${f}`).length, 1, f);
  for (const f of [".bstack/config.json", ".claude/rules/bstack-learned.md", ".claude/playbooks/a.md", "CLAUDE.local.md"]) assert.ok(gitIgnored(dir, f), `${f} must be ignored`);
  assert.ok(!gitIgnored(dir, "CLAUDE.md"), "the team CLAUDE.md must not be ignored");
  assert.ok(!gitIgnored(dir, ".claude/rules/team-rule.md"), "other rules must not be ignored");
  assert.ok(!existsSync(join(dir, ".gitignore")), ".gitignore must not be created");
});

test("ignore: keeps existing exclude lines, adds only missing lines, works in a subfolder and without git", () => {
  const dir = gitProject();
  writeFileSync(join(dir, ".git", "info", "exclude"), "*.log");
  assert.equal(lib.ensureIgnored(dir), "added");
  assert.match(excludeOf(dir), /^\*\.log\n# bstack/);
  const sub = join(dir, "apps", "web");
  mkdirSync(sub, { recursive: true });
  assert.equal(lib.ensureIgnored(sub), "added");
  assert.ok(gitIgnored(dir, "apps/web/.bstack/config.json"));
  assert.ok(!gitIgnored(dir, "apps/other/.bstack/config.json"), "other folders stay visible");
  assert.equal(lib.ensureIgnored(mkdtempSync(join(tmpdir(), "bstack-nogit-"))), "no-git");
});

test("ignore: works in a git worktree, and the session hook and CLI call it", () => {
  const main = gitProject();
  execFileSync("git", ["-C", main, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "x"]);
  const wt = join(mkdtempSync(join(tmpdir(), "bstack-wt-")), "wt");
  execFileSync("git", ["-C", main, "worktree", "add", "-q", wt]);
  assert.equal(lib.ensureIgnored(wt), "added");
  assert.ok(gitIgnored(wt, ".bstack/config.json"));

  const env = sandbox();
  execFileSync("git", ["init", "-q", env.CLAUDE_PROJECT_DIR]);
  const out = spawnSync("node", [join(root, "bin", "bstack-learn"), "ignore"], { env, encoding: "utf8" });
  assert.equal(out.stdout.trim(), "added");
  assert.equal(spawnSync("node", [join(root, "bin", "bstack-learn"), "ignore"], { env, encoding: "utf8" }).stdout.trim(), "present");

  const env2 = sandbox();
  execFileSync("git", ["init", "-q", env2.CLAUDE_PROJECT_DIR]);
  mkdirSync(join(env2.CLAUDE_PROJECT_DIR, ".bstack"), { recursive: true });
  writeFileSync(join(env2.CLAUDE_PROJECT_DIR, ".bstack", "config.json"), JSON.stringify({ version: 2, learn: { hook: true } }));
  const r = spawnSync("node", [join(root, "hooks", "session-start.mjs")], { input: JSON.stringify({ source: "startup" }), env: env2, encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.ok(gitIgnored(env2.CLAUDE_PROJECT_DIR, ".bstack/config.json"), "session start must add the ignore lines");
});

test("init skill does not touch the team's CLAUDE.md or tell the user to commit bstack files", () => {
  const t = readFileSync(join(skillsDir, "init", "SKILL.md"), "utf8");
  assert.match(t, /CLAUDE\.local\.md/);
  assert.match(t, /bstack-learn ignore/);
  assert.doesNotMatch(t, /tell the user to commit/i);
});

// ---- mutation check ----
const mut = await import("../scripts/mutate.mjs");
import { readdirSync as lsDir, symlinkSync, utimesSync } from "node:fs";

test("mutate: findMutants skips strings, comments, and imports; applyMutant changes one spot", () => {
  const src = [
    'import { a } from "x"; // a === b',
    'const s = "a === b && c";',
    "// x >= 1",
    "export const f = (n) => n >= 18 && n !== 99;",
    "const t = 'ok' + 1;",
  ].join("\n");
  const found = mut.findMutants(src);
  assert.deepEqual(found.map((m) => m.op).sort(), ["and-or", "gte-boundary", "neq-flip", "plus-minus"].sort());
  assert.ok(found.every((m) => m.line === 4 || m.line === 5), "import, string, and comment lines must be skipped");
  const out = mut.applyMutant(src, found.find((m) => m.op === "gte-boundary"));
  assert.match(out, /n > 18 && n !== 99/);
  assert.equal(out.split("\n").length, src.split("\n").length);
});

test("mutate: pick is deterministic and spreads across the list", () => {
  const c = Array.from({ length: 20 }, (_, i) => ({ i }));
  assert.deepEqual(mut.pick(c, 4).map((x) => x.i), [0, 5, 10, 15]);
  assert.deepEqual(mut.pick(c, 4), mut.pick(c, 4));
  assert.equal(mut.pick(c, 50).length, 20);
});

function mutProject({ strong }) {
  const dir = mkdtempSync(join(tmpdir(), "bstack-mutproj-"));
  writeFileSync(join(dir, "price.mjs"), [
    "export const total = (a, b) => a + b;".replace("a + b", "a + b"),
    "export const adult = (age) => age >= 18;",
    "export const ok = () => true;",
    "",
  ].join("\n"));
  writeFileSync(join(dir, "check.mjs"), strong
    ? 'import { total, adult, ok } from "./price.mjs";\nimport assert from "node:assert/strict";\nassert.equal(total(2, 3), 5);\nassert.equal(adult(18), true);\nassert.equal(adult(17), false);\nassert.equal(ok(), true);\n'
    : 'import { total, adult, ok } from "./price.mjs";\ntotal(2, 3); adult(18); ok();\n');
  return dir;
}
const mutateCopies = (dir) => lsDir(dir).filter((n) => n.startsWith("bstack-mutate-"));
/** Run fn with TMPDIR set to a private folder. Other runs on the machine share the real temp folder. */
function withOwnTmp(fn) {
  const own = mkdtempSync(join(tmpdir(), "bstack-owntmp-"));
  const old = process.env.TMPDIR;
  process.env.TMPDIR = own;
  try {
    fn();
  } finally {
    if (old === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = old;
  }
  return own;
}

test("mutate: a strong suite kills every break, a weak suite lets them survive", () => {
  const [strongDir, weakDir] = [mutProject({ strong: true }), mutProject({ strong: false })];
  let strong, weak;
  const own = withOwnTmp(() => {
    strong = mut.mutationCheck({ project: strongDir, cmd: "node check.mjs", files: ["price.mjs"], max: 50 });
    weak = mut.mutationCheck({ project: weakDir, cmd: "node check.mjs", files: ["price.mjs"], max: 50 });
  });
  assert.equal(strong.baseline, "pass");
  assert.ok(strong.mutants.length >= 3);
  assert.equal(strong.survived, 0, JSON.stringify(strong.mutants));
  assert.equal(strong.score, 100);

  assert.equal(weak.baseline, "pass");
  assert.equal(weak.killed, 0);
  assert.ok(weak.survived >= 3);
  assert.equal(weak.score, 0);
  assert.ok(weak.mutants.every((m) => m.result === "survived" && m.file === "price.mjs" && m.line >= 1 && m.change.includes("->")));
  assert.deepEqual(mutateCopies(own), [], "the temporary copy must be removed");
});

test("mutate: the real project is never changed", () => {
  const dir = mutProject({ strong: false });
  const snap = () => readFileSync(join(dir, "price.mjs"), "utf8") + readFileSync(join(dir, "check.mjs"), "utf8");
  const a = snap();
  mut.mutationCheck({ project: dir, cmd: "node check.mjs", files: ["price.mjs"], max: 50 });
  assert.equal(snap(), a);
});

test("mutate: a failing baseline, bad input, and a hang are reported, not crashed", () => {
  const dir = mutProject({ strong: true });
  writeFileSync(join(dir, "fail.mjs"), "process.exit(1);\n");
  const r = mut.mutationCheck({ project: dir, cmd: "node fail.mjs", files: ["price.mjs"] });
  assert.equal(r.baseline, "fail");
  assert.deepEqual(r.mutants, []);
  assert.match(mut.mutationCheck({ project: dir, cmd: "", files: ["price.mjs"] }).error, /--cmd/);
  assert.match(mut.mutationCheck({ project: dir, cmd: "node check.mjs", files: [] }).error, /--files/);
  assert.match(mut.mutationCheck({ project: dir, cmd: "node check.mjs", files: ["login.spec.ts"] }).error, /test file/);
  assert.match(mut.mutationCheck({ project: dir, cmd: "node check.mjs", files: ["../x.mjs"] }).error, /outside/);
  assert.match(mut.mutationCheck({ project: dir, cmd: "node check.mjs", files: ["node_modules/a.js"] }).error, /outside|ignored/);
  assert.match(mut.mutationCheck({ project: dir, cmd: "node check.mjs", files: ["nope.mjs"] }).error, /not found/);
  writeFileSync(join(dir, "plain.mjs"), "export const x = 1;\n");
  assert.equal(mut.mutationCheck({ project: dir, cmd: "node check.mjs", files: ["plain.mjs"] }).mutants.length, 0);
  // a mutation that hangs the tests counts as killed
  writeFileSync(join(dir, "loop.mjs"), "export const go = (n) => { let i = 0; while (n >= 1 && i < 1e9) i++; return i; };\n");
  writeFileSync(join(dir, "hang.mjs"), 'import { go } from "./loop.mjs"; go(0);\n');
  const hang = mut.mutationCheck({ project: dir, cmd: "node hang.mjs", files: ["loop.mjs"], timeoutSec: 5 });
  assert.equal(hang.baseline, "pass");
});

test("mutate: links nested node_modules (monorepos) and skips native build caches", () => {
  const dir = mkdtempSync(join(tmpdir(), "bstack-mutproj-"));
  const put = (rel, text) => {
    mkdirSync(join(dir, rel, ".."), { recursive: true });
    writeFileSync(join(dir, rel), text);
  };
  put("packages/a/node_modules/dep/package.json", '{ "name": "dep", "type": "module", "exports": "./index.mjs" }');
  put("packages/a/node_modules/dep/index.mjs", "export const two = 2;\n");
  put("packages/a/price.mjs", "export const total = (a, b) => a + b;\n");
  put("packages/a/check.mjs", 'import { two } from "dep";\nimport { total } from "./price.mjs";\nimport assert from "node:assert/strict";\nassert.equal(total(two, 3), 5);\n');
  put("ios/Pods/huge.bin", "x");
  put("android/app/build/out.bin", "x");
  const noCaches = `node -e "const fs = require('fs'); process.exit(fs.existsSync('ios/Pods') || fs.existsSync('android/app/build') ? 1 : 0)"`;
  const r = mut.mutationCheck({ project: dir, cmd: `${noCaches} && cd packages/a && node check.mjs`, files: ["packages/a/price.mjs"], max: 5 });
  assert.equal(r.baseline, "pass", r.output);
  assert.equal(r.survived, 0, JSON.stringify(r.mutants));
  assert.ok(existsSync(join(dir, "ios", "Pods", "huge.bin")), "the real project keeps its files");
});

test("mutate: links into the project point at the copy, and a file linked from outside is refused", () => {
  const dir = mutProject({ strong: true });
  const real = join(dir, "price.mjs");
  mkdirSync(join(dir, "src"));
  mkdirSync(join(dir, "node_modules", "@x"), { recursive: true });
  mkdirSync(join(dir, "packages", "core"), { recursive: true });
  writeFileSync(join(dir, "packages", "core", "package.json"), '{ "name": "@x/core", "type": "module", "exports": "./a.js" }');
  writeFileSync(join(dir, "packages", "core", "a.js"), "export const same = (a, b) => a === b;\n");
  symlinkSync("../../packages/core", join(dir, "node_modules", "@x", "core"));
  symlinkSync("../price.mjs", join(dir, "src", "price.mjs"));
  writeFileSync(join(dir, "ws.mjs"), 'import { same } from "@x/core";\nif (!same(1, 1)) process.exit(1);\n');
  const ws = mut.mutationCheck({ project: dir, cmd: "node ws.mjs", files: ["packages/core/a.js"] });
  assert.deepEqual([ws.baseline, ws.score], ["pass", 100], "a workspace package must resolve to the copy");

  // The command fails if the real file ever differs from its original text.
  const before = readFileSync(real, "utf8");
  const log = join(dir, "seen.log");
  const linked = mut.mutationCheck({ project: dir, cmd: `cat "${real}" >> "${log}"; node check.mjs`, files: ["src/price.mjs"], max: 50 });
  assert.equal(linked.score, 100, JSON.stringify(linked));
  assert.equal(readFileSync(log, "utf8"), before.repeat(linked.mutants.length + 1), "the real file must not change during a run");

  const outside = join(mkdtempSync(join(tmpdir(), "bstack-outside-")), "b.mjs");
  writeFileSync(outside, "export const b = true;\n");
  symlinkSync(outside, join(dir, "b.mjs"));
  assert.match(mut.mutationCheck({ project: dir, cmd: "node check.mjs", files: ["b.mjs"] }).error, /outside the project/);
});

test("mutate: a timeout also stops the programs the command started", { skip: process.platform === "win32" }, async () => {
  const dir = mutProject({ strong: true });
  const pidFile = join(dir, "pid");
  const r = mut.mutationCheck({ project: dir, cmd: `sleep 60 & echo $! > "${pidFile}"; wait`, files: ["price.mjs"], timeoutSec: 1 });
  assert.equal(r.baseline, "timeout");
  await new Promise((done) => setTimeout(done, 200));
  const state = spawnSync("ps", ["-o", "stat=", "-p", readFileSync(pidFile, "utf8").trim()], { encoding: "utf8" }).stdout.trim();
  assert.ok(state === "" || state.startsWith("Z"), `child still runs: ${state}`);
});

test("mutate: stops inside the time budget and removes stale copies", () => {
  const stale = mkdtempSync(join(tmpdir(), "bstack-mutate-"));
  const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
  utimesSync(stale, old, old);
  const r = mut.mutationCheck({ project: mutProject({ strong: true }), cmd: "node check.mjs", files: ["price.mjs"], max: 50, budgetSec: 1 });
  assert.equal(r.baseline, "pass");
  assert.equal(r.mutants.length, 0);
  assert.equal(r.score, null);
  assert.match(r.stopped, /time budget of 1s/);
  assert.equal(existsSync(stale), false, "a copy older than an hour is removed");
});

test("mutate: the CLI prints JSON, and exits 1 on bad input", () => {
  const dir = mutProject({ strong: false });
  const env = { ...sandbox(), CLAUDE_PROJECT_DIR: dir };
  const ok = spawnSync("node", [join(root, "bin", "bstack-learn"), "mutate", "--cmd", "node check.mjs", "--files", "price.mjs", "--max", "50"], { env, encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stderr);
  assert.ok(JSON.parse(ok.stdout).survived >= 3);
  const bad = spawnSync("node", [join(root, "bin", "bstack-learn"), "mutate", "--cmd", "node check.mjs"], { env, encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(JSON.parse(bad.stdout).error, /--files/);
});

test("adversarial review is wired: review-tests uses mutation and the attacker, biplav-mode gates on ready", () => {
  const rt = readFileSync(join(skillsDir, "review-tests", "SKILL.md"), "utf8");
  assert.match(rt, /bstack-learn mutate/);
  assert.match(rt, /bstack-attacker/);
  assert.match(rt, /bstack-reviewer/);
  assert.match(rt, /`ready`/);
  assert.match(rt, /A `high` finding needs proof/);
  assert.match(rt, /ready, with N unproven/);
  const bm = readFileSync(join(skillsDir, "biplav-mode", "SKILL.md"), "utf8");
  assert.match(bm, /not done until the verdict is `ready`/);
  assert.match(bm, /bstack-attacker/);
  const att = frontmatter(join(agentsDir, "bstack-attacker.md"));
  assert.notEqual(att.model, frontmatter(join(agentsDir, "bstack-reviewer.md")).model, "attacker and reviewer must be different models");
  assert.ok(!/Bash/.test(att.tools), "the attacker does not run code");
});

test("mutate: block-comment lines are skipped, and each status code operator fires", () => {
  const src = ["/* a === b */", " * a === b", "/** x && y */", "const r = { status: 200 };", "const c = 201, d = 204, e = 404;"].join("\n");
  const found = mut.findMutants(src);
  assert.deepEqual(found.map((m) => `${m.line}:${m.from}`), ["4:200", "5:201", "5:204"]);
  assert.ok(found.every((m) => m.op === "status-ok" && m.to === "500"));
  assert.ok(["a.spec.ts", "a.cy.ts", "b.cy.js"].every((f) => mut.TEST_FILE.test(f)), "test files are never mutated");
  assert.equal(mut.applyMutant(src, found[2]).split("\n")[4], "const c = 201, d = 500, e = 404;");
});

const ev = await import("../../../evals/route.mjs");

test("route eval: cases name only real playbooks and skills, and cover every playbook", () => {
  const books = readdirSync(join(skillsDir, "biplav-mode", "playbooks")).map((f) => f.replace(/\.md$/, ""));
  const cases = ev.loadCases();
  for (const c of cases) {
    assert.ok([...books, "none", "fallback"].includes(c.playbook), `unknown playbook ${c.playbook}`);
    for (const s of c.skills) assert.ok(skills.includes(s), `unknown skill ${s}`);
  }
  for (const b of [...books, "none", "fallback"]) assert.ok(cases.some((c) => c.playbook === b), `no eval case for ${b}`);
});

test("route eval: parses the route line and scores it", () => {
  const r = ev.parseRoute("Run /bstack:init first.\nPLAYBOOK: `flaky-test` | SKILLS: `repro-first`, bstack:ui-tests, **bug-report**");
  assert.deepEqual(r, { playbook: "flaky-test", skills: ["repro-first", "ui-tests", "bug-report"], brief: null });
  assert.equal(ev.parseRoute("I would use repro-first."), null);
  const c = { playbook: "flaky-test", skills: ["repro-first"] };
  assert.equal(ev.score(c, r).pass, true);
  assert.equal(ev.score(c, { playbook: "bug-found", skills: ["repro-first"] }).pass, false);
  assert.equal(ev.score(c, { playbook: "flaky-test", skills: ["bug-report"] }).pass, false);
  assert.equal(ev.score(c, null).pass, false);
  const vague = ev.parseRoute("PLAYBOOK: flaky-test | SKILLS: repro-first | BRIEF: yes");
  assert.deepEqual(vague, { playbook: "flaky-test", skills: ["repro-first"], brief: true });
  assert.equal(ev.score({ ...c, brief: true }, vague).pass, true);
  assert.equal(ev.score({ ...c, brief: false }, vague).pass, false);
  assert.equal(ev.score({ ...c, brief: true }, r).pass, false);
  assert.equal(ev.score({ playbook: "fallback", skills: [] }, { playbook: "fallback", skills: [] }).pass, true);
});

test("output eval: cases name real skills, regexes compile, and scoring finds misses", async () => {
  const out = await import("../../../evals/outputs.mjs");
  const cases = ev.loadCases(join(repo, "evals", "outputs.jsonl"));
  assert.ok(cases.length >= 3);
  for (const c of cases) {
    assert.ok(skills.includes(c.skill), `unknown skill ${c.skill}`);
    for (const re of [...c.must, ...(c.mustNot ?? [])]) new RegExp(re, "i");
    assert.ok(!c.judge || (Array.isArray(c.judge) && c.judge.every((j) => typeof j === "string" && j)), `bad judge in ${c.name}`);
  }
  assert.equal(out.skillPrompt("test-cases", "R"), "/bstack:test-cases R");
  const hidden = out.skillPrompt("repro-first", "R");
  assert.match(hidden, /Do not fix what you cannot reproduce[\s\S]*The request: R$/, "a hidden skill has no slash command, so its text is in the prompt");
  assert.doesNotMatch(hidden, /user-invocable/, "no frontmatter in the prompt");
  const c = { must: ["\\b17\\b", "empty"] };
  assert.deepEqual(out.scoreOutput(c, "| TC1 | age 17 | error |\n| TC2 | empty age |"), { pass: true, missing: [] });
  assert.deepEqual(out.scoreOutput(c, "| TC1 | age 170 |").missing, ["\\b17\\b", "empty"]);
  const brief = { must: ["done when"], mustNot: ["understood as"] };
  assert.equal(out.scoreOutput(brief, "Done when: 3 green runs").pass, true);
  assert.deepEqual(out.scoreOutput(brief, "Understood as: x. Done when: y").missing, ["not: understood as"]);
  for (const s of ["biplav-mode", "sharpen", "review-tests", "test-cases", "bug-report", "ui-tests", "api-tests", "perf-tests", "security-tests", "test-plan", "test-impact", "exploratory-notes", "repro-first"]) assert.ok(cases.some((x) => x.skill === s), `no output case for ${s}`);
  const jp = out.judgePrompt({ prompt: "P", judge: ["first", "second"] }, "R");
  assert.ok(jp.includes("1. first\n2. second") && jp.includes("<<<\nR\n>>>"));
  assert.deepEqual(out.parseVerdict("Looks fine.\nVERDICT: pass"), { pass: true, why: "" });
  assert.deepEqual(out.parseVerdict("**VERDICT: fail: 2: 61 shows the under-18 message**"), { pass: false, why: "2: 61 shows the under-18 message" });
  assert.equal(out.parseVerdict("VERDICT: fail: 1\nVERDICT: pass").pass, true, "the last verdict counts");
  assert.equal(out.parseVerdict("no verdict here"), null);
  const r = (pass, error = false) => ({ pass, error });
  assert.deepEqual(ev.tally([r(true), r(true)]), { passes: 2, counted: 2, errors: 0, pass: true });
  assert.equal(ev.tally([r(true), r(false)]).pass, false, "one failed run fails the case");
  assert.deepEqual(ev.tally([r(true), r(false, true)]), { passes: 1, counted: 1, errors: 1, pass: true });
  assert.equal(ev.tally([r(false, true)]).pass, false, "a case with only errored runs does not pass");
});

test("learn asks project or global for learned rules, and the curator suggests a scope", () => {
  const learn = readFileSync(join(skillsDir, "reflect", "SKILL.md"), "utf8");
  assert.match(learn, /\| # \| Learn \| Kind \| Scope \| Where \| Signals \|/, "approval table needs a Scope column");
  assert.match(learn, /L rules init --global/, "global rules go through the CLI");
  assert.match(learn, /whether each `\?` scope is right/, "the user confirms the scope in the approval question");
  const cur = readFileSync(join(agentsDir, "bstack-curator.md"), "utf8");
  assert.match(cur, /- scope: project \| global/, "curator output has a scope field");
});

test("evals --changed picks the cases a change can affect", async () => {
  const { selectCases } = await import(join(repo, "evals", "changed.mjs"));
  const cases = [{ skill: "bug-report" }, { skill: "test-plan" }];
  const run = (kind, files, after = () => "description: a") =>
    selectCases(kind, cases, { files, after, before: (f) => (f.endsWith(".jsonl") ? cases.map((c) => JSON.stringify(c)).join("\n") : "description: a") }).length;
  const skill = "plugins/bstack/skills/bug-report/SKILL.md";
  assert.equal(run("outputs", [skill]), 1);
  assert.equal(run("outputs", ["README.md"]), 0);
  assert.equal(run("outputs", ["plugins/bstack/hooks/lib.mjs"]), 2);
  assert.equal(run("routing", [skill]), 0);
  assert.equal(run("routing", [skill], () => "description: b"), 2);
});

test("evals on opencode get the skill text in place of the slash command", async () => {
  const { inlineSkill } = await import(join(repo, "evals", "route.mjs"));
  const out = inlineSkill("/bstack:biplav-mode fix the test", root);
  assert.match(out, /You are the router for bstack/);
  assert.match(out, /- ui-tests: Write or fix/);
  assert.match(out, /The request: fix the test$/);
  assert.equal(inlineSkill("grade this", root), "grade this");
});

test("batched routing eval numbers the requests and reads one route for each", async () => {
  const { batchPrompt, parseBatch } = await import(join(repo, "evals", "route.mjs"));
  assert.match(batchPrompt([{ prompt: "a" }, { prompt: "b" }]), /^\/bstack:biplav-mode [\s\S]*\n1\. a\n2\. b$/);
  const [one, two, three] = parseBatch("2. PLAYBOOK: none | SKILLS: api-tests | BRIEF: no\n**1.** PLAYBOOK: flaky-test | SKILLS: repro-first | BRIEF: yes", 3);
  assert.equal(one.playbook, "flaky-test");
  assert.deepEqual(two.skills, ["api-tests"]);
  assert.equal(three, null);
});
