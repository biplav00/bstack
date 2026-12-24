---
name: test-impact
description: Find which tests cover a code change, which to run, and which changed behavior has no test. Use when the user asks what to test or run for a PR, a diff, a branch, or a release, or for regression scope. Not for writing new tests.
---

# test-impact

Map a change to the tests that cover it. Say what to run, and what has no test.

## Steps

1. **Get the change.** If the base is not clear, ask with `AskUserQuestion` and give the likely branches as options. Run `git diff --name-only <base>...HEAD`, then read the diff of each product file. Done when you list the changed files and, for each one, the behavior that changed in one line.
2. **Ask the runner first.** It is faster and more exact than a search:
   - Playwright 1.46 or newer: `npx playwright test --only-changed=<base> --list`.
   - Jest (also Detox and most API suites): `npx jest --changedSince=<base> --listTests`, or `npx jest --findRelatedTests <files> --listTests`.
   These follow imports, so they find unit and component tests. End-to-end tests often do not import the product code, so do step 3 as well.
3. **Search for the rest.** For each changed behavior, search the test folders for what end-to-end tests use instead of imports: the route or URL, the API endpoint, `testID` and `data-testid` values, visible text and labels, and the page object or screen that wraps the changed screen. Done when every changed behavior has a list of tests, or "none".
4. **Check the gaps.** A changed behavior with no test is a gap. If a case table exists, name the case IDs that cover it. Done when each gap has a suggested case in one line.
5. **Report.** Use the format below. Then stop. To write tests for the gaps, use the `new-feature` playbook of `biplav-mode`.

## Report format

| Changed behavior | File | Tests that cover it | How found |
|---|---|---|---|
| Coupon total rounds down | `src/cart/total.ts` | `cart.spec.ts` "applies a 10% coupon" | `--only-changed`, endpoint search |
| New "remove coupon" button | `src/cart/Coupon.tsx` | none: gap | search: no test uses `remove-coupon` |

Then:

- **Run:** the exact command for the covering tests (`npx playwright test <files>` or `--grep`).
- **Gaps:** each behavior with no test, and the case to add.
- **Not checked:** what this search cannot see, for example config, feature flags, or a backend in another repository.

## Rules

- Never say "no tests are affected" from a search alone. Say what you searched for.
- A shared file (a page object, a fixture, an API client) affects every test that uses it. List them, or give their count and the command.
