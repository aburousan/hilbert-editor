import React, { useState, useEffect, useMemo } from 'react';
import './PackageInstaller.css';

interface Template { name: string; version: string; description: string; authors: string[]; }
interface TemplateInstallerProps {
  onInsert: (result: { code: string; entrypoint?: string }) => void;
  onUseBuiltin: (tpl: BuiltinTemplate) => void;
  onClose: () => void;
  confirmAction: (message: string, opts?: { danger?: boolean; confirmLabel?: string }) => Promise<boolean>;
}

import { API } from './api';
import { notify } from './notify';
import { BUILTIN_TEMPLATES, resolveTemplate, type BuiltinTemplate } from './builtinTemplates';

export function TemplateInstaller({ onInsert, onUseBuiltin, onClose, confirmAction }: TemplateInstallerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Template[]>([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [selected, setSelected] = useState<Template | null>(null);
  const [selBuiltin, setSelBuiltin] = useState<BuiltinTemplate | null>(null);
  // Font families this computer has, for templates in scripts the built-in
  // fonts lack. Null until known.
  const [installedFonts, setInstalledFonts] = useState<string[] | null>(null);
  useEffect(() => {
    let dropped = false;
    fetch(`${API}/fonts`).then(r => r.json())
      .then(d => { if (!dropped) setInstalledFonts(Array.isArray(d?.families) && d.available ? d.families : []); })
      .catch(() => { if (!dropped) setInstalledFonts([]); });
    return () => { dropped = true; };
  }, []);
  const builtin = useMemo(() => {
    if (!selBuiltin) return null;
    if (selBuiltin.script && installedFonts === null) return null;   // wait for the font list
    return resolveTemplate(selBuiltin, installedFonts);
  }, [selBuiltin, installedFonts]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<'idle' | 'loading' | 'error'>('idle');

  useEffect(() => { fetchPackages('paper'); }, []);

  const fetchPackages = async (searchQuery: string) => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/packages?q=${encodeURIComponent(searchQuery)}`);
      if (res.ok) setResults(await res.json());
    } catch { /* ignore */ } finally {
      setLoading(false); setInitialLoading(false);
    }
  };

  // Render a one-page preview when a template is selected.
  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setPreviewState('loading'); setPreviewUrl(null);
    (async () => {
      try {
        const res = await fetch(`${API}/template/preview?name=${encodeURIComponent(selected.name)}&version=${encodeURIComponent(selected.version)}`);
        if (cancelled) return;
        if (!res.ok) { setPreviewState('error'); return; }
        const blob = await res.blob();
        if (cancelled) return;
        setPreviewUrl(URL.createObjectURL(blob));
        setPreviewState('idle');
      } catch { if (!cancelled) setPreviewState('error'); }
    })();
    return () => { cancelled = true; };
  }, [selected]);

  // Same one-page preview for a built-in, rendered from the files we ship.
  useEffect(() => {
    if (!builtin) return;
    let cancelled = false;
    setPreviewState('loading'); setPreviewUrl(null);
    (async () => {
      try {
        const res = await fetch(`${API}/template/render-preview`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entry: builtin.entry, files: builtin.files.map(f => ({ path: f.path, content: f.content })) }),
        });
        if (cancelled) return;
        if (!res.ok) { setPreviewState('error'); return; }
        const blob = await res.blob();
        if (cancelled) return;
        setPreviewUrl(URL.createObjectURL(blob));
        setPreviewState('idle');
      } catch { if (!cancelled) setPreviewState('error'); }
    })();
    return () => { cancelled = true; };
  }, [builtin]);

  // Revoke the previous preview blob URL when it changes or the modal closes —
  // the cleanup captures the prior value, so browsing templates doesn't pile up
  // orphaned object URLs (each holds its PNG in memory).
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const handleSearch = (e: React.FormEvent) => { e.preventDefault(); if (query.trim()) fetchPackages(query); };

  // A Universe template arrives as a whole project, so it needs the folder to
  // itself. The backend refuses a folder that already has files in it and says
  // how many; ask before replacing them, because that is somebody's work.
  const handleInitTemplate = async (pkg: Template, replace = false) => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/init-template`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ template: `@preview/${pkg.name}:${pkg.version}`, replace })
      });
      if (res.ok) { onInsert(await res.json()); return; }
      if (res.status === 409) {
        const info = await res.json().catch(() => ({}));
        const count = info.entries ?? 0;
        const where = info.workspace ? `\n\n${info.workspace}` : '';
        const ok = await confirmAction(
          `“${pkg.name}” is a whole project, so it needs an empty folder.\n\n`
          + `This folder already has ${count} item${count === 1 ? '' : 's'} in it. They would be moved to the Trash `
          + `(the Recycle Bin on Windows), and you can get them back from there.${where}\n\n`
          + `Move everything in this folder to the Trash and start from the template?`,
          { danger: true, confirmLabel: 'Move to Trash' },
        );
        if (ok) await handleInitTemplate(pkg, true);
        return;
      }
      notify('Failed to initialize template. It may contain complex multi-file dependencies.');
    } catch { notify('Network error initializing template'); } finally { setLoading(false); }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" style={{ width: '860px', maxWidth: '94vw', height: '80vh' }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Create from Template</h2>
          <button className="close-btn" onClick={onClose}>×</button>
        </div>

        <form className="search-form" onSubmit={handleSearch}>
          <input type="text" placeholder="Search templates (e.g. ieee, paper, letter)..." value={query} onChange={e => setQuery(e.target.value)} autoFocus />
          <button type="submit" disabled={loading}>{loading ? '...' : 'Search'}</button>
        </form>
        <div className="form-hint" style={{ padding: '0 20px 8px' }}>Previews are cached; a template you use is downloaded once and then works offline.</div>

        <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
          <div className="results-list" style={{ flex: '0 0 48%', borderRight: '1px solid var(--border-color)' }}>
            <div className="dropdown-header" style={{ padding: '8px 14px 4px', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em', opacity: 0.6 }}>Built-in · works offline</div>
            {BUILTIN_TEMPLATES.map((tpl) => (
              <div key={tpl.id} className={`package-card ${selBuiltin?.id === tpl.id ? 'selected' : ''}`} onClick={() => { setSelBuiltin(tpl); setSelected(null); }} style={{ cursor: 'pointer' }}>
                <div className="pkg-header">
                  <h3>{tpl.name}</h3>
                  {tpl.downloadsOnce && <span className="pkg-version" title="Its theme package downloads once, then works offline">downloads once</span>}
                </div>
                <p className="pkg-desc">{tpl.description}</p>
                <div className="pkg-footer">
                  <span className="pkg-authors">Ships with the app</span>
                  <button className="insert-btn" onClick={(e) => { e.stopPropagation(); onUseBuiltin(tpl); }}>Use</button>
                </div>
              </div>
            ))}
            <div className="dropdown-header" style={{ padding: '12px 14px 4px', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em', opacity: 0.6 }}>From Typst Universe</div>
            {initialLoading ? (
              <div className="empty-state">Loading popular templates...</div>
            ) : results.length === 0 ? (
              <div className="empty-state">No templates found.</div>
            ) : results.map((pkg, i) => (
              <div key={i} className={`package-card ${selected?.name === pkg.name ? 'selected' : ''}`} onClick={() => { setSelected(pkg); setSelBuiltin(null); }} style={{ cursor: 'pointer' }}>
                <div className="pkg-header">
                  <h3>{pkg.name}</h3>
                  <span className="pkg-version">v{pkg.version}</span>
                </div>
                <p className="pkg-desc">{pkg.description}</p>
                <div className="pkg-footer">
                  <span className="pkg-authors">By: {pkg.authors?.join(', ')}</span>
                  <button className="insert-btn" onClick={(e) => { e.stopPropagation(); handleInitTemplate(pkg); }} disabled={loading}>Use Template</button>
                </div>
              </div>
            ))}
          </div>

          <div className="template-preview">
            {!selected && !selBuiltin ? (
              <div className="empty-state" style={{ margin: 'auto' }}>Select a template to preview it.</div>
            ) : previewState === 'loading' ? (
              <div className="empty-state" style={{ margin: 'auto' }}>
                <div className="spinner" /> Rendering preview…
                {(selected || selBuiltin?.downloadsOnce) && <div style={{ fontSize: 11, marginTop: 6, opacity: 0.7 }}>(first time downloads the template)</div>}
              </div>
            ) : previewState === 'error' ? (
              <div className="empty-state" style={{ margin: 'auto', textAlign: 'center' }}>
                {selBuiltin ? 'Could not render this preview.' : 'No preview (this template needs extra files or fonts).'}
                <div style={{ marginTop: 12 }}>
                  {selBuiltin
                    ? <button className="btn-primary" onClick={() => onUseBuiltin(builtin ?? resolveTemplate(selBuiltin, installedFonts))}>Use “{selBuiltin.name}” anyway</button>
                    : <button className="btn-primary" onClick={() => handleInitTemplate(selected!)} disabled={loading}>Use “{selected!.name}” anyway</button>}
                </div>
              </div>
            ) : previewUrl ? (
              <>
                <img src={previewUrl} alt={`${(selBuiltin || selected)!.name} preview`} className="template-thumb" />
                {selBuiltin
                  ? <button className="btn-primary" style={{ margin: '12px auto 0' }} onClick={() => onUseBuiltin(builtin ?? resolveTemplate(selBuiltin, installedFonts))}>Use “{selBuiltin.name}”</button>
                  : <button className="btn-primary" style={{ margin: '12px auto 0' }} onClick={() => handleInitTemplate(selected!)} disabled={loading}>Use “{selected!.name}”</button>}
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
