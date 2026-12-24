---
when: a new feature, a ticket, "what should I test", or tests for a page, flow, or endpoint that has none yet
---

# new-feature

1. Use `test-cases`. Show the case table. Done when the table is on screen.
2. STOP. Ask the user to approve the table with `AskUserQuestion`. Done when the user says yes or gives changes you have applied.
3. Read `test-structure` and the target skill: `playwright-tests` (web), `detox-tests` (mobile), or `api-tests` (API). Done when you have read both.
4. Automate only the cases with `Automate = Yes`. Put the case ID in each test name. Done when every such case has a test.
5. Verify (Step 4 of `biplav-mode`), with the `review-tests` gate. Done when the verdict is ready or the open findings are reported.
