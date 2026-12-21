# Example: mobile tests with Detox

Two walkthroughs for a small React Native shop app:

- [Part A: start to finish](#part-a-start-to-finish). The app exists, but it has no Detox tests.
- [Part B: start mid-project](#part-b-start-mid-project). The project already has Detox tests, and some are flaky.

The commands and stops are how bstack works. The app, the numbers, and Claude's replies are made up, and yours will look different. For the reference, see the [router guide](../biplav-mode.md).

## Part A: start to finish

### A1. Install Detox and build the app once

bstack does not install Detox for you. Follow the [Detox setup guide](https://wix.github.io/Detox/docs/introduction/getting-started) until you have a `.detoxrc.js` and the app builds:

```
npx detox build -c ios.sim.debug
```

Use the configuration names from your own `.detoxrc.js`. Do not continue until the build works: no test can run without it.

### A2. Set up bstack

```
/bstack:init
```

It detects a mobile project and asks what it cannot find. Example answers:

> 1. Screen objects: yes.
> 2. Test data: through the API.
> 3. Test cases and bugs: Jira.
> 4. Environment: the staging backend. The test accounts are in the team password manager.

Say yes to the Detox lint config and its packages. Then restart Claude Code.

### A3. Agree on test IDs

Detox finds elements by `testID`. In an app that never had tests, most elements have none. Agree with the developers on one pattern, for example `<screen>.<element>`:

```
login.emailInput
login.passwordInput
login.submitButton
```

### A4. Write the first tests

```
/bstack:biplav-mode write Detox tests for login on iOS.
A wrong password shows "Invalid email or password". Use the ios.sim.debug configuration.
This is a new test project, so also make the folders and the screen objects.
```

It runs the `new-feature` playbook, shows the case table, and **stops**:

| ID | Title | Priority | Level | Automate |
|---|---|---|---|---|
| TC-001 | User can log in with valid credentials | P0 | UI | Yes |
| TC-002 | Login shows an error for a wrong password | P1 | UI | Yes |
| TC-003 | User stays logged in after an app restart | P1 | UI | Yes |
| TC-004 | Login rejects 10 bad email formats | P2 | API | Later |

TC-004 is an API case on purpose. Device tests are slow, so many input combinations belong at the API level.

Reply `approved`, or give your changes.

### A5. Answer the test ID question

If an element has no `testID`, it **stops** again, because this changes product code:

> The login button has no `testID`. I want to add `testID="login.submitButton"` in `src/screens/Login.tsx`. It does not change what the user sees. May I?

Say yes, or send the list to the developers. If you say no, that case stays in **Not tested**.

After a change in the app code, a release build must be built again. A debug build usually loads the new code from Metro.

It writes the code in this layout:

```
e2e/specs/auth/login.e2e.ts
e2e/screens/login.screen.ts
e2e/helpers/app.ts
e2e/data/factories.ts
```

### A6. Let it verify

It runs the new tests 3 times on the simulator, then starts the review gate.

- The mutation check cannot run, because the tests need a simulator.
- If the project has a mock server, the review breaks a response there and expects the tests to fail.
- If it has no mock server, only the checklist and the attack pass run. The report says so.

A mock server is worth the work. Without it, you have less proof that your tests can fail.

### A7. Read the report

```
**Playbook:** new-feature
**Decisions:**
- Wait for a condition → used waitFor(...).withTimeout(10000), not sleep
- Ask before a guess → asked before adding login.submitButton
**Ran:** npx detox test -c ios.sim.debug e2e/specs/auth, 3 times → 9 passed
**Found:** nothing
**Not tested:** Android, TC-004, fault injection (no mock server)
**Run again:** npx detox test -c ios.sim.debug e2e/specs/auth
**Evidence:** .../evidence/login-ios.md
```

### A8. Add Android

```
/bstack:biplav-mode run the login tests on Android with the android.emu.debug configuration and fix what fails.
Keep the same specs for both platforms
```

A failure here goes to the `flaky-test` playbook, because a test fails on your computer. Differences between platforms go in a helper, not in the specs.

### A9. Add the next features, then CI

Do A4 to A7 for each feature. Test login through the UI only in the login spec. Other specs start logged in, through the API or a deep link.

No bstack skill covers CI setup. The router writes a short playbook and **stops** for your approval:

```
/bstack:biplav-mode set up a CI job that runs the Detox login tests on iOS with a release build.
Save the logs, screenshots, and videos of failed tests
```

**You now have** a Detox project with screen objects, stable test IDs, a lint check, tests for two platforms, and a CI job.

## Part B: start mid-project

You join a project with 25 Detox tests. The team runs the suite again and again until it is green.

### B1. Set up bstack without changing the project

```
/bstack:init
```

It does not change your tests or the team's files. Open `.bstack/conventions.md` and check it, because it wins over the bstack defaults. For Detox, these fields matter most:

```
| Run one file | `npx detox test -c ios.sim.release <file>` |
- Page objects: screen objects in e2e/screens
- Locator order: testID only
```

Also write how long a build takes and which device the team uses.

### B2. Check that you can run one test

Do this before you ask for any fix:

```
npx detox test -c ios.sim.release e2e/specs/auth/login.e2e.ts
```

If this fails on a fresh copy, the problem is the setup, not the tests.

### B3. Fix the worst flaky test

```
/bstack:biplav-mode e2e/specs/cart/checkout.e2e.ts is flaky on iOS. Fix it
```

The `flaky-test` playbook reproduces it first, with 5 runs on a device or simulator:

> 2 of 5 runs failed. The "Pay" button is covered by the keyboard when typing is slow. The test is wrong, not the app.

It hides the keyboard and waits for the button. Then it proves the fix with 8 runs (3 ÷ 0.4, rounded up).

If 8 runs take too long, tell it your limit:

```
You have time for 5 runs. Tell me how sure we can be
```

### B4. When the app is wrong

Sometimes the test is right:

> The order total shows $0 for about a second after login. The user can tap "Pay" in that time. The product is wrong.

It switches to the `bug-found` playbook, makes the steps as small as possible, and writes the bug report with the failure rate and the artifacts. It does not change the test to hide the bug, and it asks before it files anything in Jira.

### B5. A test that fails only in CI

```
/bstack:biplav-mode the login test fails in CI but passes on my simulator. The PR is #88
```

The `ci-failure` playbook downloads the logs and screenshots, then compares the device model, the OS version, and the build type. A common cause is a debug build on your computer and a release build in CI.

### B6. Add tests for a new feature

```
/bstack:biplav-mode write Detox tests for the new wishlist screen. Copy the style of e2e/specs/cart
```

This is `new-feature`, with the same stop at the case table and the same question about missing test IDs.

### B7. Teach it the project

The learning loop also logs failed commands. "The simulator is not booted" in several sessions becomes a proposed fact for `.bstack/conventions.md`:

```
/bstack:reflect
```

## What to say at each point

| Situation | Say |
|---|---|
| Nothing exists yet | Install Detox and build the app, then `/bstack:init` |
| A screen has no tests | `write Detox tests for <screen> on <platform>`, with the configuration name |
| A test is flaky | `<file> is flaky on <platform>. Fix it` |
| A test fails only in CI | `<test> fails in CI but passes on my simulator. The PR is #<n>` |
| It works on iOS but not on Android | `<file> fails on Android but passes on iOS` |
| You found a bug by hand | `write a bug report from these notes: ...` |
| You must hand over tests | `review the tests in <folder>` |
