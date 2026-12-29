// Typewriter mode (issue #58): the cursor's line stays in the middle of the editor.
//
//   npm run test:typewriter     (needs npm run build and a backend: BIN=... or target/*/hilbert)
//
// Everything is read off the screen: where the caret is drawn against the
// middle of the editor, before and after keys, clicks and the menu toggle.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import puppeteer from 'puppeteer';

const root = resolve(import.meta.dirname, '..');
const binary = process.env.BIN || ['release', 'debug'].map(m => join(root, 'src-tauri/target', m, 'hilbert')).find(existsSync);
assert.ok(binary, 'Build the backend first, or set BIN.');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dir = await mkdtemp(join(tmpdir(), 'hilbert-typewriter-'));
const ws = join(dir, 'ws');
await mkdir(ws);
const lines = Array.from({ length: 120 }, (_, i) => `Line ${i + 1} of the test document.`);
await writeFile(join(ws, 'main.typ'), lines.join('\n') + '\n');
const settingsFile = join(dir, 'settings.json');
await writeFile(settingsFile, JSON.stringify({ typewriter: true }));
const token = 'hilbert-typewriter-test-token-0123456789ab';
const server = spawn(binary, ['--headless'], {
  env: { ...process.env, PORT: String(process.env.PORT || 3774), TYPST_WORKSPACE: ws, TYPST_DIST: process.env.TYPST_DIST || join(root, 'dist'),
    HILBERT_SESSION_FILE: join(dir, 'session.json'), HILBERT_SETTINGS_FILE: settingsFile,
    HILBERT_RECOVERY_DIR: join(dir, 'recovery'), HILBERT_HISTORY_DIR: join(dir, 'history'), HILBERT_API_TOKEN: token, HILBERT_COLLAB: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let bound = null;
for (const s of [server.stdout, server.stderr]) s.on('data', d => { bound ??= Number(/running on http:\/\/127\.0\.0\.1:(\d+)/.exec(String(d))?.[1]) || null; });
let browser, failures = 0;
const errors = [];
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); };
const MAC = process.platform === 'darwin';
// Top and bottom of the file: ⌘↑ and ⌘↓ on a Mac (⌘Home does nothing in headless
// Chrome there), Ctrl+Home and Ctrl+End elsewhere.
const TOP = MAC ? ['ArrowUp', ['Meta']] : ['Home', ['Control']];
const BOTTOM = MAC ? ['ArrowDown', ['Meta']] : ['End', ['Control']];

try {
  for (let i = 0; i < 300 && !bound; i++) await sleep(100);
  assert.ok(bound, 'backend did not start');
  browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  await page.setCookie({ name: 'hilbert_session', value: token, domain: '127.0.0.1', path: '/' });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${bound}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.view-line', { timeout: 60000 });
  await sleep(1500);

  // How far the middle of the caret is from the middle of the editor, in pixels,
  // and the line height to judge it by.
  const where = () => page.evaluate(() => {
    const editor = [...document.querySelectorAll('.monaco-editor')].find(e => e.querySelector('.view-lines'));
    const box = editor.getBoundingClientRect();
    const cur = editor.querySelector('.cursor').getBoundingClientRect();
    const line = editor.querySelector('.view-line').getBoundingClientRect().height;
    return { off: Math.round(cur.top + cur.height / 2 - (box.top + box.height / 2)), fromTop: Math.round(cur.top - box.top), line: Math.round(line) };
  });
  const keys = async (key, times = 1, mods = []) => {
    for (const m of mods) await page.keyboard.down(m);
    for (let i = 0; i < times; i++) await page.keyboard.press(key);
    for (const m of [...mods].reverse()) await page.keyboard.up(m);
    await sleep(500); // smooth scrolling takes a moment
  };
  const centred = w => Math.abs(w.off) <= w.line / 2;

  // Start with the caret in the editor at the top of the file.
  await page.click('.view-lines');
  await keys(TOP[0], 1, TOP[1]);
  let w = await where();
  check('the first line sits in the middle', centred(w), JSON.stringify(w));

  await keys('ArrowDown', 30);
  w = await where();
  check('after 30 lines down, still in the middle', centred(w), JSON.stringify(w));

  await keys('Enter', 5);
  w = await where();
  check('typing new lines keeps it in the middle', centred(w), JSON.stringify(w));

  await keys('ArrowUp', 12);
  w = await where();
  check('moving up keeps it in the middle', centred(w), JSON.stringify(w));

  await keys(BOTTOM[0], 1, BOTTOM[1]);
  w = await where();
  check('the last line sits in the middle', centred(w), JSON.stringify(w));

  // A long line that wraps: the caret goes on to the next screen row as it types.
  await keys('Enter');
  await page.keyboard.type('word '.repeat(80), { delay: 0 });
  await sleep(500);
  w = await where();
  check('typing a wrapping paragraph keeps the row in the middle', centred(w), JSON.stringify(w));

  // Clicking a line well above the middle leaves the text where it is...
  const target = await page.evaluate(() => {
    const editor = [...document.querySelectorAll('.monaco-editor')].find(e => e.querySelector('.view-lines'));
    const box = editor.getBoundingClientRect();
    return { x: box.left + 200, y: box.top + box.height * 0.2 };
  });
  await page.mouse.click(target.x, target.y);
  await sleep(500);
  w = await where();
  check('a click does not scroll the text', !centred(w) && w.off < 0, JSON.stringify(w));
  // The file changed elsewhere (the way a collaborator's or another program's
  // edit arrives): the caret moves with the text, but the view must not jump
  // to centre a line you only clicked to read.
  const before = w;
  await sleep(1200); // the typing above is saved first
  // Above the caret, so the caret moves with the text.
  await writeFile(join(ws, 'main.typ'), 'A line added in another program.\n' + (await readFile(join(ws, 'main.typ'), 'utf8')));
  for (let i = 0; i < 40; i++) {
    await sleep(150);
    if (await page.evaluate(() => [...document.querySelectorAll('.view-line')].some(l => l.textContent.includes('another program')))) break;
  }
  w = await where();
  // The added line pushes the text down one line, as it does with the mode off;
  // what must not happen is the caret line being brought to the middle.
  check('an outside change does not pull the view to the caret', !centred(w) && Math.abs(w.off - before.off) <= w.line + 2, JSON.stringify({ before, after: w }));
  // ...and the next key brings that line to the middle.
  await keys('ArrowRight');
  w = await where();
  check('the next key brings the clicked line to the middle', centred(w), JSON.stringify(w));

  // Undo is the writer's own move even though Monaco reports it the way it
  // reports a collaborator's edit: the line it lands on comes to the middle.
  await page.mouse.click(target.x, target.y);
  await sleep(400);
  await page.keyboard.type('xyz');
  await sleep(300);
  await page.mouse.wheel({ deltaY: 600 });
  await sleep(500);
  await keys('KeyZ', 1, [MAC ? 'Meta' : 'Control']);
  w = await where();
  check('undo brings its line to the middle', centred(w), JSON.stringify(w));

  // Off from the View menu: back to ordinary scrolling, the first line at the top.
  await page.evaluate(() => [...document.querySelectorAll('div')].find(d => d.firstChild?.nodeType === 3 && d.firstChild.data.trim() === 'View')?.click());
  await sleep(300);
  await page.evaluate(() => [...document.querySelectorAll('.dropdown-item')].find(d => d.textContent.includes('Typewriter Mode'))?.click());
  await sleep(300);
  await page.click('.view-lines');
  await keys(TOP[0], 1, TOP[1]);
  w = await where();
  check('turned off, the first line is back at the top', w.fromTop < w.line, JSON.stringify(w));
  await sleep(1200);
  const saved = JSON.parse(await readFile(settingsFile, 'utf8'));
  check('the setting is saved', saved.typewriter === false, JSON.stringify({ typewriter: saved.typewriter }));
  // The same outside change with the mode off, for comparison.
  {
    await keys(BOTTOM[0], 1, BOTTOM[1]);
    await keys('ArrowUp', 40);
    const spot = await page.evaluate(() => {
      const editor = [...document.querySelectorAll('.monaco-editor')].find(e => e.querySelector('.view-lines'));
      const box = editor.getBoundingClientRect();
      return { x: box.left + 200, y: box.top + box.height * 0.2 };
    });
    await page.mouse.click(spot.x, spot.y);
    await sleep(400);
    const was = await where();
    await sleep(1200);
    await writeFile(join(ws, 'main.typ'), 'A second line added in another program.\n' + (await readFile(join(ws, 'main.typ'), 'utf8')));
    for (let i = 0; i < 40; i++) {
      await sleep(150);
      if (await page.evaluate(() => [...document.querySelectorAll('.view-line')].some(l => l.textContent.includes('second line added')))) break;
    }
    await sleep(500);
    const now = await where();
    check('mode off: an outside change moves the text by the one added line', Math.abs(now.off - was.off) <= now.line + 2, JSON.stringify({ was, now }));
  }
  check('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  failures++;
  console.log('  CRASH', e.message);
} finally {
  await browser?.close();
  server.kill();
  await rm(dir, { recursive: true, force: true });
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
