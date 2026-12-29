// Snippets and quick tagged comments (issue #56).
//
//   npm run test:snippet-completions     (needs npm run build and a backend: BIN=... or target/*/hilbert)
//
// #fig in text expands to a figure; a plain word ("fig") brings up no snippet;
// pdv inside $…$ expands with Tab between blanks, and is not offered outside;
// after `//` the tags are offered with name and date; ⌘⇧T writes a tagged
// comment at the end of the line; a VS Code snippets file (with comments)
// imports; a built-in switched off is no longer offered; the choices reach the
// settings file; the document written this way compiles.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import puppeteer from 'puppeteer';

const root = resolve(import.meta.dirname, '..');
const binary = process.env.BIN || ['release', 'debug'].map(m => join(root, 'src-tauri/target', m, 'hilbert')).find(existsSync);
assert.ok(binary, 'Build the backend first, or set BIN.');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dir = await mkdtemp(join(tmpdir(), 'hilbert-snippets-'));
const ws = join(dir, 'ws');
await mkdir(ws);
await writeFile(join(ws, 'main.typ'), '= Start\n');
const vscodeFile = join(dir, 'typst.json');
await writeFile(vscodeFile, `{
  // a comment, as VS Code allows
  "Definition": {
    "prefix": ["#defn", "#definition"],
    "body": ["*Definition.* \${1:Text}", "\$0"],
    "description": "Definition block",
  },
}`);
const token = 'hilbert-snippets-test-token-0123456789ab';
const server = spawn(binary, ['--headless'], {
  env: { ...process.env, PORT: String(process.env.PORT || 3771), TYPST_WORKSPACE: ws, TYPST_DIST: process.env.TYPST_DIST || join(root, 'dist'),
    HILBERT_SESSION_FILE: join(dir, 'session.json'), HILBERT_SETTINGS_FILE: join(dir, 'settings.json'),
    HILBERT_RECOVERY_DIR: join(dir, 'recovery'), HILBERT_HISTORY_DIR: join(dir, 'history'), HILBERT_API_TOKEN: token, HILBERT_COLLAB: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let bound = null;
for (const s of [server.stdout, server.stderr]) s.on('data', d => { bound ??= Number(/running on http:\/\/127\.0\.0\.1:(\d+)/.exec(String(d))?.[1]) || null; });
let browser, failures = 0;
const errors = [];
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const today = (() => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; })();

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

  const suggestions = async () => {
    await sleep(600);
    return page.$$eval('.suggest-widget.visible .monaco-list-row', els => els.map(e => e.getAttribute('aria-label') || e.textContent));
  };
  const choose = async (list, test) => {
    const i = list.findIndex(test);
    for (let k = 0; k < i; k++) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await sleep(200);
    return i >= 0;
  };
  // What is saved, once it holds `want` (autosave runs a moment after typing stops).
  const disk = async (want, ms = 8000) => {
    let last = '';
    for (let t = 0; t < ms; t += 200) { last = await readFile(join(ws, 'main.typ'), 'utf8'); if (last.includes(want)) return { ok: true, text: last }; await sleep(200); }
    return { ok: false, text: last };
  };
  const newLineAtEnd = async () => {
    await page.click('.view-lines');
    await page.keyboard.down(MOD); await page.keyboard.press('End'); await page.keyboard.up(MOD);
    await page.keyboard.press('Enter');
  };

  // A plain word: no snippet.
  await newLineAtEnd();
  await page.keyboard.type('a fig');
  let list = await suggestions();
  check('a plain word brings up no snippet', !list.some(l => /#fig/.test(l)), list.join(' | '));
  await page.keyboard.press('Escape');

  // #fig expands, and the first blank is selected for typing over.
  await page.keyboard.press('Enter');
  await page.keyboard.type('#fi');
  list = await suggestions();
  check('#fi offers #fig', list.some(l => /#fig/.test(l)), list.slice(0, 4).join(' | '));
  await choose(list, l => /#fig/.test(l));
  await page.keyboard.type('plot');
  await page.keyboard.press('Escape');
  let d = await disk('image("plot", width: 80%)');
  check('#fig expanded, first blank typed over', d.ok && d.text.includes('<fig:label>'), JSON.stringify(d.text.slice(-110)));

  // Maths.
  await newLineAtEnd();
  await page.keyboard.type('$ pdv');
  list = await suggestions();
  check('pdv offered inside $…$', list.some(l => l.includes('Partial derivative')), list.slice(0, 3).join(' | '));
  await choose(list, l => l.includes('Partial derivative') && !l.includes('Second'));
  await page.keyboard.type('u');
  await page.keyboard.press('Tab');
  await page.keyboard.type('t');
  await page.keyboard.press('Escape');
  d = await disk('(partial u)/(partial t)');
  check('pdv expanded, Tab moved to the second blank', d.ok, JSON.stringify(d.text.slice(-60)));
  await page.keyboard.press('End');
  if (!(await readFile(join(ws, 'main.typ'), 'utf8')).trimEnd().endsWith('$')) await page.keyboard.type(' $');
  await newLineAtEnd();
  await page.keyboard.type('pdv');
  list = await suggestions();
  check('pdv not offered outside maths', !list.some(l => l.includes('Partial derivative')), list.join(' | '));
  await page.keyboard.press('Escape');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace');

  // `//` offers the tags with the date (no name set yet).
  await page.keyboard.type('Check the sign. //');
  list = await suggestions();
  check('// offers the tags', ['TODO', 'NOTE', 'FIXME', 'QUESTION'].every(t => list.some(l => l.startsWith(t) || l.includes(` ${t}`) || l.includes(t))), list.slice(0, 6).join(' | '));
  await choose(list, l => l.includes('CHECK'));
  await page.keyboard.type('the minus sign');
  d = await disk(`Check the sign. // CHECK (${today}): the minus sign`);
  check('// → CHECK writes the date', d.ok, JSON.stringify(d.text.slice(-70)));

  // Settings: name, VS Code import, switch a built-in off. Through Edit → Snippets...
  await page.evaluate(() => [...document.querySelectorAll('.menu-item, .menu-title, [class*="menu"]')].find(e => e.textContent.trim() === 'Edit')?.click());
  await sleep(250);
  await page.evaluate(() => [...document.querySelectorAll('.dropdown-item')].find(e => e.textContent.trim() === 'Snippets...')?.click());
  await page.waitForFunction(() => [...document.querySelectorAll('h2')].some(h => h.textContent === 'Snippets'), { timeout: 8000 });
  const nameBox = await page.$('input[placeholder="leave empty for the date only"]');
  await nameBox.type('Kazi');
  const tagBox = await page.$('input[placeholder="IDEA, CITE"]');
  await tagBox.type('idea, cite x');   // lower case is raised; "X" is too short to be a tag
  check('own tags listed as offered', await page.evaluate(() => document.body.textContent.includes('QUESTION, IDEA, CITE.')));
  const input = await page.$('input[type="file"][accept*=".code-snippets"]');
  await input.uploadFile(vscodeFile);
  await page.waitForFunction(() => document.body.textContent.includes('Imported 2 snippets'), { timeout: 5000 }).catch(() => {});
  check('VS Code file with comments and trailing commas imports (2 prefixes)', await page.evaluate(() => document.body.textContent.includes('Imported 2 snippets from typst.json')));
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('label')].find(l => l.textContent.includes('#tab') && l.textContent.includes('Table in a figure'));
    row.querySelector('input').click();
  });
  await sleep(300);
  // The settings window closes on a click outside it.
  await page.mouse.click(8, 890);
  await sleep(500);
  check('settings closed', !(await page.$('.modal-overlay')));

  await newLineAtEnd();
  await page.keyboard.type('#ta');
  list = await suggestions();
  check('a switched-off built-in (#tab) is no longer offered', !list.some(l => l.includes('Table in a figure')), list.slice(0, 4).join(' | '));
  await page.keyboard.press('Escape');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace');
  await page.keyboard.type('#def');
  list = await suggestions();
  check('the imported #defn is offered', list.some(l => l.includes('Definition block')), list.slice(0, 4).join(' | '));
  await choose(list, l => l.includes('Definition block'));
  await page.keyboard.type('A group.');
  await page.keyboard.press('Escape');
  d = await disk('*Definition.* A group.');
  check('#defn expanded', d.ok, JSON.stringify(d.text.slice(-50)));

  // ⌘⇧T at the end of a line with text: a tagged comment with the name.
  await page.keyboard.down(MOD); await page.keyboard.down('Shift'); await page.keyboard.press('t'); await page.keyboard.up('Shift'); await page.keyboard.up(MOD);
  await sleep(300);
  await page.keyboard.press('Tab');       // keep the first choice (TODO), go to the end
  await page.keyboard.type('Add an example.');
  d = await disk(`*Definition.* A group. // TODO (Kazi, ${today}): Add an example.`);
  check('⌘⇧T writes // TODO (name, date): after the text', d.ok, JSON.stringify(d.text.slice(-80)));

  // An own tag: offered after `//`, written with name and date, coloured as a tag.
  await page.keyboard.press('Enter');
  await page.keyboard.type('Try a log scale. //');
  list = await suggestions();
  check('// offers the own tags too', list.some(l => l.startsWith('IDEA')) && list.some(l => l.startsWith('CITE')) && !list.some(l => /^X\b/.test(l)), list.slice(-3).join(' | '));
  await choose(list, l => l.startsWith('IDEA'));
  await page.keyboard.type('maybe');
  d = await disk(`Try a log scale. // IDEA (Kazi, ${today}): maybe`);
  check('// → IDEA writes name and date', d.ok, JSON.stringify(d.text.slice(-60)));
  await sleep(500);
  check('the own tag is coloured like a tag', await page.evaluate(() => [...document.querySelectorAll('.tagged-comment-tag')].some(e => e.textContent.includes('IDEA'))));

  // Saved into the settings file, and the document compiles.
  await sleep(1500);
  const settings = JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8'));
  check('choices saved in the settings file', settings.snippets?.user?.length === 2 && settings.snippets?.disabled?.includes('builtin:#tab') && settings.snippets?.author === 'Kazi' && settings.snippets?.tags?.join() === 'IDEA,CITE', JSON.stringify(settings.snippets).slice(0, 200));
  const final = await readFile(join(ws, 'main.typ'), 'utf8');
  await writeFile(join(dir, 'check.typ'), final.replace(/image\("plot"[^)]*\)/, 'rect()'));
  let compiled = true, why = '';
  try { execFileSync('typst', ['compile', join(dir, 'check.typ'), join(dir, 'check.pdf')], { stdio: 'pipe' }); } catch (e) { compiled = false; why = String(e.stderr || e.message).slice(0, 300); }
  check('the document written with snippets compiles', compiled, why || JSON.stringify(final));
} catch (e) {
  failures++;
  console.log('  CRASH', e.message);
} finally {
  if (errors.length) console.log('  page errors:', errors.join(' | '));
  await browser?.close();
  server.kill();
  await rm(dir, { recursive: true, force: true });
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
