---
name: init
description: Set up bstack in the current project. Detects the test setup, writes .bstack/conventions.md, adds the lint config, and turns on the learning hook. Use when the user types /bstack:init or starts QA work in a project that has no .bstack folder.
---

# init

Set up bstack for the project in the current folder. Do the steps in order. Do not change test code in this skill.

## Step 1: Detect

Run the detector:

```
node "${CLAUDE_PLUGIN_ROOT}/skills/init/scripts/detect.mjs" "$PWD"
```

Read the JSON. It tells you the target (web, mobile, API), tools, config files, test folders, layout folders, and usage signals.

If `bstack.initialized` is true, tell the user bstack is already set up. Ask if they want to re-run. If yes, keep the existing `.bstack/lessons/` folder and the `bstack:lessons` block in `conventions.md`.

If `target` is `unknown` and there are no test files, this is a new project. Say so, and use the defaults in the `references/structure.md` of the target skill after you ask the user which target they need.

## Step 2: Ask only what you cannot detect

Ask in ONE message. Skip any question that the detector already answered.

1. Page or screen objects: do you use them? (If the detector found a pages or screens folder, do not ask.)
2. How is test data made: API, database, UI, or seeded?
3. Where do test cases and bugs live (Jira, TestRail, a sheet, Markdown in the repo)?
4. Which environment must tests run against, and how do you get the test accounts?

Give a default for each question so the user can answer "yes" or "default".

## Step 3: Write `.bstack/`

Create these files:

- `.bstack/conventions.md`: copy `templates/conventions.md` from this skill, and fill every field from the detector and the answers. Keep `<...>` only for facts that are really unknown. Do not write secrets.
- `.bstack/config.json`:
  ```json
  { "version": 1, "learn": { "hook": true } }
  ```
- `.bstack/lessons/` (an empty folder with a `.gitkeep` file).
- `.bstack/LESSONS.md` with the header `# Lessons index` and one blank line.

Do not write code or run installs in this step.

## Step 4: Connect

1. **CLAUDE.md**: add this block to the project `CLAUDE.md` (create the file if missing). If the block exists, replace it.
   ```
   <!-- bstack:begin -->
   For QA work, read `.bstack/conventions.md` first. Use `/bstack:bstack-mode` to start a QA task.
   When the user corrects you on test work, use the `learn` skill.
   <!-- bstack:end -->
   ```
2. **.gitignore**: add `.bstack/state/` if it is not there. Keep `.bstack/` itself in git so the team shares the lessons.
3. **Lint**: if the project has no ESLint config (`configs.eslint` and `configs.eslintLegacy` are empty):
   - Web target: offer to copy `${CLAUDE_PLUGIN_ROOT}/lint/playwright.eslint.config.mjs` to `eslint.config.mjs`.
   - Mobile target: offer to copy `${CLAUDE_PLUGIN_ROOT}/lint/detox.eslint.config.mjs`.
   - Name the packages to install (at the top of the config file) and the install command for the detected package manager. Run the install only after the user says yes.
   - If the project already has an ESLint config, do not replace it. Show the rules from the bstack config that are missing and ask before you add them.

## Step 5: Report

Write a short summary:

- What you detected (target, tools, number of test files).
- Files you made or changed.
- What the user must do next (install packages, commit `.bstack/`).
- The first command to try: `/bstack:bstack-mode <task>`.

## Rules

- Do not guess a fact. If the detector and the user disagree, use the user's answer.
- Do not delete or rewrite existing test files, configs, or `CLAUDE.md` text outside the bstack block.
- Never write secrets, tokens, or real account data into `.bstack/`.
