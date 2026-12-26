---
name: ui-tests
user-invocable: false
description: Write or fix automated UI tests for web or mobile apps with whatever framework the project uses (browser, e2e and device tests, page or screen objects, locators, testIDs). For a failing or flaky test, start with repro-first. For a review, use review-tests.
---

# ui-tests

Before you start: for a new feature with no approved case table, use `test-cases` first. Before you say the tests are done, run `review-tests` (not needed for a small fix to one existing test). These are the gates from `biplav-mode`.

## Before you write

0. Read the `test-structure` skill.
1. Find the framework: `.bstack/conventions.md` first, then the dependencies and config files. A new project with none: ask with `AskUserQuestion`.
2. Use that tool's own API, and check its docs when unsure. Never write one framework's calls in another's tests.
3. Read its config and two or three existing tests. Copy their style.
4. Find out if the project uses page or screen objects and fixtures. Use them.
5. Find out how test data is made and how state resets.

## Locators

Use this order. Stop at the first one that works:

1. Role and accessible name, or accessibility label
2. Label, placeholder, or visible text that does not change
3. Test ID (`data-testid`, `testID`)
4. CSS or XPath only if nothing else works. Add a comment that says why.

In mobile apps a test ID is usually the most stable: use it first. If an element has no stable locator, ask to add a test ID in the app code. Keep one naming pattern, such as `<screen>.<element>`.

## Waiting

- Wait for a condition, with the framework's retrying assertion or explicit wait.
- Never use a fixed wait or sleep.

## Test design

- One behavior for each test. Give a clear name: `user can reset password with a valid email`.
- Each test must run alone and in any order.
- Log in without the UI (saved session, API, or deep link), unless login is the test.
- Do not use `if` statements in a test body.
- Do not use real accounts.

## Accessibility

Add an automated check when the user asks, or the project already has one. Ask with `AskUserQuestion` before you add a package. For a known issue, exclude only that rule, with a ticket link. Never exclude everything. The check does not replace a manual audit: say so in the report.

## Visual regression

Only when the user asks, or the project already has screenshot tests.

- Use the project's screenshot tool. Capture the smallest element that shows the change.
- Make the picture stable: fixed data, viewport or device, fonts, and time. Turn off animations and mask parts that change.
- Make baselines on the same system that CI uses.
- Ask with `AskUserQuestion` before you update a baseline.

## Flaky tests

Use `repro-first` for the runs and the evidence.

1. Run the test the "reproduce" number of times from `test-structure` (section 6a).
2. Check the trace, screenshots, or logs.
3. Find the root cause: bad locator, missing wait, shared data, animation, or an app bug.
4. Fix the cause. Do not add retries or only raise a timeout.

## Done

- Tests pass for the run count in `test-structure` (section 6a).
- The project's linter and formatter pass on the changed files.
- No fixed waits, focused tests, or debug logs.
- Report the run command.
