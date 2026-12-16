---
name: update
description: Update bstack to the newest version. Use when the user types /bstack:update or says bstack has a new version. Runs the Claude Code plugin update commands and tells the user to restart.
disable-model-invocation: true
---

# update

Update bstack to the newest version.

## Steps

1. Check the versions: run `bstack-learn update check --data "${CLAUDE_PLUGIN_DATA}"`. It prints JSON with `current`, `latest`, and `newer`.
   - If `latest` is `null`, GitHub was not reachable. Say so. Still try step 2, because the marketplace may have a newer version.
   - If `newer` is `false`, say "bstack is up to date (version X)". Stop.
2. Refresh the marketplace: run `claude plugin marketplace update bstack-marketplace`.
3. Update the plugin: run `claude plugin update bstack@bstack-marketplace`.
4. Show the result: run `claude plugin list` and find the bstack lines. Report the installed version.
5. Tell the user: "Restart Claude Code to load the new version."

## If a command fails

- Do not retry more than once.
- Show the error line. Give the same two commands as slash commands for the user to run: `/plugin marketplace update bstack-marketplace` and `/plugin update bstack@bstack-marketplace`.
- If the error says the marketplace is not found, give: `/plugin marketplace add biplav00/bstack`.

## Auto-update

Claude Code leaves auto-update off for marketplaces that are not official. A plugin cannot turn it on. Tell the user how to do it, once:
`/plugin` → **Marketplaces** tab → `bstack-marketplace` → turn on auto-update.

bstack also checks for a new version once a day in the background. It shows a one-line notice at session start when a new version exists. To turn this off, set `"update": { "check": false }` in `.bstack/config.json`.
