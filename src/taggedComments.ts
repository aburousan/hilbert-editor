// Issue #56: tagged comments ("magic comments" in TeXstudio), in the form
// Typesetter uses, so a project moves between the two editors unchanged:
//
//   // TODO: Add a figure to this section.
//   // QUESTION (author, 25/12/2025): Should this chapter come first?
//
// A single-line comment that starts with a tag, optionally followed by an author,
// a date or both in parentheses, then a colon. The editor colours the tag and the
// Comments list in the sidebar collects them from the file or the whole project.

export const STANDARD_TAGS = ['NOTE', 'TODO', 'FIXME', 'HACK', 'CHECK', 'QUESTION'] as const;

export const TAG_COLORS: Record<string, string> = {
  NOTE: '#60a5fa',
  TODO: '#f59e0b',
  FIXME: '#f87171',
  HACK: '#c084fc',
  CHECK: '#34d399',
  QUESTION: '#22d3ee',
};
export const OTHER_TAG_COLOR = '#94a3b8';

// The writer's own tags, such as IDEA or CITE, offered and listed like the
// standard ones. Kept in memory so parsing a whole project reads storage once.
export const TAG_NAME = /^[A-Z][A-Z0-9_]+$/;
export const CUSTOM_TAGS_KEY = 'hilbert.customCommentTags';
export const TAGS_CHANGED = 'hilbert:comment-tags-changed';
let customCache: string[] | null = null;
export function getCustomTags(): string[] {
  if (customCache) return customCache;
  let list: unknown = [];
  try { list = JSON.parse(localStorage.getItem(CUSTOM_TAGS_KEY) || '[]'); } catch { /* none */ }
  customCache = Array.isArray(list) ? cleanTags(list) : [];
  return customCache;
}
// Capitals, digits and _, two letters or more, no repeats and none of the six.
export function cleanTags(list: unknown[]): string[] {
  const out: string[] = [];
  for (const t of list) {
    const tag = typeof t === 'string' ? t.trim().toUpperCase() : '';
    if (TAG_NAME.test(tag) && !(STANDARD_TAGS as readonly string[]).includes(tag) && !out.includes(tag)) out.push(tag);
  }
  return out;
}
export function setCustomTags(list: unknown[]) {
  customCache = cleanTags(list);
  try { localStorage.setItem(CUSTOM_TAGS_KEY, JSON.stringify(customCache)); } catch { /* kept for this session */ }
  window.dispatchEvent(new Event(TAGS_CHANGED));
}
export const knownTags = (): string[] => [...STANDARD_TAGS, ...getCustomTags()];
export const tagColor = (tag: string) => TAG_COLORS[tag] ?? OTHER_TAG_COLOR;

export interface TaggedComment {
  line: number;          // 1-based
  column: number;        // 1-based column of the tag
  tagEnd: number;        // 1-based column just after the tag (and its parentheses)
  tag: string;
  author?: string;
  date?: string;
  text: string;
}

// `//` (or `///`) not straight after a colon or another slash, so the `//` of
// `https://` never starts one. Then the tag in capitals, the optional
// parenthesised author/date, and the colon.
const LINE = /(^|[^:/])(\/\/\/?)[ \t]*([A-Z][A-Z0-9_]+)(?:[ \t]*\(([^()]*)\))?[ \t]*:[ \t]?(.*)$/;
const DATE = /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/;

// "author, date", "author" or "date"; a date is anything shaped like 25/12/2025
// or 2025-12-25.
function splitMeta(meta: string): { author?: string; date?: string } {
  const parts = meta.split(',').map(p => p.trim()).filter(Boolean);
  const out: { author?: string; date?: string } = {};
  for (const part of parts) {
    if (!out.date && DATE.test(part)) out.date = part;
    else if (!out.author) out.author = part;
  }
  return out;
}

export function parseTaggedLine(lineText: string, line: number, anyTag: boolean): TaggedComment | null {
  if (!lineText.includes('//')) return null;
  const m = LINE.exec(lineText);
  if (!m) return null;
  const tag = m[3];
  if (!anyTag && !knownTags().includes(tag)) return null;
  const slashes = m.index + m[1].length;
  const tagStart = lineText.indexOf(tag, slashes + m[2].length);
  const colon = lineText.indexOf(':', tagStart + tag.length);
  return {
    line,
    column: tagStart + 1,
    tagEnd: colon + 2,
    tag,
    ...(m[4] !== undefined ? splitMeta(m[4]) : {}),
    text: m[5].trim(),
  };
}

export function parseTaggedComments(text: string, anyTag: boolean): TaggedComment[] {
  const out: TaggedComment[] = [];
  if (!text.includes('//')) return out;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const found = parseTaggedLine(lines[i].replace(/\r$/, ''), i + 1, anyTag);
    if (found) out.push(found);
  }
  return out;
}

export const ANY_TAG_KEY = 'hilbert.taggedCommentsAnyTag';
export const anyTagEnabled = (): boolean => {
  try { return localStorage.getItem(ANY_TAG_KEY) === 'on'; } catch { return false; }
};

// Colour the tag (with its author/date and colon) in the editor and mark each
// tagged comment in the scrollbar. Recomputed a moment after typing stops.
export function attachTaggedCommentDecorations(editor: any, monaco: any): { dispose(): void; refresh(): void } {
  const collection = editor.createDecorationsCollection();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const refresh = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    const model = editor.getModel();
    if (!model || model.getLanguageId() !== 'typst') { collection.clear(); return; }
    const found = parseTaggedComments(model.getValue(), anyTagEnabled());
    collection.set(found.slice(0, 5000).map(c => {
      const known = c.tag in TAG_COLORS;
      return {
        range: new monaco.Range(c.line, c.column, c.line, c.tagEnd),
        options: {
          inlineClassName: `tagged-comment-tag ${known ? `tagged-${c.tag.toLowerCase()}` : 'tagged-other'}`,
          overviewRuler: { color: tagColor(c.tag), position: monaco.editor.OverviewRulerLane.Left },
          stickiness: 1,
        },
      };
    }));
  };
  const later = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(refresh, 250);
  };
  const subs = [
    editor.onDidChangeModel(refresh),
    editor.onDidChangeModelContent(later),
    editor.onDidChangeModelLanguage?.(refresh),
  ].filter(Boolean);
  window.addEventListener(TAGS_CHANGED, refresh);
  subs.push({ dispose: () => window.removeEventListener(TAGS_CHANGED, refresh) });
  refresh();
  return {
    refresh,
    dispose() {
      if (timer) clearTimeout(timer);
      subs.forEach((s: any) => { try { s.dispose(); } catch { /* editor gone */ } });
      try { collection.clear(); } catch { /* editor gone */ }
    },
  };
}
