// Tests for the bstack hooks and the bstack-learn CLI. Fully sandboxed: every test uses a fake HOME,
// a fake data folder, and a fake project, so no test touches the real ~/.claude.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const hook = (name) => join(root, "hooks", `${name}.mjs`);
const cli = join(root, "bin", "bstack-learn");

function sandbox({ initialized = true, config } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "bstack-test-"));
  const env = {
    ...process.env,
    BSTACK_HOME: join(dir, "home"),
    BSTACK_DATA: join(dir, "data"),
    CLAUDE_PROJECT_DIR: join(dir, "project"),
    BSTACK_PROJECT: "",
    CLAUDE_PLUGIN_DATA: "",
  };
  mkdirSync(env.CLAUDE_PROJECT_DIR, { recursive: true });
  if (initialized) {
    mkdirSync(join(env.CLAUDE_PROJECT_DIR, ".bstack"), { recursive: true });
    writeFileSync(join(env.CLAUDE_PROJECT_DIR, ".bstack", "config.json"), JSON.stringify(config ?? { version: 2, learn: { hook: true } }));
  }
  return { dir, env, project: env.CLAUDE_PROJECT_DIR, data: env.BSTACK_DATA };
}

const run = (script, input, env) =>
  spawnSync("node", [script], { input: JSON.stringify(input), env, encoding: "utf8" });
const runCli = (args, env, input) => spawnSync("node", [cli, ...args], { env, encoding: "utf8", input });
const inboxOf = (sb) => {
  const f = join(sb.data, "projects", sb.project.replace(/[/.]/g, "-"), "inbox.jsonl");
  return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
};

const { appendSignal } = await import("../hooks/lib.mjs");
/** Put a signal in the sandbox inbox. */
const seed = (sb, kind, text) => {
  const base = join(sb.data, "projects", sb.project.replace(/[/.]/g, "-"));
  appendSignal({ base, inbox: join(base, "inbox.jsonl"), project: sb.project }, { kind, strength: "medium", session_id: "s1", text });
};

// ---------- capture-failure ----------
const { shouldLog } = await import("../hooks/capture-failure.mjs");

test("capture-failure: ignores interrupts, permission denials, and guard messages", () => {
  assert.equal(shouldLog({ error: "Command interrupted" }), false);
  assert.equal(shouldLog({ error: "User rejected the tool use" }), false);
  assert.equal(shouldLog({ error: "[bstack guard] Never bypass hooks" }), false);
  assert.equal(shouldLog({ error: "x", is_interrupt: true }), false);
  assert.equal(shouldLog({ error: "" }), false);
  assert.equal(shouldLog({ error: "npm ERR! engine Unsupported: required node >=20" }), true);
});

test("capture-failure: skips assertion failures, keeps test runs broken by the environment", () => {
  assert.equal(shouldLog({ error: "Exit code 1\n  1) login.spec.ts › user can log in\n  2 failed\n  5 passed (12s)" }), false);
  assert.equal(shouldLog({ error: "Tests:       1 failed, 9 passed, 10 total" }), false);
  assert.equal(shouldLog({ error: "AssertionError [ERR_ASSERTION]: Expected values to be strictly equal" }), false);
  assert.equal(shouldLog({ error: "Error: browserType.launch: Executable doesn't exist\n  3 failed" }), true);
  assert.equal(shouldLog({ error: "DetoxRuntimeError: No simulator found\n  1 failed" }), true);
  assert.equal(shouldLog({ error: "Test failed on emulator-5554\n  1 failed" }), false);
});

test("capture-failure: the same failure twice in one session is logged once", () => {
  const sb = sandbox();
  const fail = (session_id) => run(hook("capture-failure"), { error: "zsh: command not found: detox", tool_name: "Bash", tool_input: { command: "detox test" }, session_id }, sb.env);
  fail("s3");
  fail("s3");
  fail("s4");
  assert.deepEqual(inboxOf(sb).map((e) => e.session_id), ["s3", "s4"]);
});

test("capture-failure: logs a weak signal", () => {
  const sb = sandbox();
  run(hook("capture-failure"), { error: "Error: browserType.launch: Executable doesn't exist", tool_name: "Bash", tool_input: { command: "npx playwright test" }, session_id: "s2" }, sb.env);
  const inbox = inboxOf(sb);
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].kind, "tool_failure");
  assert.equal(inbox[0].strength, "weak");
  assert.equal(inbox[0].input, "npx playwright test");
});

// ---------- guards ----------
const bash = await import("../hooks/guard-bash.mjs");
const files = await import("../hooks/guard-files.mjs");

test("guard-bash: built-in deny and ask rules", () => {
  const sb = sandbox();
  const p = { guards: join(sb.project, ".bstack", "guards.json") };
  assert.equal(bash.check("git commit --no-verify -m x", p)?.decision, "deny");
  assert.equal(bash.check("git commit -n -m x", p)?.decision, "deny");
  assert.equal(bash.check("rm -rf ~", p)?.decision, "deny");
  assert.equal(bash.check("git push --force origin main", p)?.decision, "ask");
  assert.equal(bash.check("git reset --hard HEAD~1", p)?.decision, "ask");
  assert.equal(bash.check("git push origin main", p), null);
  assert.equal(bash.check("npx playwright test", p), null);
  assert.equal(bash.check("rm -rf node_modules", p), null);
  assert.equal(bash.check("npx playwright test --update-snapshots", p)?.decision, "ask");
  assert.equal(bash.check("npx jest -u", p)?.decision, "ask");
  assert.equal(bash.check("npx playwright test --ui", p), null);
});

