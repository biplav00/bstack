---
name: exploratory-notes
description: Plan and record an exploratory testing session with a charter, timebox, notes, bugs, and follow-up ideas. Use when the user wants to explore a feature by hand and keep clear notes.
---

# exploratory-notes

## Before the session: write a charter

A charter is one sentence:

> Explore **<area>** with **<resources or technique>** to discover **<risk or information>**.

Example: "Explore the checkout coupon field with invalid and expired coupons to discover price errors."

Add:

- **Timebox**: 30, 60, or 90 minutes.
- **Environment and build**.
- **Test data needed**.
- **Ideas to start** (a short list of heuristics that fit the area):
  - Data: empty, maximum, special characters, unicode, spaces, very large numbers.
  - Steps: wrong order, repeat, go back, interrupt (close the app, lose the network).
  - State: first use, many records, no records, expired session.
  - Users: each role, two users at the same time.
  - Platform: small screen, slow network, another OS version, dark mode, other language.

## During the session: record notes

Write a note for each action that gives new information. Use these tags:

- `[Test]` what you tried.
- `[Obs]` what you saw.
- `[Bug]` a problem. Add a short title. Write a full report later with the `bug-report` skill.
- `[Q]` a question for the product owner or developer.
- `[Idea]` a test idea for later.
- `[Risk]` an area that looks weak.

Keep a time stamp on each note when you can.

## After the session: debrief

Write:

1. **Summary**: what you covered and what you did not.
2. **Bugs**: list with titles and severity.
3. **Questions**: open items.
4. **Risks**: what worries you.
5. **Follow-up**: ideas for more sessions, and cases to automate (use the `test-cases` skill).
6. **Time split**: percent on testing, on bug investigation, and on setup.

## Output format

```
Charter: ...
Tester: ...   Date: ...   Build: ...   Timebox: ...

Notes
- 10:02 [Test] ...
- 10:05 [Obs] ...
- 10:09 [Bug] ...

Debrief
Summary:
Bugs:
Questions:
Risks:
Follow-up:
Time split:
```

If the user asks for a file, save it as `exploratory/<date>-<area>.md`.
