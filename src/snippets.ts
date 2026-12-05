// Snippets: a short word that expands into a piece of Typst with places to Tab
// through, the way VS Code does it.
//
// Two kinds come built in:
//   - document snippets start with `#`, the way Typst code does in a document
//     (`#fig` → a figure with image, caption and label). A plain word never
//     expands, so ordinary writing is not interrupted by a list popping up and
//     Enter taking a suggestion instead of starting a new line.
//   - maths snippets work only inside $…$ (`int` → an integral with limits).
// And after `//`, the tags of a tagged comment with name and date filled in
// (issue #56): `// TODO (name, 25/12/2025): `.
//
// The writer can add their own, switch off any built-in one, and bring in a VS
// Code snippets file unchanged (its `prefix` / `body` / `description` shape).
// The choices live in localStorage and are mirrored into the settings file by
// App.tsx, like the interpreter choices in prefs.ts.
import { PREFS_CHANGED } from './prefs';
import { getCustomTags, setCustomTags, STANDARD_TAGS } from './taggedComments';

// The order the tags are offered in when writing one: the commonest first, the
// writer's own last.
export const commentTags = (): string[] => ['TODO', ...STANDARD_TAGS.filter(t => t !== 'TODO'), ...getCustomTags()];
export { getCustomTags };
export function setCommentTags(list: string[]) { setCustomTags(list); announce(); }

export type SnippetScope = 'markup' | 'math' | 'any';

export interface Snippet {
  id: string;
  prefix: string;
  body: string;          // VS Code / TextMate snippet syntax: ${1:default}, $0
  description: string;
  scope: SnippetScope;
}

export type UserSnippet = Omit<Snippet, 'id'>;

const doc = (prefix: string, description: string, body: string): Snippet =>
  ({ id: `builtin:${prefix}`, prefix, body, description, scope: 'markup' });
const math = (prefix: string, description: string, body: string): Snippet =>
  ({ id: `builtin:math:${prefix}`, prefix, body, description, scope: 'math' });

