---
name: security-tests
user-invocable: false
description: Check the basic security of the user's own app or API and write tests for it (access control, authentication, input handling, exposed data, security headers, vulnerable dependencies). Not a full penetration test.
---

# security-tests

Before you start: for a new feature with no approved case table, use `test-cases` first. Before you say the tests are done, run `review-tests` (not needed for a small change to one existing test). These are the gates from `biplav-mode`.

## Before you test

1. Test only a system the user owns or is allowed to test, in a test environment. If that is unclear, ask with `AskUserQuestion`.
2. Use test accounts, at least two users and each role. Never read or change real people's data.
3. Do not flood the service, delete data, or keep access. Prove a problem with the smallest safe request.

## What to check

| Area | Checks |
|---|---|
| Access control | User A cannot read, change, or delete user B's data by changing an ID. A low role cannot call a high role's action |
| Authentication | No token, expired token, token after logout. Limits on repeated failed logins. Reset links work once |
| Input | Injection and script text is rejected or shown as plain text. File type and size limits |
| Exposed data | No passwords, tokens, stack traces, or extra personal fields in responses, errors, URLs, or logs |
| Configuration | HTTPS only, secure cookie flags, security headers, CORS not open to every origin |
| Dependencies | Run the package manager's audit and report high findings |

## Tests and report

- Write the checks as automated tests with `api-tests` or `ui-tests`, so they keep running.
- Report each problem with `bug-report`: steps, impact, and severity. Hide secrets and personal data in the evidence.
- Say this is a basic check, not a penetration test, and list what you did not test.
