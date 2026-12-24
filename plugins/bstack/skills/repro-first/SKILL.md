---
name: repro-first
user-invocable: false
description: Reproduce a failure before changing anything. Use first when a test fails or is flaky, before you change test or product code, and before a bug report about a failing test. Records the failing and passing runs as evidence.
---

# repro-first

Do not fix what you cannot reproduce. Do not report what you cannot reproduce.

## Steps

1. **State the failure.** One sentence: what should happen, and what happens.
2. **Reproduce.** Run the smallest command that fails. Run a flaky test the "reproduce" number of times from `test-structure` (section 6a). Record how many runs fail.
3. **Decide the cause.** Use the failing output, not a guess.
   - The product is wrong: go to `bug-report`. Do not change the test to hide it.
   - The test is wrong: fix the test.
   - Timing or data: wait for a condition, or isolate the data. Never add a fixed wait.
4. **Fix one thing.**
5. **Prove the fix.** Run the same command the "prove a flaky fix" number of times from `test-structure` (3 ÷ the failure rate). All runs must pass. A failure you never reproduced cannot be proven fixed: say so.
6. **Save the evidence.** Write the commands and results to a file with `bstack-learn evidence save --title "<short title>" --data "${CLAUDE_PLUGIN_DATA}"`. Give the file path in your report.

## Cannot reproduce

Say so. Give the command you ran, how many times, and the result. Ask the user for more detail (environment, data, steps) in one `AskUserQuestion` call, with likely answers as options. Ask in chat only if you need something to paste, such as a log. Do not change code on a guess.

## Evidence file format

```
# <title>
Failure: <one sentence>
Command: <exact command>
Before: <x of N runs failed> <key error line>
Cause: <one sentence>
Change: <file and what changed>
After: <0 of N runs failed>
```
