---
when: a test fails in CI but passes locally, or a CI run failed and you have the run or PR
---

# ci-failure

1. Get the failing run. Use `gh run list --branch <branch>` and `gh run view <id> --log-failed`, or the PR's checks. Done when you can quote the first failing test and its error line.
2. Download the artifacts: `gh run download <id>`. Open the Playwright trace (`npx playwright show-trace <trace.zip>`) or the Detox screenshots and logs. Done when you can say what the app showed at the failure.
3. Compare CI with your local run: browser or device, workers and sharding, base URL and environment, test data, time zone, and screen size. Done when you list each difference, or say there is none.
4. Use `repro-first` with the CI settings (for example `--workers=<CI workers>`, `CI=1`, the same base URL). Done when it fails locally, or you report "could not reproduce" with what you tried.
5. Fix the cause the same way as the `flaky-test` playbook. If the product is wrong, switch to `bug-found`. If CI itself is wrong (a missing secret, a broken runner), say so and stop: do not change the test. Done when the fix is in, or the problem is handed over.
6. Verify (Step 4 of `biplav-mode`), and push or ask the user to rerun CI. Done when you show a green CI run, or say that you could not rerun it.
