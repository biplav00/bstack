// PreToolUse(Write|Edit|MultiEdit|NotebookEdit): keep secrets out of agent edits, keep `.only` out of
// test files, ask before a test is skipped, and protect the loop's own state.
import { basename } from "node:path";
import { customGuards, firstMatch, installed, isMain, paths, preToolDecision, projectDir, readInput } from "./lib.mjs";

const TEST_FILE = /\.(spec|e2e|test|cy)\.(ts|tsx|js|jsx|mjs)$/;
// Also chained and Jest forms: test.describe.serial.only(), it.only.each(), fit(), xtest(). Not page.fit().
const FOCUSED = /\b(test|it|describe)(\.\w+)*\.only\s*[(.`]|(?<![.\w])f(it|describe)(\.\w+)*\s*[(`]/;
const SKIPPED = /\b(test|it|describe)(\.\w+)*\.(skip|fixme)\s*[(.`]|(?<![.\w])x(it|describe|test)(\.\w+)*\s*[(`]/;

export function builtin(p) {
  return [
    [(f) => /^\.env(\..+)?$/.test(basename(f)) && !/\.(example|sample|template)$/.test(f), "deny", "Do not write .env files. Ask the user to set secrets."],
    [(f) => /\.(pem|key|p12|pfx)$/.test(f) || /(^|\/)id_(rsa|ed25519|ecdsa)/.test(f), "deny", "Do not write private keys or certificates."],
    [(f) => /(^|\/)node_modules\//.test(f), "deny", "node_modules is installed output. Change package.json instead."],
    [(f) => f.startsWith(`${p.root}/`), "deny", "bstack state is managed by the `bstack-learn` CLI. Do not edit it directly."],
  ];
}

export function check(filePath, p = paths()) {
  return firstMatch([...builtin(p), ...customGuards(p, "file")], filePath);
}

/** All new text of an edit: Write content, Edit new_string, MultiEdit edits. */
export function newText(toolInput) {
  const t = toolInput ?? {};
  const parts = [t.content, t.new_string, t.new_source];
  if (Array.isArray(t.edits)) for (const e of t.edits) parts.push(e?.new_string);
  return parts.filter((x) => typeof x === "string").join("\n");
}

export function checkContent(filePath, text) {
  if (TEST_FILE.test(filePath) && FOCUSED.test(text)) {
    return { decision: "deny", reason: "Do not write .only into a test file. It skips every other test. Remove .only." };
  }
  if (TEST_FILE.test(filePath) && SKIPPED.test(text)) {
    return { decision: "ask", reason: "Skipping a test hides what it checks. Confirm with the user first, and say why in the report." };
  }
  return null;
}

if (isMain(import.meta.url)) {
  try {
    const input = await readInput();
    const project = projectDir(input);
    if (!installed(project)) process.exit(0);
    const f = input?.tool_input?.file_path ?? input?.tool_input?.notebook_path;
    // No input (stdin timed out or was garbled): the guard can't check, so ask rather than allow.
    if (typeof f !== "string") preToolDecision("ask", "[bstack guard] Could not read this edit, so it was not checked. Confirm first.");
    const hit = f && (check(f, paths(project)) || checkContent(f, newText(input.tool_input)));
    if (hit) preToolDecision(hit.decision, `[bstack guard] ${hit.reason}`);
  } catch {}
  process.exit(0);
}