export const BUILTIN_SNIPPETS: Snippet[] = [
  doc('#doc', 'Document setup: title, page, font, numbering', [
    '#set document(title: [${1:Title}], author: "${2:Author}")',
    '#set page(paper: "${3:a4}", margin: ${4:2.5cm}, numbering: "1")',
    '#set text(font: "${5:New Computer Modern}", size: ${6:11pt}, lang: "${7:en}")',
    '#set par(justify: true)',
    '#set heading(numbering: "1.1")',
    '#set math.equation(numbering: "(1)")',
    '',
    '$0',
  ].join('\n')),
  doc('#fig', 'Figure with an image, caption and label', [
    '#figure(',
    '  image("${1:image.png}", width: ${2:80%}),',
    '  caption: [${3:Caption}],',
    ') <fig:${4:label}>',
    '$0',
  ].join('\n')),
  doc('#tab', 'Table in a figure, with a header row', [
    '#figure(',
    '  table(',
    '    columns: ${1:3},',
    '    table.header[*${2:A}*][*${3:B}*][*${4:C}*],',
    '    [${5:1}], [${6:2}], [${7:3}],',
    '  ),',
    '  caption: [${8:Caption}],',
    ') <tab:${9:label}>',
    '$0',
  ].join('\n')),
  doc('#img', 'Image', '#image("${1:image.png}", width: ${2:60%})$0'),
  doc('#eq', 'Numbered equation with a label', '$ ${1:E = m c^2} $ <eq:${2:label}>\n$0'),
  doc('#align', 'Equation over several lines, aligned at =', [
    '$',
    '  ${1:f(x)} &= ${2:(x + 1)^2} \\\\',
    '    &= ${3:x^2 + 2x + 1}',
    '$ <eq:${4:label}>',
    '$0',
  ].join('\n')),
  doc('#code', 'Code block', '```${1:python}\n${2:print("hello")}\n```\n$0'),
  doc('#link', 'Link with text', '#link("${1:https://typst.app}")[${2:text}]$0'),
  doc('#fn', 'Footnote', '#footnote[${1:Note.}]$0'),
  doc('#bib', 'Bibliography', '#bibliography("${1:refs.bib}", style: "${2:ieee}")$0'),
  doc('#outline', 'Table of contents', '#outline(indent: auto)\n$0'),
  doc('#cols', 'Two columns', '#columns(${1:2})[\n  ${2:Left.}\n  #colbreak()\n  ${3:Right.}\n]\n$0'),
  doc('#grid', 'Grid of two cells', '#grid(\n  columns: (${1:1fr}, ${2:1fr}),\n  gutter: ${3:1em},\n  [${4:Left}], [${5:Right}],\n)\n$0'),
  doc('#box', 'Shaded box around text', '#block(fill: luma(${1:235}), inset: ${2:10pt}, radius: ${3:4pt}, width: 100%)[\n  ${4:Text.}\n]\n$0'),
  doc('#thm', 'Theorem-like block (no package)', '#block(width: 100%, inset: (left: 1em, y: 4pt), stroke: (left: 2pt + ${1:blue}))[\n  *${2:Theorem}.* ${3:Statement.}\n]\n$0'),
  doc('#pb', 'Page break', '#pagebreak()\n$0'),
  doc('#lorem', 'Placeholder text', '#lorem(${1:50})$0'),

  math('fr', 'Fraction', 'frac(${1:a}, ${2:b})$0'),
  math('sq', 'Square root', 'sqrt(${1:x})$0'),
  math('rt', 'n-th root', 'root(${1:n}, ${2:x})$0'),
  math('int', 'Integral with limits', 'integral_(${1:a})^(${2:b}) ${3:f(x)} dif ${4:x}$0'),
  math('iint', 'Double integral over a region', 'integral.double_(${1:D}) ${2:f} dif ${3:A}$0'),
  math('oint', 'Closed-path integral', 'integral.cont_(${1:C}) ${2:bold(F) dot dif bold(r)}$0'),
  math('sum', 'Sum with limits', 'sum_(${1:i=1})^(${2:n}) ${3:a_i}$0'),
  math('prod', 'Product with limits', 'product_(${1:i=1})^(${2:n}) ${3:a_i}$0'),
  math('lim', 'Limit', 'lim_(${1:x -> 0}) ${2:f(x)}$0'),
  math('dv', 'Derivative d f / d x', '(dif ${1:f})/(dif ${2:x})$0'),
  math('pdv', 'Partial derivative', '(partial ${1:f})/(partial ${2:x})$0'),
  math('pdv2', 'Second partial derivative', '(partial^2 ${1:f})/(partial ${2:x}^2)$0'),
  math('mat', 'Matrix 2×2', 'mat(${1:a}, ${2:b}; ${3:c}, ${4:d})$0'),
  math('bmat', 'Matrix 2×2 in square brackets', 'mat(delim: "[", ${1:a}, ${2:b}; ${3:c}, ${4:d})$0'),
  math('det', 'Determinant 2×2', 'mat(delim: "|", ${1:a}, ${2:b}; ${3:c}, ${4:d})$0'),
  math('vec', 'Column vector', 'vec(${1:x}, ${2:y}, ${3:z})$0'),
  math('cases', 'Cases', 'cases(${1:1} & "if" ${2:x > 0}, ${3:0} & "otherwise")$0'),
  math('abs', 'Absolute value', 'abs(${1:x})$0'),
  math('norm', 'Norm', 'norm(${1:x})$0'),
  math('ket', 'Ket |ψ⟩', 'lr(| ${1:psi} chevron.r)$0'),
  math('bra', 'Bra ⟨φ|', 'lr(chevron.l ${1:phi} |)$0'),
  math('braket', 'Bracket ⟨φ|ψ⟩', 'lr(chevron.l ${1:phi} | ${2:psi} chevron.r)$0'),
  math('expval', 'Expectation value ⟨A⟩', 'lr(chevron.l ${1:A} chevron.r)$0'),
  math('bv', 'Bold vector', 'bold(${1:v})$0'),
  math('ub', 'Brace under, with a note', 'underbrace(${1:a + b}, ${2:"note"})$0'),
  math('ob', 'Brace over, with a note', 'overbrace(${1:a + b}, ${2:"note"})$0'),
  math('bin', 'Binomial coefficient', 'binom(${1:n}, ${2:k})$0'),
  math('set', 'Set builder', '{ ${1:x} | ${2:x > 0} }$0'),
  math('ex', 'Exponential', 'e^(${1:x})$0'),
  math('tx', 'Words inside maths', '"${1:text}"$0'),
];

// ── stored choices ───────────────────────────────────────────────────────────
const USER_KEY = 'hilbert.userSnippets';
const OFF_KEY = 'hilbert.disabledSnippets';
const AUTHOR_KEY = 'hilbert.commentAuthor';

const read = <T,>(key: string, fallback: T): T => {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; }
};

const goodScope = (s: unknown): s is SnippetScope => s === 'markup' || s === 'math' || s === 'any';

