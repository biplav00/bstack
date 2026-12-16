---
name: detox-tests
description: Write, fix, or review Detox end-to-end tests for React Native mobile apps. Use for mobile flows, flaky Detox tests, and testID problems.
---

# detox-tests

## Before you write

0. Read the `test-structure` skill. If the project has no layout yet, read `references/structure.md` in this skill (folders, screen objects, testID convention, state reset, config).
1. Read `.detoxrc.js` (or `.detoxrc.json`) and the existing tests in `e2e/`. Copy their style.
2. Find out which configuration to use (iOS simulator or Android emulator).
3. Find out how the app resets state between tests.

## Matchers

- Use `by.id('...')` with a `testID`. This is the most stable matcher.
- If the element has no `testID`, ask to add one in the app code. Do not use `by.text` for text that changes.
- Use `by.label` for accessibility labels only when they are stable.

## Waiting

- Detox waits for the app to be idle. Do not add `sleep`.
- If an element appears late, use `waitFor(element(...)).toBeVisible().withTimeout(5000)`.
- If Detox never becomes idle, look for endless animations, timers, or network polling. Use `device.disableSynchronization()` only for a short step, and enable it again after.

## Test design

- One user flow for each test. Give a clear name.
- Use `device.launchApp({ newInstance: true })` or a state reset in `beforeEach`.
- Do not depend on the order of tests.
- Mock or seed backend data. Do not use real accounts.

## Flaky tests

1. Run the test 5 times on a clean emulator or simulator.
2. Check the artifacts: screenshots, logs, and videos.
3. Find the root cause: missing `testID`, animation, state leak, or slow backend.
4. Fix the cause. Do not only increase the timeout.

## Done

- Tests pass 3 times in a row.
- No `sleep`. No `.only`.
- Report the build command and the test command.
