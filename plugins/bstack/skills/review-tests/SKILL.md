---
name: review-tests
description: Adversarial review of test code or a test case table. Breaks the product in a temporary copy to prove the tests can fail, attacks the cases, and checks structure. Use when the user asks to review tests, or before you say new or largely changed automated tests are done. Not needed for a small fix to one existing test.
---

# review-tests

Find what is wrong with the tests. Do not praise. Do not edit files unless the user asks.

## Steps

1. Read `.bstack/conventions.md` if it exists. Read `test-structure`.
2. Read the tests and the test case table (if one exists). Run the tests if you can.
3. **Checklist review.** Delegate to the `bstack-reviewer` agent when more than 5 files are in scope. Do it yourself for a small scope. Check each item below. Cite `file:line` for each finding.
4. **Mutation check** (proof that the tests can fail). See the section below. If it is not possible, do the **fault injection** check instead.
5. **Attack pass.** Use the `bstack-attacker` agent, which is a different model from the reviewer. Run it in mode `code` on the tests. When a case table exists, run it again in mode `table`. Add each real escape as a finding. Check each escape yourself before you add it: drop any that the tests already catch.
6. **Prove each serious finding.** See "Proof" below.
7. Return one findings table. Then stop.

## Mutation check

Run it when the project can run the tests on this computer (no live server, no real device, no paid service).

1. Find the product source files that the tests cover. Pick at most 3 files. Do not pick test files, config files, or generated files.
2. Find the exact test command (from `package.json`, `.bstack/conventions.md`, or the CI config). It must run only the unit, component, or API tests that need no live server.
3. Run: `bstack-learn mutate --cmd "<test command>" --files "<file1>,<file2>" --max 8 --data "${CLAUDE_PLUGIN_DATA}"`
   - Give this Bash call a timeout of 600000 ms. The check stops by itself after 540 seconds (`--budget`), so it fits.
   - The command breaks the code in a temporary copy. Your real files are never changed.
   - It prints JSON: `baseline`, `mutants` (each `killed` or `survived`), and `score`.
4. Read the result:
   - `baseline` is `fail` or `timeout`: the tests do not pass before any change. Say "Mutation check not possible" and give the reason. Continue with the other steps.
   - A mutant `survived`: the tests did not notice a break at that `file:line`. Open the line. If the break changes real behavior, it is a `high` finding: "Tests pass when `<change>` at `file:line`". Name the test or case that should catch it. If the break changes nothing (for example, a dead branch), mark it `low` and say it is likely equal to the original.
   - All mutants `killed`: say the score.
   - `stopped` is set: the time budget ended the check early. Report how many mutants ran.
5. If you cannot run it, say why in one line. Never write "mutation check passed" without a run.

## Fault injection (when the mutation check is not possible)

Use it when the product is not JS or TS on this computer: a deployed app, or a backend in another language. It breaks what the app receives instead of the app's code.

- **Web tests (Playwright; with another tool, use its network stubbing the same way):** copy one spec under test to `<name>.fault.spec.ts` in the same folder. At the top, add one `test.beforeEach` that breaks a response the tests depend on, with `page.route`. Examples: `route.fulfill({ status: 500 })`, an empty list `route.fulfill({ json: [] })`, or the real response with one field removed (`route.fetch()`, then change the JSON). Run only that file. Then delete it. Never commit a `.fault.spec.ts` file.
- **Mobile tests:** only if the project already has a mock server or a mock mode. Point it at a broken response the same way. Otherwise say "fault injection not possible: no mock server".
- **API tests:** they call the server directly, so nothing can sit in between. Say "fault injection not possible: API tests hit the server". The checklist and attack pass still run.

Break at most 3 things, one at a time. Read the result like a mutant: a test that still passes against a broken response is a `high` finding: "Tests pass when `<endpoint>` returns `<break>`". If every run fails as it should, say how many breaks were caught.

## Proof

A `high` finding needs proof. Two kinds count:

- **A run:** the exact command and the output line that shows the problem. For an escape, make that one break in a temporary copy of the project (or with fault injection), run the test, and show that it still passes. Never break the real files.
- **The code itself**, only when reading it settles the question: the test has no assertion, or an approved case has no test. Quote the line, or name the missing case. A weak assertion (only visible, only a status code) is not settled by reading: it is an escape, and needs a run.

If the tests need a running app and `.bstack/conventions.md` gives a start command, start the app with it, wait until it is ready, run the proof, then stop the app you started. Never stop a process you did not start.

If you cannot prove a serious finding (for example, the tests need a server you cannot start or reach), do not drop it and do not call it `high`. Mark it `unproven`, and in its Proof cell write the break and the run that would prove it, for example "make Apply give no discount, run `npx playwright test coupon`: a pass proves it". If a run shows that the finding is wrong, drop it.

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

| # | Severity | file:line | Problem | Proof | Fix |
|---|---|---|---|---|---|

Severity: `high` = the test can pass when the product is broken (a survived mutant that changes behavior, or an escape you proved). `unproven` = it would be `high`, but you could not prove it. `medium` = flaky or hard to keep. `low` = style, or a survived mutant that likely changes nothing.

End with these lines:
- Checks run: checklist, mutation (score or "not possible: reason"), fault injection (if run: breaks caught of tried), attack (code, table).
- The count of each severity.
- The verdict `ready` or `not ready`. Say `not ready` if any `high` exists. If there is no `high` but something is `unproven`, say `ready, with N unproven` and list them, so the user can decide.

If the same problem appears in three or more places, tell the user to run `reflect` so a lint rule or guard can stop it.
