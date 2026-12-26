# bstack

Biplav's QA workflow skills for Claude Code. It is a small version of pstack, made for testing work, with a self-improving loop.

## Install

```
/plugin marketplace add biplav00/bstack
/plugin install bstack@bstack-marketplace
```

Requires Node 20 or newer in your PATH. To test before you push changes, use the local folder:

```
/plugin marketplace add ./bstack
/plugin install bstack@bstack-marketplace
```

## Update

```
/plugin marketplace update bstack-marketplace
/plugin update bstack@bstack-marketplace
```

Then restart Claude Code.

**Auto-update.** Claude Code leaves auto-update off for marketplaces that are not official, and a plugin cannot turn it on. To turn it on once: `/plugin` → **Marketplaces** → `bstack-marketplace` → auto-update.

**Update notice.** Once a day, bstack reads the newest version number from this repository in the background. If a newer version exists, it shows one line at session start. It sends no data about you or your project. GitHub sees a normal request for one small file. It never downloads or runs code. To turn it off, set `"update": { "check": false }` in `.bstack/config.json`, or set `BSTACK_NO_UPDATE_CHECK=1`.

## Help

```
/bstack:help
```

It shows the commands, the normal workflows, the learning loop, fixes for common problems, and the status of the current project.

## First step in each project

```
/bstack:init
```

It detects your test setup (framework, folders, existing style), asks a few questions, and writes `.bstack/conventions.md`. Skills then follow your project, not the defaults. It also turns on the learning loop for that project. Restart Claude Code after init.

## Use

```
/bstack:biplav-mode write test cases for the checkout coupon ticket
/bstack:biplav-mode write Playwright tests for the login page
/bstack:biplav-mode fix the flaky Detox test in e2e/checkout.e2e.ts
/bstack:biplav-mode test the POST /orders endpoint
/bstack:biplav-mode write a bug report from these notes
```

`biplav-mode` is the router. It reads the task, picks one skill, and runs a playbook: a fixed list of steps for that kind of job (new feature, flaky test, CI failure, visual diff, bug found, review handoff). For a new feature it writes a test case table first and waits for your approval before it writes code. It ends with a report you can audit: the playbook it ran, each style rule that changed a choice, the commands it ran, and what it did not test.

Full guide: [docs/biplav-mode.md](docs/biplav-mode.md).

## Skills

`ui-tests`, `api-tests`, `perf-tests`, `security-tests`, `repro-first`, and `test-structure` are not in the `/` menu. Claude picks them, through `biplav-mode` or from a plain request.

| Skill | Use |
|---|---|
| `help` | How to use bstack, and the status of this project |
| `init` | Set up bstack in a project. Detects the setup, writes `.bstack/` |
| `biplav-mode` | Biplav's QA style and router. Picks the skill and verifies the work |
| `sharpen` | Rewrites a rough request into a better prompt. Does not do the task |
| `test-cases` | Requirement to a reviewed test case table |
| `test-plan` | Short test plan for a feature or release |
| `exploratory-notes` | Charter, notes, and debrief for a manual session |
| `bug-report` | Raw notes or a failing test to a clear bug report |
| `repro-first` | Reproduce a failure first, fix it, and save the run as evidence |
| `review-tests` | Adversarial review: checklist, a mutation check (breaks the code in a temporary copy, tests must fail) or fault injection for a deployed app, and an attack pass. Each `high` finding has proof. Verdict `ready` or `not ready` |
| `test-structure` | Test levels, naming, test design, data, run counts, review checklist. Read by the other skills |
| `perf-tests` | Performance and load tests in any tool |
| `security-tests` | Basic security checks and tests for your own app |
| `ui-tests` | Web and mobile UI tests in any framework |
| `api-tests` | API tests (REST, GraphQL) in any tool |
| `test-impact` | Which tests cover a change (PR, diff, release), what to run, and the gaps |
| `reflect` | The learning step of the self-improving loop |
| `dream` | Review past sessions, commits, and PR reviews. Writes a report of proposals |

