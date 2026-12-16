# Playwright project structure

Use this layout for a new project. In an existing project, follow the layout that is already there.

## Folder layout

```
playwright.config.ts
.env.example
tests/
  auth.setup.ts            # logs in once, saves storage state
  e2e/
    login/
      login.spec.ts
    checkout/
      checkout.spec.ts
  api/                     # API tests that use the request fixture
pages/                     # one page object for each page or component
  login.page.ts
  components/
    navbar.component.ts
fixtures/
  index.ts                 # extends `test` with pages and data
data/
  factories.ts             # makes unique test data
  static.ts                # fixed values
utils/
  env.ts                   # reads and checks environment variables
playwright/.auth/          # saved login state (add to .gitignore)
```

## Page objects

Rules:

- One class for each page or big component.
- Locators are `readonly` fields, set in the constructor.
- Methods are user actions: `login(email, password)`, `addToCart(name)`. They are not clicks: do not name a method `clickButton`.
- Put assertions in the test, not in the page object. Exception: a method that only waits for the page to be ready.
- A page object does not know about other tests or test data.

```ts
import { type Locator, type Page } from '@playwright/test';

export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  readonly error: Locator;

  constructor(private readonly page: Page) {
    this.email = page.getByLabel('Email');
    this.password = page.getByLabel('Password');
    this.submit = page.getByRole('button', { name: 'Log in' });
    this.error = page.getByRole('alert');
  }

  async goto() {
    await this.page.goto('/login');
  }

  async login(email: string, password: string) {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.submit.click();
  }
}
```

## Fixtures

Use fixtures for setup. Do not use `beforeEach` with shared variables.

```ts
import { test as base } from '@playwright/test';
import { LoginPage } from '../pages/login.page';
import { makeUser } from '../data/factories';

type Fixtures = {
  loginPage: LoginPage;
  user: ReturnType<typeof makeUser>;
};

export const test = base.extend<Fixtures>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  user: async ({ request }, use) => {
    const user = makeUser();
    await request.post('/api/users', { data: user });
    await use(user);
    await request.delete(`/api/users/${user.email}`);
  },
});

export { expect } from '@playwright/test';
```

Tests import `test` and `expect` from `fixtures`, not from `@playwright/test`.

## Test file shape

```ts
import { test, expect } from '../../fixtures';

test.describe('Login', () => {
  test('user can log in with valid credentials @smoke', async ({ loginPage, user, page }) => {
    await loginPage.goto();
    await loginPage.login(user.email, user.password);
    await expect(page).toHaveURL('/dashboard');
  });

  test('shows an error for a wrong password @regression', async ({ loginPage, user }) => {
    await loginPage.goto();
    await loginPage.login(user.email, 'wrong-password');
    await expect(loginPage.error).toHaveText('Invalid email or password');
  });
});
```

## Login once

`auth.setup.ts` logs in and saves the state. The config makes other projects depend on it:

```ts
// tests/auth.setup.ts
import { test as setup } from '@playwright/test';

setup('authenticate', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(process.env.TEST_USER_EMAIL!);
  await page.getByLabel('Password').fill(process.env.TEST_USER_PASSWORD!);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL('/dashboard');
  await page.context().storageState({ path: 'playwright/.auth/user.json' });
});
```

Tests that test login itself must not use the saved state: `test.use({ storageState: { cookies: [], origins: [] } })`.

## Config

```ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: process.env.BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: 'playwright/.auth/user.json' },
      dependencies: ['setup'],
    },
  ],
});
```

- `retries` is for the CI only. It finds flaky tests; it does not fix them.
- Run groups by tag: `npx playwright test --grep @smoke`.

## Selectors: what to ask the developers

If a control has no role, label, or text that is stable, ask for a `data-testid`. Set `testIdAttribute` in the config if the project uses another attribute.
