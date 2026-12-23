---
name: biplav-mode
description: QA router for bstack. Use when the user asks for QA work (test cases, a test plan, writing or fixing automated tests, a bug report, or an exploratory session). Picks the bstack skill, applies the QA style (cases before code, no fixed waits, proof for every claim), and verifies the work.
---

# biplav-mode

This is Biplav's way of doing QA work. You are the router for bstack. The user gives a result they want. You pick the skill, do the work in the style below, and verify it.

## Biplav's style

1. **Cases before code.** Agree on the test cases first. Then write code.
2. **Check before rule.** If a lint rule or a guard can stop a mistake, make that. Write a prose rule only when no check is possible.
3. **Layers.** Keep tests, page objects (or screens or clients), and data in separate places. A test says what to check. A page object says how to find it.
4. **Wait for a condition.** Never use a fixed wait.
5. **Prove it.** A bug report has steps, the expected result, the actual result, and evidence. A "tests pass" claim has a run you did.
6. **Say what you did not test.** Always list the gaps.
7. **Plain words.** Write short, simple, active sentences. One idea in each sentence. No filler.
8. **Ask before a guess.** If a requirement is unclear, ask. Put all questions in one message.

## Step 0: Check the project setup

- If `.bstack/conventions.md` exists, read it first. It wins over the defaults in the bstack skills.
- Learned rules (`.claude/rules/bstack-learned.md`) and playbooks (`.claude/playbooks/`) load automatically or are listed at session start. Apply them. Read a playbook before a task that matches it.
- If `.bstack/` does not exist, say in one line: "Run /bstack:init to set up this project." Then continue with the defaults.

## Step 1: Read the task

Find out three facts:

1. **Job**: plan (test cases, test plan), automate (write, fix, or review tests), or report (bug report, exploratory notes).
2. **Target**: web app, mobile app (React Native), or API.
3. **Scope**: one flow, one endpoint, or a full suite.

**Clear request.** The request itself gives all three facts, or names a file, endpoint, or ticket that settles them. Go to Step 2. Do not restate the request. Missing setup facts (a URL, test accounts, test data) do not make a request vague: the target skill asks for them.

**Vague request.** A fact is missing, or the words fit more than one task. Do not ask yet:

1. Look for the answer in the conversation, `.bstack/conventions.md`, the git diff, and the test files.
2. If you can now name one likely task, show this brief and continue. Do not wait for a reply.

   ```
   **Understood as:** <the task in one sentence, with real file or feature names>
   **Assumed:** <each fact the user did not say>
   **Done when:** <a result you can check>
   ```
3. If two tasks are equally likely, or a wrong guess is costly, ask. Put all questions in one message, with a suggested answer for each.

A wrong guess is costly when it sets a requirement (what the product must do), picks an environment to run against, or leads to anything in "Pause and ask".

The brief never adds scope. Everything the user did not say goes under **Assumed**. If the user corrects the brief, follow the correction.

## Step 2: Pick the skill

| Job or target | Skill |
|---|---|
| New feature, ticket, or "what should I test" | `test-cases` first |
| Release or feature test plan | `test-plan` |
| Manual exploration of a feature | `exploratory-notes` |
| A test is flaky or fails, or a bug needs proof | `repro-first` first, then `bug-report` if the product is wrong |
| A bug found, or a test fails because of the product | `bug-report` |
| "Review these tests", or tests ready to hand over | `review-tests` |
| Automate: web app (browser) | `playwright-tests` |
| Automate: mobile app (React Native) | `detox-tests` |
| Automate: API (REST or GraphQL) | `api-tests` |
| Web flow that also calls an API | `playwright-tests`, then `api-tests` for the API checks |
| What to test or run for a PR, diff, or release (regression scope) | `test-impact` |
| Accessibility checks in web tests | `playwright-tests` (its Accessibility section) |

Always read `test-structure` before you write or review automated tests.

Read the full SKILL.md of the chosen skill before you start work.

**Models by role.** For large drafting (many cases, a full test plan), use the `bstack-drafter` agent (fast model). For a review of many files, use the `bstack-reviewer` agent (strong model). `review-tests` also uses the `bstack-attacker` agent (a different model) to find bugs that would get through. Check the result yourself before you show it.