function cleanUser(list: unknown): UserSnippet[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((s: any) => s && typeof s.prefix === 'string' && s.prefix.trim() && typeof s.body === 'string')
    .slice(0, 2000)
    .map((s: any) => ({
      prefix: s.prefix.trim(),
      body: s.body,
      description: typeof s.description === 'string' ? s.description : '',
      scope: goodScope(s.scope) ? s.scope : 'any',
    }));
}

export const getUserSnippets = (): UserSnippet[] => cleanUser(read(USER_KEY, []));
export const getDisabledSnippets = (): string[] => read<string[]>(OFF_KEY, []).filter(x => typeof x === 'string');

function announce() { window.dispatchEvent(new Event(PREFS_CHANGED)); }

export function setUserSnippets(list: UserSnippet[]) {
  localStorage.setItem(USER_KEY, JSON.stringify(cleanUser(list)));
  announce();
}

export function setSnippetEnabled(id: string, on: boolean) {
  const off = new Set(getDisabledSnippets());
  if (on) off.delete(id); else off.add(id);
  localStorage.setItem(OFF_KEY, JSON.stringify([...off]));
  announce();
}

// The name written into tagged comments, `// TODO (name, date): …` (issue #56).
export const getCommentAuthor = (): string => { try { return localStorage.getItem(AUTHOR_KEY) || ''; } catch { return ''; } };
export function setCommentAuthor(name: string) {
  // Parentheses and commas would break the `(name, date)` part.
  localStorage.setItem(AUTHOR_KEY, name.replace(/[(),\n]/g, ' ').replace(/\s+/g, ' ').trim());
  announce();
}

// "TODO (name, 25/12/2025)", Typesetter's form, day first. Without a name, the
// date alone, which Typesetter also reads.
export function taggedCommentHead(tag: string, now = new Date()): string {
  const date = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  const author = getCommentAuthor();
  return `${tag} (${author ? `${author}, ` : ''}${date})`;
}

// For the settings file (see prefs.ts for why it is mirrored there).
export const allSnippetPrefs = () => ({ user: getUserSnippets(), disabled: getDisabledSnippets(), author: getCommentAuthor(), tags: getCustomTags() });
export function applySnippetPrefs(saved: any) {
  if (!saved || typeof saved !== 'object') return;
  if (Array.isArray(saved.user)) localStorage.setItem(USER_KEY, JSON.stringify(cleanUser(saved.user)));
  if (Array.isArray(saved.disabled)) localStorage.setItem(OFF_KEY, JSON.stringify(saved.disabled.filter((x: unknown) => typeof x === 'string')));
  if (typeof saved.author === 'string') localStorage.setItem(AUTHOR_KEY, saved.author);
  if (Array.isArray(saved.tags)) setCustomTags(saved.tags);
}

// Everything currently offered: built-in ones not switched off, then the writer's.
export function activeSnippets(): Snippet[] {
  const off = new Set(getDisabledSnippets());
  return [
    ...BUILTIN_SNIPPETS.filter(s => !off.has(s.id)),
    ...getUserSnippets().map((s, i) => ({ ...s, id: `user:${i}` })),
  ];
}

// ── VS Code snippet files ────────────────────────────────────────────────────
// VS Code allows comments and trailing commas in these files.
function stripJsonComments(text: string): string {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === '\\') { out += text[++i] ?? ''; continue; }
      if (c === '"') inString = false;
      continue;
    }
    if (c === '"') { inString = true; out += c; continue; }
    if (c === '/' && text[i + 1] === '/') { while (i < text.length && text[i] !== '\n') i++; out += '\n'; continue; }
    if (c === '/' && text[i + 1] === '*') { i += 2; while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++; i++; continue; }
    out += c;
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}

export function parseVsCodeSnippets(text: string): UserSnippet[] {
  const data = JSON.parse(stripJsonComments(text));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Not a snippets file.');
  const out: UserSnippet[] = [];
  for (const [name, raw] of Object.entries(data as Record<string, any>)) {
    if (!raw || typeof raw !== 'object') continue;
    const prefixes: string[] = Array.isArray(raw.prefix) ? raw.prefix : typeof raw.prefix === 'string' ? [raw.prefix] : [];
    const body = Array.isArray(raw.body) ? raw.body.join('\n') : typeof raw.body === 'string' ? raw.body : null;
    if (body === null) continue;
    for (const prefix of prefixes) {
      if (typeof prefix !== 'string' || !prefix.trim()) continue;
      out.push({ prefix: prefix.trim(), body, description: typeof raw.description === 'string' ? raw.description : name, scope: 'any' });
    }
  }
  return out;
}

