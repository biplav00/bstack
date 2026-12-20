---
name: test-structure
user-invocable: false
description: Shared reference for the bstack test skills (test levels, naming, case design, test data, tags, independence, and a review checklist). The test skills read it themselves. Use it directly only when the user asks about test design in general.
---

# test-structure

Rules that apply to web, mobile, and API tests. Target-specific layouts are in the `references/structure.md` file of each target skill.

## 1. Choose the test level

Test at the lowest level that can find the bug.

| Level | Use for | Do not use for |
|---|---|---|
| API | Business rules, validation, auth, data errors, many input combinations | Layout, browser behavior |
| UI (web or mobile) | Critical user flows, navigation, forms, anything the user sees | Every input combination |
| Manual | New features, exploratory testing, visual checks, one-time checks | Flows that run at every release |

- Many API tests, fewer UI tests, a small set of end-to-end flows.
- If an API test can check the rule, do not repeat it in a UI test.
- Automate a test when it runs often, is stable, and has a clear expected result.

## 2. Design the test cases first

Write the cases as a list before you write code. For each input, use these techniques:

| Technique | Use | Example (age field, valid 18 to 60) |
|---|---|---|
| Equivalence classes | One test for each class | below 18, 18 to 60, above 60 |
| Boundary values | Test the edges | 17, 18, 60, 61 |
| Negative cases | Wrong type, empty, too long, special characters | `abc`, empty, `-1` |
| State transitions | Each valid and invalid move | draft → submitted → approved; approved → draft is not allowed |
| Permissions | Each role | admin, member, guest, no login |

Give each case a priority:

- **P0** (`@smoke`): the product is broken if it fails. Run on every commit.
- **P1** (`@regression`): core features. Run before release.
- **P2**: edge cases. Run nightly.

## 3. Name tests

- The file name is the feature: `password-reset.spec.ts`.
- The `describe` block is the feature or the screen: `describe('Password reset')`.
- The test name is a behavior and a condition: `user can reset password with a valid email`, `shows an error when the email is not registered`.
- Do not use `test1`, `works`, or `should work correctly`.
- The name must tell the reader what broke, without opening the code.

## 4. Structure each test: Arrange, Act, Assert

1. **Arrange**: create the data and open the start state.
2. **Act**: do the one action under test.
3. **Assert**: check the result the user can see (or the API response).

Rules:

- One behavior for each test. Many assertions are fine if they check the same behavior.
- Assert the result, not the steps. Do not assert that a click happened.
- Do not put `if`, `for`, or `try/catch` in a test body.
- Put repeated setup in a fixture or helper, not in copy and paste.

## 5. Test data

- Each test makes its own data. Never depend on another test.
- Make data through the API or database, not through the UI. It is faster and more stable.
- Use unique values: `user+${Date.now()}@example.com`. Use a factory function.
- Clean up after the test, or use a data set that is safe to leave.
- Do not use real customer data. Do not put secrets in code. Read them from environment variables.
- Static data (countries, plans) goes in a `data/` file. Dynamic data goes in factories.

## 6. Independence

- Each test passes alone, in any order, and in parallel.
- A test must not need a clean database. It must create what it needs.
- Shared state (a logged-in user, a seeded record) is read-only. If a test changes it, make a new copy.

## 6a. Run counts

Other skills link here. Do not copy these numbers into them.

| Goal | Runs |
|---|---|
| Call a new or changed test done | 3 in a row, all pass |
| Reproduce a flaky test | 10 (5 on a mobile device). Record the failure rate: failed runs ÷ runs |
| Prove a flaky fix | 3 ÷ failure rate, rounded up, all pass. Example: 3 of 10 failed → 10 runs. 1 of 10 failed → 30 runs |

- Why: 3 green runs do not prove a fix. If a test fails 1 run in 10 and the fix did nothing, 3 runs still all pass 73% of the time. 3 ÷ rate runs bring that under 5%.
- If the reproduction found no failure, you cannot prove a fix with runs. Say so, and do not claim the test is fixed.
- If the runs cost too much (for example 30 runs on a device), run what you can and report the confidence: "20 of 20 passed; a 1-in-10 failure would still pass 20 runs 12% of the time."
- Playwright: `--repeat-each=N`. Jest or Detox: a shell loop.

## 7. Failure must be clear

- A failed test must show: what the app did, what it must do, and where.
- Use specific assertions: `toHaveText('Saved')`, not `toBeTruthy()`.
- Keep screenshots, traces, and logs for failed tests only.

## 8. Review checklist

Check each item before you finish:

- [ ] The test is at the correct level (API or UI).
- [ ] The name describes a behavior and a condition.
- [ ] One behavior, in Arrange, Act, Assert order.
- [ ] The test makes and cleans its own data.
- [ ] The test passes alone and in parallel, for the run count in section 6a.
- [ ] No fixed waits, no `.only`, no `.skip` without a ticket, no logs.
- [ ] No hard-coded URLs, secrets, or IDs.
- [ ] The assertion is specific and checks the user-visible result.
- [ ] A tag is set (`@smoke`, `@regression`).

## 9. Anti-patterns

| Problem | Fix |
|---|---|
| Test depends on another test | Make the data in the test |
| One long test for the whole product | Split by behavior |
| Same login steps in every test | Saved login state or API login |
| `sleep(5000)` | Wait for a condition |
| Assertion on internal state | Assert what the user sees |
| Retry to hide a flaky test | Find and fix the root cause |
| Locator copied from DevTools (`div > div:nth-child(3)`) | Role, label, or `testID` |
