---
name: playwright-tests
user-invocable: false
description: Write or fix Playwright tests in TypeScript for web apps (browser, UI, and e2e tests, .spec.ts files, page objects, and locators). For a failing or flaky test, start with repro-first. For a review, use review-tests.
---

# playwright-tests

Before you start: for a new feature with no approved case table, use `test-cases` first. Before you say the tests are done, run `review-tests` (not needed for a small fix to one existing test). These are the gates from `biplav-mode`.

## Before you write

0. Read the `test-structure` skill. If the project has no layout yet, read `references/structure.md` in this skill (folders, page objects, fixtures, config).
1. Read `playwright.config.ts` and two or three existing tests. Copy their style.
2. Find out if the project uses page objects or fixtures. Use them.
3. Find out how test data is made. Do not depend on data that another test makes.

## Locators

Use this order. Stop at the first one that works:

1. `getByRole` with an accessible name
2. `getByLabel`, `getByPlaceholder`, `getByText`
3. `getByTestId`
4. CSS or XPath only if nothing else works. Add a comment that says why.

## Waiting

- Use web-first assertions: `await expect(locator).toBeVisible()`. They retry.
- Do not use `waitForTimeout`.
- Wait for a network response only when the test depends on it: `page.waitForResponse`.

## Test design

- One behavior for each test. Give a clear name: `user can reset password with a valid email`.
- Each test must run alone and in any order.
- Log in with a saved `storageState`, not through the UI, unless login is the test.
- Put steps in `test.step` when a test is long.
- Do not use `if` statements in a test body.

## Accessibility

Add an automated check when the user asks for accessibility tests, or the project already uses `@axe-core/playwright`. It finds common problems (contrast, missing labels, wrong roles), not all of them. It does not replace a manual audit: say so in the report.

```ts
import AxeBuilder from '@axe-core/playwright';

test('checkout page has no WCAG A or AA violations', async ({ page }) => {
  await page.goto('/checkout');
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(violations).toEqual([]);
});
```

- One check for each page or state (an open dialog, an error state), not one for each test.
- If the package is not installed, ask with `AskUserQuestion` before you add it.
- If a violation is a known issue, exclude only that rule with `.disableRules(['<id>'])` and a ticket link in a comment. Never exclude everything.

## Flaky tests

Use `repro-first` for the runs and the evidence. The Playwright steps:

1. Run the test the "reproduce" number of times from `test-structure` (section 6a): `npx playwright test <file> --repeat-each=10`.
2. Open the trace: `npx playwright show-trace`.
3. Find the root cause: bad locator, missing wait, shared data, or an app bug.
4. Fix the cause. Do not add retries to hide it.

## Done

- Tests pass for the run count in `test-structure` (section 6a).
- No `waitForTimeout`. No `.only`. No `console.log`.
- Report the run command.
