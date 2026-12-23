// UserPromptSubmit: capture human feedback (corrections, explicit lessons) into the per-project inbox.
// This is the capture half of the loop. /bstack:reflect and /bstack:dream do the learning.
import { appendSignal, emit, enabled, isMain, paths, projectDir, readInput, truncate, warn } from "./lib.mjs";

const EXPLICIT = /^\s*(learn|remember|lesson|rule)\s*[:!]\s*/i;

// Anchored near the start of the prompt to keep false positives low. /bstack:reflect also scans the conversation.
const CORRECTION = [
  /^\s*(no|nope)\b(?!\s+(problem|worries|rush|need|hurry|issue|thanks))/i,
  /^\s*(wrong|stop|undo|revert)\b/i,
  /^\s*(that'?s|this is|it'?s) (not|wrong|incorrect|broken)\b/i,
  /^\s*(actually|instead|i said)\b/i,
  /\b(i (already )?told you|you (forgot|missed|ignored|broke)|why did you|you should(n'?t)? have)\b/i,
  /\b(again\?|stop doing|not what i (asked|wanted|meant))\b/i,
];

// Also how a new request starts ("Always use pnpm here"), so it is only a possible correction.
const PREFERENCE = /^\s*(don'?t|do not|never|always)\b/i;

export function classify(prompt) {
  if (!prompt || prompt.startsWith("/")) return null;
  if (EXPLICIT.test(prompt)) return { kind: "lesson", strength: "strong", text: prompt.replace(EXPLICIT, "") };
  if (CORRECTION.some((re) => re.test(prompt))) return { kind: "correction", strength: "medium", text: prompt };
  if (PREFERENCE.test(prompt)) return { kind: "correction", strength: "weak", text: prompt };
  return null;
}

export function contextFor(hit, id) {
  const lintFirst = "First ask: can an ESLint rule, a guard, or a helper catch this mistake? A check is better than a prose rule.";
  if (hit.kind === "lesson")
    return `[bstack] The user flagged a durable lesson (signal ${id}). Acknowledge it in one line and apply it now. /bstack:reflect will make it permanent after approval. ${lintFirst}`;
  if (hit.strength === "weak")
    return `[bstack] This prompt states a preference (signal ${id}). Follow it. If it corrects something you already did, fix that too. Do not apologize for a mistake you did not make.`;
  return `[bstack] This prompt looks like a correction (signal ${id}). Work out what you got wrong and what would have prevented it, then fix it. Do not argue. ${lintFirst}`;
}

if (isMain(import.meta.url)) {
  try {
    const input = await readInput();
    const project = projectDir(input);
    if (!enabled(project)) process.exit(0);
    const hit = classify(typeof input.prompt === "string" ? input.prompt : "");
    if (!hit) process.exit(0);
    const entry = appendSignal(paths(project), {
      kind: hit.kind,
      strength: hit.strength,
      session_id: input.session_id,
      transcript_path: input.transcript_path,
      text: truncate(hit.text, 1500),
    });
    emit({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: contextFor(hit, entry.id) } });
  } catch (e) {
    warn("capture-feedback could not save feedback", e);
    process.exit(0);
  }
}