test("guard-bash: closes gaps without blocking quoted text", () => {
  const sb = sandbox();
  const p = { guards: join(sb.project, ".bstack", "guards.json") };
  const d = (c) => bash.check(c, p)?.decision ?? null;
  assert.equal(d('git commit -m "handle the -n flag"'), null);
  assert.equal(d("git commit -m 'skip -n'"), null);
  assert.equal(d("git commit -nm x"), "deny");
  assert.equal(d('git commit -m "x" -n'), "deny");
  assert.equal(d("git commit --no-edit"), null);
  assert.equal(d("rm --recursive --force /"), "deny");
  assert.equal(d("rm -R -f ~/"), "deny");
  assert.equal(d("rm -rf ./"), "ask");
  assert.equal(d("rm -rf *"), "ask");
  assert.equal(d("rm -rf ./dist"), null);
  assert.equal(d("git push -fu origin main"), "ask");
  assert.equal(d("git push -u origin main"), null);
  assert.equal(d("git log -n 5"), null);
});

test("guard-bash: learned guards from guards.json apply, bad entries are skipped", () => {
  const sb = sandbox();
  writeFileSync(
    join(sb.project, ".bstack", "guards.json"),
    JSON.stringify([
      { tool: "bash", pattern: "npx playwright test --update-snapshots", decision: "ask", reason: "Snapshots change." },
      { tool: "bash", pattern: "([unclosed", decision: "deny", reason: "bad regex" },
      { tool: "bash", pattern: "x", decision: "maybe", reason: "bad decision" },
    ]),
  );
  const r = run(hook("guard-bash"), { tool_input: { command: "npx playwright test --update-snapshots" }, cwd: sb.project }, sb.env);
  const out = JSON.parse(r.stdout);
  assert.equal(out.hookSpecificOutput.permissionDecision, "ask");
  assert.match(out.hookSpecificOutput.permissionDecisionReason, /\[bstack guard\]/);
  const ok = run(hook("guard-bash"), { tool_input: { command: "npx playwright test" }, cwd: sb.project }, sb.env);
  assert.equal(ok.stdout, "");
});

test("guards ask when they cannot read their input", () => {
  const sb = sandbox();
  for (const h of ["guard-bash", "guard-files"]) {
    const r = spawnSync("node", [hook(h)], { input: "not json", env: sb.env, encoding: "utf8" });
    assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, "ask", h);
  }
});

test("guard-bash: does nothing in a project without bstack", () => {
  const sb = sandbox({ initialized: false });
  const r = run(hook("guard-bash"), { tool_input: { command: "git commit --no-verify" }, cwd: sb.project }, sb.env);
  assert.equal(r.stdout, "");
});

test("guards still work when learn.hook is false (only capture is off)", () => {
  const sb = sandbox({ config: { version: 2, learn: { hook: false } } });
  const r = run(hook("guard-bash"), { tool_input: { command: "git commit --no-verify" }, cwd: sb.project }, sb.env);
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, "deny");
  const f = run(hook("guard-files"), { tool_input: { file_path: join(sb.project, ".env"), content: "X=1" }, cwd: sb.project }, sb.env);
  assert.equal(JSON.parse(f.stdout).hookSpecificOutput.permissionDecision, "deny");
});

test("guard-files: denies .env, keys, node_modules; allows .env.example", () => {
  const sb = sandbox();
  const p = { root: sb.data, guards: join(sb.project, ".bstack", "guards.json") };
  assert.equal(files.check("/app/.env", p)?.decision, "deny");
  assert.equal(files.check("/app/.env.local", p)?.decision, "deny");
  assert.equal(files.check("/app/.env.example", p), null);
  assert.equal(files.check("/home/u/.ssh/id_rsa", p)?.decision, "deny");
  assert.equal(files.check("/app/node_modules/x/index.js", p)?.decision, "deny");
  assert.equal(files.check(`${sb.data}/projects/x/inbox.jsonl`, p)?.decision, "deny");
  assert.equal(files.check("/app/tests/login.spec.ts", p), null);
});

