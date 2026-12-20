// Stop: once for each session, after enough human feedback, remind the USER that /bstack:reflect exists.
// It never blocks Claude. The message goes to the user (systemMessage), not to the model.
import { emit, enabled, isMain, paths, projectDir, readInput, readJson, readJsonl, writeJson } from "./lib.mjs";

export const THRESHOLD = Number(process.env.BSTACK_NUDGE_THRESHOLD || 2);

if (isMain(import.meta.url)) {
  try {
    const input = await readInput();
    const project = projectDir(input);
    if (!enabled(project) || input.stop_hook_active || !input.session_id) process.exit(0);
    const p = paths(project);
    const state = readJson(p.state, { nudged: [] });
    if (state.nudged?.includes(input.session_id)) process.exit(0);
    const mine = readJsonl(p.inbox).filter((e) => e.session_id === input.session_id && e.strength !== "weak");
    if (mine.length < THRESHOLD) process.exit(0);
    writeJson(p.state, { ...state, nudged: [...(state.nudged ?? []).slice(-50), input.session_id] });
    emit({ systemMessage: `💡 ${mine.length} corrections or lessons captured this session. Run /bstack:reflect to make them permanent.` });
  } catch {}
  process.exit(0);
}
