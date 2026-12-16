# API test project structure

Use this layout for a new project. In an existing project, follow the layout that is already there. The examples use Playwright's `request` fixture. The same layers apply to other tools.

## Folder layout

```
playwright.config.ts
.env.example
tests/api/
  users/
    create-user.spec.ts
    get-user.spec.ts
  orders/
    create-order.spec.ts
api/
  clients/                 # one client for each resource
    users.client.ts
    orders.client.ts
  schemas/                 # response schemas (Zod)
    user.schema.ts
  factories/
    user.factory.ts
fixtures/
  index.ts                 # clients, auth token, test data with cleanup
utils/
  env.ts
```

## Layers

| Layer | Job | Does not do |
|---|---|---|
| Spec | One behavior, one assertion group | Build URLs, set headers |
| Client | Call one endpoint, return the response | Assert |
| Schema | Describe the correct response shape | Call the API |
| Factory | Make unique request data | Call the API |
| Fixture | Set up and clean up data, give clients to tests | Assert |

## Client

```ts
import { type APIRequestContext } from '@playwright/test';

export class UsersClient {
  constructor(private readonly request: APIRequestContext) {}

  create(body: { email: string; name: string; role?: string }) {
    return this.request.post('/api/users', { data: body });
  }

  get(id: string) {
    return this.request.get(`/api/users/${id}`);
  }

  remove(id: string) {
    return this.request.delete(`/api/users/${id}`);
  }
}
```

The client returns the raw `APIResponse`. The test checks the status code, so negative tests are easy.

## Schema

```ts
import { z } from 'zod';

export const userSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string(),
  role: z.enum(['admin', 'member']),
  createdAt: z.string().datetime(),
});
```

Use `.strict()` when extra fields must fail the test.

## Factory

```ts
export const makeUser = (overrides: Partial<{ email: string; name: string; role: string }> = {}) => ({
  email: `qa+${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
  name: 'QA User',
  role: 'member',
  ...overrides,
});
```

## Fixtures with cleanup

```ts
import { test as base } from '@playwright/test';
import { UsersClient } from '../api/clients/users.client';
import { makeUser } from '../api/factories/user.factory';

type Fixtures = {
  users: UsersClient;
  createdUser: { id: string; email: string };
};

export const test = base.extend<Fixtures>({
  users: async ({ request }, use) => {
    await use(new UsersClient(request));
  },
  createdUser: async ({ users }, use) => {
    const res = await users.create(makeUser());
    const user = await res.json();
    await use(user);
    await users.remove(user.id);
  },
});

export { expect } from '@playwright/test';
```

## Spec shape

```ts
import { test, expect } from '../../../fixtures';
import { userSchema } from '../../../api/schemas/user.schema';
import { makeUser } from '../../../api/factories/user.factory';

test.describe('POST /api/users', () => {
  test('TC-010 creates a user with valid data @smoke', async ({ users }) => {
    const body = makeUser();
    const res = await users.create(body);

    expect(res.status()).toBe(201);
    const user = userSchema.parse(await res.json());
    expect(user.email).toBe(body.email);
  });

  test('TC-011 rejects an invalid email @regression', async ({ users }) => {
    const res = await users.create(makeUser({ email: 'not-an-email' }));

    expect(res.status()).toBe(422);
    expect(await res.json()).toMatchObject({ field: 'email' });
  });

  test('TC-012 rejects a request without a token @regression', async ({ playwright }) => {
    const anonymous = await playwright.request.newContext({ baseURL: process.env.BASE_URL });
    const res = await anonymous.post('/api/users', { data: makeUser() });
    expect(res.status()).toBe(401);
  });
});
```

## Data-driven cases

Use an array and a loop outside the test body for many inputs:

```ts
const invalidEmails = ['', 'abc', 'a@', '@b.com', 'a b@c.com'];

for (const email of invalidEmails) {
  test(`rejects email "${email}" @regression`, async ({ users }) => {
    const res = await users.create(makeUser({ email }));
    expect(res.status()).toBe(422);
  });
}
```

## Auth and environment

- Get the token once, in a setup project or a worker fixture. Put it in `extraHTTPHeaders` or the client.
- Read `BASE_URL` and secrets with `utils/env.ts`. It throws a clear error when a variable is missing.
- Never test against production. Use a test environment with test accounts.

## What to assert

Check, in this order: status code, response schema, key values, then side effects (read the data back with `GET`). For lists, also check paging, sorting, and empty results.