## Self-improving loop

Each project learns on its own. Lessons become checks (a lint rule or a guard) before they become prose rules.

```
 capture                                        learn (skills, you approve every change)
 ────────────────────────────                   ───────────────────────────────────────────────
 corrections in the conversation ─┐
                                 ├─► inbox ─► /bstack:reflect ─► lint rule · guard · rule · playbook · convention
 failed commands                 ─┘             ▲
 sessions, commits, PR reviews ──► /bstack:dream ─► report
```

| Piece | What it does |
|---|---|
| `capture-failure` (PostToolUseFailure) | Logs failed commands as weak signals. Skips test runs that fail only on assertions, and repeats in the same session. They become rules only if they repeat across sessions. These are usually environment facts (Node version, emulator not started) |
| `session-start` | Tells Claude the loop is on, how many signals are pending, and which playbooks exist |
| `guard-bash`, `guard-files` | Deny `--no-verify`, `rm -rf` of `/`, `~`, or a parent folder, `.env` and key writes, and `.only` in test files. Ask before force-push, `reset --hard`, `rm -r` outside the project, updating snapshot baselines, and skipping a test (`.skip`, `xit`, `.fixme`). Learned guards are in `.bstack/guards.json` |
| `lint-tests` (PostToolUse) | Runs ESLint after Claude edits a test file. If lint fails, Claude must fix it. If ESLint cannot run, you see a notice |
| `/bstack:reflect` | Reads the inbox and this conversation. No hook records corrections, so run it before you end a session. Proves each guard on the past mistake, then shows a table of proposals. Applies only what you approve, and proves each lint rule after it adds it. Then archives the signals |
| `/bstack:dream [days]` | In a separate context, reads past transcripts, fix and revert commits, and PR review comments (with `gh`) for repeated failures and corrections. Writes a report, with playbook drafts, for `/bstack:reflect` |
| `bstack-drafter` agent (fast model) | Drafts case tables, plans, and bug reports for `biplav-mode` |
| `bstack-reviewer` agent (strong model) | Reviews many test files for `review-tests`. Never edits |
| `bstack-attacker` agent (different model from the reviewer) | Finds bugs that would still pass: attacks the case table and the test code. Never edits |
| `bstack-curator` agent | The learn-or-ignore judge. A signal must be real, general, not already covered, and not derivable from code |
| `bstack-learn` CLI | Deterministic bookkeeping, so the model never edits loop state by hand |

**Check first.** Claude looks for the strongest place for each lesson, in this order: ESLint rule, guard, path-scoped rule, playbook, learned rule, convention fact. A general QA rule becomes a skill patch note. If a rule already exists and the mistake happened again, Claude proposes a stronger check.

**Where things live**

| What | Place | In git? |
|---|---|---|
| Project facts (commands, folders, accounts) | `.bstack/conventions.md` | No (ignored) |
| Learned rules (Claude Code loads them) | `.claude/rules/bstack-learned.md` | No (ignored) |
| Global learned rules (when you pick the global scope; loaded in every project) | `~/.claude/rules/learned.md` | Not in any repo |
| Playbooks | `.claude/playbooks/*.md` | No (ignored) |
| Guards | `.bstack/guards.json` | No (ignored) |
| Notes for Claude (the bstack block) | `CLAUDE.local.md` | No (ignored) |
| Raw signals, archive, dream reports | Plugin data folder (`bstack-learn where`) | No. They can hold conversation text |

**Always ignored.** bstack is a personal tool, so it keeps its files out of git. `/bstack:init` and each session start add them to `.git/info/exclude`. That file is local to you. `.gitignore` and the team repository do not change. Run `bstack-learn ignore` to do it by hand. A git worktree uses the bstack files of the main checkout. If git already tracks one of these files, run `git rm --cached <path>` once. It uses `CLAUDE.local.md`, so the team's `CLAUDE.md` stays untouched.

