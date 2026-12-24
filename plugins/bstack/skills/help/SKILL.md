---
name: help
description: Show how to use bstack, with the commands, the normal workflows, and the status of the current project.
disable-model-invocation: true
allowed-tools: Read Bash(bstack-learn stats *) Bash(bstack-learn update status *)
---

# /bstack:help

Show the user how to use bstack. Use the text below. Keep it short. Do not add extra advice.

## Step 1: Check the project status (silent)

- Read `.bstack/config.json` in the current project.
- If it exists, run `bstack-learn stats --data "${CLAUDE_PLUGIN_DATA}"` to see how many feedback signals are pending.
- Run `bstack-learn update status --data "${CLAUDE_PLUGIN_DATA}"` to see the installed version and the newest known version.

## Step 2: Show this guide

### Status
One line:
- Not set up: "This project is not set up. Run `/bstack:init` first."
- Set up: "This project is set up. The learning loop is `on` or `off` (from `learn.hook`). N feedback signals are pending." If N is 2 or more, add: "Run `/bstack:reflect`."

### Version
One line: "bstack version X." If `newer` is `true`, add: "Version Y is available. Run `/bstack:update-bstack`."

### Start here
| Command | What it does |
|---|---|
| `/bstack:init` | Set up bstack in this project. Do this once for each project, then restart Claude Code |
| `/bstack:biplav-mode <task>` | Do any QA task. It picks the correct skill for you |
| `/bstack:sharpen <request>` | Turn a rough request into a better prompt. It does not do the task |
| `/bstack:update-bstack` | Update bstack to the newest version, then restart Claude Code |
| `/bstack:help` | Show this guide |

### Examples
```
/bstack:biplav-mode write test cases for the coupon ticket
/bstack:biplav-mode write Playwright tests for the login page
/bstack:biplav-mode fix the flaky Detox test in e2e/checkout.e2e.ts
/bstack:biplav-mode test the POST /orders endpoint
/bstack:biplav-mode write a bug report from these notes
```

### Skills you can also call directly
| Skill | Use |
|---|---|
| `/bstack:test-cases` | Requirement to a test case table. Wait for your approval before code |
| `/bstack:test-plan` | Short plan for a feature or release |
| `/bstack:exploratory-notes` | Charter, notes, and debrief for a manual session |
| `/bstack:bug-report` | Notes or a failing test to a clear bug report |
| `/bstack:repro-first` | Make a failure happen first, then fix it. Saves the proof |
| `/bstack:review-tests` | Strict review of tests. Breaks the code in a temporary copy to prove the tests can fail. Gives `ready` or `not ready` |
| `/bstack:playwright-tests` | Web tests (Playwright, TypeScript) |
| `/bstack:detox-tests` | Mobile tests (Detox, React Native) |
| `/bstack:api-tests` | API tests |
| `/bstack:test-impact` | Which tests cover a change, what to run, and what has no test |

### Normal workflow
1. New feature: `test-cases` → you approve the table → tests for the cases that you chose.
2. Small task (fix a test, add a case): ask `/bstack:biplav-mode` directly.
3. Bug found: `/bstack:bug-report`.

### Learning loop
Claude learns from your corrections, in this project only. Nothing records them automatically, so run `reflect` before you end the session.
1. Correct Claude as you normally do. Or type `learn: <lesson>`.
2. Run `/bstack:reflect`. Claude shows a table of proposals. Nothing changes before you say yes.
3. Sometimes run `/bstack:dream` to find repeated problems in old sessions, fix and revert commits, and PR review comments.

Lessons become, in this order of preference: an ESLint rule, a guard, a path-scoped rule, a playbook, a learned rule, or a convention fact. Learned files are in `.bstack/` and `.claude/`. They stay out of git, local to you.

### Fix a problem
| Problem | Do this |
|---|---|
| Commands are not found | Run `/plugin` and check that `bstack` is installed and enabled |
| Hooks do nothing | Run `/bstack:init`. Then restart Claude Code. Node 20 or newer must be in your PATH |
| Lint hook does nothing | The project needs an `eslint.config.mjs`. `/bstack:init` offers one |
| Skills use the wrong style | Open `.bstack/conventions.md` and fix the fields. It wins over the defaults |

Full documentation: the `README.md` in the bstack repository.
