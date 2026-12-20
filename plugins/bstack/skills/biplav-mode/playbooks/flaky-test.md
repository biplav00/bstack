---
when: a test is flaky or fails on this computer (for a failure only in CI, use ci-failure)
---

# flaky-test

1. Use `repro-first`. Reproduce the failure and write down the failure rate (for example 3 of 10 runs). Done when you have a reproduction or a clear "could not reproduce".
2. Decide who is wrong: the test or the product. Done when you can name the cause with evidence.
3. If the test is wrong, fix it with a wait for a condition, never a fixed wait. If the product is wrong, switch to the `bug-found` playbook. Done when the fix is in, or the bug is handed over.
4. Run the test the "prove a flaky fix" number of times from `test-structure` (3 ÷ the failure rate from step 1). All runs must pass. Then Verify (Step 4 of `biplav-mode`). Done when you show the runs and the count.
5. Use `reflect`. A flaky test is a signal. Done when the lesson is proposed.
