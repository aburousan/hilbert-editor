// Issue #56: the Comments list beside the File Outline. It collects tagged
// comments (`// TODO: …`, see taggedComments.ts) from the open file or from every
// .typ file in the project; clicking one opens its file at that line.
//
// For the project, the backend sends the candidate lines of each file on disk.
// Files open in a tab are read from the tab instead, so unsaved edits count.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { API } from '../api';
import {
  ANY_TAG_KEY, anyTagEnabled, knownTags, parseTaggedComments, parseTaggedLine, tagColor, TAGS_CHANGED,
  type TaggedComment,
} from '../taggedComments';

type Scope = 'file' | 'project';
type Found = TaggedComment & { path: string };

interface Props {
  activePath: string;
  openTabs: { path: string; content: string }[];
  onJump(path: string, line: number, column: number): void;
  onTagsChanged(): void;
}

const SCOPE_KEY = 'hilbert.taggedCommentsScope';

export default function TaggedCommentsList({ activePath, openTabs, onJump, onTagsChanged }: Props) {
  const [scope, setScope] = useState<Scope>(() => {
    try { return localStorage.getItem(SCOPE_KEY) === 'project' ? 'project' : 'file'; } catch { return 'file'; }
  });
  const [anyTag, setAnyTag] = useState(anyTagEnabled);
  // Your own tags (Settings → Snippets) change what counts as a tag.
  const [tagSet, setTagSet] = useState(() => knownTags().join(','));
  useEffect(() => {
    const update = () => setTagSet(knownTags().join(','));
    window.addEventListener(TAGS_CHANGED, update);
    return () => window.removeEventListener(TAGS_CHANGED, update);
  }, []);
  const [only, setOnly] = useState<string | null>(null);
  const [disk, setDisk] = useState<{ path: string; lines: { lineNum: number; text: string }[] }[]>([]);
  const [loading, setLoading] = useState(false);
  const request = useRef(0);

  const fetchProject = useCallback(async () => {
    const ticket = ++request.current;
    setLoading(true);
    try {
      const res = await fetch(`${API}/workspace/comment-lines`);
      const data = res.ok ? await res.json() : [];
      if (ticket === request.current) setDisk(Array.isArray(data) ? data : []);
    } catch {
      if (ticket === request.current) setDisk([]);
    } finally {
      if (ticket === request.current) setLoading(false);
    }
  }, []);

  // The project list follows the files on disk, which change when a tab is saved;
  // re-read a little after the open files stop changing, and when the window
  // comes back to the front.
  const openKey = openTabs.map(t => `${t.path}:${t.content.length}`).join('|');
  useEffect(() => {
    if (scope !== 'project') return;
    const timer = setTimeout(fetchProject, disk.length ? 1500 : 0);
    return () => clearTimeout(timer);
  }, [scope, openKey, fetchProject]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (scope !== 'project') return;
    const onFocus = () => fetchProject();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [scope, fetchProject]);

  const found: Found[] = useMemo(() => {
    const typ = (p: string) => p.toLowerCase().endsWith('.typ');
    const fromTab = (path: string, content: string) =>
      parseTaggedComments(content, anyTag).map(c => ({ ...c, path }));
    if (scope === 'file') {
      const tab = openTabs.find(t => t.path === activePath);
      return tab && typ(tab.path) ? fromTab(tab.path, tab.content) : [];
    }
    const open = new Map(openTabs.filter(t => typ(t.path)).map(t => [t.path, t.content]));
    const out: Found[] = [];
    for (const file of disk) {
      if (open.has(file.path)) continue;
      for (const l of file.lines) {
        const c = parseTaggedLine(l.text, l.lineNum, anyTag);
        if (c) out.push({ ...c, path: file.path });
      }
    }
    for (const [path, content] of open) out.push(...fromTab(path, content));
    out.sort((a, b) => (a.path === b.path ? a.line - b.line : a.path.localeCompare(b.path)));
    return out;
  }, [scope, activePath, openTabs, disk, anyTag, tagSet]);

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of found) counts.set(c.tag, (counts.get(c.tag) ?? 0) + 1);
    const known = tagSet.split(',');
    const order = (t: string) => { const i = known.indexOf(t); return i < 0 ? 999 : i; };
    return [...counts.entries()].sort((a, b) => order(a[0]) - order(b[0]) || a[0].localeCompare(b[0]));
  }, [found, tagSet]);
  const shown = only ? found.filter(c => c.tag === only) : found;

  const chooseScope = (next: Scope) => {
    setScope(next);
    try { localStorage.setItem(SCOPE_KEY, next); } catch { /* only a convenience */ }
  };
  const toggleAnyTag = () => {
    const next = !anyTag;
    setAnyTag(next);
    try { localStorage.setItem(ANY_TAG_KEY, next ? 'on' : 'off'); } catch { /* only a convenience */ }
    onTagsChanged();
  };

  const small: React.CSSProperties = {
    fontSize: '0.7rem', padding: '1px 7px', borderRadius: 10, cursor: 'pointer',
    border: '1px solid var(--border-color)', background: 'transparent', color: 'var(--text-muted)',
  };
  const on: React.CSSProperties = { ...small, color: 'var(--text-main)', borderColor: 'var(--accent)' };
  let lastPath = '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
        <button style={scope === 'file' ? on : small} onClick={() => chooseScope('file')}>This file</button>
        <button style={scope === 'project' ? on : small} onClick={() => chooseScope('project')}>Project</button>
        {scope === 'project' && (
          <button style={small} onClick={fetchProject} title="Read the files again">{loading ? '…' : '↻'}</button>
        )}
        <label style={{ marginLeft: 'auto', fontSize: '0.7rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}
          title="Besides NOTE, TODO, FIXME, HACK, CHECK, QUESTION and your own tags (Settings → Snippets), list any word in capitals followed by a colon, such as // IDEA:">
          <input type="checkbox" checked={anyTag} onChange={toggleAnyTag} style={{ margin: 0 }} />
          any CAPS tag
        </label>
      </div>
      {tags.length > 1 && (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <button style={only === null ? on : small} onClick={() => setOnly(null)}>All {found.length}</button>
          {tags.map(([tag, n]) => (
            <button key={tag} style={{ ...(only === tag ? on : small), color: tagColor(tag) }} onClick={() => setOnly(only === tag ? null : tag)}>
              {tag} {n}
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 && (
        <div style={{ color: 'var(--text-muted)', fontSize: '12px', textAlign: 'center', marginTop: 14, lineHeight: 1.5 }}>
          {scope === 'project' && loading ? 'Reading the project…' : <>No tagged comments.<br />Write one as <code>// TODO: …</code> or <code>// NOTE (name, date): …</code></>}
        </div>
      )}
      {shown.map(c => {
        const header = scope === 'project' && c.path !== lastPath;
        lastPath = c.path;
        return (
          <div key={`${c.path}:${c.line}`}>
            {header && (
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={c.path}>{c.path}</div>
            )}
            <div className="outline-item" onClick={() => onJump(c.path, c.line, c.column)}
              title={`${c.path}, line ${c.line}`}
              style={{ display: 'flex', gap: 6, alignItems: 'baseline', padding: '3px 0', cursor: 'pointer', fontSize: '12.5px', color: 'var(--text-main)' }}>
              <span className="tag-chip" style={{ color: tagColor(c.tag) }}>{c.tag}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                {c.text || <i style={{ color: 'var(--text-muted)' }}>(empty)</i>}
                {(c.author || c.date) && (
                  <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}> · {[c.author, c.date].filter(Boolean).join(', ')}</span>
                )}
              </span>
              <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>{c.line}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
