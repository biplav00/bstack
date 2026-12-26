#!/usr/bin/env node
// bstack project detector. Prints JSON facts about the current project.
// Usage: node detect.mjs [projectRoot]
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.argv[2] || process.cwd();
const IGNORE = new Set([
  'node_modules', 'dist', 'build', 'playwright-report', 'test-results', 'blob-report',
  'ios', 'android', 'Pods', 'coverage', 'artifacts',
]);
const MAX_DEPTH = 5;
const MAX_FILES = 20000;
const TEST_RE = /\.(spec|e2e|test|cy)\.(ts|tsx|js|jsx|mjs)$|(^|\/)\.maestro\/(?!config\.ya?ml$).+\.ya?ml$/;

const rel = (p) => relative(root, p).split('\\').join('/');
const dirs = new Set();
const files = [];

function walk(dir, depth) {
  if (depth > MAX_DEPTH || files.length > MAX_FILES) return;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (IGNORE.has(e.name) || (e.name.startsWith('.') && e.name !== '.maestro')) continue;
      dirs.add(rel(full));
      walk(full, depth + 1);
    } else if (e.isFile()) {
      files.push(rel(full));
    }
  }
}
walk(root, 0);

const find = (re) => files.filter((f) => re.test(f));
const read = (f, max = 200000) => {
  try {
    return readFileSync(join(root, f), 'utf8').slice(0, max);
  } catch {
    return '';
  }
};
const count = (text, re) => (text.match(re) || []).length;

// package.json
let pkg = {};
try {
  pkg = JSON.parse(read('package.json'));
} catch {}
const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
const interesting = [
  '@playwright/test', 'playwright', 'detox', 'jest', 'vitest', 'eslint', '@biomejs/biome', 'prettier', 'eslint-plugin-playwright',
  'eslint-plugin-jest', '@typescript-eslint/parser', 'typescript', 'zod', 'ajv', 'react-native',
  'dotenv', '@faker-js/faker', 'supertest', 'axios',
  'cypress', 'webdriverio', '@wdio/cli', 'appium', '@wdio/appium-service', 'selenium-webdriver',
];
const deps = {};
for (const d of interesting) if (allDeps[d]) deps[d] = allDeps[d];
const scripts = {};
for (const [k, v] of Object.entries(pkg.scripts || {})) {
  // dev, start, serve and preview start the app, so init can suggest how to run it locally.
  if (/test|e2e|detox|playwright|lint|format|biome|prettier/i.test(k + ' ' + v) || /^(dev|start|serve|preview)$/.test(k)) scripts[k] = v;
}

const packageManager = files.includes('pnpm-lock.yaml')
  ? 'pnpm'
  : files.includes('yarn.lock')
    ? 'yarn'
    : files.includes('bun.lockb') || files.includes('bun.lock')
      ? 'bun'
      : files.includes('package-lock.json')
        ? 'npm'
        : null;

// configs
const configs = {
  playwright: find(/(^|\/)playwright\.config\.(ts|js|mjs|cjs)$/),
  detox: find(/(^|\/)(\.detoxrc(\.js|\.json|\.cjs)?|detox\.config\.(js|json|ts))$/),
  cypress: find(/(^|\/)cypress\.(config\.(ts|js|mjs|cjs)|json)$/),
  webdriverio: find(/(^|\/)wdio\.([\w-]+\.)*conf\.(ts|js|mjs|cjs)$/),
  biome: find(/(^|\/)biome\.jsonc?$/),
  prettier: find(/(^|\/)(\.prettierrc(\.[\w]+)?|prettier\.config\.(js|mjs|cjs|ts))$/),
  eslint: find(/(^|\/)eslint\.config\.(js|mjs|cjs|ts)$/),
  eslintLegacy: find(/(^|\/)\.eslintrc(\.(js|cjs|json|yml|yaml))?$/),
};

// test files
const testFiles = find(TEST_RE);
const byFolder = {};
for (const f of testFiles) {
  const parts = f.split('/');
  const key = parts.length > 2 ? parts.slice(0, 2).join('/') : parts[0];
  byFolder[key] = (byFolder[key] || 0) + 1;
}

// layout folders (any depth)
const named = (names) =>
  [...dirs].filter((d) => names.includes(d.split('/').pop().toLowerCase()));
