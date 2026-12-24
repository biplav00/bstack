---
name: api-tests
user-invocable: false
description: Write or fix automated REST or GraphQL API tests (endpoint tests, contract checks, auth and error cases, API test data) with Playwright request, supertest, or a Postman collection turned into code. For a failing test, start with repro-first. For a review, use review-tests.
---

# api-tests

Before you start: for a new feature with no approved case table, use `test-cases` first. Before you say the tests are done, run `review-tests` (not needed for a small fix to one existing test). These are the gates from `biplav-mode`.

## Before you write

0. Read the `test-structure` skill. If the project has no layout yet, read `references/structure.md` in this skill (clients, schemas, factories, fixtures with cleanup).
1. Read the API spec (OpenAPI, Postman collection, or docs) and the existing API tests. Copy their style.
2. Find out how authentication works and how to get a token.
3. Find out which environment is safe for tests. Never test against production data.

## What to check for each endpoint

| Group | Checks |
|---|---|
| Success | Status code, response body shape, key field values, headers |
| Validation | Missing field, wrong type, too long, empty body → 400 or 422 |
| Auth | No token → 401. Wrong role → 403 |
| Not found | Unknown ID → 404 |
| Idempotency | Same request twice (PUT, DELETE) gives the expected result |
| Boundaries | Page size limits, max length, zero and negative numbers |

## Test design

- Check the body against a schema (for example, Zod or Ajv). Do not check only the status code.
- Make your own test data in `beforeAll` or with a helper. Remove it after the test.
- One behavior for each test. Do not chain tests that depend on each other.
- Do not put secrets in code. Read them from environment variables.
- Measure response time only if the user asks for it.

## Playwright API tests

If the project uses Playwright, use the `request` fixture:

```ts
test('GET /users/:id returns the user', async ({ request }) => {
  const res = await request.get(`/users/${userId}`);
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ id: userId });
});
```

## Done

- Tests pass for the run count in `test-structure` (section 6a).
- Success and error cases are both covered.
- Report any difference between the spec and the real API as a bug.
