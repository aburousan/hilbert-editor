// Urdu and Yiddish spelling dictionaries, which the LibreOffice collection does
// not have: they install from where their authors publish them, load, and mark
// a misspelt word while leaving real words alone.
//
//   npm run test:dictionaries-elsewhere     (needs the network, and a backend: BIN=... or target/*/hilbert)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const binary = process.env.BIN || ['release', 'debug'].map(m => join(root, 'src-tauri/target', m, 'hilbert')).find(existsSync);
assert.ok(binary, 'Build the backend first, or set BIN.');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dir = await mkdtemp(join(tmpdir(), 'hilbert-dicts-'));
const ws = join(dir, 'ws');
const dicts = join(dir, 'dictionaries');
await mkdir(ws);
const token = 'hilbert-dicts-test-token-0123456789abcdef';
const server = spawn(binary, ['--headless'], {
  env: { ...process.env, PORT: String(process.env.PORT || 3775), TYPST_WORKSPACE: ws, HILBERT_DICT_DIR: dicts,
    HILBERT_SESSION_FILE: join(dir, 'session.json'), HILBERT_SETTINGS_FILE: join(dir, 'settings.json'),
    HILBERT_RECOVERY_DIR: join(dir, 'recovery'), HILBERT_HISTORY_DIR: join(dir, 'history'), HILBERT_API_TOKEN: token, HILBERT_COLLAB: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let bound = null;
for (const s of [server.stdout, server.stderr]) s.on('data', d => { bound ??= Number(/running on http:\/\/127\.0\.0\.1:(\d+)/.exec(String(d))?.[1]) || null; });
let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); };
const api = async (path, body) => {
  const res = await fetch(`http://127.0.0.1:${bound}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
};

// A sentence of real words, and one made-up word that no dictionary has.
const LANGS = [
  { code: 'ur', name: 'Urdu', text: 'یہ ایک اچھی کتاب ہے', bad: 'کتابزژژ' },
  { code: 'yi', name: 'Yiddish', text: 'דאָס איז אַ גוטע בוך', bad: 'בוךזזזז' },
  // From the LibreOffice collection. Listed because these were never checked
  // at all before: Harper's lexer splits non-Latin text into single letters.
  { code: 'he_IL', lang: 'he', name: 'Hebrew', text: 'זהו ספר טוב מאוד', bad: 'ספרזזזז' },
  { code: 'ar', name: 'Arabic', text: 'هذا كتاب جميل جدا', bad: 'كتابززز' },
  { code: 'ru_RU', lang: 'ru', name: 'Russian', text: 'это очень хорошая книга', bad: 'книгажжж' },
];

try {
  for (let i = 0; i < 300 && !bound; i++) await sleep(100);
  assert.ok(bound, 'backend did not start');
  const listed = (await api('/dictionaries')).json.dictionaries || [];
  for (const { code, name } of LANGS) {
    const row = listed.find(d => d.code === code);
    check(`${name} is offered`, !!row && row.installed === false && row.kb > 0, JSON.stringify(row));
  }
  for (const { code, lang, name, text, bad } of LANGS) {
    const installed = await api('/dictionaries/install', { code });
    check(`${name} installs`, installed.status === 200 && installed.json.ok, JSON.stringify(installed.json));
    const files = (await readdir(dicts)).filter(f => f.startsWith(`${code}.`)).sort();
    const elsewhere = ['ur', 'yi'].includes(code);
    check(`${name} brought its files`, files.includes(`${code}.aff`) && files.includes(`${code}.dic`) && (!elsewhere || files.includes(`${code}.SOURCE.txt`)), files.join(', '));
    const lint = (await api('/lint', { text: `${text} ${bad}`, lang: lang || code })).json;
    const words = (lint.issues || []).map(i => `${text} ${bad}`.slice(i.start ?? i.offset ?? 0, i.end ?? ((i.offset ?? 0) + (i.length ?? 0))));
    check(`${name} is read with its own dictionary`, JSON.stringify(lint.reading || {}).includes(code), JSON.stringify(lint.reading));
    check(`${name}: the made-up word is marked`, (lint.issues || []).length >= 1 && words.some(w => w.includes(bad)), JSON.stringify(words));
    check(`${name}: the real words are not`, !words.some(w => text.split(' ').includes(w)), JSON.stringify(words));
    const removed = await api('/dictionaries/remove', { code });
    const left = (await readdir(dicts)).filter(f => f.startsWith(`${code}.`));
    check(`${name} removes cleanly`, removed.status === 200 && left.length === 0, left.join(', '));
  }
} catch (e) {
  failures++;
  console.log('  CRASH', e.message);
} finally {
  server.kill();
  await rm(dir, { recursive: true, force: true });
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