const layout = {
  pageObjects: named(['pages', 'page-objects', 'pageobjects', 'page_objects', 'po', 'pom']),
  screens: named(['screens']),
  fixtures: named(['fixtures']),
  data: named(['data', 'test-data', 'testdata', 'factories', 'mocks']),
  helpers: named(['helpers', 'utils', 'support']),
  apiClients: named(['clients', 'api']),
  schemas: named(['schemas']),
};

// usage signals
const signals = {
  waitForTimeout: 0, testStep: 0, smokeTag: 0, regressionTag: 0, getByRole: 0, getByTestId: 0,
  cssLocator: 0, testExtend: 0, storageState: 0, byId: 0, byText: 0, describe: 0,
  caseIds: 0, requestFixture: 0, onlyOrSkip: 0, cyGet: 0, dataCy: 0, cyIntercept: 0,
};
for (const f of testFiles.slice(0, 300)) {
  const t = read(f);
  // cy.wait(500) is a fixed wait; cy.wait('@alias') waits for a request and is fine.
  signals.waitForTimeout += count(t, /waitForTimeout\(|\bsleep\(|\bcy\.wait\(\s*\d/g);
  signals.cyGet += count(t, /\bcy\.get\(/g);
  signals.dataCy += count(t, /\[data-(cy|test|testid)=/g);
  signals.cyIntercept += count(t, /\bcy\.intercept\(/g);
  signals.testStep += count(t, /test\.step\(/g);
  signals.smokeTag += count(t, /@smoke/g);
  signals.regressionTag += count(t, /@regression/g);
  signals.getByRole += count(t, /getByRole\(/g);
  signals.getByTestId += count(t, /getByTestId\(/g);
  signals.cssLocator += count(t, /(page|this\.page)\.locator\(/g);
  signals.testExtend += count(t, /\.extend</g) + count(t, /\.extend\(/g);
  signals.storageState += count(t, /storageState/g);
  signals.byId += count(t, /by\.id\(/g);
  signals.byText += count(t, /by\.text\(/g);
  signals.describe += count(t, /\bdescribe\(/g);
  signals.caseIds += count(t, /\bTC-\d+/g);
  signals.requestFixture += count(t, /\{\s*request\s*[,}]/g);
  signals.onlyOrSkip += count(t, /\.(only|skip)\(/g);
}

// naming style
const nameStyle = {
  specSuffix: testFiles.some((f) => /\.spec\./.test(f))
    ? '.spec'
    : testFiles.some((f) => /\.e2e\./.test(f))
      ? '.e2e'
      : testFiles.some((f) => /\.test\./.test(f))
        ? '.test'
        : testFiles.some((f) => /\.cy\./.test(f))
          ? '.cy'
          : null,
  kebabFileNames:
    testFiles.length > 0 &&
    testFiles.every((f) => /^[a-z0-9.\-/_]+$/.test(f.split('/').pop())),
};

const appium = Boolean(deps.appium || deps['@wdio/appium-service']);
const found = [
  ['playwright', 'web', deps['@playwright/test'] || configs.playwright.length],
  ['cypress', 'web', deps.cypress || configs.cypress.length],
  // WebdriverIO drives browsers on its own, and mobile apps through Appium.
  ['webdriverio', appium ? 'mobile' : 'web', deps.webdriverio || deps['@wdio/cli'] || configs.webdriverio.length],
  ['selenium', 'web', deps['selenium-webdriver']],
  ['detox', 'mobile', deps.detox || configs.detox.length],
  ['appium', 'mobile', appium],
  ['maestro', 'mobile', [...dirs].some((d) => /(^|\/)\.maestro$/.test(d))],
  ['supertest', 'api', deps.supertest],
].filter(([, , hit]) => hit);
const frameworks = found.map(([name]) => name);
const target =
  ['web', 'mobile', 'api'].filter((t) => found.some(([, kind]) => kind === t)).join('+') || 'unknown';

const out = {
  root,
  target,
  frameworks,
  packageManager,
  deps,
  scripts,
  configs,
  tests: { count: testFiles.length, byFolder, nameStyle },
  layout,
  signals,
  bstack: {
    initialized: existsSync(join(root, '.bstack', 'config.json')),
    conventions: existsSync(join(root, '.bstack', 'conventions.md')),
    claudeMd: existsSync(join(root, 'CLAUDE.md')),
    gitignore: existsSync(join(root, '.gitignore')),
  },
};

console.log(JSON.stringify(out, null, 2));
