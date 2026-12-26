---
when: a screenshot or visual comparison test fails, or the user asks to update visual baselines
---

# visual-diff

1. Run the failing visual test once and open its report (Playwright: `npx playwright show-report`). Done when you have the expected, actual, and diff images for each failure.
2. Classify each diff: an intended change (the ticket or PR changed this screen), a bug, or noise (fonts, anti-aliasing, animation, dates, ads, avatars). Done when every diff has one label and a one-line reason.
3. Noise: fix the test, not the baseline. Mask the dynamic area (`mask: [locator]`), stop animations (`animations: "disabled"`), freeze the clock, or fix the viewport. Use a small `maxDiffPixelRatio` only as a last step, and say why. Done when the test passes without a baseline update.
4. Bug: switch to the `bug-found` playbook, with the three images as evidence. Done when the bug is handed over.
5. Intended change: STOP. Show the user the diff images and ask with `AskUserQuestion` before you update the baselines. A guard also asks when the command runs. Update only the named tests (Playwright: `npx playwright test <file> --update-snapshots`), never the whole suite. Done when the user approved and the update ran.
6. Run the visual tests for the run count in `test-structure` on the same OS as CI: baselines differ between operating systems. Then Verify (Step 4 of `biplav-mode`). Done when you show the runs.
