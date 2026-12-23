// PostToolUseFailure: log tool failures as weak signals. One failure is noise.
// The curator promotes a pattern only when it repeats across sessions. For QA work this finds
// environment facts, such as a test command that needs a given Node version or a missing env variable.
import { appendSignal, enabled, isMain, paths, projectDir, readInput, readJsonl, truncate, warn } from "./lib.mjs";

const IGNORE = [/interrupt/i, /user (rejected|denied|declined)/i, /permission/i, /\[bstack guard\]/];
// A test run that fails its assertions is normal QA work, not something to learn.
const TEST_FAILED = /\b\d+ (failed|failing)\b|Tests?:\s+\d+ failed|AssertionError|\bexpect\(.*\)\.\w+|[✘✗×] /;
// ...unless the environment broke it. That is what the loop should learn.
const ENV_PROBLEM = /command not found|ENOENT|Cannot find module|Executable doesn't exist|ECONNREFUSED|EADDRINUSE|not booted|No (simulator|emulator|device)|Unsupported engine|required node/i;

export function shouldLog(input) {
  const error = String(input?.error ?? "");
  if (!error || input.is_interrupt || IGNORE.some((re) => re.test(error))) return false;
  return !TEST_FAILED.test(error) || ENV_PROBLEM.test(error);
}

/** The same failure again in one session adds nothing: the curator counts sessions, not runs. */
export function isRepeat(inbox, entry) {
  return inbox.some((e) => e.kind === "tool_failure" && e.session_id === entry.session_id && e.input === entry.input && e.text === entry.text);
}

if (isMain(import.meta.url)) {
  try {
    const input = await readInput();
    const project = projectDir(input);
    if (!enabled(project) || !shouldLog(input)) process.exit(0);
    const ti = input.tool_input ?? {};
    const p = paths(project);
    const entry = {
      kind: "tool_failure",
      strength: "weak",
      session_id: input.session_id,
      transcript_path: input.transcript_path,
      tool: input.tool_name,
      input: truncate(ti.command ?? ti.file_path ?? ti, 300),
      text: truncate(String(input.error), 800),
    };
    if (!isRepeat(readJsonl(p.inbox), entry)) appendSignal(p, entry);
  } catch (e) {
    warn("capture-failure could not save the failure", e);
  }
  process.exit(0);
}
