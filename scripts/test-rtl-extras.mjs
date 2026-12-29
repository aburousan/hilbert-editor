// Three right-to-left additions, in the real app:
//   * a line flipped with Flip This Line stays flipped after a reload, a tab
//     switch, and an edit made outside Hilbert that moves it;
//   * the preview has a search, and it finds a Hebrew word with or without its
//     vowel marks;
//   * Edit → Find Ignoring Vowel Marks does the same in the editor.
//
//   npm run test:rtl-extras     (needs npm run build and a backend: BIN=... or target/*/hilbert)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import puppeteer from 'puppeteer';

const root = resolve(import.meta.dirname, '..');
const binary = process.env.BIN || ['release', 'debug'].map(m => join(root, 'src-tauri/target', m, 'hilbert')).find(existsSync);
assert.ok(binary, 'Build the backend first, or set BIN.');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dir = await mkdtemp(join(tmpdir(), 'hilbert-rtl-extras-'));
const ws = join(dir, 'ws');
await mkdir(ws);
const FLIPPED = 'An English line to flip.';
const doc = [
  '#set text(font: ("Libertinus Serif", "Arial Hebrew", "Noto Sans Hebrew", "Noto Sans Arabic", "Geeza Pro"))',
  '',
  FLIPPED,
  '',
  '#text(lang: "he", dir: rtl)[שָׁלוֹם עולם, ושוב שלום.]',
  '',
  '#text(lang: "he", dir: rtl)[עוד שלום כאן]',
  '',
  'The word search appears twice: search.',
  '',
].join('\n');
await writeFile(join(ws, 'main.typ'), doc);
await writeFile(join(ws, 'other.typ'), 'Another file.\n');
const token = 'hilbert-rtl-extras-test-token-0123456789';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const server = spawn(binary, ['--headless'], {
  env: { ...process.env, PORT: String(process.env.PORT || 3777), TYPST_WORKSPACE: ws, TYPST_DIST: process.env.TYPST_DIST || join(root, 'dist'),
    HILBERT_SESSION_FILE: join(dir, 'session.json'), HILBERT_SETTINGS_FILE: join(dir, 'settings.json'),
    HILBERT_RECOVERY_DIR: join(dir, 'recovery'), HILBERT_HISTORY_DIR: join(dir, 'history'), HILBERT_API_TOKEN: token, HILBERT_COLLAB: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let bound = null;
for (const s of [server.stdout, server.stderr]) s.on('data', d => { bound ??= Number(/running on http:\/\/127\.0\.0\.1:(\d+)/.exec(String(d))?.[1]) || null; });
let browser, failures = 0;
const errors = [];
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); };

try {
  for (let i = 0; i < 300 && !bound; i++) await sleep(100);
  assert.ok(bound, 'backend did not start');
  browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  let page = await browser.newPage();
  await page.setViewport({ width: 1500, height: 950 });
  await page.setCookie({ name: 'hilbert_session', value: token, domain: '127.0.0.1', path: '/' });
  page.on('pageerror', e => errors.push(String(e)));
  const open = async () => {
    await page.goto(`http://127.0.0.1:${bound}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.view-line', { timeout: 60000 });
    await sleep(1500);
  };
  // The direction Monaco gave the view line holding `text`.
  const dirOf = text => page.evaluate(t => {
    const line = [...document.querySelectorAll('.view-lines .view-line')].find(l => l.textContent.replace(/\u00a0/g, ' ').includes(t));
    return line ? (line.getAttribute('dir') || 'ltr') : 'missing';
  }, text);
  const clickLine = async text => {
    const at = await page.evaluate(t => {
      const line = [...document.querySelectorAll('.view-lines .view-line')].find(l => l.textContent.replace(/\u00a0/g, ' ').includes(t));
      const r = line.getBoundingClientRect();
      return { x: r.left + 30, y: (r.top + r.bottom) / 2 };
    }, text);
    await page.mouse.click(at.x, at.y);
    await sleep(200);
  };
  const menu = async (top, item) => {
    await page.evaluate(t => [...document.querySelectorAll('div')].find(d => d.firstChild?.nodeType === 3 && d.firstChild.data.trim() === t)?.click(), top);
    await sleep(250);
    const hit = await page.evaluate(t => {
      const el = [...document.querySelectorAll('.dropdown-item')].find(d => d.textContent.trim().startsWith(t));
      el?.click();
      return !!el;
    }, item);
    await sleep(300);
    return hit;
  };
  const tab = name => page.evaluate(n => {
    const el = [...document.querySelectorAll('.tabs .tab, .tabs > div')].find(t => t.textContent.includes(n));
    el?.click();
    return !!el;
  }, name);

  // --- line flips -----------------------------------------------------------
  await open();
  check('the English line starts left to right', (await dirOf(FLIPPED)) === 'ltr', await dirOf(FLIPPED));
  await clickLine(FLIPPED);
  await page.keyboard.down(MOD); await page.keyboard.down('Shift');
  await page.keyboard.press('KeyX');
  await page.keyboard.up('Shift'); await page.keyboard.up(MOD);
  await sleep(400);
  check('Flip This Line makes it right to left', (await dirOf(FLIPPED)) === 'rtl', await dirOf(FLIPPED));

  // Over to another file and back: Monaco drops the decorations of a file it stops showing.
  await page.evaluate(() => [...document.querySelectorAll('.tree-name')].find(e => e.textContent.trim() === 'other.typ')?.click());
  await sleep(800);
  await tab('main.typ');
  await sleep(800);
  check('still flipped after a tab switch', (await dirOf(FLIPPED)) === 'rtl', await dirOf(FLIPPED));

  await sleep(1500); // let the session be written
  await open();
  check('still flipped after a reload', (await dirOf(FLIPPED)) === 'rtl', await dirOf(FLIPPED));

  // Lines added above it while Hilbert is closed: the flip follows its text.
  await page.close();
  await writeFile(join(ws, 'main.typ'), '// a note added elsewhere\n// and another\n' + doc);
  const page2 = await browser.newPage();
  await page2.setViewport({ width: 1500, height: 950 });
  page2.on('pageerror', e => errors.push(String(e)));
  page = page2; // the helpers above use `page`
  await page2.goto(`http://127.0.0.1:${bound}`, { waitUntil: 'domcontentloaded' });
  await page2.waitForSelector('.view-line', { timeout: 60000 });
  await sleep(2000);
  const moved = await page2.evaluate(t => {
    const lines = [...document.querySelectorAll('.view-lines .view-line')];
    const line = lines.find(l => l.textContent.replace(/\u00a0/g, ' ').includes(t));
    const note = lines.find(l => l.textContent.includes('a note added elsewhere'));
    return { dir: line?.getAttribute('dir') || 'ltr', noteDir: note?.getAttribute('dir') || 'ltr' };
  }, FLIPPED);
  check('after an outside edit the flip moved with its line', moved.dir === 'rtl' && moved.noteDir === 'ltr', JSON.stringify(moved));

  // --- PDF search -----------------------------------------------------------
  await page2.waitForSelector('.pdf-page canvas', { timeout: 90000 });
  await sleep(1500);
  await page2.click('button[aria-label="Search the PDF"]');
  await sleep(300);
  const search = async q => {
    await page2.evaluate(() => { const i = document.querySelector('.pdf-find-bar input'); i.focus(); i.select(); });
    await page2.keyboard.press('Backspace');
    await page2.keyboard.type(q);
    for (let i = 0; i < 60; i++) {
      await sleep(150);
      const t = await page2.evaluate(() => document.querySelector('.pdf-find-count')?.textContent || '');
      if (t && t !== '…') break;
    }
    return page2.evaluate(() => ({
      count: document.querySelector('.pdf-find-count')?.textContent || '',
      marks: document.querySelectorAll('.pdf-find-hit').length,
      current: document.querySelectorAll('.pdf-find-hit.current').length,
    }));
  };
  let r = await search('search');
  check('PDF search finds an English word twice', r.count === '1 of 2' && r.marks >= 2 && r.current >= 1, JSON.stringify(r));
  await page2.keyboard.press('Enter');
  await sleep(200);
  r.count = await page2.evaluate(() => document.querySelector('.pdf-find-count')?.textContent);
  check('Enter goes to the next match', r.count === '2 of 2', r.count);
  r = await search('שלום');
  check('PDF search finds שלום with and without vowel marks', /of 3$/.test(r.count) && r.marks >= 3, JSON.stringify(r));
  if (process.env.SHOT) {
    const box = await page2.evaluate(() => { const r = document.querySelector('.pdf-find-hit').closest('.pdf-page').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: Math.min(r.height, 260) }; });
    await page2.screenshot({ path: process.env.SHOT, clip: box });
  }
  r = await search('qqqzzz');
  check('a word that is not there says so', r.count === 'No matches' && r.marks === 0, JSON.stringify(r));
  await page2.evaluate(() => document.querySelector('.pdf-find-bar input').focus());
  await page2.keyboard.press('Escape');
  await sleep(200);
  r = await page2.evaluate(() => ({ bar: !!document.querySelector('.pdf-find-bar'), marks: document.querySelectorAll('.pdf-find-hit').length }));
  check('Esc closes the search and clears the highlights', !r.bar && r.marks === 0, JSON.stringify(r));

  // --- editor Find ignoring vowel marks -------------------------------------
  // Put the plain word in Find, then switch to the forgiving search.
  await clickLine('עוד שלום כאן');
  await menu('Edit', 'Find...');
  await page2.keyboard.type('שלום');
  await sleep(400);
  const plain = await page2.evaluate(() => document.querySelector('.find-widget .matchesCount')?.textContent || '');
  await menu('Edit', 'Find Ignoring Vowel Marks');
  await sleep(500);
  const marked = await page2.evaluate(() => document.querySelector('.find-widget .matchesCount')?.textContent || '');
  check('plain Find misses the pointed word', /of 2$/.test(plain), plain);
  check('Find Ignoring Vowel Marks finds all three', /of 3$/.test(marked), marked);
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
