---
name: review-tests
description: Adversarial review of test code or a test case table. Finds weak assertions, flaky waits, missing negative cases, and bad structure. Use when the user asks to review tests, or before you say automated tests are done.
---

# review-tests

Find what is wrong with the tests. Do not praise. Do not edit files unless the user asks.

## Steps

1. Read `.bstack/conventions.md` if it exists. Read `test-structure`.
2. Read the tests and the test case table (if one exists). Run the tests if you can.
3. Delegate the review to the `bstack-reviewer` agent when more than 5 files are in scope. Do the review yourself for a small scope.
4. Check each item below. Cite `file:line` for each finding.
5. Return the findings table. Then stop.

## Checklist

| Area | Ask |
|---|---|
| Assertion | Can this test pass when the feature is broken? (no assertion, `toBeTruthy` on an object, only a status code) |
| Name | Does the name say the behavior and hold the case ID? |
| Waits | Any `sleep`, `waitForTimeout`, or fixed delay? |
| Selectors | Do they use role, label, test ID, or accessibility ID? Any long CSS or XPath chain? |
| Data | Does the test depend on another test, on order, or on shared data? |
| Negative cases | Is there a test for invalid input, no permission, and empty state? |
| Layers | Are locators in page objects (or screens, or clients)? Any assertion hidden in a page object? |
| Cleanup | Does the test leave data or state behind? |
| Coverage | Is any case with `Automate = Yes` missing a test? Is any test missing from the table? |
| Focus | Any `.only` or `.skip` without a reason? |

## Output

| # | Severity | file:line | Problem | Fix |
|---|---|---|---|---|

Severity: `high` = the test can pass when the product is broken. `medium` = flaky or hard to keep. `low` = style.

End with one line: the count of each severity, and the verdict `ready` or `not ready`. Say `not ready` if any `high` exists.

If the same problem appears in three or more places, tell the user to run `learn` so a lint rule or guard can stop it.
