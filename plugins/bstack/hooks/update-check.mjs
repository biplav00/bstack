// SessionStart: tell the user when a newer bstack version exists. It reads one public version string
// and never downloads or runs code. The check runs in a background process, so the session does not wait.
// Opt out: set `"update": { "check": false }` in .bstack/config.json, or set BSTACK_NO_UPDATE_CHECK=1.
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { dataRoot, emit, installed, isMain, projectDir, readInput, readJson, setupDir, writeJson } from "./lib.mjs";

export const DEFAULT_URL = "https://raw.githubusercontent.com/biplav00/bstack/main/plugins/bstack/.claude-plugin/plugin.json";
export const DAY_MS = 24 * 60 * 60 * 1000;
const SEMVER = /^\d+\.\d+\.\d+$/;

export function isNewer(latest, current) {
  if (!SEMVER.test(latest ?? "") || !SEMVER.test(current ?? "")) return false;
  const a = latest.split(".").map(Number);
  const b = current.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

export function installedVersion() {
  const f = join(dirname(fileURLToPath(import.meta.url)), "..", ".claude-plugin", "plugin.json");
  return readJson(f, {}).version ?? null;
}

export const cacheFile = () => join(dataRoot(), "update.json");

export function optedOut(project) {
  if (process.env.BSTACK_NO_UPDATE_CHECK) return true;
  return readJson(join(setupDir(project), ".bstack", "config.json"), {})?.update?.check === false;
}

/** Pure decision: should a refresh start, and should the user see a notice? */
export function decide({ cache, current, now = Date.now() }) {
  const refresh = !cache || !Number.isFinite(cache.checkedAt) || now - cache.checkedAt > DAY_MS;
  const notice = !!cache && isNewer(cache.latest, current) && cache.notified !== cache.latest;
  return { refresh, notice };
}

export function noticeText(current, latest) {
  return `[bstack] A new version is available: ${latest} (you have ${current}). To get it, run /plugin marketplace update bstack-marketplace, then /plugin update bstack@bstack-marketplace, and restart Claude Code.`;
}

/** Fetch the newest published version. Returns a version string or null. Never throws. */
export async function fetchLatest(url = process.env.BSTACK_UPDATE_URL || DEFAULT_URL, timeoutMs = 4000) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: "application/json" } });
    if (!res.ok) return null;
    const v = (await res.json())?.version;
    return SEMVER.test(v ?? "") ? v : null;
  } catch {
    return null;
  }
}

/** Fetch and store the result. A failed fetch keeps the old answer and only moves the clock. */
export async function refresh(now = Date.now()) {
  const file = cacheFile();
  const old = readJson(file, {}) ?? {};
  const latest = await fetchLatest();
  const next = { ...old, checkedAt: now };
  if (latest) {
    next.latest = latest;
    if (old.latest !== latest) delete next.notified;
  }
  writeJson(file, next);
  return next;
}

if (isMain(import.meta.url)) {
  try {
    if (process.argv[2] === "--refresh") {
      await refresh();
      process.exit(0);
    }
    const input = await readInput();
    const project = projectDir(input);
    if (!installed(project) || optedOut(project) || input.source === "compact") process.exit(0);
    const current = installedVersion();
    const cache = readJson(cacheFile(), null);
    const d = decide({ cache, current });
    if (d.refresh && !process.env.BSTACK_NO_UPDATE_REFRESH) {
      spawn(process.execPath, [fileURLToPath(import.meta.url), "--refresh"], { detached: true, stdio: "ignore", env: process.env }).unref();
    }
    if (d.notice) {
      writeJson(cacheFile(), { ...cache, notified: cache.latest });
      emit({ systemMessage: noticeText(current, cache.latest) });
    }
  } catch {}
  process.exit(0);
}
