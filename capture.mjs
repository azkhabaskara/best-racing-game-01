// Takes the entry's screenshots: opens each ?shot= scene from the game/ files in headless
// Chrome (file:// with --allow-file-access-from-files, so the ES modules load), waits for
// window.__shotReady, and saves a 1280x720 JPEG. Run from the repo root:
//   NODE_PATH=$HOME/workspace/pocong-video/node_modules node capture.mjs
// Shots come from shots.json (name + query). Nothing here edits or composites a frame: each
// file is the game's own render, straight from the browser.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const here = fileURLToPath(new URL('.', import.meta.url));
const CHROME = '/opt/meta-chromium/chrome';
const POLICY_FILE = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const POLICY_HASH = '8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6';

const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-gpu',
    '--allow-file-access-from-files',
    '--window-size=1280,720',
    `--hatch-webgl-allowed-domains-file=${POLICY_FILE}`,
    `--hatch-webgl-allowed-domains-sha256=${POLICY_HASH}`,
  ],
  defaultViewport: { width: 1280, height: 720, deviceScaleFactor: 1 },
});
let failed = false;
try {
  for (const shot of shots) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(String(err)));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const url = `file://${join(here, 'game', 'index.html')}${shot.query}`;
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction('window.__shotReady === true', { timeout: 30000 });
    const target = join(here, 'screenshots', shot.name);
    await page.screenshot({ path: target, type: 'jpeg', quality: 85 });
    console.log(`${shot.name}: saved (${errors.length} console errors)`);
    if (errors.length > 0) {
      failed = true;
      for (const error of errors) console.error(`  ${error}`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
if (failed) process.exitCode = 1;
