// Matching that does not care about vowel marks, accents or case.
//
// Arabic and Hebrew are usually written without their vowel marks, but a quoted
// verse, a dictionary form or a child's reader has them, so a search for كتب has
// to find كَتَبَ and a search for שלום has to find שָׁלוֹם. The same folding drops
// Latin accents (café finds cafe), which is what a browser's own find does.
//
// Two users: the preview's search, which folds both sides and compares, and the
// editor's Find, which is Monaco's and can only take a pattern, so it gets one
// that lets marks appear anywhere.

// Combining marks, written out so the editor's pattern needs no `u` flag:
// Latin accents, Hebrew points and cantillation, Arabic harakat, Quranic marks,
// superscript alef, the Hebrew judeo-spanish varika, plus tatweel (the Arabic
// stretching stroke, a letter-shaped spacer rather than a mark).
const MARK_CLASS = '\\u0300-\\u036f\\u0483-\\u0489\\u0591-\\u05bd\\u05bf\\u05c1\\u05c2\\u05c4\\u05c5\\u05c7'
  + '\\u0610-\\u061a\\u064b-\\u065f\\u0670\\u06d6-\\u06dc\\u06df-\\u06e4\\u06e7\\u06e8\\u06ea-\\u06ed'
  + '\\u0711\\u0730-\\u074a\\u07a6-\\u07b0\\u08d3-\\u08e1\\u08e3-\\u08ff\\ufb1e\\ufe20-\\ufe2f\\u0640';
const MARK = new RegExp(`[${MARK_CLASS}]`);
// Invisible characters that sit between letters and change nothing a reader
// would search for: joiners and the direction marks.
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u061c\ufeff]/;

// Letters that are written in several ways and searched as one: the alef with
// or without its hamza or madda, alef wasla, and alef maqsura for ya.
const SAME_LETTER: Record<string, string> = { '\u0671': '\u0627', '\u0649': '\u064a' };
// What each searched letter may be in the text, for the editor's pattern. The
// hamza forms decompose to alef/waw/ya plus a mark, but text typed on most
// keyboards holds them precomposed, so they are listed.
const LETTER_FORMS: Record<string, string> = {
  '\u0627': '\u0627\u0623\u0625\u0622\u0671',
  '\u0648': '\u0648\u0624',
  '\u064a': '\u064a\u0626\u0649',
};
// Latin letters with an accent built in (é as one character rather than e and
// a mark), found from Unicode itself: every letter in the Latin blocks whose
// decomposition starts with a plain letter.
for (const [lo, hi] of [[0xc0, 0x24f], [0x1e00, 0x1eff]]) {
  for (let c = lo; c <= hi; c++) {
    const ch = String.fromCodePoint(c);
    const base = ch.normalize('NFD')[0];
    if (base === ch || !/[a-zA-Z]/.test(base)) continue;
    // Under its own case only: with Match Case on, e must not find É. With it
    // off, Find's own case-blind matching takes care of the other case.
    LETTER_FORMS[base] = (LETTER_FORMS[base] ?? base) + ch;
  }
}

export type Folded = {
  /** The folded text: marks and invisibles gone, lower case, spaces collapsed. */
  text: string;
  /** For each character of `text`, where it came from in the original. */
  from: number[];
};

// Fold a string, remembering for each folded character the index in the
// original it came from, so a match can be shown on the original text.
export function fold(original: string): Folded {
  let text = '';
  const from: number[] = [];
  let spaced = true; // collapse leading whitespace too
  let i = 0;
  for (const ch of original) {
    const at = i;
    i += ch.length;
    if (/\s/.test(ch)) {
      if (!spaced) { text += ' '; from.push(at); spaced = true; }
      continue;
    }
    if (INVISIBLE.test(ch)) continue;
    for (const part of ch.normalize('NFD')) {
      if (MARK.test(part)) continue;
      const base = SAME_LETTER[part] ?? part;
      for (const low of base.toLocaleLowerCase()) { text += low; from.push(at); }
    }
    spaced = false;
  }
  return { text, from };
}

export const foldQuery = (query: string) => fold(query).text.trim();

// Every place `query` occurs in `haystack`, as [start, end) in the haystack's
// original indexing; `end` takes in any marks that follow the last letter, so a
// highlight covers the whole written word.
export function findAll(haystack: string, query: string, limit = 10_000): [number, number][] {
  const q = foldQuery(query);
  if (!q) return [];
  const { text, from } = fold(haystack);
  const out: [number, number][] = [];
  let at = text.indexOf(q);
  while (at !== -1 && out.length < limit) {
    const start = from[at];
    let end = from[at + q.length - 1];
    end += String.fromCodePoint(haystack.codePointAt(end)!).length;
    while (end < haystack.length && MARK.test(haystack[end])) end++;
    out.push([start, end]);
    at = text.indexOf(q, at + q.length);
  }
  return out;
}

// A regular expression for Monaco's Find that matches `query` whether or not
// the text carries vowel marks, with the same letter forms as above. Case is
// left to Find's own Match Case button.
export function markInsensitivePattern(query: string): string {
  // Marks and invisibles out, letter forms joined, case kept.
  const q = [...query.normalize('NFD')]
    .filter(ch => !MARK.test(ch) && !INVISIBLE.test(ch))
    .map(ch => SAME_LETTER[ch] ?? ch).join('').replace(/\s+/g, ' ').trim();
  let out = '';
  for (const ch of q) {
    if (ch === ' ') { out += `\\s+`; continue; }
    const forms = LETTER_FORMS[ch];
    const letter = forms ? `[${forms}]` : ch.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
    out += `${letter}[${MARK_CLASS}]*`;
  }
  return out;
}

// Whether a string carries any mark this folding would ignore. Used to say so
// when the editor's Find is switched to the forgiving pattern.
export const hasMarks = (s: string) => MARK.test(s.normalize('NFD'));