test("router pause rules that say a guard asks are backed by a real guard", () => {
  const text = readFileSync(join(root, "skills", "biplav-mode", "SKILL.md"), "utf8");
  const lines = text.split("\n").filter((l) => l.includes("A guard asks for you"));
  assert.ok(lines.length >= 2, "expected guarded pause rules");
  for (const line of lines) {
    for (const [, ex] of line.matchAll(/`([^`]+)`/g)) {
      const hit = ex.startsWith("-") ? bash.check(`npx playwright test ${ex}`, {}) : files.checkContent("/app/tests/a.spec.ts", `${ex}('x', () => {})`);
      assert.equal(hit?.decision, "ask", `no guard asks for ${ex}`);
    }
  }
});

test("guard-bash: a quoted or braced target does not get past the rm rule", () => {
  for (const c of ['rm -rf "$HOME"', 'rm -rf "/"', "rm -rf '~'", "rm -rf ${HOME}", 'rm -rf "$HOME/*"', "rm -rf /; ls"]) assert.equal(bash.check(c, {})?.decision, "deny", c);
  for (const c of ['git commit -m "never run rm -rf /"', 'rm -rf "$HOME/project/dist"', "rm -rf ./dist"]) assert.notEqual(bash.check(c, {})?.decision, "deny", c);
});

test("guard-files: denies .only in test files, allows it elsewhere", () => {
  assert.equal(files.checkContent("/app/tests/a.spec.ts", "test.only('x', async () => {})")?.decision, "deny");
  assert.equal(files.checkContent("/app/e2e/a.e2e.ts", "describe.only('x', () => {})")?.decision, "deny");
  assert.equal(files.checkContent("/app/cypress/e2e/a.cy.ts", "it.only('x', () => {})")?.decision, "deny");
  assert.equal(files.checkContent("/app/cypress/e2e/a.cy.js", "it.skip('x', () => {})")?.decision, "ask");
  assert.equal(files.checkContent("/app/tests/a.spec.ts", "test('x', async () => {})"), null);
  assert.equal(files.checkContent("/app/src/util.ts", "const only = 1; foo.only(2)"), null);
  assert.equal(files.checkContent("/app/tests/a.spec.ts", "await expect(x).toBeVisible(); // not only"), null);
  assert.equal(files.checkContent("/app/tests/a.spec.ts", "test.skip('x', async () => {})")?.decision, "ask");
  assert.equal(files.checkContent("/app/e2e/a.e2e.ts", "xit('x', async () => {})")?.decision, "ask");
  assert.equal(files.checkContent("/app/tests/a.spec.ts", "test.fixme('x', async () => {})")?.decision, "ask");
  assert.equal(files.checkContent("/app/src/util.ts", "list.skip(2)"), null);
  assert.equal(files.checkContent("/app/tests/a.spec.ts", "const exit = 1; doExit(2)"), null);
});

test("guard-files: newText reads Write, Edit, and MultiEdit inputs", () => {
  assert.match(files.newText({ content: "A" }), /A/);
  assert.match(files.newText({ new_string: "B" }), /B/);
  assert.match(files.newText({ edits: [{ new_string: "C" }, { new_string: "D" }] }), /C\nD/);
});

test("guard-files: the hook denies a .only edit end to end", () => {
  const sb = sandbox();
  const r = run(hook("guard-files"), { tool_input: { file_path: join(sb.project, "tests", "a.spec.ts"), new_string: "test.only('a', () => {})" }, cwd: sb.project }, sb.env);
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, "deny");
});

// ---------- session-start ----------
const { buildContext } = await import("../hooks/session-start.mjs");

test("session-start: lists pending signals and playbooks", () => {
  const sb = sandbox();
  seed(sb, "correction", "No, stop that");
  run(hook("capture-failure"), { error: "boom", tool_name: "Bash", tool_input: { command: "x" }, session_id: "s1" }, sb.env);
  mkdirSync(join(sb.project, ".claude", "playbooks"), { recursive: true });
  writeFileSync(join(sb.project, ".claude", "playbooks", "run-detox.md"), "---\nwhen: run Detox on a simulator\n---\n# Run Detox\n");
  const r = run(hook("session-start"), { source: "startup", cwd: sb.project }, sb.env);
  assert.match(r.stdout, /self-improving loop is active/);
  assert.match(r.stdout, /Pending feedback: 2 signals \(0 lessons, 1 corrections, 1 tool failures/);
  assert.match(r.stdout, /Run Detox: run Detox on a simulator/);
  assert.equal(typeof buildContext, "function");
});

test("session-start: silent in a project without bstack, and after a compact", () => {
  const off = sandbox({ initialized: false });
  assert.equal(run(hook("session-start"), { source: "startup", cwd: off.project }, off.env).stdout, "");
  const on = sandbox();
  assert.equal(run(hook("session-start"), { source: "compact", cwd: on.project }, on.env).stdout, "");
});

test("guard-bash: git options, several rm targets, and folders outside the project do not get past", () => {
  const p = { project: "/work/app" };
  const d = (c, extra) => bash.check(c, { ...p, ...extra })?.decision ?? null;
  for (const c of ["rm -rf build /", "rm -rf -- /", "rm -rf ../..", "rm -rf ../../*", "sudo rm -fr dist ~/", "ls\nrm -rf /"]) assert.equal(d(c), "deny", c);
  for (const c of ["rm -rf ~/Documents", "rm -rf /Users/someone", 'rm -rf "$HOME"/Documents', "rm -rf ../other", "git -C sub push --force", "git push \\\n  --force", 'git -C "a b" reset --hard', "git reset HEAD~1 --hard", "git -c a=b clean -d -f", "git --no-pager branch -D x"]) assert.equal(d(c), "ask", c);
  for (const c of ["rm -rf /work/app/dist", "rm -rf /tmp/x", "rm -rf dist 2>/dev/null", "rm -rf dist > /dev/null 2>&1", "rm -f /etc/x.log", "docker run --rm -v /etc:/etc x", "rm notes.md"]) assert.equal(d(c), null, c);
  assert.equal(d("rm -rf ../dist", { cwd: "/work/app/pkg" }), null, "a parent path that stays in the project");
});

test("guard-bash: a flag on another line or inside a message is not a match", () => {
  for (const c of ["git commit -m 'x'\ngrep -n foo a.txt", "git push origin main\nrm -f x.txt", 'git commit -m "docs: explain --no-verify"', "git commit -mfin", "git log --grep commit -n 5", "npx jest\nsort -u x"]) assert.equal(bash.check(c, {}), null, c);
  for (const c of ["git -C sub commit -n -m x", "git commit -anm x", "git commit \\\n --no-verify -m x"]) assert.equal(bash.check(c, {})?.decision, "deny", c);
});

test("guard-files: chained and Jest forms of only and skip", () => {
  const d = (text) => files.checkContent("/app/e2e/a.e2e.ts", text)?.decision ?? null;
  for (const t of ["fit('x'", "fdescribe('x'", "test.describe.serial.only('x'", "it.only.each([1])"]) assert.equal(d(t), "deny", t);
  for (const t of ["xtest('x'", "it.skip.each([1])", "test.describe.skip('x'"]) assert.equal(d(t), "ask", t);
  for (const t of ["chart.fit()", "benefit(1)", "test.describe.configure({})", "test.each([1])('x'"]) assert.equal(d(t), null, t);
});

const git = (dir, ...args) => assert.equal(spawnSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...args]).status, 0, args.join(" "));

test("worktree: hooks and CLI use the bstack files of the main checkout", () => {
  const sb = sandbox();
  git(sb.project, "init", "-q");
  git(sb.project, "commit", "-q", "--allow-empty", "-m", "x");
  const wt = join(sb.dir, "wt");
  git(sb.project, "worktree", "add", "-q", wt);
  for (const env of [{ ...sb.env, CLAUDE_PROJECT_DIR: wt }, { ...sb.env, CLAUDE_PROJECT_DIR: "" }]) {
    const r = run(hook("guard-bash"), { tool_input: { command: "git push --force" }, cwd: wt }, env);
    assert.match(r.stdout, /"ask"/);
  }
  const env = { ...sb.env, CLAUDE_PROJECT_DIR: wt };
  assert.match(run(hook("session-start"), { source: "startup", cwd: wt }, env).stdout, /This is a git worktree/);
  const where = JSON.parse(runCli(["where"], env).stdout);
  assert.equal(where.project, wt);
  assert.equal(realpathSync(where.guards.replace(/ \(missing\)$/, "").replace(/\/guards\.json$/, "")), realpathSync(join(sb.project, ".bstack")));
  const plain = sandbox({ initialized: false });
  git(plain.project, "init", "-q");
  assert.equal(run(hook("guard-bash"), { tool_input: { command: "git push --force" }, cwd: plain.project }, plain.env).stdout, "");
});

test("hooks run when the plugin folder is behind a symlink", () => {
  const sb = sandbox();
  symlinkSync(root, join(sb.dir, "linked"));
  const r = run(join(sb.dir, "linked", "hooks", "guard-bash.mjs"), { tool_input: { command: "git push --force" }, cwd: sb.project }, sb.env);
  assert.match(r.stdout, /"ask"/);
});

test("skills never pre-approve every bstack-learn command: mutate --cmd runs any shell command", () => {
  for (const s of ["dream", "reflect", "help"]) {
    const allowed = readFileSync(join(root, "skills", s, "SKILL.md"), "utf8").match(/^allowed-tools:.*$/m)[0];
    assert.doesNotMatch(allowed, /bstack-learn( \*|:|\)| mutate)/, s);
  }
});

// ---------- CLI ----------
test("bstack-learn: guards add refuses a broken guards.json and leaves it as it is", () => {
  const sb = sandbox();
  const file = join(sb.project, ".bstack", "guards.json");
  const text = '[{"tool":"bash","pattern":"a","decision":"deny","reason":"r"},]';
  writeFileSync(file, text);
  const r = runCli(["guards", "add", "--tool", "bash", "--pattern", "b", "--decision", "deny", "--reason", "r"], sb.env);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not a valid JSON list/);
  assert.equal(readFileSync(file, "utf8"), text);
});

test("bstack-learn: two reports in one minute are both kept", () => {
  const sb = sandbox();
  const save = (t) => runCli(["report", "save"], sb.env, `status: pending\n${t}`).stdout.trim();
  const [a, b] = [save("one"), save("two")];
  assert.notEqual(a, b);
  assert.match(readFileSync(a, "utf8"), /one/);
});

test("bstack-learn: archive moves signals out of the inbox", () => {
  const sb = sandbox();
  seed(sb, "correction", "No, stop");
  seed(sb, "lesson", "always clean test data");
  const [a, b] = inboxOf(sb);
  const r = runCli(["archive", a.id, "--outcome", "promoted", "--note", "eslint"], sb.env);
  assert.match(r.stdout, /archived 1 as promoted; 1 remain/);
  assert.deepEqual(inboxOf(sb).map((e) => e.id), [b.id]);
  const bad = runCli(["archive", "nope", "--outcome", "ignored"], sb.env);
  assert.match(bad.stdout, /unknown ids: nope/);
  assert.equal(runCli(["archive", b.id], sb.env).status, 1);
});

test("bstack-learn: guards test proves a pattern on a past mistake and a normal use", () => {
  const sb = sandbox();
  const run = (pattern, ...rest) => runCli(["guards", "test", "--tool", "bash", "--pattern", pattern, ...rest], sb.env);
  const both = ["--bad", "npm install x", "--good", "pnpm install x"];
  assert.equal(run("^npm install", ...both).status, 0);
  assert.match(run("^yarn", ...both).stderr, /misses the past mistake/);
  assert.match(run("npm install", ...both).stderr, /blocks normal use/);
  assert.match(run("(", ...both).stderr, /invalid regex/);
  assert.equal(run("^npm install", "--bad", "npm install x").status, 1);
  assert.equal(JSON.parse(runCli(["guards", "list"], sb.env).stdout).length, 0);
});

test("bstack-learn: guards add validates input and rejects duplicates", () => {
  const sb = sandbox();
  const add = (extra) => runCli(["guards", "add", "--tool", "bash", "--decision", "ask", "--reason", "why", ...extra], sb.env);
  assert.equal(add(["--pattern", "git push -f"]).status, 0);
  assert.equal(add(["--pattern", "git push -f"]).status, 1);
  assert.equal(add(["--pattern", "([bad"]).status, 1);
  assert.equal(runCli(["guards", "add", "--tool", "web", "--pattern", "x", "--decision", "ask", "--reason", "r"], sb.env).status, 1);
  const list = JSON.parse(runCli(["guards", "list"], sb.env).stdout);
  assert.equal(list.length, 1);
  assert.equal(list[0].pattern, "git push -f");
});

test("bstack-learn: rules init creates the learned rules file once", () => {
  const sb = sandbox();
  const r1 = runCli(["rules", "init"], sb.env);
  const file = r1.stdout.trim();
  assert.equal(file, join(sb.project, ".claude", "rules", "bstack-learned.md"));
  assert.match(readFileSync(file, "utf8"), /## Rules/);
  writeFileSync(file, `${readFileSync(file, "utf8")}- Use getByRole.\n`);
  runCli(["rules", "init"], sb.env);
  assert.match(readFileSync(file, "utf8"), /Use getByRole/);
});

test("bstack-learn: rules init --global uses ~/.claude/rules/learned.md and keeps existing rules", () => {
  const sb = sandbox();
  const g = join(sb.env.BSTACK_HOME, ".claude", "rules", "learned.md");
  const r1 = runCli(["rules", "init", "--global"], sb.env);
  assert.equal(r1.stdout.trim(), g);
  assert.match(readFileSync(g, "utf8"), /## Rules/);
  writeFileSync(g, `${readFileSync(g, "utf8")}- The shell is zsh.\n`);
  runCli(["rules", "init", "--global"], sb.env);
  assert.match(readFileSync(g, "utf8"), /The shell is zsh/);
  assert.ok(!existsSync(join(sb.project, ".claude", "rules", "bstack-learned.md")), "--global must not touch the project file");
  assert.equal(JSON.parse(runCli(["where"], sb.env).stdout).globalRules, g);
});

test("bstack-learn: reports need the pending line and can be marked done", () => {
  const sb = sandbox();
  assert.equal(runCli(["report", "save"], sb.env, "no status line").status, 1);
  const saved = runCli(["report", "save"], sb.env, "status: pending\n# Dream\n");
  assert.equal(saved.status, 0);
  const file = saved.stdout.trim();
  assert.equal(runCli(["report", "list", "--pending"], sb.env).stdout.trim(), file);
  assert.equal(runCli(["report", "done", file], sb.env).status, 0);
  assert.match(runCli(["report", "list", "--pending"], sb.env).stdout, /no reports/);
  assert.equal(runCli(["report", "done", "/etc/passwd"], sb.env).status, 1);
});

test("slug: Windows drive letters and backslashes become dashes, like Claude Code's project folders", async () => {
  const { slug } = await import("../hooks/lib.mjs");
  assert.equal(slug("C:\\Users\\me\\my.project"), "C--Users-me-my-project");
  assert.equal(slug("C:/Users/me/my.project"), "C--Users-me-my-project");
  assert.equal(slug("/Users/me/my.project"), "-Users-me-my-project");
});

test("hook timing: off by default; with BSTACK_HOOK_TIMING each hook logs loaded, input, and exit", () => {
  const sb = sandbox();
  const log = join(sb.dir, "timing.tsv");
  run(join(root, "hooks", "guard-bash.mjs"), { tool_input: { command: "ls" } }, sb.env);
  assert.equal(existsSync(log), false);
  run(join(root, "hooks", "guard-bash.mjs"), { tool_input: { command: "ls" } }, { ...sb.env, BSTACK_HOOK_TIMING: log });
  const phases = readFileSync(log, "utf8").trim().split("\n").map((l) => l.split("\t"));
  assert.deepEqual(phases.map((p) => p[2]), ["loaded", "input", "exit"]);
  assert.ok(phases.every((p) => p[1] === "guard-bash.mjs" && /^\d+$/.test(p[3])));
});

test("hooks.json: guards keep 10 s, every other hook times out in 5 s", () => {
  const cfg = JSON.parse(readFileSync(join(root, "hooks", "hooks.json"), "utf8"));
  for (const groups of Object.values(cfg.hooks)) for (const g of groups) for (const h of g.hooks) {
    if (/guard-/.test(h.command)) assert.equal(h.timeout, 10, h.command);
    else if (/lint-tests/.test(h.command)) assert.equal(h.timeout, 60, h.command);
    else assert.equal(h.timeout, 5, h.command);
  }
});

test("bstack-learn: digest reads past transcripts and finds failures", () => {
  const sb = sandbox();
  const slugDir = sb.project.replace(/[/.]/g, "-");
  const tdir = join(sb.env.BSTACK_HOME, ".claude", "projects", slugDir);
  mkdirSync(tdir, { recursive: true });
  const rows = [
    { type: "user", message: { role: "user", content: "run the detox tests" } },
    { type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "Bash", input: { command: "npx detox test" } }] } },
    { type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", is_error: true, content: "No simulator booted" }] } },
    { type: "user", message: { role: "user", content: "<system-reminder>ignore me</system-reminder>" } },
  ];
  writeFileSync(join(tdir, "sess-1.jsonl"), rows.map((r) => JSON.stringify(r)).join("\n"));
  const out = JSON.parse(runCli(["digest", "--days", "7"], sb.env).stdout);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].user, ["run the detox tests"]);
  assert.equal(out[0].failures[0].error, "No simulator booted");
  assert.match(out[0].failures[0].call, /npx detox test/);
});

test("bstack-learn: finds the project from a subfolder, without CLAUDE_PROJECT_DIR", () => {
  const where = (sb, cwd) => JSON.parse(spawnSync("node", [cli, "where"], { env: { ...sb.env, CLAUDE_PROJECT_DIR: "" }, cwd, encoding: "utf8" }).stdout).project;
  const sb = sandbox();
  mkdirSync(join(sb.project, ".git"));
  mkdirSync(join(sb.project, "e2e", "specs"), { recursive: true });
  assert.equal(where(sb, join(sb.project, "e2e", "specs")), realpathSync(sb.project));
  // not set up: stop at the git root and keep the start folder
  const bare = sandbox({ initialized: false });
  mkdirSync(join(bare.project, ".git"));
  mkdirSync(join(bare.project, "e2e"));
  assert.equal(where(bare, join(bare.project, "e2e")), realpathSync(join(bare.project, "e2e")));
});

test("bstack-learn: history reads fix and revert commits, and review comments from people", () => {
  const sb = sandbox();
  const git = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd: sb.project, env: sb.env });
  git("init", "-q");
  for (const [f, m] of [["a.ts", "feat: add login"], ["b.ts", "fix: wait for the toast"]]) {
    writeFileSync(join(sb.project, f), "x");
    git("add", f);
    git("commit", "-qm", m);
  }
  const bin = join(sb.data, "fakebin");
  mkdirSync(bin, { recursive: true });
  const inline = [
    { user: { login: "ann", type: "User" }, body: "use getByRole", path: "a.ts", pull_request_url: "https://x/pulls/7" },
    { user: { login: "ci[bot]", type: "Bot" }, body: "noise", path: "a.ts", pull_request_url: "https://x/pulls/7" },
  ];
  writeFileSync(join(bin, "gh"), `#!/bin/sh\nif [ "$1" = api ]; then echo '${JSON.stringify(inline)}'; else echo '[]'; fi\n`, { mode: 0o755 });
  const env = { ...sb.env, PATH: `${bin}:${process.env.PATH}` };
  const out = JSON.parse(runCli(["history"], env).stdout);
  assert.deepEqual(out.commits.map((c) => [c.subject, c.files]), [["fix: wait for the toast", ["b.ts"]]]);
  assert.deepEqual(out.review_comments.map((c) => [c.pr, c.text]), [[7, "use getByRole"]]);
  writeFileSync(join(bin, "gh"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  const noGh = JSON.parse(runCli(["history"], env).stdout);
  assert.equal(noGh.commits.length, 1);
  assert.match(noGh.notes.join(), /review comments not read/);
});

test("bstack-learn: unknown command exits 1", () => {
  const sb = sandbox();
  assert.equal(runCli(["nope"], sb.env).status, 1);
});

// ---------- project detector ----------
const detect = join(root, "skills", "init", "scripts", "detect.mjs");
const runDetect = (dir) => JSON.parse(spawnSync("node", [detect, dir], { encoding: "utf8" }).stdout);
const put = (base, rel, text) => {
  mkdirSync(dirname(join(base, rel)), { recursive: true });
  writeFileSync(join(base, rel), text);
};

test("detect: finds a Playwright web project and its style", () => {
  const dir = mkdtempSync(join(tmpdir(), "bstack-detect-"));
  put(dir, "package.json", JSON.stringify({ devDependencies: { "@playwright/test": "1.0.0", eslint: "9.0.0" }, scripts: { "test:e2e": "playwright test", build: "tsc", dev: "vite" } }));
  put(dir, "package-lock.json", "{}");
  put(dir, "playwright.config.ts", "export default {}");
  put(dir, "eslint.config.mjs", "export default []");
  put(dir, "tests/login/login.spec.ts", "test('a @smoke TC-001', async ({ page }) => { await page.waitForTimeout(10); await page.getByRole('button'); });");
  put(dir, "tests/cart.spec.ts", "test.describe('x', () => { test('b', async ({ page }) => { await page.getByTestId('c'); }); });");
  put(dir, "pages/login.page.ts", "export class LoginPage {}");
  put(dir, "fixtures/index.ts", "export {}");
  put(dir, "node_modules/x/ignored.spec.ts", "test('ignored')");
  const out = runDetect(dir);
  assert.equal(out.target, "web");
  assert.equal(out.packageManager, "npm");
  assert.equal(out.tests.count, 2);
  assert.equal(out.tests.nameStyle.specSuffix, ".spec");
  assert.deepEqual(out.layout.pageObjects, ["pages"]);
  assert.deepEqual(out.layout.fixtures, ["fixtures"]);
  assert.equal(out.configs.playwright.length, 1);
  assert.equal(out.configs.eslint.length, 1);
  assert.equal(out.signals.waitForTimeout, 1);
  assert.equal(out.signals.smokeTag, 1);
  assert.equal(out.signals.caseIds, 1);
  assert.equal(out.signals.getByRole, 1);
  assert.equal(out.signals.getByTestId, 1);
  assert.ok(out.scripts["test:e2e"]);
  assert.equal(out.scripts.dev, "vite");
  assert.equal(out.scripts.build, undefined);
  assert.equal(out.bstack.initialized, false);
});

test("detect: finds a Detox mobile project, and web plus mobile", () => {
  const mobile = mkdtempSync(join(tmpdir(), "bstack-detect-"));
  put(mobile, "package.json", JSON.stringify({ devDependencies: { detox: "20.0.0" } }));
  put(mobile, ".detoxrc.js", "module.exports = {}");
  put(mobile, "e2e/specs/login.e2e.ts", "await element(by.id('login.submit')).tap(); element(by.text('Hi'));");
  put(mobile, "e2e/screens/login.screen.ts", "export const LoginScreen = {}");
  const m = runDetect(mobile);
  assert.equal(m.target, "mobile");
  assert.equal(m.tests.nameStyle.specSuffix, ".e2e");
  assert.equal(m.signals.byId, 1);
  assert.equal(m.signals.byText, 1);
  assert.deepEqual(m.layout.screens, ["e2e/screens"]);

  const both = mkdtempSync(join(tmpdir(), "bstack-detect-"));
  put(both, "package.json", JSON.stringify({ devDependencies: { detox: "20.0.0", "@playwright/test": "1.0.0" } }));
  assert.equal(runDetect(both).target, "web+mobile");
});

test("detect: an empty folder is unknown and not initialized; init is detected", () => {
  const dir = mkdtempSync(join(tmpdir(), "bstack-detect-"));
  const empty = runDetect(dir);
  assert.equal(empty.target, "unknown");
  assert.equal(empty.tests.count, 0);
  put(dir, ".bstack/config.json", "{}");
  put(dir, ".bstack/conventions.md", "# x");
  put(dir, "CLAUDE.md", "# x");
  const after = runDetect(dir);
  assert.equal(after.bstack.initialized, true);
  assert.equal(after.bstack.conventions, true);
  assert.equal(after.bstack.claudeMd, true);
});

test("detect: recognises other frameworks and maps them to a target", () => {
  const cases = [
    [{ "package.json": '{"devDependencies":{"cypress":"13.0.0"}}', "cypress/e2e/login.cy.ts": "it('a')" }, "web", ["cypress"], 1],
    [{ "cypress.json": "{}" }, "web", ["cypress"], 0],
    [{ "wdio.conf.ts": "" }, "web", ["webdriverio"], 0],
    [{ "wdio.android.conf.ts": "", "package.json": '{"devDependencies":{"@wdio/appium-service":"9.0.0"}}' }, "mobile", ["webdriverio", "appium"], 0],
    [{ "package.json": '{"devDependencies":{"selenium-webdriver":"4.0.0"}}' }, "web", ["selenium"], 0],
    [{ ".maestro/config.yaml": "", ".maestro/login.yaml": "" }, "mobile", ["maestro"], 1],
    [{ "package.json": '{"devDependencies":{"supertest":"7.0.0","@playwright/test":"1.0.0"}}' }, "web+api", ["playwright", "supertest"], 0],
    [{ "package.json": '{"devDependencies":{"jest":"29.0.0"}}', "src/a.test.js": "" }, "unknown", [], 1],
  ];
  const cy = mkdtempSync(join(tmpdir(), "bstack-detect-"));
  put(cy, "cypress/e2e/cart.cy.ts", "cy.intercept('GET', '/api/cart').as('cart'); cy.get('[data-cy=total]'); cy.wait(500); cy.wait('@cart');");
  put(cy, "cypress/po/cart.ts", "export {}");
  const c = runDetect(cy);
  assert.deepEqual([c.signals.cyGet, c.signals.dataCy, c.signals.cyIntercept, c.signals.waitForTimeout], [1, 1, 1, 1]);
  assert.deepEqual(c.layout.pageObjects, ["cypress/po"]);
  for (const [files, target, frameworks, count] of cases) {
    const dir = mkdtempSync(join(tmpdir(), "bstack-detect-"));
    for (const [file, text] of Object.entries(files)) put(dir, file, text);
    const out = runDetect(dir);
    assert.deepEqual([out.target, out.frameworks, out.tests.count], [target, frameworks, count]);
  }
});

// ---------- lint-tests.sh ----------
const lintHook = join(root, "hooks", "lint-tests.sh");
const runLint = (file, env = process.env) =>
  spawnSync("bash", [lintHook], { input: JSON.stringify({ tool_input: { file_path: file } }), env, encoding: "utf8" });

function lintProject(eslintExit, eslintOutput = "") {
  const dir = mkdtempSync(join(tmpdir(), "bstack-lint-"));
  put(dir, "eslint.config.mjs", "export default []");
  put(dir, ".bstack/config.json", "{}");
  put(dir, "tests/a.spec.ts", "test('a')");
  put(dir, "src/util.ts", "export {}");
  const bin = join(dir, "node_modules", ".bin", "eslint");
  put(dir, "node_modules/.bin/eslint", `#!/usr/bin/env bash\necho "${eslintOutput}"\nexit ${eslintExit}\n`);
  spawnSync("chmod", ["+x", bin]);
  return dir;
}

test("lint hook: exit 2 with the lint output when ESLint finds problems", () => {
  const dir = lintProject(1, "5:9 error Unexpected waitForTimeout");
  const r = runLint(join(dir, "tests", "a.spec.ts"));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /bstack lint failed/);
  assert.match(r.stderr, /Unexpected waitForTimeout/);
});

test("lint hook: exit 0 when lint passes, for non-test files, and without an ESLint config", () => {
  const ok = lintProject(0);
  assert.equal(runLint(join(ok, "tests", "a.spec.ts")).status, 0);
  const failing = lintProject(1, "boom");
  assert.equal(runLint(join(failing, "src", "util.ts")).status, 0);
  const bare = mkdtempSync(join(tmpdir(), "bstack-lint-"));
  put(bare, "tests/a.spec.ts", "test('a')");
  assert.equal(runLint(join(bare, "tests", "a.spec.ts")).status, 0);
  assert.equal(runLint("/does/not/exist.spec.ts").status, 0);
  assert.equal(spawnSync("bash", [lintHook], { input: "not json", encoding: "utf8" }).status, 0);
});

test("lint hook: also lints .tsx, .jsx, .mjs, and Cypress .cy test files", () => {
  const dir = lintProject(1, "boom");
  for (const f of ["tests/b.test.tsx", "tests/c.spec.jsx", "tests/d.test.mjs", "cypress/e2e/e.cy.ts", "cypress/e2e/f.cy.js"]) {
    put(dir, f, "test('x')");
    assert.equal(runLint(join(dir, f)).status, 2, f);
  }
});

test("lint hook: runs Biome when the project uses it", () => {
  const dir = lintProject(0);
  rmSync(join(dir, "eslint.config.mjs"));
  put(dir, "biome.json", "{}");
  put(dir, "node_modules/.bin/biome", "#!/usr/bin/env bash\necho \"$*\"\nexit 1\n");
  chmodSync(join(dir, "node_modules", ".bin", "biome"), 0o755);
  const r = runLint(join(dir, "tests", "a.spec.ts"));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /lint --no-errors-on-unmatched/);
});

test("lint hook: does nothing in a project without bstack, even when lint fails", () => {
  const dir = lintProject(1, "5:9 error Unexpected waitForTimeout");
  rmSync(join(dir, ".bstack"), { recursive: true });
  assert.equal(runLint(join(dir, "tests", "a.spec.ts")).status, 0);
});

test("lint hook: ESLint crash (exit 2) does not block", () => {
  const dir = lintProject(2, "config error");
  const r = runLint(join(dir, "tests", "a.spec.ts"));
  assert.equal(r.status, 0);
  assert.match(JSON.parse(r.stdout).systemMessage, /could not run/);
});

test("lint hook: missing ESLint is a notice, not a lint failure; a parent install is found", () => {
  const dir = lintProject(1, "boom");
  rmSync(join(dir, "node_modules"), { recursive: true });
  const r = runLint(join(dir, "tests", "a.spec.ts"));
  assert.equal(r.status, 0);
  assert.match(JSON.parse(r.stdout).systemMessage, /not installed/);
  const mono = lintProject(1, "boom");
  put(mono, "apps/web/eslint.config.mjs", "export default []");
  put(mono, "apps/web/a.spec.ts", "test('a')");
  assert.equal(runLint(join(mono, "apps", "web", "a.spec.ts")).status, 2);
});

test("lint hook: runs in a git worktree of a project with bstack", () => {
  const dir = lintProject(1, "boom");
  git(dir, "init", "-q");
  git(dir, "add", "eslint.config.mjs", "tests", "node_modules");
  git(dir, "commit", "-q", "-m", "x");
  const wt = join(mkdtempSync(join(tmpdir(), "bstack-lintwt-")), "wt");
  git(dir, "worktree", "add", "-q", wt);
  assert.equal(runLint(join(wt, "tests", "a.spec.ts")).status, 2);
});
