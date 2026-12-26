# QA conventions for this project

Read this file before you write or change tests. It describes how this project works. If this file and a bstack default skill disagree, this file wins.

Keep this file under 150 lines. Run `/bstack:reflect review` to clean it.

## Project

- Target: <web | mobile | API | web + API>
- Test framework: <UI and API test frameworks>
- Tools: <language, schema library, ...>
- Linter: <ESLint | Biome | ... | none>
- Formatter: <Prettier | Biome | ... | none>
- Package manager: <npm | pnpm | yarn>
- App under test and environments: <name, URLs, test environment>

## Commands

| Task | Command |
|---|---|
| Run all tests | `<command>` |
| Run smoke tests | `<command>` |
| Run one file | `<command>` |
| Lint tests | `<command>` |
| Check formatting | `<command>` |
| Start the app locally | `<command, or "none: tests use <environment>">` |

- App ready when: <a URL that answers, or a log line>

## Layout

- Tests: `<folder>` (file name pattern: `<pattern>`)
- Page or screen objects: `<folder or "none">`
- Fixtures: `<folder or "none">`
- Test data and factories: `<folder>`
- API clients and schemas: `<folder or "none">`

## Style

- Page objects: <thin page objects for locators and actions | none, fixtures and helpers only>
- Locator order: <role, label, text, testID, CSS last>
- Test names: <pattern, for example "user can <action> when <condition>">
- Tags: <@smoke, @regression, ...>
- Test case IDs in names: <yes (TC-001) | no>

## Test data

- How data is made: <API | database | UI | seeded>
- Cleanup: <fixture teardown | none>
- Accounts: <where the test accounts come from; never write secrets here>

## Test cases and bugs

- Test case tool: <Jira | TestRail | spreadsheet | Markdown in repo | none>
- Bug tool and template: <Jira project, labels, severity names>

## Learned rules

This file holds project facts (commands, folders, accounts, environments). Imperative rules that came from your corrections are in `.claude/rules/bstack-learned.md`. Lint rules are in the linter config. Guards are in `.bstack/guards.json`. `/bstack:reflect` writes to all of them after you approve.
