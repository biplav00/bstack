# Example: web tests with Playwright

Two walkthroughs for a small web shop:

- [Part A: start to finish](#part-a-start-to-finish). There are no tests yet.
- [Part B: start mid-project](#part-b-start-mid-project). The project already has tests, and some of them fail.

The commands and stops are how bstack works. The app, the numbers, and Claude's replies are made up, and yours will look different. For the reference, see the [router guide](../biplav-mode.md).

## Part A: start to finish

### A1. Create the project

bstack does not install Playwright for you. Do it first, so that `/bstack:init` can detect it:

```
npm init playwright@latest
```

Choose TypeScript and the `tests` folder. Delete the sample test that it makes.

### A2. Set up bstack

```
/bstack:init
```

It detects a web project and asks what it cannot find. Example answers:

> 1. Page objects: yes.
> 2. Test data: through the API.
> 3. Test cases: Markdown in the repo. Bugs: Jira.
> 4. Environment: https://staging.shop.example. I put the test account in `.env`.

Say yes to the lint config and to the packages it needs. Then restart Claude Code.

Create `.env` yourself, with `BASE_URL` and the test account, and make sure that your Playwright config loads it. A guard stops Claude from writing `.env` files.

### A3. Write the first tests

Start with one important flow, not the whole app:

```
/bstack:biplav-mode test the login page. Users log in with email and password.
A wrong password shows "Invalid email or password". After 5 wrong tries the account is locked for 15 minutes.
This is a new project, so also make the folders, the page object, and the fixtures.
```

It runs the `new-feature` playbook, shows the case table, and **stops**:

| ID | Title | Priority | Level | Automate |
|---|---|---|---|---|
| TC-001 | User can log in with valid credentials | P0 | UI | Yes |
| TC-002 | Login rejects a wrong password | P1 | UI | Yes |
| TC-003 | Login rejects an empty email | P1 | UI | Yes |
| TC-004 | Account is locked after the 5th wrong try | P1 | API | Yes |
| TC-005 | Account opens again after 15 minutes | P2 | API | Later |

> Open question: does a correct login reset the count of wrong tries?

Answer the question and approve in one message:

```
Yes, a correct login resets the count. Add a case for it. Approved.
```

It writes the code in this layout:

```
tests/e2e/login/login.spec.ts
pages/login.page.ts
fixtures/index.ts
data/factories.ts
```

### A4. Let it verify

You do nothing here. It runs the new tests 3 times and starts the review gate.

The tests need a live site, so the mutation check cannot run. The review breaks a network response instead, for example it makes the login call return a 500 error, and expects the test to fail. If a test still passes, that is a `high` finding. It fixes the test and reviews again.

### A5. Read the report

```
**Playbook:** new-feature
**Decisions:**
- Layers → put the login locators in pages/login.page.ts
- Wait for a condition → waited for the dashboard URL, not a fixed time
**Ran:** npx playwright test login --repeat-each=3 → 15 passed
**Found:** nothing
**Not tested:** TC-005 (needs a way to move the clock), other browsers
**Run again:** npx playwright test login
**Evidence:** .../evidence/login.md
```

Read **Not tested** first. Then commit the tests yourself, or ask Claude to do it.

### A6. Add the next features

Do A3 to A5 again for each feature. The second time is faster, because the folders and fixtures exist.

```
/bstack:biplav-mode write tests for the cart: add, change quantity, remove. Rules: 1 to 10 of each item.
```

### A7. Run the tests in CI

No bstack skill covers CI setup, so the router says so, writes a short playbook, and **stops** for your approval:

```
/bstack:biplav-mode set up a GitHub Actions job that runs the @smoke tests on each pull request.
Upload the Playwright report and the traces.
```

Keep the upload step. The `ci-failure` playbook needs those files later.

### A8. Plan the release

```
/bstack:biplav-mode write a test plan for release 1.0: login, cart, and checkout
```

**You now have** a test project with a clear layout, a lint check, tests with case IDs, a CI job, and a test plan.

## Part B: start mid-project

You join a project with 60 Playwright tests. The style is not the bstack style, and CI is red.

### B1. Set up bstack without changing the project

```
/bstack:init
```

It detects the folders, the scripts, and the style that the tests already use. It does not change your tests, the team's `CLAUDE.md`, or `.gitignore`. Its own files stay out of git, so your team does not see them.

Then open `.bstack/conventions.md` and check it. **This is the most important step mid-project.** The file wins over the bstack defaults, so it stops Claude from bringing in a second style. For example:

```
- Page objects: none, fixtures and helpers only
- Test names: "should <result> when <condition>"
```

If the project has its own ESLint config, `/bstack:init` shows the missing rules and asks before it adds them. The lint hook checks each test file that Claude edits, and it checks the whole file, so old problems in that file can appear too.

### B2. Get CI green

Fix the red build first. New tests are hard to trust while old ones fail.

```
/bstack:biplav-mode the checkout test fails in CI but passes on my machine. The PR is #212
```

The `ci-failure` playbook gets the log and the trace, and compares CI with your computer:

> CI runs 4 workers. Your computer ran 1. Two tests use the same user, so one test empties the cart of the other. I reproduced it with `--workers=4`: 3 of 10 runs failed.

It gives each test its own user, then runs the test 10 times (3 ÷ 0.3), because the failure rate was 3 of 10.

### B3. Fix a screenshot test

```
/bstack:biplav-mode the header screenshot test fails after the redesign
```

The `visual-diff` playbook labels each diff and **stops** before it changes a baseline:

> 1. New logo: intended change, from the redesign ticket.
> 2. "Cart" text is cut off at 375 px: bug.
> 3. The date in the footer: noise. I masked it.
>
> Update the baseline for the logo only?

Answer `yes, only the logo`. The cut-off text becomes a bug report.

### B4. Find out what a change needs

```
/bstack:biplav-mode which tests should I run for this branch? The base is main
```

`test-impact` gives you the command to run, and the changed behavior that has no test:

| Changed behavior | File | Tests that cover it |
|---|---|---|
| Discount is rounded down | `src/cart/total.ts` | `cart.spec.ts` |
| New "save for later" button | `src/cart/Item.tsx` | none: gap |

### B5. Fill the gap in the existing style

```
/bstack:biplav-mode write tests for the "save for later" button. Follow the style in tests/cart.spec.ts
```

This is `new-feature` again, with the same stop at the case table. The code now follows your conventions file.

### B6. Look at the old tests

Review one folder at a time. Say that you want only a review, because the `review-handoff` playbook also fixes `high` findings:

```
/bstack:biplav-mode review the tests in tests/checkout. Only report, do not change files
```

Pick the worst findings and fix them in small pull requests. Do not rewrite 60 tests at once.

### B7. Teach it the project

When you correct Claude, it logs the correction. After a few days:

```
/bstack:reflect
```

It proposes lint rules, guards, or rules, and applies only what you approve.

## What to say at each point

| Situation | Say |
|---|---|
| Nothing exists yet | Install Playwright, then `/bstack:init` |
| A feature has no tests | `write tests for <feature>`, with the ticket text |
| A test fails sometimes on your computer | `<file> fails about 1 run in 5. Fix it` |
| A test fails only in CI | `<test> fails in CI but passes locally. The PR is #<n>` |
| A screenshot changed | `the <name> screenshot test fails` |
| You found a bug by hand | `write a bug report from these notes: ...` |
| You must hand over tests | `review the tests in <folder>` |
