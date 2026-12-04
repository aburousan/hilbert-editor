// Issues #53 to #57.
//
//   node scripts/test-issues-53-57.mjs     (needs npm run build and a backend: BIN=... or target/*/hilbert)
//
// #53: a middle click closes a tab (not a pinned one); the close-button setting hides the ×.
// #54: right-click → Pin Tab moves the tab to the left, without ×, and it stays pinned after a reload.
// #55: a folded section is folded again after closing and reopening the file, and after a reload.
// #56: // TODO: and friends are coloured in the editor and listed under Comments, for the file and the project.
// #57: the plain text view holds the whole file in a real <textarea>; typing there, and a value set
//      without any input event (as an accessibility client does), reach the document and the disk;
//      a change on disk reaches the box without moving the caret.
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
const dir = await mkdtemp(join(tmpdir(), 'hilbert-issues57-'));
const ws = join(dir, 'ws');
await mkdir(join(ws, 'chapters'), { recursive: true });
const MAIN = [
  '= Settings',                      // 1
  '#let config = (',                 // 2
  '  paper: "a4",',                  // 3
  '  margin: 2cm,',                  // 4
  '  font: "New Computer Modern",',  // 5
  ')',                               // 6
  '// TODO: Add a figure to this section.',          // 7
  'Some text. // NOTE (kazi, 25/12/2025): check it', // 8
  'See https://example.org/x for more.',            // 9
  '',
  'The end.',
].join('\n') + '\n';
await writeFile(join(ws, 'main.typ'), MAIN);
await writeFile(join(ws, 'chapters/intro.typ'), '= Intro\n// FIXME: The table overflows.\n// IDEA: only with any-CAPS\n');
await writeFile(join(ws, 'refs.typ'), '// nothing here\n');
const token = 'hilbert-issues57-test-token-0123456789ab';
const server = spawn(binary, ['--headless'], {
  env: { ...process.env, PORT: String(process.env.PORT || 3757), TYPST_WORKSPACE: ws, TYPST_DIST: process.env.TYPST_DIST || join(root, 'dist'),
    HILBERT_SESSION_FILE: join(dir, 'session.json'), HILBERT_SETTINGS_FILE: join(dir, 'settings.json'),
    HILBERT_RECOVERY_DIR: join(dir, 'recovery'), HILBERT_HISTORY_DIR: join(dir, 'history'), HILBERT_API_TOKEN: token, HILBERT_COLLAB: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let bound = null;
for (const s of [server.stdout, server.stderr]) s.on('data', d => { bound ??= Number(/running on http:\/\/127\.0\.0\.1:(\d+)/.exec(String(d))?.[1]) || null; });
let browser, failures = 0;
const errors = [];
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); };
const waitFor = async (fn, ms = 6000) => { for (let t = 0; t < ms; t += 100) { if (await fn()) return true; await sleep(100); } return false; };

try {
  for (let i = 0; i < 300 && !bound; i++) await sleep(100);
  assert.ok(bound, 'backend did not start');
  browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1500, height: 950 });
  await page.setCookie({ name: 'hilbert_session', value: token, domain: '127.0.0.1', path: '/' });
  page.on('pageerror', e => errors.push(String(e)));
  if (process.env.DEBUG) page.on('console', m => { if (['error', 'warn'].includes(m.type())) console.log('  console.' + m.type(), m.text().slice(0, 300)); });
  const load = async () => {
    await page.goto(`http://127.0.0.1:${bound}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.view-line', { timeout: 60000 });
    await sleep(1200);
  };
  await load();
  const tabNames = () => page.$$eval('.tabs .tab', els => els.map(e => ({ text: e.textContent.replace('×', '').trim(), pinned: e.classList.contains('pinned'), close: !!e.querySelector('.tab-close'), active: e.classList.contains('active') })));
  const treeOpen = async (name) => {
    await page.evaluate((n) => [...document.querySelectorAll('.tree-file')].find(e => e.textContent.trim().replace(/MAIN$/, '').endsWith(n))?.click(), name);
    await sleep(500);
  };
  const expandDir = async (name) => {
    await page.evaluate((n) => [...document.querySelectorAll('.tree-dir')].find(e => e.textContent.trim().endsWith(n))?.click(), name);
    await sleep(400);
  };
  const tabEl = async (name) => page.evaluateHandle((n) => [...document.querySelectorAll('.tabs .tab')].find(e => e.textContent.includes(n)), name);

  // Open three files.
  await treeOpen('refs.typ');
  await expandDir('chapters');
  await treeOpen('intro.typ');
  await treeOpen('main.typ');
  let names = await tabNames();
  check('three tabs open', names.length === 3, names.map(n => n.text).join(', '));

  // #53 middle click -----------------------------------------------------
  {
    const t = await tabEl('refs.typ');
    const box = await t.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'middle' });
    await sleep(300);
    names = await tabNames();
    check('#53 middle click closed refs.typ', !names.some(n => n.text.includes('refs.typ')), names.map(n => n.text).join(', '));
    check('#53 the active tab stayed', names.find(n => n.active)?.text.includes('main.typ'));
  }

  // #54 pin ---------------------------------------------------------------
  {
    const t = await tabEl('main.typ');
    const box = await t.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
    await page.waitForSelector('.context-menu .dropdown-item');
    const items = await page.$$eval('.context-menu .dropdown-item', els => els.map(e => e.textContent));
    check('#54 tab menu offers Pin Tab', items.includes('Pin Tab'), items.join(' | '));
    await page.evaluate(() => [...document.querySelectorAll('.context-menu .dropdown-item')].find(e => e.textContent === 'Pin Tab').click());
    await sleep(300);
    names = await tabNames();
    check('#54 pinned tab moved to the left', names[0].text.startsWith('main.typ') && names[0].pinned, JSON.stringify(names));
    check('#54 pinned tab has no ×', !names[0].close);
    // A middle click does not close a pinned tab.
    const p = await tabEl('main.typ');
    const pb = await p.boundingBox();
    await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2, { button: 'middle' });
    await sleep(300);
    names = await tabNames();
    check('#53/#54 middle click leaves a pinned tab', names.some(n => n.text.startsWith('main.typ')));
  }

  // #55 fold --------------------------------------------------------------
  const folded = () => page.$$eval('.codicon-folding-collapsed, .codicon-folding-manual-collapsed', els => els.length);
  const visibleLines = () => page.$$eval('.view-line', els => els.map(e => e.textContent.replace(/\u00a0/g, ' ')));
  {
    // Fold the #let block on line 2: caret on that line with a real click, then Fold (Cmd+Alt+[ on a Mac).
    const at = await page.evaluate(() => {
      const line = [...document.querySelectorAll('.view-line')].find(e => e.textContent.replace(/\u00a0/g, ' ').startsWith('#let config'));
      if (!line) return null;
      const r = line.getBoundingClientRect();
      return { x: r.left + 40, y: r.top + r.height / 2 };
    });
    let done = at ? 'line found' : 'no line';
    if (at) {
      await page.mouse.click(at.x, at.y);
      await sleep(150);
      const mod = process.platform === 'darwin' ? ['Meta', 'Alt'] : ['Control', 'Shift'];
      for (const k of mod) await page.keyboard.down(k);
      await page.keyboard.press('BracketLeft');
      for (const k of [...mod].reverse()) await page.keyboard.up(k);
      await sleep(500);
    }
    const f = await folded();
    check('#55 folded the #let block', f > 0, `${done}; ${f}`);
    const hiddenBefore = !(await visibleLines()).some(t => t.includes('margin: 2cm'));
    check('#55 lines inside are hidden', hiddenBefore);
    await sleep(900);   // session write
    const sess = JSON.parse(await readFile(join(dir, 'session.json'), 'utf8'));
    const views = Object.values(sess.views || {});
    check('#55 fold saved in the session file', views.some(v => v.folds?.['main.typ']?.length), JSON.stringify(sess.views));
    check('#54 pin saved in the session file', views.some(v => v.pinned?.includes('main.typ')));

    // Close and reopen: unpin first (pinned tabs cannot be closed with the middle button).
    await treeOpen('intro.typ');
    names = await tabNames();
    check('switched to intro.typ from the tree', names.find(n => n.active)?.text.includes('intro.typ'), JSON.stringify(names));
    await page.evaluate(() => {
      const t = [...document.querySelectorAll('.tabs .tab')].find(e => e.textContent.includes('main.typ'));
      t.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 60 }));
    });
    await page.evaluate(() => [...document.querySelectorAll('.context-menu .dropdown-item')].find(e => e.textContent === 'Close').click());
    await sleep(300);
    names = await tabNames();
    check('#54 Close from the tab menu closes a pinned tab', !names.some(n => n.text.startsWith('main.typ')));
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'after-close.png') });
    await treeOpen('main.typ');
    await sleep(800);
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'after-reopen.png') });
    names = await tabNames();
    check('reopened main.typ from the tree', names.some(n => n.text.startsWith('main.typ') && n.active), JSON.stringify(names)
      + ' tree: ' + JSON.stringify(await page.$$eval('.tree-file', els => els.map(e => e.textContent.trim()))));
    check('#55 fold back after closing and reopening', (await folded()) > 0 && !(await visibleLines()).some(t => t.includes('margin: 2cm')));
    // Pin it again for the reload test.
    await page.evaluate(() => {
      const t = [...document.querySelectorAll('.tabs .tab')].find(e => e.textContent.includes('main.typ'));
      t.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 60 }));
    });
    await page.evaluate(() => [...document.querySelectorAll('.context-menu .dropdown-item')].find(e => e.textContent === 'Pin Tab').click());
    await sleep(1200);
    await load();
    names = await tabNames();
    check('#54 still pinned after a reload', names[0]?.text.startsWith('main.typ') && names[0]?.pinned, JSON.stringify(names));
    if (!names.find(n => n.active)?.text.startsWith('main.typ')) { await page.evaluate(() => [...document.querySelectorAll('.tabs .tab')].find(e => e.textContent.includes('main.typ')).click()); await sleep(800); }
    check('#55 fold back after a reload', (await folded()) > 0 && !(await visibleLines()).some(t => t.includes('margin: 2cm')));
  }

  // #53 setting: never show × -------------------------------------------
  {
    const r = await fetch(`http://127.0.0.1:${bound}/settings`, { headers: { Authorization: `Bearer ${token}` } });
    const before = await r.json();
    await fetch(`http://127.0.0.1:${bound}/settings`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...before, tabCloseButton: 'hide' }) });
    await load();
    const shown = await page.$$eval('.tabs .tab-close', els => els.filter(e => getComputedStyle(e).display !== 'none').length);
    const cls = await page.$eval('.tabs', e => e.className);
    check('#53 setting "Never" hides every ×', shown === 0, `${cls}, ${shown} visible`);
  }

  // #56 tagged comments ---------------------------------------------------
  {
    // Unfold everything so every line is drawn.
    await page.click('.view-lines');
    await page.keyboard.down('Meta'); await page.keyboard.down('Shift'); await page.keyboard.press('BracketRight'); await page.keyboard.up('Shift'); await page.keyboard.up('Meta');
    await sleep(300);
    const tags = await page.$$eval('.tagged-comment-tag', els => els.map(e => `${e.className.split(' ').pop()}:${e.textContent}`));
    check('#56 TODO and NOTE coloured in the editor', tags.some(t => t.startsWith('tagged-todo:TODO')) && tags.some(t => t.startsWith('tagged-note:NOTE')), tags.join(' '));
    check('#56 the // of https:// is not a comment', !tags.some(t => t.includes('example')));
    await page.evaluate(() => [...document.querySelectorAll('.outline-tabs button')].find(b => b.textContent === 'Comments').click());
    await sleep(500);
    const fileList = await page.$$eval('.outline-list .outline-item', els => els.map(e => e.textContent));
    check('#56 Comments lists this file’s two', fileList.length === 2 && fileList[1].includes('kazi, 25/12/2025'), fileList.join(' | '));
    await page.evaluate(() => [...document.querySelectorAll('.outline-list button')].find(b => b.textContent === 'Project').click());
    const got = await waitFor(async () => (await page.$$eval('.outline-list .outline-item', els => els.length)) === 3);
    const projList = await page.$$eval('.outline-list .outline-item', els => els.map(e => e.textContent));
    check('#56 Project lists the FIXME in chapters/intro.typ too', got && projList.some(t => t.includes('FIXME') && t.includes('overflows')), projList.join(' | '));
    await page.evaluate(() => [...document.querySelectorAll('.outline-list label')].find(l => l.textContent.includes('any CAPS')).querySelector('input').click());
    await waitFor(async () => (await page.$$eval('.outline-list .outline-item', els => els.length)) === 4);
    const anyList = await page.$$eval('.outline-list .outline-item', els => els.map(e => e.textContent));
    check('#56 "any CAPS tag" adds // IDEA:', anyList.some(t => t.startsWith('IDEA')), anyList.join(' | '));
    // Jump into the other file.
    await page.evaluate(() => [...document.querySelectorAll('.outline-list .outline-item')].find(e => e.textContent.includes('FIXME')).click());
    await sleep(900);
    names = await tabNames();
    check('#56 clicking an entry opens its file', names.find(n => n.active)?.text.includes('chapters/intro.typ'), JSON.stringify(names));
    await page.evaluate(() => [...document.querySelectorAll('.tabs .tab')].find(e => e.textContent.includes('main.typ')).click());
    await sleep(600);
  }

  // #57 plain text view ---------------------------------------------------
  {
    await page.evaluate(() => [...document.querySelectorAll('.menu-item, .menu-title, [class*="menu"]')].find(e => e.textContent.trim() === 'View')?.click());
    await sleep(200);
    await page.evaluate(() => [...document.querySelectorAll('.dropdown-item')].find(e => e.textContent.includes('Plain Text View'))?.click());
    const ok = await waitFor(async () => !!(await page.$('.plain-text-view textarea')));
    check('#57 View → Plain Text View shows a textarea', ok);
    const value = await page.$eval('.plain-text-view textarea', t => t.value);
    check('#57 the box holds the whole file', value === MAIN, JSON.stringify(value.slice(0, 60)));
    // Type at the end of line 11 ("The end.").
    await page.$eval('.plain-text-view textarea', t => { const i = t.value.indexOf('The end.') + 'The end.'.length; t.focus(); t.setSelectionRange(i, i); });
    await page.keyboard.type(' Grammarly was here.');
    await sleep(300);
    const diskHas = async (s) => (await readFile(join(ws, 'main.typ'), 'utf8')).includes(s);
    check('#57 typing in the box is saved to disk', await waitFor(() => diskHas('The end. Grammarly was here.'), 8000));
    // A correction set straight into the value, with no input event, as an accessibility client may.
    await page.$eval('.plain-text-view textarea', t => { t.value = t.value.replace('Some text.', 'Some better text.'); });
    check('#57 a value set without an input event still reaches the disk', await waitFor(() => diskHas('Some better text.'), 8000));
    // A change on disk comes into the box, and the caret stays at the same words.
    await page.$eval('.plain-text-view textarea', t => { const i = t.value.indexOf('Grammarly'); t.setSelectionRange(i, i); });
    const disk = await readFile(join(ws, 'main.typ'), 'utf8');
    await writeFile(join(ws, 'main.typ'), '// Added outside Hilbert.\n' + disk);
    const arrived = await waitFor(async () => (await page.$eval('.plain-text-view textarea', t => t.value)).startsWith('// Added outside Hilbert.'), 10000);
    check('#57 a change on disk reaches the box', arrived);
    const caretAt = await page.$eval('.plain-text-view textarea', t => t.value.slice(t.selectionStart, t.selectionStart + 9));
    check('#57 the caret stayed on the same word', caretAt === 'Grammarly', JSON.stringify(caretAt));
    // Undo in the code editor after leaving the view takes back the last edit.
    await page.evaluate(() => [...document.querySelectorAll('.plain-text-bar button')][0].click());
    await sleep(300);
    check('#57 Back to the code editor closes the view', !(await page.$('.plain-text-view')));
    const lines = await visibleLines();
    check('#57 the code editor shows the text typed in the box', lines.some(l => l.includes('Grammarly was here.')));
  }

  check('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  failures++;
  console.log('  CRASH', e.message);
} finally {
  if (typeof errors !== 'undefined' && errors.length) console.log('  page errors:', errors.join(' | '));
  await browser?.close();
  server.kill();
  await rm(dir, { recursive: true, force: true });
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
