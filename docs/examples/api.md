# Example: API tests

Two walkthroughs for a small orders API:

- [Part A: start to finish](#part-a-start-to-finish). There are no API tests yet.
- [Part B: start mid-project](#part-b-start-mid-project). The service has some tests, and nobody knows what they cover.

The commands and stops are how bstack works. The API, the numbers, and Claude's replies are made up, and yours will look different. For the reference, see the [router guide](../biplav-mode.md).

## Part A: start to finish

This part tests a deployed API from its own test project, with Playwright's `request` fixture. You do not need a browser.

### A1. Create the project

```
npm init playwright@latest
npm install -D zod
```

Choose TypeScript and the `tests` folder. You can say no to the browser download. Zod checks the shape of each response.

### A2. Set up bstack

```
/bstack:init
```

**Correct the target.** The detector looks at the tools, so it calls a Playwright project `web`. With `supertest` it says `api`. With only `axios`, it says `unknown` and init asks you for the target and the framework. Tell it:

> 1. The target is API only. There are no pages.
> 2. Test data: through the API.
> 3. Test cases: Markdown in the repo. Bugs: Jira.
> 4. Environment: https://staging-api.shop.example. The token comes from `POST /auth/token`.

Your answer wins over the detector. Then restart Claude Code.

Create `.env` yourself, with `BASE_URL` and the test account, and make sure that your Playwright config loads it. A guard stops Claude from writing `.env` files.

### A3. Write the first tests

Give it the API description. It is the best input you have:

```
/bstack:biplav-mode test the POST /orders endpoint. The spec is in docs/openapi.yaml.
This is a new project, so also make the client, the schema, and the fixtures.
```

It runs the `new-feature` playbook, shows the case table, and **stops**:

| ID | Title | Priority | Level | Automate |
|---|---|---|---|---|
| TC-001 | Creates an order with valid data | P0 | API | Yes |
| TC-002 | Rejects an order without items | P1 | API | Yes |
| TC-003 | Rejects quantity 0 and quantity 101 | P1 | API | Yes |
| TC-004 | Accepts quantity 1 and quantity 100 | P1 | API | Yes |
| TC-005 | Rejects a request without a token | P0 | API | Yes |
| TC-006 | A member cannot create an order for another user | P0 | API | Yes |

> Open question: the spec does not say what happens when an item is out of stock. Is it 409 or 422?

```
It is 409. Add a case for it. Approved.
```

It writes the code in this layout:

```
tests/api/orders/create-order.spec.ts
api/clients/orders.client.ts
api/schemas/order.schema.ts
api/factories/order.factory.ts
fixtures/index.ts
```

The client calls the endpoint and never checks anything. The tests do the checks. This keeps negative tests simple.

### A4. Let it verify

It runs the tests 3 times and starts the review gate. Be aware of one limit: these tests call a deployed server, so the review cannot break the code or the responses. Only the checklist and the attack pass run, and the report says so.

To get that proof, put the tests where the server code is. See [B3](#b3-find-out-if-the-old-tests-are-any-good).

### A5. When the API and the spec disagree

This is common in the first run:

> TC-006 fails. The spec says 403. The API returns 201 and creates the order.

The test is right, so it does not change the test. It switches to the `bug-found` playbook and writes a report with the request and the response:

```
Title: POST /orders: a member can create an order for another user

Expected result
403, from docs/openapi.yaml

Actual result
201, and the order belongs to the other user

Frequency
3 of 3 runs

Severity: Critical
```

It asks before it files the bug. If you want the failing test skipped until the fix, it asks for that too.

### A6. Read the report

```
**Playbook:** new-feature, then bug-found for TC-006
**Decisions:**
- Prove it → checked the whole response with a schema, not only the status code
- Layers → put the URL and headers in OrdersClient
**Ran:** npx playwright test orders --repeat-each=3 → 18 passed, 3 failed (TC-006)
**Found:** 1 bug: a member can create an order for another user
**Not tested:** rate limits, response time, mutation check and fault injection (deployed server)
**Run again:** npx playwright test orders
**Evidence:** .../evidence/post-orders.md
```

### A7. Cover the other endpoints

Go one resource at a time:

```
/bstack:biplav-mode test GET /orders and GET /orders/:id. Include paging, sorting, and an empty list
```

### A8. Run the tests in CI

No bstack skill covers CI setup, so the router writes a short playbook and **stops** for your approval:

```
/bstack:biplav-mode set up a CI job that runs the API tests against staging after each deploy
```

A load test works the same way: no skill covers it, so you approve the plan first.

**You now have** a client and a schema for each resource, tests for good and bad requests, a CI job, and a list of the places where the API and the spec disagree.

## Part B: start mid-project

You join a Node service that has 40 tests with Jest and supertest, in the same repository as the server code.

### B1. Set up bstack without changing the project

```
/bstack:init
```

The detector finds supertest and says `api`. Open `.bstack/conventions.md` and check it, because it wins over the bstack defaults:

```
- Test framework: Jest + supertest. Do not add Playwright
- API clients and schemas: none, tests call the app directly
| Run one file | `npx jest <file>` |
```

The "do not add" line matters. The bstack examples for API tests use Playwright, and your project does not.

### B2. Find out what a change needs

```
/bstack:biplav-mode which tests cover this branch? The base is main
```

`test-impact` works well here. The tests import the server code, so Jest itself can list the related tests. The report also shows the gaps:

| Changed behavior | File | Tests that cover it |
|---|---|---|
| Refund over $500 needs a manager | `src/refunds/rules.ts` | `refunds.test.ts` |
| Refund writes an audit record | `src/refunds/audit.ts` | none: gap |

### B3. Find out if the old tests are any good

```
/bstack:biplav-mode review the tests for refunds. Only report, do not change files
```

Now the mutation check can run, because the server code is here and the tests need no live server. It breaks the code in a temporary copy and runs your tests:

> 8 changes, 6 caught. Two were not:
>
> `src/refunds/rules.ts:14`: changed `>=` to `>`, and the tests still pass. No test uses a refund of exactly $500.

That is a clear next task. Your real files are never changed.

### B4. Fill the gaps in the existing style

```
/bstack:biplav-mode add tests for a refund of exactly $500 and for the audit record.
Follow the style of refunds.test.ts
```

This is `new-feature`, with the same stop at the case table. It runs the review gate again, and the change at line 14 must now be caught.

### B5. Fix a flaky test

```
/bstack:biplav-mode orders.test.ts fails about 1 run in 10. Fix it
```

The `flaky-test` playbook measures it first:

> 1 of 10 runs failed. The test expects the newest order first, but two orders can have the same time.

It decides who is wrong before it changes anything. If the API promises an order, this is a product bug. If not, the test must not depend on it. Then it proves the fix with 30 runs (3 ÷ 0.1).

### B6. Hand over your work

```
/bstack:biplav-mode review the tests on this branch before I open the pull request
```

The `review-handoff` playbook fixes `high` findings and ends with `ready` or `not ready`.

### B7. Teach it the project

```
/bstack:reflect
```

It turns your corrections into lint rules, guards, or rules, and applies only what you approve.

## What to say at each point

| Situation | Say |
|---|---|
| Nothing exists yet | Make the project, then `/bstack:init`, and correct the target to API |
| An endpoint has no tests | `test the <METHOD> <path> endpoint`, with the API spec |
| You do not trust the old tests | `review the tests for <resource>. Only report` |
| You changed the server code | `which tests cover this branch? The base is main` |
| A test fails sometimes | `<file> fails about 1 run in 10. Fix it` |
| The API and the spec disagree | `write a bug report: the spec says 403, the API returns 201` |
| You must hand over tests | `review the tests on this branch` |