**Safety.** Hooks do nothing until `/bstack:init` creates `.bstack/config.json`. Hooks fail open: an error never blocks you, and capture errors are written to stderr. The guards are a safety net, not a wall: if a guard hook times out (10 seconds), Claude Code runs the command or edit without the check. The lint hook times out after 60 seconds, and the other hooks after 5. To see where hook time goes, set `BSTACK_HOOK_TIMING` to a file path: each hook appends its start, input, and exit times. A hook with no exit line was stopped by the timeout. Claude never makes a permanent change without your approval, and never edits installed plugin files. For a general QA rule, it writes a patch note in `.bstack/proposed-skill-edits/` for you to apply in this repo. To turn capture off, set `"learn": { "hook": false }` in `.bstack/config.json`. You can still run `/bstack:reflect` by hand.

## Lint checks (rules that cannot be ignored)

A rule in a skill can be ignored. A lint rule cannot.

1. Copy the config for your project to the project root as `eslint.config.mjs` (`/bstack:init` offers this):
   - Web: `plugins/bstack/lint/playwright.eslint.config.mjs`
   - Mobile: `plugins/bstack/lint/detox.eslint.config.mjs`
2. Install the packages named at the top of the config file.

The `lint-tests` hook does nothing when the project has no ESLint config.

## Develop

```
npm test
```

Hooks have no dependencies, fail open, and keep their side effects behind `isMain`. Tests use a fake HOME, data folder, and project. Change the `version` in `plugin.json` for each user-visible change.

`npm run eval` checks the router on real requests. Each case runs twice (`--runs`) and passes only if every run routes right. It sends each case in `evals/routing.jsonl` to Claude with the plugin loaded and checks the playbook and skills it picks. It costs model calls, so it is not part of `npm test`. Run it after you change `biplav-mode` or a playbook. When the router picks the wrong route in real use, add that request as a case.

`npm run eval:outputs` checks what skills write, not only where they route. It also checks that the router shows a brief only for a vague request, that `sharpen` returns a prompt and not the work, and that `review-tests` gives proof or marks a finding `unproven`. Each case in `evals/outputs.jsonl` gives a request and the patterns a good answer must (or must not) contain. Every skill that writes a plan, tests, or a report has at least one case, and two cases check that `biplav-mode` does not skip a test or loosen an assertion just because the user is in a hurry. Run it after you change any of these skills. Each case runs twice by default (`--runs`), and passes only if every run passes, because one run can be luck. Most cases also have `judge` checks for things a pattern can't see, such as wrong discount math or an invented rule: after the patterns pass, a second Claude call without the plugin grades the reply, which costs one more call per run. Add `--base main` (or any git ref) to run the old version beside the new one and see whether your change helped.

Add `--changed` to either command to run only the cases that your difference from `main` can affect. It runs everything when a shared file changed, such as a hook or an eval script. Do a run without it before a release.

`npm run eval -- --batch` sends every routing case in one call. Use it as a smoke check after a router change: the model sees the cases together, so it can miss a borderline one.

To save Claude tokens, pass an opencode model to either command, for example `npm run eval -- --model opencode/deepseek-v4.1-flash-free`. A name with a slash runs on opencode. A pass is a hint that the instructions are clear; it is not proof of how Claude behaves. Do not edit a skill only to satisfy a weaker model.

## Add a skill

1. Make `plugins/bstack/skills/<name>/SKILL.md` with `name` and `description` in the header.
2. Add the skill to the table in `biplav-mode`. If it is part of a multi-step job, add it to a playbook in `biplav-mode/playbooks/`.
3. Every time you correct the agent, ask: can a lint rule, a type, or a guard catch this? If yes, add that check. Do not only add a line to a skill.

## Credits

- bstack is inspired by [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan: a router skill, skills for rigorous agent work, and the idea that a correction should become a deterministic check.
- The self-improving loop uses ideas from public Claude Code projects such as [RoboNET/claude-lessons](https://github.com/RoboNET/claude-lessons): capture corrections with hooks, count repeated episodes, and promote them with approval.

## License

[MIT](LICENSE)
