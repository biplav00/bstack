# bstack

Biplav's QA workflow skills for Claude Code. It is a small version of pstack, made for testing work.

## Install

```
/plugin marketplace add biplav00/bstack
/plugin install bstack@bstack-marketplace
```

To test it before you push changes, use the local folder:

```
/plugin marketplace add ./bstack
/plugin install bstack@bstack-marketplace
```

## First step in each project

```
/bstack:init
```

It detects your test setup (Playwright, Detox, folders, existing style), asks a few questions, and writes `.bstack/conventions.md`. Skills then follow your project, not the defaults. Commit `.bstack/` so the team shares it.

## Use

```
/bstack:bstack-mode write test cases for the checkout coupon ticket
/bstack:bstack-mode write Playwright tests for the login page
/bstack:bstack-mode fix the flaky Detox test in e2e/checkout.e2e.ts
/bstack:bstack-mode test the POST /orders endpoint
/bstack:bstack-mode write a bug report from these notes
```

`bstack-mode` is the router. It reads the task and picks one skill. For a new feature it writes a test case table first and waits for your approval before it writes code.

## Skills

| Skill | Use |
|---|---|
| `init` | Set up bstack in a project. Detects the setup, writes `.bstack/` |
| `learn` | Self-improving loop. Records corrections, proposes permanent checks |
| `bstack-mode` | Router. Picks the skill and verifies the work |
| `test-cases` | Requirement to a reviewed test case table |
| `test-plan` | Short test plan for a feature or release |
| `exploratory-notes` | Charter, notes, and debrief for a manual session |
| `bug-report` | Raw notes or a failing test to a clear bug report |
| `test-structure` | Test levels, naming, test design, data, review checklist |
| `playwright-tests` | Web tests (Playwright, TypeScript) + `references/structure.md` |
| `detox-tests` | Mobile tests (Detox, React Native) + `references/structure.md` |
| `api-tests` | API tests (REST, GraphQL) + `references/structure.md` |

## Lint checks (rules that cannot be ignored)

A rule in a skill can be ignored. A lint rule cannot.

1. Copy the config for your project to the project root as `eslint.config.mjs`:
   - Web: `plugins/bstack/lint/playwright.eslint.config.mjs`
   - Mobile: `plugins/bstack/lint/detox.eslint.config.mjs`
2. Install the packages named at the top of the config file.
3. The plugin hook (`hooks/hooks.json`) runs ESLint after Claude edits a `*.spec.ts`, `*.e2e.ts`, or `*.test.ts` file. If lint fails, Claude must fix the file. The hook does nothing when the project has no ESLint config.

The hook needs `node` and `npx` in your PATH.

## Self-improving loop

```
you correct Claude ──► Stop hook sees a correction phrase ──► learn skill records a lesson
                                                                   │
        episode 1: save    episode 2: warn    episode 3: propose a permanent check
                                                                   │
                           you approve ──► lint rule | conventions.md | skill patch
```

- The hook runs only in projects with `.bstack/config.json` (made by `/bstack:init`). It uses no model call. It matches phrases from `hooks/markers.txt`. To use your own phrases (for example in Nepali), put them in `.bstack/markers.txt`.
- Lessons are files in `.bstack/lessons/`, with an index in `.bstack/LESSONS.md`.
- The skill looks for a deterministic check first (a lint rule), and writes prose only if no check is possible.
- Claude never makes a permanent change without your approval. It never edits installed plugin files. For a change to a bstack skill, it writes a patch note in `.bstack/proposed-skill-edits/` for you to apply in this repo.
- If a graduated lesson is broken again, Claude says so and proposes a stronger check.
- `/bstack:learn review` removes old and duplicate lessons.
- To turn the hook off: set `"learn": { "hook": false }` in `.bstack/config.json`. You can still run `/bstack:learn` by hand.

The design follows [RoboNET/claude-lessons](https://github.com/RoboNET/claude-lessons): a Stop hook, an episode counter, and escalation at three episodes. bstack adds the approval step and the lint-first rule.

## Add a skill

1. Make `plugins/bstack/skills/<name>/SKILL.md` with `name` and `description` in the header.
2. Add the skill to the table in `bstack-mode`.
3. Every time you correct the agent, ask: can a lint rule, a type, or a check catch this? If yes, add that check. Do not only add a line to a skill.
