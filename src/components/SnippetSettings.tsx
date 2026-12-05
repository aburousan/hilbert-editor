import { keys } from '../keys';
// App Settings → Snippets: the built-in snippets (each can be switched off), the
// writer's own, and import/export in VS Code's snippet-file format.
import { useMemo, useRef, useState } from 'react';
import {
  BUILTIN_SNIPPETS, commentTags, getCommentAuthor, getCustomTags, setCommentTags, getDisabledSnippets, getUserSnippets, parseVsCodeSnippets, setCommentAuthor, setSnippetEnabled, setUserSnippets, taggedCommentHead,
  type SnippetScope, type UserSnippet,
} from '../snippets';

const SCOPE_LABEL: Record<SnippetScope, string> = { markup: 'Text', math: 'Maths ($…$)', any: 'Anywhere' };

export default function SnippetSettings() {
  const [user, setUser] = useState<UserSnippet[]>(getUserSnippets);
  const [off, setOff] = useState<Set<string>>(() => new Set(getDisabledSnippets()));
  const [filter, setFilter] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<{ index: number; draft: UserSnippet } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [author, setAuthor] = useState(getCommentAuthor);
  // Typed freely (commas or spaces between); what is kept is cleaned to capitals.
  const [tagDraft, setTagDraft] = useState(() => getCustomTags().join(', '));
  const [offered, setOffered] = useState(commentTags);

  const saveUser = (next: UserSnippet[]) => { setUser(next); setUserSnippets(next); };
  const toggle = (id: string) => {
    const on = off.has(id);
    setSnippetEnabled(id, on);
    setOff(prev => { const next = new Set(prev); if (on) next.delete(id); else next.add(id); return next; });
  };

  const q = filter.trim().toLowerCase();
  const match = (s: { prefix: string; description: string }) => !q || s.prefix.toLowerCase().includes(q) || s.description.toLowerCase().includes(q);
  const builtins = useMemo(() => BUILTIN_SNIPPETS.filter(match), [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const importFile = async (file: File) => {
    try {
      const found = parseVsCodeSnippets(await file.text());
      if (!found.length) { setMessage(`No snippets found in ${file.name}.`); return; }
      // A prefix already there is replaced, so importing the same file twice does not double it.
      const prefixes = new Set(found.map(s => s.prefix));
      saveUser([...user.filter(s => !prefixes.has(s.prefix)), ...found]);
      setMessage(`Imported ${found.length} snippet${found.length === 1 ? '' : 's'} from ${file.name}.`);
    } catch (e) {
      setMessage(`Could not read ${file.name}: ${e instanceof Error ? e.message : 'not a snippets file'}.`);
    }
  };

  const exportFile = () => {
    const out: Record<string, { prefix: string; body: string[]; description: string }> = {};
    user.forEach((s, i) => { out[s.description || `${s.prefix} ${i + 1}`] = { prefix: s.prefix, body: s.body.split('\n'), description: s.description }; });
    const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'typst.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const box: React.CSSProperties = { border: '1px solid var(--border-color)', borderRadius: 7, background: 'var(--bg-color)' };
  const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, padding: '5px 10px', borderBottom: '1px solid var(--border-color)', fontSize: 12.5 };
  const mono: React.CSSProperties = { fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 };
  const btn: React.CSSProperties = { background: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-main)', borderRadius: 5, padding: '3px 10px', fontSize: 12, cursor: 'pointer' };
  const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '5px 8px', background: 'var(--panel-bg)', color: 'var(--text-main)', border: '1px solid var(--border-color)', borderRadius: 5 };

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Snippets</h2>
      <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.55, marginTop: 0 }}>
        Type a snippet's name and pick it from the list (or press Tab) to insert it, then press Tab to move between its blanks.
        Document snippets start with <code>#</code>, such as <code>#fig</code> or <code>#doc</code>, so ordinary words never expand.
        Maths snippets, such as <code>int</code>, <code>pdv</code> or <code>ket</code>, work inside <code>$…$</code>.
      </p>

      <div style={{ ...box, padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <b style={{ fontSize: 13 }}>Tagged comments</b>
        <span style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
          Type <code>//</code> and pick a tag, or press <b>{keys('⌘⇧T')}</b>, to write a comment like
          {' '}<code>// {taggedCommentHead('TODO')}: …</code>. The Comments list beside the File Outline collects them.
        </span>
        <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>Your name in them
          <input style={{ ...input, width: 220 }} value={author} placeholder="leave empty for the date only"
            onChange={e => { setAuthor(e.target.value); setCommentAuthor(e.target.value); }} />
        </label>
        <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>Your own tags
          <input style={{ ...input, ...mono, width: 220 }} value={tagDraft} placeholder="IDEA, CITE"
            onChange={e => { setTagDraft(e.target.value); setCommentTags(e.target.value.split(/[\s,]+/)); setOffered(commentTags()); }}
            onBlur={() => setTagDraft(getCustomTags().join(', '))} />
        </label>
        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
          Offered after <code>//</code> and by {keys('⌘⇧T')}: {offered.join(', ')}. A tag is capitals, digits or _, two letters or more.
        </span>
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '14px 0 8px' }}>
        <b style={{ fontSize: 13 }}>Your snippets</b>
        <span style={{ marginLeft: 'auto' }} />
        <button style={btn} onClick={() => setEditing({ index: -1, draft: { prefix: '', body: '', description: '', scope: 'any' } })}>New…</button>
        <button style={btn} onClick={() => fileInput.current?.click()} title="A VS Code snippets file, such as typst.json from your VS Code settings folder">Import VS Code file…</button>
        <button style={btn} onClick={exportFile} disabled={!user.length}>Export</button>
        <input ref={fileInput} type="file" accept=".json,.code-snippets,application/json" style={{ display: 'none' }}
          onChange={e => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ''; }} />
      </div>
      {message && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>{message}</div>}

      {editing && (
        <div style={{ ...box, padding: 12, marginBottom: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <label style={{ flex: 1, fontSize: 12 }}>Name you type
              <input style={{ ...input, ...mono }} value={editing.draft.prefix} placeholder="#defn"
                onChange={e => setEditing({ ...editing, draft: { ...editing.draft, prefix: e.target.value } })} />
            </label>
            <label style={{ flex: 2, fontSize: 12 }}>Description
              <input style={input} value={editing.draft.description} placeholder="Definition block"
                onChange={e => setEditing({ ...editing, draft: { ...editing.draft, description: e.target.value } })} />
            </label>
            <label style={{ fontSize: 12 }}>Where
              <select style={input} value={editing.draft.scope}
                onChange={e => setEditing({ ...editing, draft: { ...editing.draft, scope: e.target.value as SnippetScope } })}>
                <option value="any">Anywhere</option>
                <option value="markup">Text only</option>
                <option value="math">Maths only</option>
              </select>
            </label>
          </div>
          <label style={{ fontSize: 12 }}>Text to insert — <code>{'${1:blank}'}</code> marks a blank, <code>$0</code> where the caret ends
            <textarea style={{ ...input, ...mono, minHeight: 110, resize: 'vertical' }} value={editing.draft.body}
              placeholder={'*Definition.* ${1:Text}$0'}
              onChange={e => setEditing({ ...editing, draft: { ...editing.draft, body: e.target.value } })} />
          </label>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button style={btn} onClick={() => setEditing(null)}>Cancel</button>
            <button style={{ ...btn, borderColor: 'var(--accent)' }} disabled={!editing.draft.prefix.trim() || !editing.draft.body}
              onClick={() => {
                const next = [...user];
                if (editing.index < 0) next.push(editing.draft); else next[editing.index] = editing.draft;
                saveUser(next);
                setEditing(null);
              }}>Save snippet</button>
          </div>
        </div>
      )}

      <div style={{ ...box, marginBottom: 18 }}>
        {user.length === 0 && <div style={{ ...row, color: 'var(--text-muted)', borderBottom: 'none' }}>None yet.</div>}
        {user.map((s, i) => (
          <div key={`${s.prefix}:${i}`} style={row}>
            <span style={{ ...mono, minWidth: 90 }}>{s.prefix}</span>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.description}</span>
            <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{SCOPE_LABEL[s.scope]}</span>
            <button style={btn} onClick={() => setEditing({ index: i, draft: { ...s } })}>Edit</button>
            <button style={btn} onClick={() => saveUser(user.filter((_, j) => j !== i))}>Remove</button>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
        <b style={{ fontSize: 13 }}>Built in</b>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>untick any you do not want offered</span>
        <input style={{ ...input, width: 180, marginLeft: 'auto' }} placeholder="Filter" value={filter} onChange={e => setFilter(e.target.value)} />
      </div>
      <div style={{ ...box, maxHeight: 320, overflowY: 'auto' }}>
        {builtins.map(s => (
          <label key={s.id} style={{ ...row, cursor: 'pointer' }} title={s.body}>
            <input type="checkbox" checked={!off.has(s.id)} onChange={() => toggle(s.id)} />
            <span style={{ ...mono, minWidth: 70 }}>{s.prefix}</span>
            <span style={{ flex: 1 }}>{s.description}</span>
            <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{SCOPE_LABEL[s.scope]}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