// ── where the caret is ───────────────────────────────────────────────────────
// Inside $…$? Walk the document from the top, skipping comments, raw text and
// strings, and count the dollar signs that are not escaped.
export function inMath(text: string, offset: number): boolean {
  let math = false;
  let i = 0;
  while (i < offset) {
    const c = text[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '/' && text[i + 1] === '/') { while (i < offset && text[i] !== '\n') i++; continue; }
    if (c === '/' && text[i + 1] === '*') { const end = text.indexOf('*/', i + 2); if (end < 0 || end >= offset) return false; i = end + 2; continue; }
    if (c === '`') {
      const fence = /^`{3,}/.exec(text.slice(i, i + 16))?.[0] ?? '`';
      const end = text.indexOf(fence, i + fence.length);
      if (end < 0 || end >= offset) return false;
      i = end + fence.length;
      continue;
    }
    if (c === '"' && math) {
      // A string inside maths ("if", "otherwise") may hold a dollar sign.
      let j = i + 1;
      while (j < offset && text[j] !== '"' && text[j] !== '\n') { if (text[j] === '\\') j++; j++; }
      i = j + 1;
      continue;
    }
    if (c === '$') math = !math;
    i++;
  }
  return math;
}

// ── the completion providers ─────────────────────────────────────────────────
export function registerSnippetCompletions(monaco: any, languageId: string, skip: (model: any, position: any) => boolean) {
  const RULE = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
  const KIND = monaco.languages.CompletionItemKind.Snippet;

  // Right after `//`: the tags, with name and date filled in (issue #56).
  monaco.languages.registerCompletionItemProvider(languageId, {
    triggerCharacters: ['/'],
    provideCompletionItems: (model: any, position: any) => {
      if (skip(model, position)) return { suggestions: [] };
      const line = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      // Not the `//` of a URL, and only while nothing but a tag is being typed.
      const m = /(^|[^:/])\/\/( ?)([A-Za-z]*)$/.exec(line);
      if (!m) return { suggestions: [] };
      const typed = m[3];
      const range = {
        startLineNumber: position.lineNumber, startColumn: position.column - typed.length - m[2].length,
        endLineNumber: position.lineNumber, endColumn: position.column,
      };
      return {
        suggestions: commentTags().map((tag, i) => ({
          label: { label: tag, description: 'tagged comment' },
          kind: KIND,
          detail: `// ${taggedCommentHead(tag)}: …`,
          insertText: ` ${taggedCommentHead(tag)}: $0`,
          insertTextRules: RULE,
          // Typed in either case ("todo" or "TODO") it still matches.
          filterText: `${m[2]}${typed && typed === typed.toUpperCase() ? tag : tag.toLowerCase()}`,
          sortText: `0_${i}`,
          range,
        })),
      };
    },
  });

  monaco.languages.registerCompletionItemProvider(languageId, {
    triggerCharacters: ['#'],
    provideCompletionItems: (model: any, position: any) => {
      if (skip(model, position)) return { suggestions: [] };
      const line = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      const token = /[#@A-Za-z0-9_.\-:]*$/.exec(line)?.[0] ?? '';
      if (!token) return { suggestions: [] };
      // Comments are not the place for snippets.
      if (/(^|[^:/])\/\/.*$/.test(line.slice(0, line.length - token.length))) return { suggestions: [] };
      const offset = model.getOffsetAt(position) - token.length;
      const isMath = inMath(model.getValue(), offset);
      const range = {
        startLineNumber: position.lineNumber, startColumn: position.column - token.length,
        endLineNumber: position.lineNumber, endColumn: position.column,
      };
      const suggestions = [];
      for (const s of activeSnippets()) {
        if (s.scope === 'math' && !isMath) continue;
        if (s.scope === 'markup' && isMath) continue;
        // Built-in document snippets need their `#`; a word typed in a sentence
        // does not bring them up.
        if (s.prefix.startsWith('#') && !token.startsWith('#')) continue;
        if (!s.prefix.startsWith('#') && token.startsWith('#')) continue;
        if (!s.prefix.toLowerCase().startsWith(token.toLowerCase().slice(0, 1))) continue;
        suggestions.push({
          label: { label: s.prefix, description: s.description },
          kind: KIND,
          detail: s.description,
          documentation: { value: '```typst\n' + s.body.replace(/\$\{\d+:([^}]*)\}/g, '$1').replace(/\$\{?\d+\}?/g, '') + '\n```' },
          insertText: s.body,
          insertTextRules: RULE,
          filterText: s.prefix,
          sortText: '0_' + s.prefix,
          range,
        });
      }
      return { suggestions };
    },
  });
}
