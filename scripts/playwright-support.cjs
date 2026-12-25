'use strict';

const fs = require('node:fs');
const path = require('node:path');

function hasInstalledBrowser(dir) {
  if (!dir || !fs.existsSync(dir)) return false;
  try {
    return fs.readdirSync(dir).some((name) => /^chromium(?:_headless_shell)?-\d+$/.test(name));
  } catch {
    return false;
  }
}

function ensureBrowsersPath() {
  if (hasInstalledBrowser(process.env.PLAYWRIGHT_BROWSERS_PATH)) {
    process.env.PLAYWRIGHT_SKIP_BROWSER_GC = '1';
    return process.env.PLAYWRIGHT_BROWSERS_PATH;
  }
  const candidates = [
    path.resolve(__dirname, '../.crystal-local/c13/browsers'),
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'ms-playwright') : '',
  ].filter(Boolean);
  const found = candidates.find(hasInstalledBrowser);
  if (found) {
    process.env.PLAYWRIGHT_BROWSERS_PATH = found;
    process.env.PLAYWRIGHT_SKIP_BROWSER_GC = '1';
    return found;
  }
  return process.env.PLAYWRIGHT_BROWSERS_PATH;
}

ensureBrowsersPath();

const playwright = require('../.crystal-local/m1-code-oss/node_modules/playwright');

function headlessShellPath() {
  const browsersPath = ensureBrowsersPath();
  const corePkg = require.resolve('playwright-core/package.json', {
    paths: [path.resolve(__dirname, '../.crystal-local/m1-code-oss/node_modules/playwright')],
  });
  const browsers = require(path.join(path.dirname(corePkg), 'browsers.json')).browsers;
  const entry = browsers.find((b) => b.name === 'chromium-headless-shell');
  if (entry && browsersPath) {
    const candidate = path.join(
      browsersPath,
      'chromium_headless_shell-' + entry.revision,
      'chrome-headless-shell-win64',
      'chrome-headless-shell.exe',
    );
    if (fs.existsSync(candidate)) return candidate;
  }
  // Fallback: match the executable directory derived from Playwright itself.
  const derived = path.resolve(
    playwright.chromium.executablePath(),
    '../../../chromium_headless_shell-' +
      (entry?.revision || '') +
      '/chrome-headless-shell-win64/chrome-headless-shell.exe',
  );
  if (entry && fs.existsSync(derived)) return derived;
  throw Error(
    'Playwright chromium-headless-shell executable not found. Checked PLAYWRIGHT_BROWSERS_PATH=' +
      String(browsersPath || ''),
  );
}

module.exports = {
  playwright,
  chromium: playwright.chromium,
  _electron: playwright._electron,
  headlessShellPath,
  ensureBrowsersPath,
};
