# bstack

Biplav's QA workflow skills for Claude Code. It is a small version of pstack, made for testing work.

## Install

```
/plugin marketplace add <your-github-user>/bstack
/plugin install bstack@bstack-marketplace
```

To test it before you push to GitHub, use the local folder:

```
/plugin marketplace add ./bstack
/plugin install bstack@bstack-marketplace
```

## Use

```
/bstack:bstack-mode write Playwright tests for the login page
/bstack:bstack-mode fix the flaky Detox test in e2e/checkout.test.ts
/bstack:bstack-mode test the POST /orders endpoint
```

`bstack-mode` is the router. It reads the task and picks one skill.

## Skills

| Skill | Use |
|---|---|
| `bstack-mode` | Router. Picks the skill and verifies the work |
| `playwright-tests` | Web tests (Playwright, TypeScript) |
| `detox-tests` | Mobile tests (Detox, React Native) |
| `api-tests` | API tests (REST, GraphQL) |

## Add a skill

1. Make `plugins/bstack/skills/<name>/SKILL.md` with `name` and `description` in the header.
2. Add the skill to the table in `bstack-mode`.
3. Every time you correct the agent, ask: can a lint rule, a type, or a check catch this? If yes, add that check. Do not only add a line to a skill.
