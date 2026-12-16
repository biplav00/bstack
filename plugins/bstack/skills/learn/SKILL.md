---
name: learn
description: Self-improving loop for bstack. Records corrections and repeated problems as lessons, and with the user's approval turns repeated lessons into lint rules or project conventions. Use when the user corrects you on test work, when the bstack Stop hook asks for it, or when the user types /bstack:learn.
---

# learn

A correction must not happen twice. This skill records each correction, counts repeats, and turns repeated lessons into a permanent check. The user approves each permanent change.

## Commands

| Command | Action |
|---|---|
| `/bstack:learn` | Look at this session for corrections and problems. Record lessons |
| `/bstack:learn list` | Show all lessons with status and count |
| `/bstack:learn save <id>` | Graduate a lesson now, without waiting for 3 episodes |
| `/bstack:learn review` | Clean up: merge, remove stale, find conflicts |

## When the hook calls you

The Stop hook finds correction phrases in the user's message and asks you to use this skill. It gives the session ID. Run Steps 1 to 5 for that correction. If the message is only a one-time decision for this task, write one line ("One-time task decision, not saved.") and stop.

## Step 1: Classify

| Type | Example | Action |
|---|---|---|
| One-time decision | "Use the staging user for this test" | Ignore |
| Correction | "Do not use `waitForTimeout`" | Record a lesson |
| Repeated instruction | The user gives the same instruction again | Record, and count the episode |
| Gap | A flaky test, or a bug the tests missed, with a root cause | Record the root cause as a lesson |

If you are not sure, ask one short question.

## Step 2: Find the check first

Ask: can a deterministic check catch this mistake?

1. **Lint rule** (best). Can an ESLint rule or option stop it? Examples: fixed waits, `.only`, missing `await`, `by.text`, hard-coded URLs.
2. **Type or helper**. Can a type, a fixture, or a helper make the mistake impossible?
3. **Convention**. A project rule that only text can say. Example: "Use the `staging-admin` account for admin flows."
4. **Plugin skill change**. A general QA rule that is true for every project. Example: a missing step in `playwright-tests`.

Write the answer in the lesson as `Check:`.

## Step 3: Record the lesson

1. Search `.bstack/lessons/` for a lesson with the same meaning. If you find one, update it. Do not make a duplicate.
2. If none exists, make `.bstack/lessons/L-<number>-<slug>.md`:

```
---
id: L-003
title: Do not use fixed waits
status: recorded
occurrences: 1
sessions: [<session id>]
first_seen: 2026-12-16
last_seen: 2026-12-16
target: lint
---
Rule: Wait for a condition. Do not use waitForTimeout or sleep.
Why: Fixed waits make tests slow and flaky.
Check: ESLint rule playwright/no-wait-for-timeout.
Evidence: User said "do not use waitForTimeout" (short quote, 15 words or less).
```

3. Add or update one line in `.bstack/LESSONS.md`: `- L-003 [recorded x1] Do not use fixed waits`.

Do not save secrets, personal data, or long quotes.

## Step 4: Count the episode

A new episode is counted only when it comes from a different session, or from a different unrelated piece of work in the same session. Back-to-back repeats of one correction are one episode.

| Episodes | Action |
|---|---|
| 1 | Record. Write one line: "Saved lesson L-003." |
| 2 | Update the status to `warned`. Write one line: "This is the second time (L-003). I will propose a permanent rule next time." Apply the lesson in the work now |
| 3 or more | Go to Step 5 |

Always apply every saved lesson to your current work. Read `.bstack/LESSONS.md` at the start of QA work.

If a lesson has status `graduated` and the same correction comes again, the graduation did not work. Say this. Move to the next stronger check (convention → lint rule → type or helper) and propose it.

## Step 5: Graduate (user approval needed)

1. Choose the target from Step 2.
2. Show the exact change as a diff or as the new lines. Name the file.
3. Ask: "Do you want me to apply this?" End the message with that question.
4. Only after the user says yes, apply the change:

| Target | What you change |
|---|---|
| `lint` | Add or enable the rule in the project's `eslint.config.mjs`. Run ESLint on the test folder and report new errors |
| `conventions` | Add one line inside the `bstack:lessons` block of `.bstack/conventions.md`: `- <rule> (L-003)` |
| `skill-patch` | Do NOT edit the plugin files. Write `.bstack/proposed-skill-edits/<skill>-L-003.md` with the exact text to add, and tell the user to apply it in their bstack repo |

5. Set the lesson `status: graduated`, add `graduated_to: <file>`, and update `LESSONS.md`.
6. If the user says no, set `status: rejected` and do not propose it again unless the user asks.

## Review (`/bstack:learn review`)

1. List lessons that have not been seen for 90 days. Ask if they can be removed.
2. Find lessons that say the same thing. Merge them.
3. Find lessons that conflict with each other, or with `.bstack/conventions.md`. Ask the user which is right.
4. Check that `conventions.md` is under 150 lines. If it is longer, propose a shorter version.
5. Check each `graduated` lint lesson: does the rule still exist in the ESLint config? If not, say so.
6. Show a summary and apply changes only after approval.

## Safety rules

- Never edit files in the plugin cache or in any marketplace-installed plugin.
- Never apply a permanent change without approval.
- Never write secrets or personal data to `.bstack/`.
- Keep each lesson to one rule. Keep the files short.
- If a file is missing or unwritable, say so in one line and continue the task. Do not loop.
