// Interactive play-test: opens the game in headless Chrome (file:// with
// --allow-file-access-from-files, so the ES modules load), plays it with the keyboard the
// way a player would, and reports what happened. Run from the repo root:
//   NODE_PATH=$HOME/workspace/pocong-video/node_modules node playtest.mjs
// Exits 1 when any check fails or the page reports a console error.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const here = fileURLToPath(new URL('.', import.meta.url));
const CHROME = '/opt/meta-chromium/chrome';
const POLICY_FILE = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const POLICY_HASH = '8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6';

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail: detail ?? '' });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
try {
  const page = await browser.newPage();
  const errors = [];
  const external = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith('file://')) external.push(url);
  });
  const readState = () => page.evaluate(() => window.__ember && window.__ember.state());

  await page.goto(`file://${join(here, 'game', 'index.html')}?seed=1`, { waitUntil: 'load', timeout: 30000 });
  await sleep(600);
  let state = await readState();
  check('title screen shows', state && state.screen === 'title', JSON.stringify(state));

  // Start the race and hold the gas: the car must move and gain speed.
  await page.keyboard.press('Space');
  await sleep(300);
  state = await readState();
  check('Space starts the race', state && state.screen === 'play', JSON.stringify(state));
  await page.keyboard.down('ArrowUp');
  await sleep(3000);
  state = await readState();
  check('car moves and gains speed', state && Math.abs(state.speed) > 100, `speed ${state && state.speed.toFixed(0)} px/s`);
  check('race clock runs', state && state.time > 2, `time ${state && state.time.toFixed(1)}s`);
  check('lap stays 1 before the first full lap', state && state.lap === 1, `lap ${state && state.lap}`);

  // Steer: hold left for a while, the car must still be racing (not stuck).
  await page.keyboard.down('ArrowLeft');
  await sleep(1500);
  await page.keyboard.up('ArrowLeft');
  state = await readState();
  check('steering keeps the car racing', state && state.screen === 'play' && Math.abs(state.speed) > 30, `speed ${state && state.speed.toFixed(0)} px/s`);

  // Pause and resume.
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('KeyP');
  await sleep(300);
  state = await readState();
  check('P pauses', state && state.screen === 'paused', JSON.stringify(state));
  await page.keyboard.press('KeyP');
  await sleep(300);
  state = await readState();
  check('P resumes', state && state.screen === 'play', JSON.stringify(state));

  // The race itself is finished by the autopilot in the finish shot: a keyboard driver
  // with no steering cannot be expected to complete three laps. Load that scene and
  // check the race really ends on the results screen with a best time.
  const shotPage = await browser.newPage();
  const shotErrors = [];
  shotPage.on('pageerror', (err) => shotErrors.push(String(err)));
  await shotPage.goto(`file://${join(here, 'game', 'index.html')}?shot=finish&seed=1`, { waitUntil: 'load', timeout: 30000 });
  await shotPage.waitForFunction('window.__shotReady === true', { timeout: 60000 });
  const shotInfo = await shotPage.evaluate(() => window.__shotInfo);
  check('finish shot ends the race on results', shotInfo && shotInfo.screen === 'over' && shotInfo.best > 0, JSON.stringify(shotInfo));
  check('finish shot has no page errors', shotErrors.length === 0, shotErrors.join(' | '));
  await shotPage.close();

  check('no console errors', errors.length === 0, errors.join(' | '));
  check('no failed/external requests', external.length === 0, external.join(' | '));
  await page.close();
} finally {
  await browser.close();
}
if (results.some((r) => !r.ok)) process.exitCode = 1;
