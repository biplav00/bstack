# Detox project structure

Use this layout for a new project. In an existing project, follow the layout that is already there.

## Folder layout

```
.detoxrc.js
e2e/
  jest.config.js
  setup.ts                 # global setup: init Detox, reset state
  specs/
    auth/
      login.e2e.ts
    cart/
      checkout.e2e.ts
  screens/                 # one screen object for each screen
    login.screen.ts
    home.screen.ts
  helpers/
    app.ts                 # launch, reset, deep links, permissions
    auth.ts                # log in without the UI
  data/
    factories.ts
artifacts/                 # screenshots, logs, videos (add to .gitignore)
```

## testID convention

Ask developers to use one pattern for all `testID` values: `<screen>.<element>`.

```
login.emailInput
login.passwordInput
login.submitButton
home.welcomeText
cart.item.0.removeButton
```

- A `testID` does not change when the text changes or the design changes.
- Keep all IDs of one screen in the screen object. Do not write IDs in specs.

## Screen objects

- One class or object for each screen.
- Matchers are in the screen object. Specs call actions and read results.
- Methods are user actions (`login(email, password)`), not taps.
- Put assertions in the spec. A screen object may have `waitUntilVisible()`.

```ts
import { by, element, expect, waitFor } from 'detox';

export const LoginScreen = {
  email: () => element(by.id('login.emailInput')),
  password: () => element(by.id('login.passwordInput')),
  submit: () => element(by.id('login.submitButton')),
  error: () => element(by.id('login.errorText')),

  async waitUntilVisible() {
    await waitFor(element(by.id('login.submitButton'))).toBeVisible().withTimeout(10000);
  },

  async login(email: string, password: string) {
    await this.email().replaceText(email);
    await this.password().replaceText(password);
    await this.submit().tap();
  },
};
```

## Spec shape

```ts
import { device, expect } from 'detox';
import { LoginScreen } from '../../screens/login.screen';
import { HomeScreen } from '../../screens/home.screen';
import { makeUser } from '../../data/factories';

describe('Login', () => {
  beforeEach(async () => {
    await device.launchApp({ newInstance: true, delete: true });
    await LoginScreen.waitUntilVisible();
  });

  it('user can log in with valid credentials', async () => {
    const user = await makeUser();
    await LoginScreen.login(user.email, user.password);
    await expect(HomeScreen.welcome()).toBeVisible();
  });

  it('shows an error for a wrong password', async () => {
    const user = await makeUser();
    await LoginScreen.login(user.email, 'wrong-password');
    await expect(LoginScreen.error()).toHaveText('Invalid email or password');
  });
});
```

## State and speed

| Need | Use |
|---|---|
| Clean app state | `device.launchApp({ newInstance: true, delete: true })` |
| Faster reset when state is in JS only | `device.reloadReactNative()` |
| Start logged in | Make the user with the API, then pass a token or deep link. Do not use the login UI in every test |
| Go to a deep screen | `device.openURL({ url: 'myapp://orders/123' })` |
| Permissions | `device.launchApp({ permissions: { notifications: 'YES', location: 'inuse' } })` |
| Backend data | A test backend or mocks. Do not use real accounts |

The login UI is tested only in the login spec.

## Config notes

- Make one configuration for each platform and each build type: `ios.sim.debug`, `android.emu.debug`, and release builds for CI.
- Use release builds in CI. They are more stable and closer to production.
- Run CI with artifacts for failures only:
  `detox test -c ios.sim.release --record-logs failing --take-screenshots failing --record-videos failing`
- Set `testTimeout` in `jest.config.js` (for example 120000). Set `--retries 1` in CI only.
- Run in parallel with `--workers 2` only if each worker has its own emulator or simulator.

## Platform differences

- Use `by.id` on both platforms. Text and accessibility labels can differ between iOS and Android.
- If a step is different on one platform, use `device.getPlatform()` in a helper. Do not put platform checks in specs.
- Keyboard and system dialogs behave differently. Test each platform at least once for those flows.
