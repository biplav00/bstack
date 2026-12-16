#!/usr/bin/env node
// bstack Stop hook.
// If the user corrected the agent in this turn, block the stop once and ask
// the agent to use the `learn` skill. Any error makes the hook exit cleanly.
//
// Only runs in projects that have .bstack/config.json (made by /bstack:init).
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

function loadMarkers(cwd) {
  const custom = join(cwd, '.bstack', 'markers.txt');
  const file = existsSync(custom) ? custom : join(here, 'markers.txt');
  return readFileSync(file, 'utf8')
    .split('\n')
    .map((l) => l.trim().toLowerCase())
    .filter((l) => l && !l.startsWith('#'));
}

function userTexts(lines, from) {
  const texts = [];
  for (let i = from; i < lines.length; i++) {
    let row;
    try {
      row = JSON.parse(lines[i]);
    } catch {
      continue;
    }
    if (row.type !== 'user' || row.isMeta || row.isSidechain) continue;
    const c = row.message && row.message.content;
    const parts =
      typeof c === 'string'
        ? [c]
        : Array.isArray(c)
          ? c.filter((p) => p && p.type === 'text').map((p) => p.text)
          : [];
    for (const t of parts) {
      // Skip system text, command output, and hook feedback. Count only typed text.
      if (typeof t === 'string' && !t.trimStart().startsWith('<')) texts.push(t);
    }
  }
  return texts;
}

function main() {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  if (input.stop_hook_active) return;

  const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const cfgPath = join(cwd, '.bstack', 'config.json');
  if (!existsSync(cfgPath)) return;
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  if (cfg.learn && cfg.learn.hook === false) return;

  const transcript = input.transcript_path;
  if (!transcript || !existsSync(transcript)) return;

  const sessionId = input.session_id || 'unknown';
  const stateDir = join(cwd, '.bstack', 'state');
  const offsetFile = join(stateDir, `${sessionId}.offset`);
  let offset = 0;
  try {
    offset = parseInt(readFileSync(offsetFile, 'utf8'), 10) || 0;
  } catch {}

  const lines = readFileSync(transcript, 'utf8').split('\n').filter(Boolean);
  if (offset > lines.length) offset = 0;

  const texts = userTexts(lines, offset);

  try {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(offsetFile, String(lines.length));
  } catch {}

  const markers = loadMarkers(cwd);
  const matched = new Set();
  for (const t of texts) {
    const low = t.toLowerCase();
    for (const m of markers) if (low.includes(m)) matched.add(m);
  }
  if (matched.size === 0) return;

  const reason =
    `bstack: the user seems to correct you in this turn (matched: ${[...matched].slice(0, 3).join(', ')}). ` +
    `Use the "learn" skill now. Session ID: ${sessionId}. ` +
    `Classify the message. If it is only a one-time decision for this task, write one line and stop. ` +
    `Otherwise record or update the lesson, and follow the episode rules.`;
  process.stdout.write(JSON.stringify({ decision: 'block', reason }));
}

try {
  main();
} catch {
  // Never block the user because of a hook error.
}
process.exit(0);
