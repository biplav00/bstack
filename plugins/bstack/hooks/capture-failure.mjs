// PostToolUseFailure: log tool failures as weak signals. One failure is noise.
// The curator promotes a pattern only when it repeats across sessions. For QA work this finds
// environment facts, such as a test command that needs a given Node version or a missing env variable.
import { appendSignal, enabled, isMain, paths, projectDir, readInput, truncate } from "./lib.mjs";

const IGNORE = [/interrupt/i, /user (rejected|denied|declined)/i, /permission/i, /\[bstack guard\]/];

export function shouldLog(input) {
  const error = String(input?.error ?? "");
  return !!error && !input.is_interrupt && !IGNORE.some((re) => re.test(error));
}

if (isMain(import.meta.url)) {
  try {
    const input = await readInput();
    const project = projectDir(input);
    if (!enabled(project) || !shouldLog(input)) process.exit(0);
    const ti = input.tool_input ?? {};
    appendSignal(paths(project), {
      kind: "tool_failure",
      strength: "weak",
      session_id: input.session_id,
      transcript_path: input.transcript_path,
      tool: input.tool_name,
      input: truncate(ti.command ?? ti.file_path ?? ti, 300),
      text: truncate(String(input.error), 800),
    });
  } catch {}
  process.exit(0);
}
