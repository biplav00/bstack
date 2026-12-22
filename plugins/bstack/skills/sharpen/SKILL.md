---
name: sharpen
description: Rewrite a rough QA request into a clear, deeper prompt without doing the task. Run it with /bstack:sharpen <request> before a large or important job.
argument-hint: "<your rough request>"
disable-model-invocation: true
allowed-tools: Read Grep Glob
---

# sharpen

Turn the user's rough request into a prompt that gets a better result. Deeper, not bigger. Do not do the task. Do not edit files.

If the user gave no request, use the last task they described in this conversation. If there is none, ask for one and stop.

## Steps

1. **Find the facts.** Read `.bstack/conventions.md` if it exists. Find the real files, test names, commands, and existing test style that the request is about. Never invent a file name, a rule, or a number.
2. **Think like a senior QA engineer.** Answer these for yourself:
   - What would they check that the user did not mention? Keep only what serves the user's goal.
   - What source would they start from (the ticket, the API spec, the failing output, the product code) instead of a summary?
   - Which technique fits (boundary values, state transitions, roles, reproduce first, a mutation check)?
   - What proves that the result is right, other than Claude saying so?
3. **Write the prompt.** Include only the parts that help:
   - the goal, in one sentence
   - the target and the scope, with real names
   - the source to start from
   - what to check
   - what not to touch
   - done when: a result someone can check
4. **Mark the gaps.** For a product rule or a choice that only the user can make, write `[fill in: <question>]` in the prompt. Do not answer it for them.

## Output

A code block with the prompt, ready to paste. Start it with `/bstack:biplav-mode`.

Under it:

- **Added:** what you added that the user did not say, and why, one line each.
- **Fill in:** the open `[fill in: ...]` questions, or "nothing".

Then stop. The user sends the prompt.

## Rules

- Keep the user's goal. If the request is already clear, say so and change nothing.
- Keep the prompt under 150 words, unless the request itself is longer.
- Use plain words and short sentences.
