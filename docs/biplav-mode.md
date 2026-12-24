# biplav-mode: the bstack router

`biplav-mode` is the one command you need for QA work. You say what you want. It picks the right skill, follows a fixed list of steps, checks the result, and ends with a report.

**Full examples**, each from an empty project to the end, and again from the middle of a running project:
[web (Playwright)](examples/web-playwright.md) · [mobile (Detox)](examples/mobile-detox.md) · [API](examples/api.md)

## Quick start

1. Install bstack. See [Install](../README.md#install) in the README.
2. Set up the project, once for each project:

   ```
   /bstack:init
   ```

3. Restart Claude Code.
4. Give it a task:

   ```
   /bstack:biplav-mode write Playwright tests for the login page
   ```

The router also works without `/bstack:init`, but then it uses default conventions, and the guards, the lint hook, and the learning loop are off.

You do not always have to type the command. Claude can start `biplav-mode` by itself when you ask for QA work in plain words. Type the command when you want to be sure.

## How to write a good request

The router needs three facts:

| Fact | Choices | Example |
|---|---|---|
| **Job** | plan, automate, or report | "write tests", "write a bug report" |
| **Target** | web, mobile (React Native), or API | "the login page", "POST /orders" |
| **Scope** | one flow, one endpoint, or a full suite | "only the coupon field" |

You do not have to write a perfect request. If a fact is missing, the router looks in the conversation and the repository first. Then it shows how it understood you, and continues:

```
**Understood as:** find out why tests/login/login.spec.ts fails, then fix the test
**Assumed:** the web app, run locally, no product code changes
**Done when:** the cause is known and the test passes 3 runs in a row
```

Read the **Assumed** line. If it is wrong, say so, and the router follows your correction. It asks first when two tasks are equally likely, or when a wrong guess is costly, for example a product rule or the environment. A clear request gets no brief.

| Less useful | Better |
|---|---|
| test the checkout | write Playwright tests for the coupon field on the checkout page. The rules are in this ticket: ... |
| fix the test | `e2e/checkout.e2e.ts` fails about 1 run in 5 on my machine. Fix it |
| CI is red | the login test fails in CI but passes locally. The PR is #42 |
| is this PR ok? | which tests should I run for this PR? The base is `main` |

Paste the ticket text, the error, or the PR number into the request. It saves a question.

## When it stops and waits for you

These stops are on purpose. The work continues after you answer.

**Fixed stops in the playbooks**

- After the test case table, before any test code (`new-feature`).
- Before an update of screenshot baselines (`visual-diff`).
- After it writes a new playbook for a job that bstack does not cover.

**It also asks before it does any of these**

- Change product code, even to make a test pass.
- Skip, quarantine, or delete a test.
- Update snapshot or screenshot baselines.
- Loosen an assertion or raise a timeout to make a test pass.
- Run tests against production or a shared environment, or send real email, SMS, or payments.
- Delete or overwrite shared test data, fixtures, or seed scripts.
- File a bug in a tracker, or post to a team channel.

For skipped tests and baseline updates, a guard hook also asks, so the stop does not depend on Claude's memory. The other stops are instructions to Claude, not hooks.

## Playbooks

A playbook is a fixed list of steps for one kind of job. The steps are in `plugins/bstack/skills/biplav-mode/playbooks/`.

### new-feature

No tests yet, or you have a ticket. It writes a case table, **stops** for approval, automates the approved cases, and verifies.

### flaky-test

A test fails on your computer. It measures the failure rate, fixes the test or reports the product, and proves the fix.

### ci-failure

A test fails only in CI. It reads the run and artifacts with `gh` (signed in), reproduces with CI settings, and fixes the cause.

### visual-diff

A screenshot test fails. It labels each diff, and **stops** before it updates a baseline.

### bug-found

You found a bug. It makes the smallest steps and writes the report with evidence.

### review-handoff

Tests are ready. It runs `review-tests`, fixes `high` findings, and gives a verdict.

If no playbook fits, it uses the skill alone. If no skill fits, it writes a short playbook and **stops** for your approval.

## Which skill it picks

| You want | Skill |
|---|---|
| Test cases for a feature or ticket | `test-cases` |
| A test plan for a feature or release | `test-plan` |
| To explore a feature by hand | `exploratory-notes` |
| To find out why a test fails or is flaky | `repro-first`, then `bug-report` if the product is wrong |
| A bug report | `bug-report` |
| A review of tests | `review-tests` |
| Web tests, or automated accessibility checks | `playwright-tests` |
| Mobile tests (React Native) | `detox-tests` |
| API tests (REST or GraphQL) | `api-tests` |
| To know what to test or run for a PR, a diff, or a release | `test-impact` |

It always reads `test-structure` before it writes or reviews automated tests. That skill holds the shared rules and is not in the `/` menu.

For large jobs the router uses other agents: `bstack-drafter` for long drafts, `bstack-reviewer` for a review of many files, and `bstack-attacker` to look for bugs that the tests would miss.

## The verify step

### How many runs

| Goal | Runs |
|---|---|
| Call a new or changed test done | 3 in a row, all pass |
| Reproduce a flaky test | 10 (5 on a mobile device) |
| Prove a flaky fix | 3 ÷ failure rate, rounded up, all pass |

Example: a test failed 1 of 10 runs, so the rate is 0.1 and the fix needs 30 passing runs. Three runs are not enough: if the fix did nothing, they would still all pass 73% of the time.

If the runs cost too much, for example on a real device, it runs what it can and tells you how sure the result is.

### The review gate

New automated tests must pass `review-tests` with the verdict `ready`. The review has three parts:

1. **Checklist:** assertions, names, waits, selectors, data, and more.
2. **Proof that the tests can fail:** it breaks the product code in a temporary copy and expects the tests to fail. For a deployed app or a backend that is not JavaScript or TypeScript, it breaks the network responses instead, where that is possible.
3. **Attack:** a second agent looks for bugs that would still pass.

The router fixes `high` findings and reviews again, at most 2 times. If the verdict is still `not ready`, the report lists the open findings. A `high` finding always has proof: a command and its output, or the line of code that settles it. A serious finding without proof is marked `unproven`, and you decide what to do with it. A small fix to one existing test needs only the checklist.

## Report and style rules

Every task ends with this report. Read **Not tested** first.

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

The **Decisions** lines name these rules.

| Rule | In short |
|---|---|
| Cases before code | Agree on the test cases first |
| Check before rule | A lint rule or a guard is better than a written rule |
| Layers | Keep tests, page objects, and data apart |
| Wait for a condition | Never use a fixed wait |
| Prove it | Every claim has evidence or a run |
| Say what you did not test | Always list the gaps |
| Plain words | Short, simple sentences |
| Ask before a guess | Ask about unclear requirements, in one message |

## Change how it works in your project

| You want to change | Do this |
|---|---|
| Commands, folders, naming, test accounts | Edit `.bstack/conventions.md`. It wins over the bstack defaults |
| Something Claude keeps getting wrong | Correct it, or type `learn: <lesson>`. Then run `/bstack:reflect` in the same session and approve the proposal |
| The steps for one kind of job | Add a project playbook |

**Add a project playbook.** Make a file in `.claude/playbooks/`, for example `.claude/playbooks/payment-tests.md`:

```markdown
---
when: tests for payments or refunds
---

# payment-tests

1. Start the payment mock with `npm run mock:payments`. Done when it prints "ready".
2. Write the tests with the `new-feature` playbook. Done when they pass.
3. Check that no request went to the real provider. Done when the mock log shows every request.
```

- The `when:` line decides when the playbook is used, so make it exact.
- bstack lists project playbooks when a session starts. Start a new session after you add one.
- If a project playbook and a built-in one both match, the project playbook adds to it or overrides it.

These files stay on your computer. bstack adds them to `.git/info/exclude`, so your team does not see them.

## Sharpen a big request first

For a large or important job, let Claude improve the request before you send it:

```
/bstack:sharpen test the checkout
```

It reads the project and gives you a better prompt to paste, with real file names and a clear "done when". It lists what it added, and marks what only you can answer as `[fill in: ...]`. It does not do the task. For daily work you do not need it, because the router already handles a vague request.

## Use a skill without the router

Call the skill directly when you know exactly what you want:

```
/bstack:test-cases <ticket>
/bstack:test-impact what should I run for this branch? The base is main
/bstack:bug-report <notes>
```

This is faster, but you do not get the full playbook or the final report. Use the router when the job has more than one step. `/bstack:help` lists all commands.

## Fix a problem

| Problem | Do this |
|---|---|
| It picked the wrong playbook | Name the one you want: `use the ci-failure playbook`. If it happens often, make the request more exact, or add an eval case (see below) |
| It says "Run /bstack:init" | The project is not set up. Run it once, then restart Claude Code |
| It uses the wrong folders or commands | Fix the fields in `.bstack/conventions.md` |
| It asks too many questions | Put the job, the target, the scope, and the ticket text in the request |
| It stops after the case table | This is on purpose. Reply `approved`, or give your changes |
| The verdict stays `not ready` | Read the open findings in the report. After 2 rounds it needs your decision |
| It does not know `/bstack:learn`, `/bstack:update`, or `/bstack:update-bstack` | Use `/bstack:reflect` to learn. To update, see [Update](../README.md#update) |

## Change the router itself

This part is for work on the bstack repository.

| File | What it holds |
|---|---|
| `plugins/bstack/skills/biplav-mode/SKILL.md` | The style rules, the steps, the skill table, and the report format |
| `plugins/bstack/skills/biplav-mode/playbooks/*.md` | One file for each built-in playbook |
| `plugins/bstack/skills/test-structure/SKILL.md` | The shared test rules and the run counts |
| `evals/routing.jsonl` | Example requests and the route each one must take |

To add a playbook:

1. Add `playbooks/<name>.md` with a `when:` line and numbered steps, each with "Done when".
2. Add it to the playbook table in `biplav-mode/SKILL.md`, and to this page.
3. Add a request for it in `evals/routing.jsonl`.
4. Run `npm test`. It fails if the router table, the evals, or this page miss the playbook.
5. Run `npm run eval`. It sends every request to Claude and checks the route. It costs model calls.
