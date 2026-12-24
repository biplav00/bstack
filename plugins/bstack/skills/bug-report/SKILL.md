---
name: bug-report
description: Write a bug report or ticket text from raw notes, logs, screenshots, or a failing test. Use when the user asks for a bug report, or when repro-first shows the product is wrong. Not for fixing code.
---

# bug-report

A good bug report lets a developer fix the bug without asking a question.

## Step 1: Collect facts

From the notes, the test output, the logs, and the screenshots, find:

- What the user did (exact steps).
- What happened.
- What must happen (from the requirement, the spec, or the behavior of similar features).
- Where: environment, build or version, platform, device or browser, user role.
- Evidence: screenshot, video, log, trace, HTTP request and response.

If a fact is missing and you cannot find it, ask in one `AskUserQuestion` call, with likely answers as options (for example the environment, the browser, or how often it happens). Ask in chat only if no missing fact has likely answers. Do not invent a step or a version.

## Step 2: Make the bug small

- Remove steps that do not change the result.
- Check if the bug happens every time. Write the rate: "5 of 5 runs".
- Check if it happens on another platform, browser, or role. Write the result.

## Step 3: Write the report

Use this format:

```
Title: <Where> <what is wrong> when <condition>

Environment
- Build/version:
- Platform/browser/device:
- User role:
- Backend/environment:

Steps to reproduce
1.
2.
3.

Expected result
<what must happen, and why>

Actual result
<what happens>

Frequency
<every time | 3 of 5 | once>

Evidence
- <file or link>

Severity: <Critical | Major | Minor | Trivial>
Notes
<workaround, related tickets, suspected area. Mark a guess as a guess>
```

Rules:

- **Title**: one line. Good: "Checkout: total shows 0 when a coupon is applied twice". Bad: "Checkout broken".
- **Steps**: one action in each step. Start from a known state.
- **Expected and actual**: facts only. Do not write opinions.
- **Severity**:
  - Critical: data loss, crash in a core flow, security problem, no workaround.
  - Major: core feature fails, workaround is hard.
  - Minor: feature fails in a rare case, or a workaround is easy.
  - Trivial: cosmetic.
- One bug in each report. If you find two bugs, write two reports.

## Step 4: Check

- [ ] A developer can follow the steps from a clean start.
- [ ] Expected and actual results are different and clear.
- [ ] Evidence is attached.
- [ ] Nothing in the report is a guess, unless it is marked as a guess.

## For a failing automated test

First prove that the product is wrong and the test is right:

1. Run the test for the "call it done" run count in `test-structure` (section 6a). If some runs pass and some fail, the test is flaky: use `repro-first` to find the cause. The cause can be in the test or in the product (for example, a race condition).
2. Do the steps by hand, or with the API, to confirm the product behavior.
3. Add the test name, the trace or log, and the run command to the report.
