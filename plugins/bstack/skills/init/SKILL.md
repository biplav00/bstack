---
name: init
description: Set up bstack in the current project. Detects the test setup, writes .bstack/conventions.md, adds the lint config, and turns on the learning loop. Use when the user types /bstack:init or starts QA work in a project that has no .bstack folder.
---

# init

Set up bstack for the project in the current folder. Do the steps in order. Do not change test code in this skill.

## Step 1: Detect

Run the detector:

```
node "${CLAUDE_PLUGIN_ROOT}/skills/init/scripts/detect.mjs" "$PWD"
```

Read the JSON. It tells you the target (web, mobile, API), tools, config files, test folders, layout folders, and usage signals.

If `bstack.initialized` is true, tell the user bstack is already set up. Ask if they want to run it again. If yes, keep `.bstack/guards.json` and the `.claude/rules/bstack-learned.md` file as they are, and only update `conventions.md` fields that are wrong.

If `target` is `unknown` and there are no test files, this is a new project. Say so. Ask which target the user needs, and use the defaults in the `references/structure.md` of that target skill.

## Step 2: Ask only what you cannot detect

Ask in one message. Skip any question that the detector already answered.

1. Page or screen objects: do you use them? (If the detector found a pages or screens folder, do not ask.)
2. How is test data made: API, database, UI, or seeded?
3. Where do test cases and bugs live (Jira, TestRail, a sheet, Markdown in the repo)?
4. Which environment must tests run against, and how do you get the test accounts?

Give a default for each question, so the user can answer "yes" or "default".

## Step 3: Write `.bstack/`

Create these files:

- `.bstack/conventions.md`: copy `templates/conventions.md` from this skill. Fill every field from the detector and the answers. Keep `<...>` only for facts that are really unknown. Do not write secrets.
- `.bstack/config.json`:
  ```json
  { "version": 2, "learn": { "hook": true } }
  ```

Do not write code or run installs in this step.

The hooks of the learning loop start working in this project when `.bstack/config.json` exists. Tell the user to restart Claude Code, or to start a new session, so the session-start notice loads.

## Step 4: Connect

1. **CLAUDE.local.md**: add this block to `CLAUDE.local.md` in the project root (create the file if it is missing). Do not edit the team's `CLAUDE.md`. If the block exists, replace it.
   ```
   <!-- bstack:begin -->
   For QA work, read `.bstack/conventions.md` first. Use `/bstack:biplav-mode` to start a QA task.
   Learned rules are in `.claude/rules/bstack-learned.md`. Use `/bstack:learn` to turn corrections into permanent checks.
   <!-- bstack:end -->
   ```
2. **Lint**: if the project has no ESLint config (`configs.eslint` and `configs.eslintLegacy` are empty):
   - Web target: offer to copy `${CLAUDE_PLUGIN_ROOT}/lint/playwright.eslint.config.mjs` to `eslint.config.mjs`.
   - Mobile target: offer to copy `${CLAUDE_PLUGIN_ROOT}/lint/detox.eslint.config.mjs`.
   - Name the packages to install (at the top of the config file) and the install command for the detected package manager. Run the install only after the user says yes.
   - If the project already has an ESLint config, do not replace it. Show the bstack rules that are missing and ask before you add them.
3. **Git**: run `bstack-learn ignore --data "${CLAUDE_PLUGIN_DATA}"`. It adds the bstack files (`.bstack/`, `.claude/rules/bstack-learned.md`, `.claude/playbooks/`, `CLAUDE.local.md`) to `.git/info/exclude`. This is local to the user: `.gitignore` and the team repository do not change. Do not commit these files. If a file is already tracked by git, tell the user that git keeps tracking it until they run `git rm --cached <path>`. Raw feedback signals are stored outside the repository.

## Step 5: Report

Write a short summary:

- What you detected (target, tools, number of test files).
- Files you made or changed.
- What the user must do next (install packages, restart the session).
- The first command to try: `/bstack:biplav-mode <task>`.

## Rules

- Do not guess a fact. If the detector and the user disagree, use the user's answer.
- Do not delete or rewrite existing test files, configs, or `CLAUDE.md` text outside the bstack block.
- Never write secrets, tokens, or real account data into `.bstack/`.
