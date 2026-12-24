---
name: test-cases
description: Turn a requirement, ticket, or screen into a reviewed list of test cases before any test code. Use at the start of any new feature, or when the user says "test cases", "what should I test", or gives a ticket with no tests.
---

# test-cases

Write the plan first. Write code only for the cases the user approves.

## Step 1: Understand the requirement

Read the ticket, spec, or screen. List:

- **Inputs** (fields, parameters, files).
- **Rules** (validation, limits, permissions, states).
- **Outputs** (messages, data changes, emails, API responses).
- **Unknowns**: anything that the requirement does not say.

Ask the user about the unknowns with the `AskUserQuestion` tool, not in chat: up to 4 questions in one call, each with 2 to 4 likely rules as options and your suggestion first. If you have more than 4, ask the ones that change the most cases and put the rest in **Open questions**. Do not guess a rule.

## Step 1b: Read the code, if you have it

When the feature's code is in this repository (or the user gives it), read it before you design the cases. Look for what the ticket does not say:

- validation rules, limits, and allowed values
- branches and states (`if`, `switch`, feature flags, roles)
- error codes and messages
- calls to other services that can fail

Each new case from the code gets `[code]` at the end of its title. The code shows what the product does, not what it must do, so its expected result comes from the ticket or the user. If neither says, write `unconfirmed` and add the question to **Open questions**. Never copy the code's behavior into the expected result: that turns a bug into a passing test. This includes numbers the code computes, such as a discount or a total: write `unconfirmed (code gives 90.00)`, not `Total is 90.00`.

## Step 2: Design the cases

Use the techniques in the `test-structure` skill: equivalence classes, boundary values, negative cases, state transitions, and permissions. Cover:

- The main flow (happy path).
- Each rule, with a passing case and a failing case.
- Each boundary.
- Each role.
- Error handling (network error, server error, timeout).

## Step 3: Write the table

Use this exact format:

| ID | Title | Priority | Level | Automate | Precondition | Steps | Expected result |
|---|---|---|---|---|---|---|---|
| TC-001 | User can log in with valid credentials | P0 | UI | Yes | Registered user | 1. Open login. 2. Enter email and password. 3. Click Log in. | Home screen shows |
| TC-002 | Login rejects a wrong password | P1 | API | Yes | Registered user | POST /login with a wrong password | 401 and error message |

Column rules:

- **ID**: `TC-<number>`, in order.
- **Title**: a behavior and a condition. See the naming rules in `test-structure`.
- **Priority**: P0 (`@smoke`), P1 (`@regression`), P2 (nightly).
- **Level**: `UI`, `API`, or `Manual`. Choose the lowest level that can find the bug.
- **Automate**: `Yes`, `No`, or `Later`. Add a short reason for `No`.
- **Steps**: numbered, one action in each step.
- **Expected result**: what the user sees or what the API returns. Not "works". If the ticket does not say what happens, do not guess and do not list both outcomes ("accepted or rejected"): write `unconfirmed` and add the question to Open questions. Do not invent details the ticket does not give, such as status codes, messages or extra rules; mark them `assumed` if you need them.

After the table, add:

- **Open questions**: the unknowns from Step 1, and every `unconfirmed` result.
- **Out of scope**: what you did not cover and why.
- **Coverage**: the number of cases for each priority and level, and how many came from the code.

## Step 4: Stop and wait

Show the table to the user. Do not write test code. Then ask with one `AskUserQuestion` call:

1. Are the cases right? Options: approve all, or change some (the user types which).
2. Is the `Automate` column right? Options: yes as shown, only P0, or none for now.

## Step 5: Write the code

For each approved case with `Automate = Yes`:

1. Use the matching skill: `playwright-tests`, `detox-tests`, or `api-tests`.
2. Put the case ID in the test name or in a tag so you can trace it: `test('TC-001 user can log in with valid credentials @smoke', ...)`.
3. After you finish, report which cases are automated and which are not.

## Output file

If the user asks for a file, save the table as `test-cases/<feature>.md` in the project.
