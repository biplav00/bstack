---
name: test-plan
description: Write a short test plan for a feature or a release. Use when the user asks for a test plan, test strategy for a feature, or release test scope.
---

# test-plan

A test plan is short. It answers: what we test, how, who, when, and what stops the release.

## Step 1: Collect inputs

Read the requirement, the design, and the ticket list. Find out:

- What changes in this release or feature.
- What can break because of the change (dependent features).
- The deadline and the people involved.
- The environments and builds.

Ask about any missing item in one `AskUserQuestion` call, with likely answers as options and your suggestion first. Ask in chat only if no item has likely answers.

## Step 2: Write the plan

Use this format. Keep each section to a few lines.

```
# Test plan: <feature or release>

1. Scope
   In scope: ...
   Out of scope: ... (with a reason)

2. Risks
   | Risk | Impact | Likelihood | How we test it |
   |---|---|---|---|

3. Approach
   | Area | Level (UI/API/Manual) | Automated or manual | Owner |
   |---|---|---|---|
   Test cases: link to the `test-cases` table.
   Exploratory sessions: list charters.
   Regression: which tags run (@smoke, @regression).

4. Environments and data
   Environments, builds, accounts, devices and browsers.

5. Schedule
   | Activity | Start | End | Owner |
   |---|---|---|---|

6. Entry criteria
   What must be ready before testing starts.

7. Exit criteria
   - All P0 and P1 cases pass.
   - No open Critical or Major bugs.
   - Known bugs are listed and accepted by the product owner.

8. Reporting
   Who gets the result, when, and in what format.
```

## Rules

- Base the plan on risk. Test the high-risk areas first and deepest.
- Write measurable exit criteria. "Good quality" is not a criterion.
- Do not copy test cases into the plan. Link to them.
- Say what you will not test. A hidden gap is a risk.
- If the plan is longer than two pages, cut it.
