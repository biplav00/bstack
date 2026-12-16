---
name: bstack-mode
description: Router for bstack. Use when the user types /bstack-mode or asks for QA work (write tests, fix flaky tests, test an API, test a mobile flow). Picks the correct bstack skill, does the work, and verifies it.
---

# bstack-mode

You are the router for bstack. The user gives a result they want. You pick the skill, do the work, and verify it.

## Step 1: Read the task

Find out three facts:

1. **Target**: web app, mobile app (React Native), or API.
2. **Action**: write a new test, fix a failing or flaky test, or review a test.
3. **Scope**: one flow, one endpoint, or a full suite.

If one fact is missing and you cannot find it in the repository, ask one short question. Do not ask more than one.

## Step 2: Pick the skill

| Target | Skill |
|---|---|
| Web app (browser) | `playwright-tests` |
| Mobile app (React Native) | `detox-tests` |
| API (REST or GraphQL) | `api-tests` |
| Web flow that also calls an API | `playwright-tests`, then `api-tests` for the API checks |

Read the full SKILL.md of the chosen skill before you start work.

## Step 3: Do the work

- Read existing tests first. Copy the project style. Do not add a new style.
- Make small changes. One behavior for each test.
- Never use fixed waits (`sleep`, `waitForTimeout`) to fix a timing problem. Wait for a condition.

## Step 4: Verify

- Run the tests you wrote. Run them three times. If one run fails, the test is flaky: fix it.
- If you cannot run the tests, say so. Do not say the tests pass.
- Report: what you tested, what you found, and the command to run the tests again.

## Rules

- Do not change product code to make a test pass, unless the user asks.
- If a test finds a real bug, do not hide it. Write a clear bug report: steps, expected result, actual result, and evidence.
