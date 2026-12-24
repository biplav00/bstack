---
name: reflect
description: Turn feedback (corrections and "learn:" lessons in the conversation, repeated command failures, dream reports) into lint rules, guards, rules, playbooks, or conventions. The user approves every change. Use on /bstack:reflect, when the user asks to review captured feedback, or at the end of a task that had corrections. Never in the middle of a task.
argument-hint: "[--session | list | review]"
allowed-tools: Read Grep Glob Edit Write Bash(bstack-learn where *) Bash(bstack-learn stats *) Bash(bstack-learn list *) Bash(bstack-learn archive *) Bash(bstack-learn guards *) Bash(bstack-learn rules *) Bash(bstack-learn report *) Bash(npx eslint *)
---

# /bstack:reflect

The loop: **capture** (a hook logs failed commands; you find corrections in the conversation) → **curate** (learn or ignore, and where) → **approve** (the user) → **apply** → **archive**. You do every step after capture.

Every `bstack-learn` call ends with `--data "${CLAUDE_PLUGIN_DATA}"`, after the subcommand. This value is filled in when the skill loads. Keep it in each call.
In this text, `L <subcommand>` means `bstack-learn <subcommand> --data "${CLAUDE_PLUGIN_DATA}"`.

The loop works only in projects set up with `/bstack:init`. If `.bstack/config.json` is missing, say so in one line and stop.

## Arguments

| Argument | Action |
|---|---|
| none | Run Steps 1 to 5 |
| `--session` | Same, but only for signals from this session |
| `list` | Run `L list` and `L stats`. Show the result. Stop |
| `review` | Run the Review section at the end |

## 1. Gather
- `L where`, then `L stats`, then `L list --json`. With `--session`, add `--session <this session id>`.
- `L report list --pending` lists dream reports that wait for review.
- **Scan this conversation too.** No hook records corrections. Find every correction and `learn: <lesson>` message, also polite or indirect ones ("hmm, can we keep the old name?"). Add each one you find as a signal named `conv-1`, `conv-2`, and so on.

If nothing is waiting and the conversation has no corrections, say so in one line and stop.

## 2. Curate
- **5 signals or fewer, and no dream reports:** apply the tests and the placement order from the `bstack-curator` agent yourself.
- **More:** give the work to the `bstack-curator` agent. Send it the inbox JSON, the conversation signals, the report paths, and the output of `L where`.

Check every proposal before you show it: search the target to confirm the rule is not already there, and confirm the path is right.

**Prove each guard before you show it.** Take the real command or file path from the signal, and a similar one that must stay allowed:
`L guards test --tool bash|file --pattern '<regex>' --bad '<the past mistake>' --good '<a normal use>'`
It must print `ok`. If it fails, fix the pattern. If the signal does not hold the real text, say that the example is made up.

Rules to remember:
- **Check first.** A lint rule or a guard beats a prose rule. If a lint rule can catch the mistake, propose it first.
- A repeated tool failure (2 or more sessions) is usually an environment fact. Put it in `.bstack/conventions.md`, or in a playbook if it has steps.
- If a rule already exists and the mistake happened again, the rule is too weak. Propose a stronger check. Say that this is why.

## 3. Approve
Show one table:

| # | Learn | Kind | Scope | Where | Signals |
|---|---|---|---|---|---|

Under the table, show the exact text, diff, or `bstack-learn` command for each proposal. For a guard, add the `guards test` result. Add one line for the ignored signals, with a short reason for each.

**Scope.** Each `learned-rule` is `project` or `global`. Write the curator's suggestion in the Scope column, with `?` after it (`global?`). Suggest `global` when the rule is about the user's machine or way of working (shell, git, editor, tools) and not about this project. Every other kind is `project`: lint rules, guards, and conventions only work inside one project.

Then ask with one `AskUserQuestion` call: which proposals to apply (options: all, none; the user can type a list of numbers or edits), and, if any scope has a `?`, whether each `?` scope is right (options: as suggested, all project). **Do not apply anything before the user answers.**

## 4. Apply
| Kind | What to do |
|---|---|
| `eslint` | Edit the project's `eslint.config.mjs`. **Prove it:** run `npx eslint --stdin --stdin-filename <test folder>/proof.spec.ts` (use the project's file pattern) with the past mistake on stdin. The new rule must report it. If it does not, fix the config, or undo it and say so. Then run `npx eslint <test folder>` and report new errors. If many old tests fail, make the rule a warning and tell the user |
| `guard` | Run the approved `L guards add …` command exactly as shown. Then run `L guards list` to confirm |
| `path-rule` | Create or extend `.claude/rules/<topic>.md` with `paths:` frontmatter |
| `playbook` | Write `.claude/playbooks/<slug>.md` with the frontmatter line `when: …` |
| `learned-rule` | Run `L rules init` (project) or `L rules init --global` (global, `~/.claude/rules/learned.md`). It prints the file path. Add the rule under `## Rules` in the format given in the file header. Check that file for the same rule first |
| `convention` | Edit the correct field in `.bstack/conventions.md` |
| `skill-patch` | Write the text to `.bstack/proposed-skill-edits/<skill>.md`. Tell the user to apply it in their bstack repo. Never edit installed plugin files |

If the learned rules file has more than 35 rules, add the curator's consolidation suggestions to the same approval round.

## 5. Archive
Archive only ids from `L list`. The `conv-` signals are not in the inbox.

- Applied: `L archive <ids...> --outcome promoted --note "<target>"`
- Rejected or ignored: `L archive <ids...> --outcome ignored --note "<reason>"`
- Folded into an existing rule: `L archive <ids...> --outcome merged`
- Dream reports: `L report done <path>`

End with one line that says what changed, and which checks you proved. Example: "1 lint rule (proven on the past mistake), 1 convention added. 4 signals ignored." Do not commit unless the user asks.

## Review (`/bstack:reflect review`)
1. Read the learned rules files (project and global, from `L where`), `.bstack/guards.json`, `.bstack/conventions.md`, and `.claude/playbooks/`.
2. Find rules that say the same thing. Propose a merge.
3. Find rules that conflict with each other or with conventions. Ask the user which is right with `AskUserQuestion`, with the conflicting rules as options.
4. Find rules that an ESLint rule or a guard now covers. Propose to remove the prose rule.
5. Find lint rules in the learned rules file that are no longer in the ESLint config.
6. Check the sizes: the learned rules file under 40 rules, `conventions.md` under 150 lines. If longer, propose a shorter version.
7. Show a summary. Ask for approval with `AskUserQuestion`. Apply changes only after approval.

## Safety rules
- Never apply a permanent change before the user says yes.
- Never edit files in the plugin cache or in any marketplace-installed plugin.
- Never edit `bstack` state files by hand. Use the `bstack-learn` CLI.
- Never save secrets or personal data into rules, guards, or playbooks.
- If a command fails, say so in one line and continue. Do not loop.
