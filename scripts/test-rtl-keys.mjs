// Right-to-left keys and fonts.
//
//   npm run test:rtl-keys     (needs npm run build and a backend: BIN=... or target/*/hilbert)
//
// On a Hebrew line the word-wise moves (⌥←/⌥→ on a Mac, Ctrl+←/→ elsewhere) and
// the Mac's ⌘←/⌘→ go the way the arrow points, as plain ←/→ already do; on an
// English line they are unchanged. /fonts lists the fonts the built-in compiler
// sees, even with no `typst` command on the PATH.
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
const dir = await mkdtemp(join(tmpdir(), 'hilbert-rtl-keys-'));
const ws = join(dir, 'ws');
await mkdir(ws);
const HEBREW = 'שלום עולם יפה מאוד';
const ENGLISH = 'one two three four';
await writeFile(join(ws, 'main.typ'), `${HEBREW}\n${ENGLISH}\n`);
const token = 'hilbert-rtl-keys-test-token-0123456789abcd';
// No typst on the PATH: the font list must come from the built-in compiler.
const path = (process.env.PATH || '').split(':').filter(p => !existsSync(join(p, 'typst'))).join(':');
const server = spawn(binary, ['--headless'], {
  env: { ...process.env, PATH: path, PORT: String(process.env.PORT || 3773), TYPST_WORKSPACE: ws, TYPST_DIST: process.env.TYPST_DIST || join(root, 'dist'),
    HILBERT_SESSION_FILE: join(dir, 'session.json'), HILBERT_SETTINGS_FILE: join(dir, 'settings.json'),
    HILBERT_RECOVERY_DIR: join(dir, 'recovery'), HILBERT_HISTORY_DIR: join(dir, 'history'), HILBERT_API_TOKEN: token, HILBERT_COLLAB: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let bound = null;
for (const s of [server.stdout, server.stderr]) s.on('data', d => { bound ??= Number(/running on http:\/\/127\.0\.0\.1:(\d+)/.exec(String(d))?.[1]) || null; });
let browser, failures = 0;
const errors = [];
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); };
const MAC = process.platform === 'darwin';
const WORD = MAC ? 'Alt' : 'Control';

try {
  for (let i = 0; i < 300 && !bound; i++) await sleep(100);
  assert.ok(bound, 'backend did not start');

  const fonts = await (await fetch(`http://127.0.0.1:${bound}/fonts`, { headers: { Authorization: `Bearer ${token}` } })).json();
  check('/fonts answers without the typst command', fonts.available === true && fonts.families.includes('New Computer Modern'),
    `${fonts.families?.length} families`);

  browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  await page.setCookie({ name: 'hilbert_session', value: token, domain: '127.0.0.1', path: '/' });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${bound}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.view-line', { timeout: 60000 });
  await sleep(1500);

  // Where the caret is drawn, and the left and right ends of the text on its line.
  const caret = () => page.evaluate(() => {
    const box = document.querySelector('.monaco-editor .cursor')?.getBoundingClientRect();
    if (!box) return { x: null };
    const line = [...document.querySelectorAll('.view-lines .view-line')]
      .find(l => { const r = l.getBoundingClientRect(); return box.top + box.height / 2 >= r.top && box.top + box.height / 2 <= r.bottom; });
    const spans = [...(line?.querySelectorAll('span span') || [])].map(e => e.getBoundingClientRect()).filter(r => r.width);
    return { x: Math.round(box.left), left: Math.round(Math.min(...spans.map(r => r.left))), right: Math.round(Math.max(...spans.map(r => r.right))) };
  });
  const near = (a, b) => Math.abs(a - b) <= 3;
  const press = async (mods, key) => {
    for (const m of mods) await page.keyboard.down(m);
    await page.keyboard.press(key);
    for (const m of [...mods].reverse()) await page.keyboard.up(m);
    await sleep(150);
  };
  const lineDir = n => page.evaluate(i => document.querySelectorAll('.view-lines .view-line')[i]?.getAttribute('dir') || 'ltr', n);
  check('the Hebrew line is laid out right to left', (await lineDir(0)) === 'rtl' || (await lineDir(1)) === 'rtl');

  // Put the caret in the middle of a line by clicking its text, then press a key
  // and see which way the caret went on screen.
  const clickLine = async (text) => {
    const at = await page.evaluate(t => {
      const line = [...document.querySelectorAll('.view-lines .view-line')].find(l => l.textContent.replace(/\u00a0/g, ' ').includes(t));
      const r = line.getBoundingClientRect();
      const spans = line.querySelectorAll('span span');
      const mid = spans[Math.floor(spans.length / 2)]?.getBoundingClientRect() || r;
      return { x: (mid.left + mid.right) / 2, y: (r.top + r.bottom) / 2 };
    }, text);
    await page.mouse.click(at.x, at.y);
    await sleep(200);
  };
  const moves = async (text, mods, key) => {
    await clickLine(text);
    const before = await caret();
    await press(mods, key);
    const after = await caret();
    return { before, after, dx: after.x - before.x };
  };

  let m = await moves(HEBREW, [WORD], 'ArrowLeft');
  check(`Hebrew line: ${WORD}+← moves the caret left`, m.dx < 0, JSON.stringify(m));
  m = await moves(HEBREW, [WORD], 'ArrowRight');
  check(`Hebrew line: ${WORD}+→ moves the caret right`, m.dx > 0, JSON.stringify(m));
  m = await moves(ENGLISH, [WORD], 'ArrowLeft');
  check(`English line: ${WORD}+← still moves left`, m.dx < 0, JSON.stringify(m));
  m = await moves(ENGLISH, [WORD], 'ArrowRight');
  check(`English line: ${WORD}+→ still moves right`, m.dx > 0, JSON.stringify(m));
  m = await moves(HEBREW, [WORD, 'Shift'], 'ArrowLeft');
  const selected = await page.evaluate(() => [...document.querySelectorAll('.monaco-editor .selected-text')].reduce((w, e) => w + e.getBoundingClientRect().width, 0));
  check(`Hebrew line: ${WORD}+Shift+← selects toward the left`, m.dx < 0 && selected > 5, JSON.stringify({ ...m, selected }));
  if (MAC) {
    m = await moves(HEBREW, ['Meta'], 'ArrowLeft');
    check('Hebrew line: ⌘← goes to the left edge, the end of the line', near(m.after.x, m.after.left), JSON.stringify(m));
    m = await moves(HEBREW, ['Meta'], 'ArrowRight');
    check('Hebrew line: ⌘→ goes to the right edge, the start of the line', near(m.after.x, m.after.right), JSON.stringify(m));
    m = await moves(ENGLISH, ['Meta'], 'ArrowLeft');
    check('English line: ⌘← still goes to the start', near(m.after.x, m.after.left), JSON.stringify(m));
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