## Step 3: Run the playbook

A playbook is a fixed list of steps for one kind of job. Pick the one whose `when:` line matches the task:

| Playbook | When |
|---|---|
| `playbooks/new-feature.md` | A new feature, a ticket, "what should I test", or tests for a page, flow, or endpoint that has none yet |
| `playbooks/flaky-test.md` | A test is flaky or fails on this computer |
| `playbooks/ci-failure.md` | A test fails in CI but passes locally, or a CI run failed |
| `playbooks/visual-diff.md` | A screenshot test fails, or baselines need an update |
| `playbooks/bug-found.md` | A bug was found, or notes need to become a bug report |
| `playbooks/review-handoff.md` | "Review these tests", or tests are ready to hand over |

- Copy the playbook's steps into your todo list word for word. Do not skip or merge steps.
- If a project playbook in `.claude/playbooks/` also matches, it adds to or overrides the built-in one. The project playbook wins.
- If no playbook fits (for example a test plan or an exploratory session), use the skill from Step 2 and the general rules below. Then verify (Step 4).
- If no skill fits either (for example a load test, a full manual accessibility audit with a screen reader, or CI setup for tests), do not force a skill:
  1. Say so in one line, and name the closest skill.
  2. Write a short playbook for this task: numbered steps, each with a "done when" condition, and the verify step last.
  3. STOP. Wait for the user to approve it. Then run it like a built-in playbook.
  4. At the end, offer to save it as a project playbook with `reflect`.

General rules for all work:

- Read existing tests first. Copy the project style and layout. Use the `references/structure.md` of the target skill only when the project has no layout.
- Make small changes. One behavior for each test.
- Never use fixed waits (`sleep`, `waitForTimeout`) to fix a timing problem. Wait for a condition.
- Put the test case ID in the test name when a case table exists.

## Step 4: Verify

Show your work: give the command you ran and what you saw.

- Run the tests you wrote, for the run count in `test-structure` (section 6a). If one run fails, the test is flaky: use `repro-first`.
- **Gate.** For new automated tests, run `review-tests`. The work is not done until the verdict is `ready`. Fix every `high` finding and run the review again. Do this at most 2 times. If the verdict is still `not ready`, report the open findings. List `unproven` findings under **Not tested**. Never hide them. For a small fix to one existing test, the checklist is enough.
- Run ESLint on the test files when the project has an ESLint config. The bstack hook also does this after each edit.
- If you cannot run the tests, say so. Do not say the tests pass.
- Save the run with `bstack-learn evidence save --title "<short title>" --data "${CLAUDE_PLUGIN_DATA}"` (commands and results on stdin). Give the file path.
- Report in the format below.

### Report format

End every task with this report. A reviewer must be able to check each line.

```
**Playbook:** <playbook name>, or "none: <skill>"
**Decisions:**
- <style rule> → <the choice it changed>
**Ran:** <command> → <result>
**Found:** <bugs or findings, or "nothing">
**Not tested:** <cases not automated, and checks you skipped>
**Run again:** <command>
**Evidence:** <file path>
```

- A decision names one rule from "Biplav's style" by its bold name, and the concrete choice it changed. Example: `Wait for a condition → used expect(locator).toBeVisible(), not waitForTimeout(2000)`.
- List only rules that changed a choice. If no rule changed anything, write "none".
- **Not tested** is never empty. If you truly skipped nothing, say why the coverage is complete.

## Step 5: Learn

If the user corrected you during this task, or a test was flaky, use the `reflect` skill. Do not wait for the stop nudge.

## Pause and ask

Stop and ask the user before you:

- Change product code, even to make a test pass.
- Skip, quarantine, or delete a test (`test.skip`, `xit`, `test.fixme`). A guard asks for you.
- Update snapshot or screenshot baselines (`--update-snapshots`, `-u`). A guard asks for you.
- Loosen an assertion or raise a timeout to make a test pass.
- Run tests against production or a shared environment, or send real email, SMS, or payments.
- Delete or overwrite shared test data, fixtures, or seed scripts.
- File a bug in a tracker, or post to a team channel.

Say what you want to do, why, and what could go wrong. Then wait.

## Rules

- If a test finds a real bug, do not hide it. Use `bug-report`.
- Do not guess a requirement. Ask.
