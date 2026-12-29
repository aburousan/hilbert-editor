import React, { useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo, lazy, Suspense } from 'react';
import { API, useWorkspaceAsset } from './api';
import { exportStem } from './exportName';
import { createLatestTask } from './latestTask';
import { preambleInsertLine } from './preamble';
import type { WhiteboardCommands } from './ExcalidrawEditor';
import { IS_MAC, keys } from './keys';
import { hasMarks, markInsensitivePattern } from './findText';
import { THEMES, DEFAULT_THEME, isThemeId, themeInfo, themeAttribute, nextTheme, type ThemeId } from './themes';
import { BIDI_MARKS, HAS_RTL, INVISIBLE, INVISIBLE_ALL, blockAfter, invisibleName, isolateMarks, isTextDirection, lineDirection, segmentLine, type OpenBlock, type TextDirection } from './textDirection';
import { attachFoldMemory } from './foldMemory';
import { allSnippetPrefs, applySnippetPrefs, commentTags, taggedCommentHead } from './snippets';
import { attachTaggedCommentDecorations } from './taggedComments';
import { flipsFor, foldsFor, pinnedPaths, placeFlips, renameInViews, sanitizeViews, setFlips, setFolds, setPinnedPaths, type LineFlip, type ProjectViews } from './projectViews';
import { allInterpreters, applyInterpreters, applyPlotFormat, embeddableInTypst, getInterpreter, getPlotFormat, PREFS_CHANGED } from './prefs';
import Editor, { useMonaco } from '@monaco-editor/react';
import { setupTypstLanguage, setWorkspaceImages } from './typstMonaco';
import { useProofread } from './proofread';
import { useTinymistDiagnostics, type EditorProblem } from './tinymistDiagnostics';
import ProofreadPanel from './components/ProofreadPanel';
import { tokenizeLine, tokenizeRenderedText, tokenizeTypstMathSource, bestMatch, blockEquationStart, usableFocus, type SyncPayload } from './syncMatch';
import { commentEditsForRanges, commentTokenFor } from './commentLines';
import { snapUtf16OffsetToGrapheme, snapUtf16RangeToGraphemes } from './unicodeRanges';
import type { PdfHandle, PdfViewState } from './components/PdfPreview';
const PackageInstaller = lazy(() => import('./PackageInstaller').then(module => ({ default: module.PackageInstaller })));
const TemplateInstaller = lazy(() => import('./TemplateInstaller').then(module => ({ default: module.TemplateInstaller })));
import type { BuiltinTemplate } from './builtinTemplates';
import InputModal, { type InputModalConfig } from './components/InputModal';
import CommandPalette, { type PaletteCommand } from './components/CommandPalette';
import EditorContextMenu from './components/EditorContextMenu';
import { writeClipboard } from './clipboard';
import { copyEditorSelection, cutEditorSelection, pasteEditorClipboard } from './editorClipboard';
import {
  loadHiddenToolbarTools,
  normalizeHiddenToolbarTools,
  TOOLBAR_GROUPS,
  TOOLBAR_STORAGE_KEY,
  type ToolbarToolId,
} from './toolbarPreferences';
import {
  classifyEmergencyDraft,
  createEmergencyDraft,
  listEmergencyDrafts,
  putEmergencyDraft,
  putEmergencyDraftOnExit,
  enableDiskRecovery,
  removeEmergencyDraft,
  type EmergencyDraft,
} from './emergencyDrafts';
import type { RecoveryConflict } from './components/RecoveryDraftModal';
import PdfPreview from './components/PdfPreview';
// Loaded on demand: pulls in all of three.js, which nothing else needs.
const Plot3DStudio = lazy(() => import('./components/Plot3DStudio'));
const PlainTextView = lazy(() => import('./components/PlainTextView'));
const TaggedCommentsList = lazy(() => import('./components/TaggedCommentsList'));
const PlotStudio = lazy(() => import('./components/PlotStudio'));
const FeynmanBuilder = lazy(() => import('./components/FeynmanBuilder'));
const EquationGallery = lazy(() => import('./components/EquationGallery'));
const PhysicsGallery = lazy(() => import('./components/PhysicsGallery'));
const HelpModal = lazy(() => import('./components/HelpModal'));
import type { EqTemplate } from './components/EquationGallery';
const FlowchartCoder = lazy(() => import('./components/FlowchartCoder'));
const MatrixStudio = lazy(() => import('./components/MatrixStudio'));
const ImagePlacer = lazy(() => import('./components/ImagePlacer'));
const SlideStudio = lazy(() => import('./components/SlideStudio'));
const ExcalidrawEditor = lazy(() => import('./ExcalidrawEditor'));
const ImageEditor = lazy(() => import('./ImageEditor'));
const DiagramBuilder = lazy(() => import('./components/DiagramBuilder'));
const FigureBuilder = lazy(() => import('./components/FigureBuilder'));
const CalloutBuilder = lazy(() => import('./components/CalloutBuilder'));
const QuiverDiagram = lazy(() => import('./components/QuiverDiagram'));
const LabelGraph = lazy(() => import('./components/LabelGraph'));
const EditSettings = lazy(() => import('./components/EditSettings'));
const SymbolPicker = lazy(() => import('./components/SymbolPicker'));
const DriveSyncModal = lazy(() => import('./components/DriveSyncModal'));
const AppSettingsModal = lazy(() => import('./components/AppSettingsModal'));
const HistoryPanel = lazy(() => import('./components/HistoryPanel'));
const BrowserServeModal = lazy(() => import('./components/BrowserServeModal'));
const CodeRunnerModal = lazy(() => import('./components/CodeRunnerModal'));
const SaveAsModal = lazy(() => import('./components/SaveAsModal'));
const HtmlPreviewModal = lazy(() => import('./components/HtmlPreviewModal'));
const HandwritingModal = lazy(() => import('./components/HandwritingModal'));
const DataImportModal = lazy(() => import('./components/DataImportModal'));
const RefManager = lazy(() => import('./components/RefManager'));
const BibManager = lazy(() => import('./components/BibManager'));
const ToolbarPreferencesModal = lazy(() => import('./components/ToolbarPreferencesModal'));
const RecoveryDraftModal = lazy(() => import('./components/RecoveryDraftModal'));
import Boundary from './components/Boundary';
import Toaster from './components/Toaster';
import ExternalChangeModal, { type ExternalConflict } from './components/ExternalChangeModal';
import { notify } from './notify';
import type { CollabHandle, CollabStatus, CollabUser } from './collab';
import type { BinaryTransfer } from './binaryTransfer';
import type { SocketTransferChannel } from './binarySocketChannel';
import type { ProjectSync } from './projectCollab';
import { isProjectTextPath } from './projectFileTypes';
import { deriveWorkspaceStatus } from './workspaceStatus';
import { inactiveModelsToDiscard, limitNotebookResults } from './performanceLimits';
import { resolveTypstPath, similarName, typstPathAt, typstPathLinks, universeUrl, type TypstPathLink } from './typstPaths';
import { loadFoldersFirst, orderTree, saveFoldersFirst } from './treeOrder';
import './index.css';
import './PackageInstaller.css';

// Boxed theorem-like environments (showybox). Each `kind` gets its own counter.
const THEOREM_SETUP_BOXED = `#import "@preview/showybox:2.0.4": showybox
#let _thmbox(kind, title, color) = {
  let c = counter("thm-" + kind)
  (name: none, body) => {
    c.step()
    context {
      let head = [#title #c.display()] + if name != none { [ (#name)] }
      showybox(title: head, frame: (title-color: rgb(color), border-color: rgb(color), body-color: rgb(color).lighten(88%), title-inset: 6pt), body)
    }
  }
}
#let theorem = _thmbox("theorem", "Theorem", "#2563eb")
#let lemma = _thmbox("lemma", "Lemma", "#7c3aed")
#let corollary = _thmbox("corollary", "Corollary", "#0891b2")
#let proposition = _thmbox("proposition", "Proposition", "#c026d3")
#let definition = _thmbox("definition", "Definition", "#059669")
#let remark = _thmbox("remark", "Remark", "#64748b")
#let example = _thmbox("example", "Example", "#d97706")
#let proof(body) = block(inset: (left: 2pt))[_Proof._ #body #h(1fr) $square$]`;

// Theorem-like environments (lemming). Each `kind` gets its own counter.
const THEOREM_SETUP = `#import "@preview/lemming:0.3.1" as lem
#let theorem = lem.environment.with(kind: "theorem")
#let lemma = lem.environment.with(kind: "lemma")
#let corollary = lem.environment.with(kind: "corollary")
#let proposition = lem.environment.with(kind: "proposition")
#let definition = lem.environment.with(kind: "definition")
#let remark = lem.environment.with(kind: "remark")
#let example = lem.environment.with(kind: "example")
#let proof = lem.proof
#show: lem.prepare()`;

interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children?: FileNode[];
  size?: number;
  mtime?: number;
  matches?: { lineNum: number; text: string }[];
  // The backend stopped short of reading this folder — it holds a separate
  // project, or the tree had already grown large. Its contents are fetched when
  // the folder is opened.
  truncated?: boolean;
}
function findNode(nodes: FileNode[], path: string): FileNode | null {
  for (const node of nodes) {
    if (node.path === path) return node;
    const hit = node.children ? findNode(node.children, path) : null;
    if (hit) return hit;
  }
  return null;
}

function replaceNode(nodes: FileNode[], path: string, update: (node: FileNode) => FileNode): FileNode[] {
  return nodes.map(node => {
    if (node.path === path) return update(node);
    if (!node.children) return node;
    return { ...node, children: replaceNode(node.children, path, update) };
  });
}

// editorVersion marks content that came from the editor itself. React commits a
// render a beat after the keystroke that caused it, so while someone types fast
// the content on a committed tab can already be one or two keystrokes behind
// what the buffer holds. Writing that back would undo what they just typed.
type Tab = { path: string; content: string; isDirty: boolean; diskHash?: string; binaryRevision?: number; editorVersion?: number; pinned?: boolean };
const IMG_EXT = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp'];

// The panels the View menu and the status bar can show and hide.
type TabCloseButton = 'show' | 'hover' | 'hide';
type PanelKey = 'tree' | 'outline' | 'problems' | 'editor' | 'preview';
type PanelState = Record<PanelKey, boolean>;
const DEFAULT_PANELS: PanelState = { tree: true, outline: true, problems: true, editor: true, preview: true };
const PANEL_LABELS: Record<PanelKey, string> = {
  tree: 'File Tree', outline: 'File Outline', problems: 'Problems', editor: 'Editor', preview: 'PDF Preview',
};
// Which end of the status bar each switch belongs to. A switch sits on the same
// side of the window as the panel it hides, so reaching for the file tree's
// switch doesn't mean crossing to the opposite corner from the tree itself.
const LEFT_PANEL_KEYS: PanelKey[] = ['tree', 'outline', 'problems', 'editor'];
const RIGHT_PANEL_KEYS: PanelKey[] = ['preview'];

// The rest of the menus spell shortcuts with ⌘ throughout; the ones added here
// are shown with the modifier the user's keyboard actually has.



// Show rule injected once when a notebook runs: badges each python/julia code
// block in the compiled PDF with its language logo (files under .hilbert/logos/,
// created by the backend on compile).
const NB_LOGO_MARKER = '#show raw.where(block: true, lang: "python")';
// Symbolic results are typeset from the printer's own LaTeX. The import has to
// bring in `mitex` itself: a document that imports only `mi`, renames it, or
// names the package in a comment still needs one of its own.
const importsMitex = (text: string) => text.split('\n').some(line => {
  const m = /^\s*#import\s+"@preview\/mitex:[^"]*"\s*:\s*(.+)$/.exec(line);
  if (!m) return false;
  return m[1].split(',').some(part => part.trim().split(/\s+/)[0] === 'mitex' && !/\bas\b/.test(part));
});
const NB_MITEX_RULE = '#import "@preview/mitex:0.2.7": mitex\n';
// The leading slash matters: Typst resolves an image path relative to the file
// that names it, so ".hilbert/logos/…" only found the logos for a document
// sitting in the project root. A rooted path works at any depth.
const NB_LOGO_SHOW_RULE = `// Language logo beside python/julia code blocks (Hilbert)
#show raw.where(block: true, lang: "python"): it => block(width: 100%, breakable: false, { place(top + right, dy: -3pt, box(height: 1.15em, image("/.hilbert/logos/python.svg"))); it })
#show raw.where(block: true, lang: "julia"): it => block(width: 100%, breakable: false, { place(top + right, dy: -3pt, box(height: 1.15em, image("/.hilbert/logos/julia.svg"))); it })

`;

// Documents written before that fix carry the file-relative path and break as
// soon as they are moved into a subfolder. Repair them in passing.
const NB_LOGO_LEGACY = /image\("(\.\/)*(\.\.\/)*\.hilbert\/logos\/(python|julia)\.svg"\)/g;
const repairLogoPaths = (text: string) =>
  text.replace(NB_LOGO_LEGACY, (_m, _dot, _up, lang) => `image("/.hilbert/logos/${lang}.svg")`);

const DEFAULT_CODE = `#set page(paper: "a4", numbering: "1")
#set text(font: "New Computer Modern", size: 11pt)

// Sections and equations are numbered by default:
#set heading(numbering: "1.")
#set math.equation(numbering: "(1)")

#import "@preview/cetz:0.3.4"
#import "@preview/physica:0.9.8": *

= Typst with Physics and CeTZ!

This is a local, offline editor for *Typst*. It comes pre-configured with packages!
`;

// Stable no-op so the read-only PDF viewer (opened .pdf tabs) keeps PdfPreview's
// memo intact instead of re-rendering on every parent render.
const NOOP_REVERSE_SYNC = () => {};

// Proofreading (spelling + grammar) is finished. This flag exposes it in the UI;
// it remains off per-user until toggled on (persisted in localStorage).
const PROOFREAD_FEATURE_ENABLED = true;
const IS_NATIVE_APP = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

// Recovery copies go to the backend's folder on disk, not the page's storage.
enableDiskRecovery(API);

interface HistoryEntry {
  id: string;
  timestamp: number;
  path: string;
  content: string;
  // Kept by Ctrl+S, or on the timer the writer chose.
  kind?: 'save' | 'auto' | 'before-restore';
}

// How often a version is also kept while someone works, in minutes. 0 is only
// on Ctrl+S, which always keeps one.
const HISTORY_INTERVALS = [0, 1, 5, 10, 30];

// The shortest pause after typing before the preview compiles. With the fastest
// setting (0.1 s or less), and while saving, compiling and redrawing have all
// been quick lately, the pause shrinks to 50 ms: on a machine where the whole
// round trip is cheap, the extra 50 ms is most of what the wait costs. A slow
// machine, a long document or a longer setting keeps the setting as chosen.
function effectiveCompileDelay(setting: number): number {
  if (setting > 100) return setting;
  const median = (values: number[]) => {
    if (values.length < 3) return Infinity;
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[sorted.length >> 1];
  };
  const compiles: { save: number; compile: number }[] = ((window as any).__hilbertCompileTimings || []).slice(-5);
  const previews: { load: number; draw: number }[] = ((window as any).__hilbertPreviewTimings || []).slice(-5);
  const cheap = median(compiles.map(c => c.save + c.compile)) < 150 && median(previews.map(p => p.load + p.draw)) < 120;
  return cheap ? Math.min(setting, 50) : setting;
}

// The file tree shows each file's time in its tooltip and is drawn on every
// keystroke. Building a date formatter per file per keystroke is what
// toLocaleTimeString does; one made once is the same text for a fraction.
const DAY_FORMAT = new Intl.DateTimeFormat();
const TIME_FORMAT = new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit' });

// Best-effort LaTeX math → Typst math, for labels coming out of quiver (which
// are written for KaTeX). Covers the symbols that show up in commutative
// diagrams; anything unknown just has its backslash dropped, which is already
// right for Greek letters and many operator names.
const LATEX_FN: Record<string, string> = {
  mathbb: 'bb', mathcal: 'cal', mathfrak: 'frak', mathbf: 'bold', boldsymbol: 'bold',
  mathsf: 'sans', mathtt: 'mono', mathrm: 'upright', text: 'upright', textrm: 'upright',
  operatorname: 'op', hat: 'hat', tilde: 'tilde', vec: 'arrow', bar: 'macron',
  overline: 'overline', underline: 'underline', dot: 'dot', ddot: 'dot.double', sqrt: 'sqrt',
};
const LATEX_SYM: Record<string, string> = {
  bullet: 'bullet', circ: 'compose', cdot: 'dot.op', ast: 'ast', star: 'star',
  times: 'times', otimes: 'times.o', oplus: 'plus.o', ominus: 'minus.o',
  odot: 'dot.o', pm: 'plus.minus', mp: 'minus.plus', div: 'div',
  to: 'arrow.r', rightarrow: 'arrow.r', longrightarrow: 'arrow.r.long', leftarrow: 'arrow.l',
  longleftarrow: 'arrow.l.long', leftrightarrow: 'arrow.l.r', Rightarrow: 'arrow.r.double',
  Leftarrow: 'arrow.l.double', Leftrightarrow: 'arrow.l.r.double', mapsto: 'arrow.r.bar',
  longmapsto: 'arrow.r.long.bar', hookrightarrow: 'arrow.r.hook', hookleftarrow: 'arrow.l.hook',
  twoheadrightarrow: 'arrow.r.twohead', rightharpoonup: 'harpoon.rt', uparrow: 'arrow.t',
  downarrow: 'arrow.b', Uparrow: 'arrow.t.double', Downarrow: 'arrow.b.double',
  nearrow: 'arrow.tr', searrow: 'arrow.br', swarrow: 'arrow.bl', nwarrow: 'arrow.tl',
  infty: 'infinity', partial: 'partial', emptyset: 'nothing', varnothing: 'nothing',
  setminus: 'without', subseteq: 'subset.eq', supseteq: 'supset.eq', notin: 'in.not',
  ni: 'in.rev', cup: 'union', cap: 'inter', bigcup: 'union.big', bigcap: 'inter.big',
  wedge: 'and', vee: 'or', lnot: 'not', neg: 'not',
  neq: 'eq.not', ne: 'eq.not', leq: 'lt.eq', le: 'lt.eq', geq: 'gt.eq', ge: 'gt.eq',
  ll: 'lt.double', gg: 'gt.double', cong: 'tilde.equiv', simeq: 'tilde.eq', sim: 'tilde.op',
  propto: 'prop', langle: 'chevron.l', rangle: 'chevron.r',
  ldots: 'dots.h', cdots: 'dots.h.c', vdots: 'dots.v', ddots: 'dots.down',
  hbar: 'ℏ', dagger: 'dagger', ddagger: 'dagger.double',
  int: 'integral', oint: 'integral.cont', prod: 'product', coprod: 'product.co',
  bigoplus: 'plus.o.big', bigotimes: 'times.o.big',
  varepsilon: 'epsilon.alt', varphi: 'phi.alt', vartheta: 'theta.alt', varrho: 'rho.alt',
  Box: 'square.stroked', perp: 'perp', parallel: 'parallel',
};
const latexMathToTypst = (s: string): string => {
  let out = s;
  for (let i = 0; i < 8 && /\\frac\s*\{[^{}]*\}\s*\{[^{}]*\}/.test(out); i++)
    out = out.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)');
  for (let i = 0; i < 8 && /\\[a-zA-Z]+\s*\{[^{}]*\}/.test(out); i++)
    out = out.replace(/\\([a-zA-Z]+)\s*\{([^{}]*)\}/g,
      (_, name, body) => `${LATEX_FN[name] ?? LATEX_SYM[name] ?? name}(${body})`);
  out = out.replace(/\\([a-zA-Z]+)/g, (_, name) => (LATEX_SYM[name] ?? LATEX_FN[name] ?? name) + ' ');
  out = out.replace(/\{/g, '(').replace(/\}/g, ')');
  return out.replace(/\s+([_^])/g, '$1').replace(/\s{2,}/g, ' ').trim();
};

// Palette for the toolbar text-colour button.
const TEXT_COLORS = ['#000000', '#64748b', '#ef4444', '#f97316', '#f59e0b', '#22c55e', '#14b8a6', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#b91c1c', '#166534', '#1e3a8a'];
// Soft, readable marker tints for the highlight popover (text stays legible on top).
const HIGHLIGHT_COLORS = ['#fff59d', '#fde68a', '#bbf7d0', '#a7f3d0', '#bfdbfe', '#c7d2fe', '#ddd6fe', '#fbcfe8', '#fecaca', '#e2e8f0'];
const FONT_SIZE_PRESETS = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72];

// --- File → Open Recent -------------------------------------------------------
// Desktop entries store the absolute path; Chrome/Edge entries store the
// FileSystemDirectoryHandle in IndexedDB (handles survive reloads there —
// localStorage can't hold them). Metadata lives in localStorage.
type RecentFolder = { name: string, path?: string, idb?: string, when: number };

const idbOpen = (): Promise<IDBDatabase> => new Promise((res, rej) => {
  const r = indexedDB.open('typst-editor', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('handles');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const idbPut = async (key: string, val: any) => {
  const d = await idbOpen();
  return new Promise<void>((res, rej) => {
    const t = d.transaction('handles', 'readwrite');
    t.objectStore('handles').put(val, key);
    t.oncomplete = () => res(); t.onerror = () => rej(t.error);
  });
};
const idbGet = async (key: string) => {
  const d = await idbOpen();
  return new Promise<any>((res, rej) => {
    const g = d.transaction('handles', 'readonly').objectStore('handles').get(key);
    g.onsuccess = () => res(g.result); g.onerror = () => rej(g.error);
  });
};
const shortenPath = (p: string) => {
  const parts = p.replace(/[/\\]+$/, '').split(/[/\\]/);
  return parts.length > 3 ? '…/' + parts.slice(-2).join('/') : p;
};

// Ready-made equations for HEP / GR / cosmology (Insert → Physics & Cosmology).
// All symbol spellings are the long-standing ones so they compile on older CLIs;
// entries marked physica get the import added automatically on insert.
const PHYSICS_EQS: { group: string, name: string, physica?: boolean, code: string }[] = [
  { group: 'Quantum', name: 'Bra–ket & expectation value', physica: true, code: 'braket(psi, phi), quad expval(hat(A)) = mel(psi, hat(A), psi)' },
  { group: 'Quantum', name: 'Canonical commutators', physica: true, code: '[hat(x), hat(p)] = i hbar, quad {gamma^mu, gamma^nu} = 2 eta^(mu nu)' },
  { group: 'Quantum', name: "Fermi's golden rule", physica: true, code: 'Gamma_(f i) = (2 pi)/hbar abs(mel(f, hat(H)\', i))^2 rho(E_f)' },
  { group: 'HEP', name: 'Tensor indices & 4-gradient', physica: true, code: 'tensor(T, +mu, -nu), quad partial_mu = pdv(, x^mu)' },
  { group: 'HEP', name: 'Gauge covariant derivative', code: 'D_mu = partial_mu - i g A_mu^a T^a' },
  { group: 'HEP', name: 'Dirac equation', physica: true, code: '(i hbar gamma^mu partial_mu - m c) psi = 0' },
  { group: 'HEP', name: 'Klein–Gordon equation', physica: true, code: '(square + (m^2 c^2)/hbar^2) phi = 0' },
  { group: 'HEP', name: 'Feynman slash', code: 'cancel(D) = gamma^mu D_mu' },
  { group: 'HEP', name: 'QED Lagrangian', code: 'cal(L)_"QED" = macron(psi) (i gamma^mu D_mu - m) psi - 1/4 F_(mu nu) F^(mu nu)' },
  { group: 'QCD', name: 'QCD Lagrangian', code: 'cal(L)_"QCD" = sum_f macron(psi)_f (i gamma^mu D_mu - m_f) psi_f - 1/4 G^a_(mu nu) G_a^(mu nu)' },
  { group: 'QCD', name: 'Gluon field strength', code: 'G^a_(mu nu) = partial_mu A^a_nu - partial_nu A^a_mu + g_s f^(a b c) A^b_mu A^c_nu' },
  { group: 'QCD', name: 'Covariant derivative (fundamental & adjoint)', code: 'D_mu = partial_mu - i g_s A^a_mu t^a, quad quad (D_mu)^(a b) = delta^(a b) partial_mu + g_s f^(a c b) A^c_mu' },
  { group: 'QCD', name: 'Colour algebra & Casimirs', code: '[t^a, t^b] = i f^(a b c) t^c, quad tr(t^a t^b) = T_F delta^(a b), quad C_F = (N^2 - 1)/(2 N), quad C_A = N' },
  { group: 'QCD', name: 'Fierz / colour completeness', code: 't^a_(i j) t^a_(k l) = 1/2 (delta_(i l) delta_(k j) - 1/N delta_(i j) delta_(k l))' },
  { group: 'QCD', name: 'Wilson line (path-ordered exponential)', code: 'W_C [A] = cal(P) exp(i g_s integral_C dif x^mu A^a_mu (x) t^a)' },
  { group: 'QCD', name: 'Straight gauge link between two points', code: 'W(x, y) = cal(P) exp(i g_s integral_0^1 dif s space (x - y)^mu A_mu (y + s (x - y)))' },
  { group: 'QCD', name: 'Wilson loop & the static potential', physica: true, code: 'expval(W_(R times T)) prop e^(-V(R) T), quad V(R) = sigma R - (4 alpha_s)/(3 R)' },
  { group: 'QCD', name: 'Running coupling & beta function', code: 'mu^2 (dif alpha_s)/(dif mu^2) = beta(alpha_s) = -alpha_s^2 (beta_0 + beta_1 alpha_s + ...), quad beta_0 = (11 C_A - 4 T_F n_f)/(12 pi)' },
  { group: 'QCD', name: 'Leading-order running of alpha_s', code: 'alpha_s (Q^2) = (alpha_s (mu^2))/(1 + beta_0 alpha_s (mu^2) ln(Q^2 \\/ mu^2)) = 1/(beta_0 ln(Q^2 \\/ Lambda_"QCD"^2))' },
  { group: 'QCD', name: 'DGLAP evolution', code: 'mu^2 (partial q_i (x, mu^2))/(partial mu^2) = alpha_s/(2 pi) integral_x^1 (dif z)/z [ P_(q q) (z) q_i (x\\/z, mu^2) + P_(q g) (z) g(x\\/z, mu^2) ]' },
  { group: 'QCD', name: 'Factorisation for a hadronic cross section', code: 'dif sigma = sum_(a, b) integral dif x_1 dif x_2 space f_a (x_1, mu_F^2) f_b (x_2, mu_F^2) space dif hat(sigma)_(a b) (x_1 x_2 s, mu_F^2)' },
  { group: 'GR & Cosmology', name: 'Einstein field equations', code: 'R_(mu nu) - 1/2 R g_(mu nu) + Lambda g_(mu nu) = (8 pi G)/c^4 T_(mu nu)' },
  { group: 'GR & Cosmology', name: 'Christoffel symbols', code: 'Gamma^lambda_(mu nu) = 1/2 g^(lambda sigma) (partial_mu g_(nu sigma) + partial_nu g_(mu sigma) - partial_sigma g_(mu nu))' },
  { group: 'GR & Cosmology', name: 'FRW metric', code: 'dif s^2 = -c^2 dif t^2 + a(t)^2 [ (dif r^2)/(1 - k r^2) + r^2 (dif theta^2 + sin^2 theta dif phi.alt^2) ]' },
  { group: 'GR & Cosmology', name: 'Friedmann equations', code: '(dot(a)/a)^2 = (8 pi G)/3 rho - (k c^2)/a^2 + Lambda/3, quad dot(rho) = -3 H (rho + p/c^2)' },
];

type SearchSnippet = { lineNum: number; text: string };
type SearchResult = { path: string; matches: SearchSnippet[] };
const NO_SEARCH_RESULTS: SearchResult[] = [];
type DocumentPosition = NonNullable<SyncPayload['documentPosition']>;
type CompiledEquation = {
  position: DocumentPosition;
  words: string[];
  equationIndex: number;
  /// A block equation, as opposed to one set inline in a sentence.
  block: boolean;
  /// The number Typst printed beside it, or null where it printed none.
  number: number | null;
  /// Which block equation this is, counting from one — the same thing a scan of
  /// the source counts, so a printed number can be turned back into a place in
  /// the file.
  blockOrdinal: number;
};

function collectCompiledMathGlyphs(node: any, glyphs: string[]) {
  if (!node) return;
  if (Array.isArray(node)) { node.forEach(child => collectCompiledMathGlyphs(child, glyphs)); return; }
  if (typeof node !== 'object') return;
  if ((node.func === 'text' || node.func === 'symbol') && typeof node.text === 'string') {
    glyphs.push(node.text);
    return;
  }
  const ordered: Record<string, string[]> = {
    sequence: ['children'], attach: ['base', 'b', 't'], frac: ['num', 'denom'],
    root: ['radicand', 'index'], lr: ['body'], class: ['body'], styled: ['child'],
    box: ['body'], block: ['body'], hide: ['body'], move: ['body'], place: ['body'],
  };
  for (const key of ordered[node.func] || ['body', 'children', 'child']) collectCompiledMathGlyphs(node[key], glyphs);
}

// Small formula sequences make a dynamic-programming LCS inexpensive and more
// reliable than unordered word overlap (`x + y` is not `x y +`).
function orderedWordScore(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const row = new Uint16Array(b.length + 1);
  for (const aw of a) {
    let diagonal = 0;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = aw === b[j - 1] ? diagonal + 1 : Math.max(row[j], row[j - 1]);
      diagonal = above;
    }
  }
  return row[b.length] / Math.max(a.length, b.length);
}

function mathEquationOrdinal(model: any, targetLine: number): number {
  let dollarPairs = 0;
  let explicitEquations = 0;
  let open = false;
  for (let line = 1; line <= targetLine; line++) {
    const raw = model.getLineContent(line).replace(/\/\/.*$/, '');
    explicitEquations += (raw.match(/#(?:math\.)?equation\s*\(/g) || []).length;
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] !== '$' || raw[i - 1] === '\\') continue;
      if (open) dollarPairs += 1;
      open = !open;
    }
  }
  return Math.max(0, dollarPairs + explicitEquations - (open ? 0 : 1));
}

// Where the nth *numbered* equation begins in the source. Typst numbers block
// equations — the ones written with a space inside the dollars — in document
// order, so the number the reader sees beside a formula in the PDF counts to
// exactly one place in the file. Matching the formula by its symbols cannot:
// in a paper about dust, every letter of `I_nu = kappa_0 (nu/nu_0)^beta Sigma
// B_nu (T)` occurs on every page, and the best match is a coin toss between
// hundreds of equally good candidates.
type OutlineEntry = { level: number; text: string; line: number; children: number };

// What the heading says, without the parts that are there for the compiler. A
// label reads as part of the title in the sidebar — `<sec:hi>` sitting at the
// end of "counting atoms with hydrogen" is noise — and so do the markers around
// emphasis and the braces of an inline formula.
function headingTitle(raw: string): string {
  return raw
    .replace(/<[a-zA-Z_][\w.:-]*>\s*$/, '')
    .replace(/#(?:emph|strong|text|smallcaps|upper|lower)\s*(?:\([^)]*\))?\[([^\]]*)\]/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/\$([^$]*)\$/g, (_all, body) => body.replace(/["\\]/g, '').trim())
    .replace(/\s+/g, ' ')
    .trim();
}

function cursorIsInMath(model: any, line: number, column: number): boolean {
  let open = false;
  for (let current = 1; current <= line; current++) {
    const raw = model.getLineContent(current).replace(/\/\/.*$/, '');
    const limit = current === line ? Math.max(0, column - 1) : raw.length;
    for (let i = 0; i < limit; i++) {
      if (raw[i] === '$' && raw[i - 1] !== '\\') open = !open;
    }
  }
  if (open) return true;
  const current = model.getLineContent(line).trim();
  if (current.startsWith('$') && current.endsWith('$') && current.length > 1) return true;
  const start = Math.max(1, line - 24);
  const prefix: string[] = [];
  for (let currentLine = start; currentLine <= line; currentLine++) {
    const raw = model.getLineContent(currentLine).replace(/\/\/.*$/, '');
    prefix.push(currentLine === line ? raw.slice(0, Math.max(0, column - 1)) : raw);
  }
  const joined = prefix.join('\n');
  const normal = joined.lastIndexOf('#equation(');
  const qualified = joined.lastIndexOf('#math.equation(');
  const equationStart = Math.max(normal, qualified);
  if (equationStart < 0) return false;
  let depth = 0;
  for (const char of joined.slice(equationStart)) {
    if (char === '(') depth += 1;
    else if (char === ')') depth -= 1;
  }
  return depth > 0;
}

function mathSourceFragment(model: any, targetLine: number): string {
  let start = targetLine;
  for (let line = targetLine; line >= Math.max(1, targetLine - 24); line--) {
    const raw = model.getLineContent(line).replace(/\/\/.*$/, '');
    if (/\$|#(?:math\.)?equation\s*\(/.test(raw)) { start = line; break; }
  }
  let openDollar = false;
  let sawDollar = false;
  let parenDepth = 0;
  let sawEquation = false;
  const lines: string[] = [];
  for (let line = start; line <= Math.min(model.getLineCount(), targetLine + 24); line++) {
    const raw = model.getLineContent(line).replace(/\/\/.*$/, '');
    lines.push(raw);
    if (/#(?:math\.)?equation\s*\(/.test(raw)) sawEquation = true;
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] === '$' && raw[i - 1] !== '\\') { openDollar = !openDollar; sawDollar = true; }
      if (sawEquation) {
        if (raw[i] === '(') parenDepth += 1;
        else if (raw[i] === ')') parenDepth -= 1;
      }
    }
    if (line >= targetLine && ((sawDollar && !openDollar) || (sawEquation && parenDepth <= 0))) break;
  }
  return lines.join('\n');
}

type SessionState = {
  workspacePath?: string;
  openPaths?: string[];
  activePath?: string;
  cursor?: { line: number; column: number };
  scrollTop?: number;
  expandedDirs?: string[];
  mainFile?: string | null;
  treeScrollTop?: number;
  pdfView?: PdfViewState;
  // Pinned tabs and folded sections, per project (issues #54, #55).
  views?: ProjectViews;
};

// Where a word stands among its own repeats in the file. A document that says
// the same thing twice — a heading and then the sentence under it — gives the
// matcher two candidates its context test cannot separate, and the guess from
// how far down the file the cursor sits picks between them by eye. Counting is
// exact whenever the PDF holds the word the same number of times.
function wordRepeat(model: any, line: number, token: { w: string; offset: number }) {
  let index = 0;
  let count = 0;
  for (let at = 1; at <= model.getLineCount(); at++) {
    for (const found of tokenizeLine(model.getLineContent(at))) {
      if (found.w !== token.w) continue;
      if (at < line || (at === line && found.offset < token.offset)) index++;
      count++;
    }
  }
  return { index, count };
}

// A blob URL nobody should be reading any more. The delay is for the reader
// that has not noticed yet — pdf.js keeps fetching the document it was given
// until it is handed another one.
function releaseLater(url: string) {
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// The editor's space above the first line and below the last. Typewriter mode
// widens it for as long as it is on and puts this back.
const EDITOR_PADDING = { top: 16, bottom: 16 };
// Cursor-move sources that mean the text changed under the caret rather than
// the writer moving it. Monaco 0.58 says `modelChange`; older ones said `model`.
// Undo and redo come through the same source, told apart by their reason
// (CursorChangeReason.Undo = 5, Redo = 6), and those are the writer's own.
const PASSIVE_CARET = new Set(['modelChange', 'model']);
const passiveCaretMove = (e: { source: string; reason: number }) =>
  PASSIVE_CARET.has(e.source) && e.reason !== 5 && e.reason !== 6;

export default function App() {
  const editorRef = useRef<any>(null);
  const whiteboardCommandsRef = useRef<WhiteboardCommands | null>(null);
  // Bumped every time a new Monaco editor mounts. Focusing an image or a PDF
  // unmounts the editor entirely, so coming back to a text file builds a fresh
  // one — and anything that needs to hold on to the editor (the collaboration
  // binding) has to be told when that happens rather than guess how long the
  // remount takes.
  const [editorEpoch, setEditorEpoch] = useState(0);
  const pdfRef = useRef<PdfHandle | null>(null);
  const forwardSyncRef = useRef<() => void>(() => {});
  const flipLineDirectionRef = useRef<() => void>(() => {});
  // Start with no tabs. Seeding main.typ with DEFAULT_CODE here would build a
  // Monaco model holding the starter template, and a restored session then lands
  // its real content on that same model as an *edit* — leaving the template one
  // undo away. The opening tab is chosen once we know whether we're restoring.
  const [tabs, setTabs] = useState<Tab[]>([]);
  const tabsRef = useRef<Tab[]>([]);
  tabsRef.current = tabs;
  const [activeTabPath, setActiveTabPath] = useState<string>('');
  const activeTabPathRef = useRef('');
  activeTabPathRef.current = activeTabPath;
  const tabStripRef = useRef<HTMLDivElement | null>(null);
  const modelUseClockRef = useRef(0);
  const modelLastUsedRef = useRef(new Map<string, number>());
  const [externalConflict, setExternalConflict] = useState<ExternalConflict | null>(null);
  const [booted, setBooted] = useState(false);
  const [fileTree, setFileTree] = useState<FileNode[]>([]);
  const [foldersFirst, setFoldersFirst] = useState<boolean>(loadFoldersFirst);
  const toggleFoldersFirst = () => setFoldersFirst(on => { saveFoldersFirst(!on); return !on; });
  const fileTreeElRef = useRef<HTMLDivElement | null>(null);
  const pendingTreeRestoreRef = useRef<{ scrollTop?: number; activePath?: string; attempts: number } | null>(null);
  const lastTreeActiveRef = useRef('');
  // Read by callbacks that outlive the render that created them.
  const fileTreeRef = useRef<FileNode[]>(fileTree);
  fileTreeRef.current = fileTree;
  const [treeSearch, setTreeSearch] = useState<string>('');
  const [isSearchVisible, setIsSearchVisible] = useState<boolean>(false);
  const [searchContentResults, setSearchContentResults] = useState<SearchResult[]>([]);
  useEffect(() => {
    if (!treeSearch) {
      setSearchContentResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`${API}/workspace/search?q=${encodeURIComponent(treeSearch)}`, { signal: controller.signal });
        if (res.ok && !controller.signal.aborted) setSearchContentResults(await res.json());
      } catch {
        if (!controller.signal.aborted) setSearchContentResults([]);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [treeSearch]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  // The main file the shown PDF was compiled from, so a download is named after
  // the document it holds and not after a main file that has not compiled yet.
  const [pdfMain, setPdfMain] = useState<string | null>(null);
  const compiledMathCacheRef = useRef<{ revision: string; promise: Promise<CompiledEquation[]> } | null>(null);
  const [restoredPdfView, setRestoredPdfView] = useState<PdfViewState | undefined>();
  // Word count of the RENDERED document (reported by PdfPreview from the PDF's
  // text), so the header reflects the reader-facing prose — not the Typst source.
  const [pdfWords, setPdfWords] = useState<number | null>(null);
  const handlePdfWordCount = useCallback((n: number) => setPdfWords(n), []);
  const [isCompiling, setIsCompiling] = useState(false);
  const [activeSaves, setActiveSaves] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Set once a single compile has been running long enough that "Compiling…" has
  // stopped being an explanation. Nothing about the app looks different when the
  // engine is thinking for a moment and when it is never coming back, and people
  // have reasonably read the second as the app being broken.
  const [compileStalled, setCompileStalled] = useState(false);
  const [errorLogs, setErrorLogs] = useState<string | null>(null);
  // Set only when a real compile fails (kept separate from errorLogs, which is
  // also reused for transient UI hints). Drives the clear preview error panel.
  const [compileError, setCompileError] = useState<string | null>(null);
  // Which view the preview pane shows. On a failed compile we keep the last good
  // PDF up (VSCode/tinymist style) rather than taking over the pane; errors live
  // in a "Problems" tab you can switch to. Reset to the preview once it's clean.
  const [previewTab, setPreviewTab] = useState<'preview' | 'problems'>('preview');
  useEffect(() => { if (!compileError) setPreviewTab('preview'); }, [compileError]);
  const [theme, setTheme] = useState<ThemeId>(() => {
    const saved = localStorage.getItem('editor_theme');
    return isThemeId(saved) ? saved : DEFAULT_THEME;
  });
  const [editorFontSize, setEditorFontSize] = useState<number>(() => Number(localStorage.getItem('editor_font_size')) || 14);
  const [editorTextDir, setEditorTextDir] = useState<TextDirection>(() => {
    const saved = localStorage.getItem('editor_text_dir');
    return isTextDirection(saved) ? saved : 'auto';
  });
  const [historyInterval, setHistoryInterval] = useState<number>(0);
  const [errorsCompiledFrom, setErrorsCompiledFrom] = useState<Record<string, string>>({});
  const [hideTitleBar, setHideTitleBar] = useState(false);
  const [gpuDrawing, setGpuDrawing] = useState<'auto' | 'on' | 'off'>('auto');
  // Issue #53: the × on each tab, always, only on hover and the active tab, or never
  // (the middle button and the tab menu still close tabs).
  const [tabCloseButton, setTabCloseButton] = useState<TabCloseButton>('show');
  // Typewriter mode (issue #58): the line being written stays in the middle of
  // the editor and the text scrolls past it.
  const [typewriter, setTypewriter] = useState(false);
  const [compileDelay, setCompileDelay] = useState<number>(() => {
    const saved = Number(localStorage.getItem('compile_delay'));
    // Move former defaults to the faster value once. After migration, every
    // explicit choice (including 250 ms or 1 s) remains respected.
    if (localStorage.getItem('compile_delay_version') !== '3' && (saved === 1000 || saved === 250)) return 100;
    return saved || 100;
  });
  useEffect(() => { localStorage.setItem('editor_theme', theme); }, [theme]);
  // The whole window follows this, not just the editor pane. Everything outside
  // the editor is already drawn from the custom properties in index.css, so the
  // light palette is a second set of those and this is the switch. color-scheme
  // rides along with it, which is what gets the scrollbars and the native
  // controls inside dialogs to change sides too.
  useEffect(() => {
    document.documentElement.dataset.theme = themeAttribute(theme);
  }, [theme]);
  const [recentFolders, setRecentFolders] = useState<RecentFolder[]>(() => {
    try { return JSON.parse(localStorage.getItem('recent_folders') || '[]'); } catch { return []; }
  });
  const addRecentFolder = (r: Omit<RecentFolder, 'when'>) => setRecentFolders(prev => {
    const next = [{ ...r, when: Date.now() }, ...prev.filter(p => r.path ? p.path !== r.path : p.idb !== r.idb)].slice(0, 8);
    localStorage.setItem('recent_folders', JSON.stringify(next));
    return next;
  });
  const clearRecentFolders = () => { localStorage.removeItem('recent_folders'); setRecentFolders([]); };
  const [textColor, setTextColor] = useState<string>(() => localStorage.getItem('text_color') || '#ef4444');
  // Palette anchor (viewport coords). Position: fixed — the toolbar scrolls
  // horizontally (overflow-x), which would clip an absolutely-positioned child.
  const [colorPopAt, setColorPopAt] = useState<{ x: number, y: number } | null>(null);
  const [highlightColor, setHighlightColor] = useState<string>(() => localStorage.getItem('highlight_color') || '#fff59d');
  const [highlightPopAt, setHighlightPopAt] = useState<{ x: number, y: number } | null>(null);
  const [fontSizePopAt, setFontSizePopAt] = useState<{ x: number, y: number } | null>(null);
  const [fontSizeVal, setFontSizeVal] = useState<number>(12);
  useEffect(() => { localStorage.setItem('highlight_color', highlightColor); }, [highlightColor]);
  useEffect(() => { localStorage.setItem('text_color', textColor); }, [textColor]);
  useEffect(() => { localStorage.setItem('editor_font_size', String(editorFontSize)); }, [editorFontSize]);
  useEffect(() => { localStorage.setItem('editor_text_dir', editorTextDir); }, [editorTextDir]);
  useEffect(() => {
    localStorage.setItem('compile_delay', String(compileDelay));
    localStorage.setItem('compile_delay_version', '3');
  }, [compileDelay]);
  const [hiddenToolbarTools, setHiddenToolbarTools] = useState<ToolbarToolId[]>(loadHiddenToolbarTools);
  const [showToolbarPreferences, setShowToolbarPreferences] = useState(false);
  const hiddenToolbarSet = useMemo(() => new Set<ToolbarToolId>(hiddenToolbarTools), [hiddenToolbarTools]);
  const toolbarGroupVisible = useMemo(() => Object.fromEntries(
    TOOLBAR_GROUPS.map(group => [group.id, group.tools.some(tool => !hiddenToolbarSet.has(tool.id))]),
  ) as Record<(typeof TOOLBAR_GROUPS)[number]['id'], boolean>, [hiddenToolbarSet]);
  const toolbarToolVisible = (id: ToolbarToolId) => !hiddenToolbarSet.has(id);
  const toolbarDividerBefore = (id: 'text' | 'math' | 'structure' | 'objects' | 'code') => {
    const order = ['navigation', 'text', 'math', 'structure', 'objects', 'code'] as const;
    const index = order.indexOf(id);
    return toolbarGroupVisible[id] && order.slice(0, index).some(group => toolbarGroupVisible[group]);
  };
  useEffect(() => {
    localStorage.setItem(TOOLBAR_STORAGE_KEY, JSON.stringify(hiddenToolbarTools));
    // A popover cannot remain anchored to a button that was just hidden.
    if (hiddenToolbarSet.has('font-size')) setFontSizePopAt(null);
    if (hiddenToolbarSet.has('text-color')) setColorPopAt(null);
    if (hiddenToolbarSet.has('highlight')) setHighlightPopAt(null);
  }, [hiddenToolbarTools, hiddenToolbarSet]);

  const activeTab = tabs.find(t => t.path === activeTabPath);
  // Run Notebook lives in a toolbar of icons, and a tester writing his first
  // notebook only found it by reading the manual. When the open document
  // actually has cells in it, give the action a named button beside Recompile —
  // where someone looking for "the run button" looks first.
  const hasCodeCells = /```\s*(python|julia)\b/.test(activeTab?.content || '');
  // Mirrored so callbacks that outlive a render (the editor's mount handler)
  // read the current tab rather than the one captured when they were created.
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  // Bytes for the open asset tab — an image, or a PDF that is not the compile
  // output. Whiteboards are excluded: they render from the tab's JSON, not from
  // a URL. binaryRevision advances when the file is replaced underneath (a crop
  // saved, a collaborator's copy arriving), which refetches it.
  const assetPath = activeTab && !isProjectTextPath(activeTabPath) && !activeTabPath.endsWith('.excalidraw')
    ? activeTabPath
    : null;
  const { url: assetUrl, error: assetPreviewError } = useWorkspaceAsset(assetPath, activeTab?.binaryRevision ?? 0);

  // Where the caret last was in each file, keyed by model URI. Monaco's editor
  // component is recreated whenever the active tab briefly has no entry in
  // `tabs` (a workspace reload, a file being renamed under it), and a fresh
  // editor starts with no idea where you were — this is what puts it back
  // instead of dropping the caret somewhere arbitrary.
  const cursorMemoryRef = useRef<Record<string, { lineNumber: number; column: number }>>({});

  // Session restore: reopen the last project (workspace folder), its open tabs, and
  // the cursor position on the next launch, the way VS Code reopens where you left
  // off. Persisted to localStorage like the other saved settings above; no backend
  // state, so nothing to load or migrate.
  const workspacePathRef = useRef<string | null>(null);
  const [workspaceRecoveryKey, setWorkspaceRecoveryKey] = useState('');
  const workspaceRecoveryKeyRef = useRef('');
  workspaceRecoveryKeyRef.current = workspaceRecoveryKey;
  const recoveredWorkspaceRef = useRef('');
  const [draftRecoveryReady, setDraftRecoveryReady] = useState(false);
  const [recoveryConflicts, setRecoveryConflicts] = useState<RecoveryConflict[]>([]);
  const [showRecoveryDrafts, setShowRecoveryDrafts] = useState(false);
  const [recoverySaveState, setRecoverySaveState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const selectRecoveryWorkspace = useCallback((key: string) => {
    if (!key || workspaceRecoveryKeyRef.current === key) return;
    // Disable draft writes in the same event that switches identity. Otherwise
    // a dirty tab from the project being left can briefly be stored under the
    // new project's key while its files are still loading.
    workspaceRecoveryKeyRef.current = key;
    setDraftRecoveryReady(false);
    setWorkspaceRecoveryKey(key);
  }, []);
  const sessionRef = useRef<SessionState>({});
  const sessionSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCursorRef = useRef<{ path: string; line: number; column: number; scrollTop?: number } | null>(null);
  const restoredRef = useRef(false);
  // In the browser dev flow vite is up long before the Rust backend, so the
  // first compile would hit a dead port and the error would stick until a
  // manual refresh. Compiles hold until the backend answers once.
  const [backendReady, setBackendReady] = useState(false);
  const saveSessionNow = useCallback(() => {
    fetch(`${API}/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sessionRef.current),
      keepalive: true,
    }).catch(() => {});
  }, []);
  const scheduleSaveSession = useCallback(() => {
    if (sessionSaveTimer.current) clearTimeout(sessionSaveTimer.current);
    sessionSaveTimer.current = setTimeout(() => {
      // Persist to the backend's on-disk session store (survives reboots and port
      // changes, unlike localStorage which is keyed to the webview origin).
      saveSessionNow();
    }, 500);
  }, [saveSessionNow]);
  useEffect(() => {
    const flush = () => {
      if (sessionSaveTimer.current) clearTimeout(sessionSaveTimer.current);
      saveSessionNow();
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [saveSessionNow]);
  // Pinned tabs and folded sections belong to the project they were made in
  // (issues #54, #55). The recovery key names the project, for a folder on disk
  // and for a browser-imported one alike.
  const viewKey = useCallback(() => workspaceRecoveryKeyRef.current || 'default', []);
  const projectViews = useCallback(() => (sessionRef.current.views ??= {}), []);
  // Pinned tabs sit at the left, keeping their order among themselves.
  const orderPinned = (list: Tab[]): Tab[] => {
    if (!list.some(t => t.pinned)) return list;
    return [...list.filter(t => t.pinned), ...list.filter(t => !t.pinned)];
  };
  // Saved only when the writer pins, unpins, closes or renames a pinned tab, never
  // from the tab list as such: while a project is being switched that list is
  // briefly empty, and saving it then would unpin everything in the new project.
  const savePins = (list: Tab[]) => {
    setPinnedPaths(projectViews(), viewKey(), list.filter(t => t.pinned).map(t => t.path));
    scheduleSaveSession();
  };
  // Mark the tabs this project has pinned, in the order they were pinned.
  const markPinned = (list: Tab[]): Tab[] => {
    const pins = pinnedPaths(projectViews(), viewKey());
    if (!pins.length) return list;
    const rank = new Map(pins.map((p, i) => [p, i]));
    const marked = list.map(t => (rank.has(t.path) && !t.pinned ? { ...t, pinned: true } : t));
    const pinned = marked.filter(t => t.pinned).sort((a, b) => (rank.get(a.path) ?? 1e9) - (rank.get(b.path) ?? 1e9));
    return [...pinned, ...marked.filter(t => !t.pinned)];
  };
  const moveViews = (from: string, to: string) => {
    renameInViews(projectViews(), viewKey(), from, to);
    scheduleSaveSession();
  };

  // Track the open tabs / active tab / workspace so the next launch can restore them.
  useEffect(() => {
    // Startup restores the backend session asynchronously. Saving the initial
    // empty React state first could erase its workspace path before it is read.
    if (!booted) return;
    sessionRef.current.workspacePath = workspacePathRef.current || undefined;
    sessionRef.current.openPaths = tabs.map(t => t.path);
    sessionRef.current.activePath = activeTabPath;
    scheduleSaveSession();
  }, [tabs, activeTabPath, booted, scheduleSaveSession]);
  const handlePdfViewState = useCallback((view: PdfViewState) => {
    sessionRef.current.pdfView = view;
    scheduleSaveSession();
  }, [scheduleSaveSession]);
  // Put the cursor back where the last session left it, once the restored tab's
  // content is in the editor.
  //
  // This only ever applies to a document the user hasn't touched yet. Monaco is
  // a lazily-loaded chunk, so at startup this runs before there is an editor to
  // aim at and has to wait — and what it used to wait for was the next content
  // change, which is the user's first keystroke. The restore then fired mid-edit
  // and threw the cursor across the file. applyPendingCursor is called from the
  // editor's mount instead, and typing discards the restore rather than arming it.
  const applyPendingCursor = useCallback(() => {
    const cur = pendingCursorRef.current, ed = editorRef.current;
    if (!cur || !ed || activeTabRef.current?.path !== cur.path) return false;
    pendingCursorRef.current = null;
    ed.setPosition({ lineNumber: cur.line, column: cur.column });
    ed.revealLineInCenter(cur.line);
    if (cur.scrollTop != null && ed.setScrollTop) ed.setScrollTop(cur.scrollTop);
    ed.focus();
    return true;
  }, []);
  useEffect(() => { applyPendingCursor(); }, [activeTabPath, activeTab?.content, applyPendingCursor]);
  
  // Only a fallback for the header word count (until the PDF's own count lands),
  // so memoise it — no need to re-split the whole document on every render.
  const stats = useMemo(() => {
    if (!activeTab) return { words: 0, chars: 0 };
    const text = activeTab.content;
    // Counted, not split: splitting built an array of every word in the file on
    // every keystroke only to read its length.
    let words = 0, inWord = false;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      const space = c === 32 || (c >= 9 && c <= 13) || (c > 127 && /\s/.test(text[i]));
      if (!space && !inWord) words++;
      inWord = !space;
    }
    return { words, chars: text.length };
  }, [activeTab?.content]);
  const [showPackageInstaller, setShowPackageInstaller] = useState(false);
  const [showTemplateInstaller, setShowTemplateInstaller] = useState(false);
  const [showSymbolPicker, setShowSymbolPicker] = useState(false);
  const [showDiagramBuilder, setShowDiagramBuilder] = useState(false);
  const [showFeynman, setShowFeynman] = useState(false);
  const [showEqGallery, setShowEqGallery] = useState(false);
  const [showPhysics, setShowPhysics] = useState(false);
  const [showMatrixStudio, setShowMatrixStudio] = useState(false);
  const [showImagePlacer, setShowImagePlacer] = useState<string | boolean>(false);
  const [showSlideStudio, setShowSlideStudio] = useState(false);
  const [slideDeckToken, setSlideDeckToken] = useState<string | null>(null);
  // While Slide Studio is open it registers itself here, and the insert tools
  // (galleries, builders, snippets) feed the current slide instead of the editor.
  const slideCaptureRef = useRef<{ insert: (code: string) => void, ensure: (marker: string, rule: string) => void } | null>(null);
  const registerSlideCapture = useCallback((capture: typeof slideCaptureRef.current) => {
    slideCaptureRef.current = capture;
  }, []);

  // Collect image file paths from the workspace tree for the ImagePlacer picker.
  const workspaceImages = useMemo(() => {
    const imgs: string[] = [];
    const walk = (nodes: typeof fileTree) => {
      for (const n of nodes) {
        if (n.type === 'directory' && n.children) walk(n.children);
        else if (/\.(png|jpe?g|gif|svg|webp|avif|bmp|tiff?)$/i.test(n.name)) imgs.push(n.path);
      }
    };
    walk(fileTree);
    return imgs;
  }, [fileTree]);
  // Font families the deck builder can offer. Fonts the user dropped into
  // fonts/ come first (Typst finds those via --font-path), followed by families
  // that ship with Typst itself, so a slide can pick one without typing it.
  const workspaceFonts = useMemo(() => {
    const found: string[] = [];
    const walk = (nodes: typeof fileTree) => {
      for (const n of nodes) {
        if (n.type === 'directory' && n.children) walk(n.children);
        else if (/\.(ttf|otf|ttc|otc)$/i.test(n.name)) found.push(n.name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' '));
      }
    };
    walk(fileTree);
    const builtin = ['New Computer Modern', 'New Computer Modern Math', 'Libertinus Serif', 'DejaVu Sans Mono'];
    return [...new Set([...found, ...builtin])];
  }, [fileTree]);
  const [showFlowchart, setShowFlowchart] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showBrowserServe, setShowBrowserServe] = useState(false);
  const [showFigureBuilder, setShowFigureBuilder] = useState(false);
  const [showCalloutBuilder, setShowCalloutBuilder] = useState(false);
  const [showQuiver, setShowQuiver] = useState(false);
  const [showLabelGraph, setShowLabelGraph] = useState(false);
  const [showEditSettings, setShowEditSettings] = useState(false);
  const [showDriveSync, setShowDriveSync] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showAppSettings, setShowAppSettings] = useState(false);
  // Which page App Settings opens on, so "Get one" in the proofread panel lands
  // on the dictionaries rather than on General.
  const [settingsTab, setSettingsTab] = useState<'general' | 'spelling' | 'snippets'>('general');
  const [settingsSearch, setSettingsSearch] = useState('');
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  // The section under the file tree shows the File Outline or the tagged Comments (issue #56).
  const [outlineMode, setOutlineMode] = useState<'outline' | 'comments'>(() => {
    try { return localStorage.getItem('hilbert.outlineMode') === 'comments' ? 'comments' : 'outline'; } catch { return 'outline'; }
  });
  const chooseOutlineMode = (mode: 'outline' | 'comments') => {
    setOutlineMode(mode);
    try { localStorage.setItem('hilbert.outlineMode', mode); } catch { /* only a convenience */ }
  };
  const taggedDecorationsRef = useRef<{ refresh(): void } | null>(null);
  // Issue #57: the open file as plain text, for Grammarly and other writing tools.
  const [plainText, setPlainText] = useState(() => {
    try { return localStorage.getItem('hilbert.plainTextView') === 'on'; } catch { return false; }
  });
  const togglePlainText = (on?: boolean) => setPlainText(prev => {
    const next = on ?? !prev;
    try { localStorage.setItem('hilbert.plainTextView', next ? 'on' : 'off'); } catch { /* only a convenience */ }
    if (!next) setTimeout(() => editorRef.current?.focus(), 0);
    return next;
  });
  // Bumped when the editor switches documents, so the plain text view finds the new one.
  const [modelTick, setModelTick] = useState(0);
  const [tabMenu, setTabMenu] = useState<{ x: number; y: number; path: string } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, node?: FileNode, type: 'file' | 'folder' | 'empty' } | null>(null);
  const [editorMenu, setEditorMenu] = useState<{ x: number, y: number, path?: { link: TypstPathLink, fromFile: string, exists?: boolean } } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  // The menu opens at the click point and grows down and to the right, so a
  // right-click low in the file tree or near the right edge would run it off
  // screen. Once it has a measured size, pull it back inside the window.
  useLayoutEffect(() => {
    const el = contextMenuRef.current;
    if (!el || !contextMenu) return;
    const position = () => {
      const pad = 6;
      const rect = el.getBoundingClientRect();
      const top = Math.max(pad, Math.min(contextMenu.y, window.innerHeight - rect.height - pad));
      const left = Math.max(pad, Math.min(contextMenu.x, window.innerWidth - rect.width - pad));
      el.style.top = `${top}px`;
      el.style.left = `${left}px`;
    };
    position();
    window.addEventListener('resize', position);
    return () => window.removeEventListener('resize', position);
  }, [contextMenu]);
  const [fileClipboard, setFileClipboard] = useState<{
    entries: { path: string; isDir: boolean }[];
    type: 'copy' | 'cut';
  } | null>(null);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string>('');
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [lastSelectedPath, setLastSelectedPath] = useState<string | null>(null);
  // Folders the user has opened. Kept in React state (not the DOM) so the fold
  // state survives tree re-renders triggered by selection / git updates, and
  // saved with the session so a project opens the way it was left.
  //
  // Recording what is open, rather than what is closed, is what makes a folder
  // that has appeared since last launch come up closed: it is simply not in the
  // set. It also means a project nobody has expanded costs nothing to draw.
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set());
  // Folders whose contents the tree walk skipped and which are now being read.
  const [loadingDirs, setLoadingDirs] = useState<Set<string>>(new Set());
  const loadedDirsRef = useRef(new Set<string>());
  // A folder the walk skipped has nothing to show yet, so it is drawn closed
  // whatever the set says. The arrow and the click both go through here: while
  // they disagreed, the first click on a skipped folder collapsed something that
  // already looked closed and fetched nothing, so the folder appeared to refuse
  // to open and only gave up its contents on a second click.
  const isDirOpen = useCallback(
    (node: FileNode) => !node.truncated && expandedDirs.has(node.path),
    [expandedDirs],
  );
  const toggleDir = (node: FileNode) => {
    const opening = !isDirOpen(node);
    setExpandedDirs(prev => {
      const next = new Set(prev);
      if (opening) next.add(node.path); else next.delete(node.path);
      return next;
    });
    if (opening) void expandTruncatedDir(node.path);
  };

  // Read one folder the tree walk left unopened. A project folder can sit next
  // to unrelated checkouts, and reading those in full is what used to make the
  // whole tree — and with it the rest of the app — crawl. Nothing is read until
  // someone actually opens the folder, and then only that one level.
  const expandTruncatedDir = async (path: string) => {
    const node = findNode(fileTreeRef.current, path);
    if (!node?.truncated || loadedDirsRef.current.has(path)) return;
    loadedDirsRef.current.add(path);
    setLoadingDirs(prev => new Set(prev).add(path));
    try {
      const response = await fetch(`${API}/workspace/subtree?path=${encodeURIComponent(path)}`);
      if (!response.ok) throw new Error(String(response.status));
      const children: FileNode[] = await response.json();
      setFileTree(prev => replaceNode(prev, path, node => ({ ...node, children, truncated: false })));
    } catch {
      loadedDirsRef.current.delete(path);
      notify(`Could not read ${path}.`);
    } finally {
      setLoadingDirs(prev => { const next = new Set(prev); next.delete(path); return next; });
    }
  };
  const [projectName, setProjectName] = useState('Project Report');
  const [editingTitle, setEditingTitle] = useState(false);
  const [inputModal, setInputModal] = useState<InputModalConfig | null>(null);
  // Live collaboration for the whole project. Dormant until Host/Join is used.
  const collabRef = useRef<CollabHandle | null>(null);
  const hostedCollabStartedRef = useRef(false);
  const projectSessionRef = useRef<{
    sync: ProjectSync;
    transfer: BinaryTransfer;
    channel: SocketTransferChannel;
    cleanup: () => void;
  } | null>(null);
  const [collab, setCollab] = useState<{
    room: string;
    ticket: string;
    peers: number;
    status: CollabStatus;
    transferring: number;
    users: CollabUser[];
  } | null>(null);
  // Bumped whenever a change arrives from a collaborator. A late-arriving image
  // (its bytes come over the asset channel after the text that references it)
  // would otherwise leave the joiner's preview stuck on a missing-file error, so
  // this drives a recompile once the file is actually on disk.
  const [remoteApplyRev, setRemoteApplyRev] = useState(0);
  const remoteApplyPendingRef = useRef(false);
  const disposeProjectSession = (announce = false) => {
    projectSessionRef.current?.sync.stop();
    projectSessionRef.current?.transfer.close();
    projectSessionRef.current?.channel.close();
    projectSessionRef.current?.cleanup();
    projectSessionRef.current = null;
    collabRef.current?.stop();
    collabRef.current = null;
    remoteApplyPendingRef.current = false;
    // While the session ran, the buffer was ahead of the tab's copy of it — see
    // the editor's `shared` prop. Take the buffer back before the editor becomes
    // a controlled component again, or handing it the tab's text would undo the
    // tail of the session.
    const live = editorRef.current?.getModel();
    if (live) {
      const path = live.uri.path.replace(/^\//, '');
      const text = live.getValue();
      setTabs(prev => prev.map(t => (t.path === path && t.content !== text ? { ...t, content: text } : t)));
    }
    setCollab(null);
    if (announce) notify('Left the shared project session.', 'info');
  };
  const configuredCollabServer = () => localStorage.getItem('collab_server') || '';
  // Folders this machine has previously joined a shared project into, most
  // recent first. Rejoining reuses one of these instead of making yet another
  // empty "Hilbert Shared Project N" every time.
  const sharedFolders = (): string[] => {
    try {
      const stored = JSON.parse(localStorage.getItem('shared_project_folders') || '[]');
      return Array.isArray(stored) ? stored.filter((path: unknown) => typeof path === 'string' && path) : [];
    } catch { return []; }
  };
  const rememberSharedFolder = (path: string) => {
    const next = [path, ...sharedFolders().filter(other => other !== path)].slice(0, 8);
    localStorage.setItem('shared_project_folders', JSON.stringify(next));
  };
  const [confirmModal, setConfirmModal] = useState<null | { message: string; danger?: boolean; confirmLabel?: string; resolve: (ok: boolean) => void }>(null);
  const confirmDialog = useCallback((message: string, opts?: { danger?: boolean; confirmLabel?: string }) =>
    new Promise<boolean>(resolve => setConfirmModal({ message, danger: opts?.danger, confirmLabel: opts?.confirmLabel, resolve })), []);
  const [showDataImport, setShowDataImport] = useState(false);

  // Stable options object: @monaco-editor/react calls editor.updateOptions() every
  // time this prop's identity changes, and reconfiguring mid-search makes the
  // find-match highlights flicker. Only rebuild it when the font size changes.
  const editorOptions = useMemo(() => ({
    padding: EDITOR_PADDING,
    automaticLayout: true,
    minimap: { enabled: false },
    wordWrap: 'on' as const,
    wordBasedSuggestions: 'off' as const,
    quickSuggestions: { other: true, comments: false, strings: false },
    quickSuggestionsDelay: 10,
    suggestOnTriggerCharacters: true,
    acceptSuggestionOnEnter: 'on' as const,
    tabCompletion: 'on' as const,
    snippetSuggestions: 'top' as const,
    suggest: { showSnippets: true, snippetsPreventQuickSuggestions: false },
    fontSize: editorFontSize,
    lineNumbers: 'on' as const,
    tabSize: 2,
    insertSpaces: true,
    detectIndentation: false,
    scrollBeyondLastLine: false,
    smoothScrolling: true,
    autoClosingBrackets: 'always' as const,
    autoClosingQuotes: 'always' as const,
    bracketPairColorization: { enabled: true },
    hover: { enabled: 'on' as const, delay: 300 },
    // Hilbert draws the right-click menu itself; Monaco's cannot cut or paste
    // inside a webview. EditorContextMenu carries the same entries.
    contextmenu: false,
    // Monaco's own answer to an invisible character is to swap it for a visible
    // `[U+200F]` box, which takes the real character out of the line — so an
    // isolate inserted from Insert → Text Direction showed up as a box and then
    // did nothing, because the bidi algorithm never saw it. Hilbert marks these
    // with a hairline decoration instead, which leaves the character in place.
    renderControlCharacters: false,
    // ...and for the same reason Monaco's own unicode warnings are off. In a
    // Hebrew or Arabic document its "ambiguous character" boxes fire on ordinary
    // prose — a tester reasonably asked what the yellow boxes around their
    // Hebrew were supposed to mean. Hilbert marks the characters that genuinely
    // reorder text (bidi controls) with its own hairline, and nothing else.
    unicodeHighlight: {
      ambiguousCharacters: false,
      invisibleCharacters: false,
      nonBasicASCII: false,
    },
    // Hover and suggestion popups are positioned inside the editor by default,
    // so on the first line or two they are drawn off the top of the window and
    // the message is unreadable. Rendering them as overflow widgets lets them
    // escape the editor's box and flip below the line instead.
    fixedOverflowWidgets: true,
  }), [editorFontSize]);
  const [codeRunner, setCodeRunner] = useState<null | { initialLang?: 'python' | 'julia' | 'wolfram'; initialCode?: string; initialMode?: 'text' | 'equation' }>(null);
  const [showSaveAs, setShowSaveAs] = useState(false);
  const [showHtmlPreview, setShowHtmlPreview] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showPlot3D, setShowPlot3D] = useState(false);
  const [showPlotStudio, setShowPlotStudio] = useState(false);
  const [showHandwriting, setShowHandwriting] = useState(false);

  const [showRefManager, setShowRefManager] = useState(false);
  const [showBibManager, setShowBibManager] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // Which panels are on screen, remembered between launches so the layout you
  // set up is the one you come back to.
  const [panels, setPanels] = useState<PanelState>(() => {
    try {
      const saved = localStorage.getItem('panel_visibility');
      return saved ? { ...DEFAULT_PANELS, ...JSON.parse(saved) } : DEFAULT_PANELS;
    } catch { return DEFAULT_PANELS; }
  });
  useEffect(() => { localStorage.setItem('panel_visibility', JSON.stringify(panels)); }, [panels]);
  // The three sidebar sections share one container, so the sidebar itself goes
  // away once none of them is left.
  const sidebarVisible = sidebarOpen && (panels.tree || panels.outline || panels.problems);
  // Two sidebar sections have a dragged height and one takes the slack. Normally
  // that's the outline; with it hidden the job passes to whatever is left, so a
  // lone section fills the sidebar instead of leaving a gap under it.
  const stretchSection: PanelKey = panels.outline ? 'outline' : panels.tree ? 'tree' : 'problems';
  const togglePanel = (key: PanelKey) => setPanels(p => {
    const next = { ...p, [key]: !p[key] };
    // Hiding both the editor and the preview would leave an empty window, so
    // turning one off brings the other back.
    if (!next.editor && !next.preview) next[key === 'editor' ? 'preview' : 'editor'] = true;
    return next;
  });
  const renderPanelToggle = (key: PanelKey) => (
    <button
      key={key}
      className={`status-btn ${panels[key] ? 'on' : ''}`}
      onClick={() => togglePanel(key)}
      title={`${panels[key] ? 'Hide' : 'Show'} ${PANEL_LABELS[key]}`}
    >
      {PANEL_LABELS[key]}
    </button>
  );
  // Hiding the sidebar keeps the section choices; showing it again with every
  // section switched off would open an empty strip, so restore them.
  const toggleSidebar = () => {
    if (sidebarVisible) { setSidebarOpen(false); return; }
    setSidebarOpen(true);
    setPanels(p => (p.tree || p.outline || p.problems) ? p : { ...p, tree: true, outline: true, problems: true });
  };
  const [proofreadEnabled, setProofreadEnabled] = useState<boolean>(() => localStorage.getItem('proofread_enabled') === '1');
  useEffect(() => { localStorage.setItem('proofread_enabled', proofreadEnabled ? '1' : '0'); }, [proofreadEnabled]);

  const [sidebarWidth, setSidebarWidth] = useState(250);
  const [editorWidth, setEditorWidth] = useState(500);
  const [treeHeight, setTreeHeight] = useState(220);
  const [problemsHeight, setProblemsHeight] = useState(160);
  const isResizingSidebar = useRef(false);
  const isResizingEditor = useRef(false);
  const isResizingTree = useRef(false);
  const isResizingProblems = useRef(false);
  const problemsResizeStart = useRef({ y: 0, height: 0 });
  const sidebarRef = useRef<HTMLDivElement | null>(null);
  // Under the right-to-left setting the whole editor is mirrored, not just the
  // text in it: the writing starts at the window's right edge, which is where
  // the line numbers, the panes and the scrollbar have to make room for it.
  const mirrored = editorTextDir === 'rtl';
  // Which outline headings are folded shut, by the line they sit on. Keyed by
  // line rather than by index so editing elsewhere in the file doesn't quietly
  // fold a different section.
  const [foldedHeadings, setFoldedHeadings] = useState<Set<number>>(new Set());
  const resizeLayoutRef = useRef({ sidebarVisible, sidebarWidth, mirrored });
  resizeLayoutRef.current = { sidebarVisible, sidebarWidth, mirrored };
  const toggleNumberingRef = useRef<() => void>(() => {});
  const toggleCommentRef = useRef<() => void>(() => {});
  const openTypstPathRef = useRef<(link: TypstPathLink, fromFile: string) => void>(() => {});
  const pathExistsRef = useRef<(path: string) => Promise<boolean>>(async () => true);

  const monaco = useMonaco();

  // Right-click opens Hilbert's own editor menu rather than the webview's.
  // Clicking outside the selection moves the caret first, the way every editor
  // does, so Cut and Copy act on the line the menu was opened over rather than
  // wherever the caret happened to be.
  //
  // This listens on the document for the app's lifetime and asks which editor
  // is current when it fires, instead of being bound to one editor and the DOM
  // node it had at mount. That binding is what broke: opening a second file
  // builds a new editor, and the old one's dispose — arriving after the new one
  // had wired itself up, on a container Monaco had reused — took the new
  // listener off with it. Right-click then fell through to the webview's own
  // menu, which is how it looked to the reader: fine until you opened a file,
  // then never again.
  useEffect(() => {
    const openEditorMenu = (ev: MouseEvent) => {
      const editor = editorRef.current;
      const dom = editor?.getDomNode?.();
      // Outside the editor — the file tree, the preview — is not ours to take.
      if (!editor || !dom || !(ev.target instanceof Node) || !dom.contains(ev.target)) return;
      ev.preventDefault();
      ev.stopPropagation();
      setActiveMenu(null);
      setContextMenu(null);
      const position = editor.getTargetAtClientPoint(ev.clientX, ev.clientY)?.position;
      const inSelection = position && (editor.getSelections() || [])
        .some((s: any) => !s.isEmpty() && s.containsPosition(position));
      if (position && !inSelection) editor.setPosition(position);
      editor.focus();
      // A path in #include, #import, image(...) under the click gets an Open entry (issue #50).
      const model = editor.getModel?.();
      const caret = editor.getPosition?.();
      const link = model && caret && model.getLanguageId?.() === 'typst'
        ? typstPathAt(model.getLineContent(caret.lineNumber), caret.column) : null;
      const fromFile = link ? String(model.uri.path || '').replace(/^\/+/, '') : '';
      setEditorMenu({ x: ev.clientX, y: ev.clientY, path: link ? { link, fromFile } : undefined });
      // A missing file is offered as Create File… rather than Open File.
      const target = link?.kind === 'file' ? resolveTypstPath(fromFile, link.raw) : null;
      if (target) void pathExistsRef.current(target).then(exists =>
        setEditorMenu(m => m?.path?.link === link ? { ...m, path: { ...m.path, exists } } : m));
    };
    document.addEventListener('contextmenu', openEditorMenu, true);
    return () => document.removeEventListener('contextmenu', openEditorMenu, true);
  }, []);

  const [editorReady, setEditorReady] = useState(0);
  const rtlLinesRef = useRef<any>(null);
  const applyDirectionRef = useRef<() => void>(() => {});
  // Lines the reader has flipped by hand. Held as decorations rather than line
  // numbers so Monaco carries them along when text is inserted above, instead
  // of leaving them pointing at whatever moved into that line. A mark in the
  // file would be the other way to do it, but a mark before `= Heading` stops
  // Typst seeing a heading at all — measured, not assumed — so the override
  // stays in the editor and out of the document.
  const flipRtlRef = useRef<any>(null);
  const flipLtrRef = useRef<any>(null);
  const readFlips = useCallback(() => {
    const flips = new Map<number, 'rtl' | 'ltr'>();
    for (const range of flipLtrRef.current?.getRanges() || []) flips.set(range.startLineNumber, 'ltr');
    for (const range of flipRtlRef.current?.getRanges() || []) flips.set(range.startLineNumber, 'rtl');
    return flips;
  }, []);
  // Typewriter mode. Monaco has no such option, so it is done here: after the
  // cursor moves, scroll so its line sits in the middle of the editor. Space
  // above the first line and below the last, half the editor's height each,
  // lets those lines reach the middle too. A mouse click does not scroll — the
  // text would jump away from under the pointer — and the next key brings the
  // line back to the middle. Nor does a cursor that moved only because the text
  // changed under it — a collaborator typing (Monaco's source `modelChange`), or the
  // file brought up to date after a change elsewhere, edit by edit or whole:
  // none of these may pull the view away from whatever you are reading. Font size is in the list because the editor's
  // own options are reapplied when it changes, padding with them.
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !monaco) return;
    const normal = EDITOR_PADDING;
    if (!typewriter) {
      editor.updateOptions({ padding: normal });
      return;
    }
    const lineHeight = () => editor.getOption(monaco.editor.EditorOption.lineHeight) as number;
    // Where the middle of the editor is, measured from the top of a line.
    const offset = () => Math.max(0, Math.round(editor.getLayoutInfo().height / 2 - lineHeight() / 2));
    let padded = -1;
    const pad = () => {
      const space = Math.max(normal.top, offset());
      if (space === padded) return;
      padded = space;
      editor.updateOptions({ padding: { top: space, bottom: space } });
    };
    const centre = (smooth: boolean) => {
      const at = editor.getPosition();
      if (!at) return;
      const target = Math.max(0, editor.getTopForPosition(at.lineNumber, at.column) - offset());
      if (Math.abs(editor.getScrollTop() - target) < 1) return;
      editor.setScrollTop(target, smooth ? monaco.editor.ScrollType.Smooth : monaco.editor.ScrollType.Immediate);
    };
    pad();
    centre(false);
    const moved = editor.onDidChangeCursorPosition((e: any) => {
      if (e.source === 'mouse' || passiveCaretMove(e) || reconcilingRef.current || replacingRef.current) return;
      centre(true);
    });
    const resized = editor.onDidLayoutChange(() => { pad(); centre(false); });
    // After the switch has put the file's own caret back.
    let later: ReturnType<typeof setTimeout> | undefined;
    const switched = editor.onDidChangeModel(() => { clearTimeout(later); later = setTimeout(() => centre(false), 0); });
    return () => {
      clearTimeout(later);
      moved.dispose();
      resized.dispose();
      switched.dispose();
      editor.updateOptions({ padding: normal });
    };
  }, [typewriter, monaco, editorReady, editorFontSize]);

  // Monaco will lay a line out right-to-left — dir="rtl" on the line, aligned
  // to the right edge, caret and selection following it — but only for lines a
  // decoration marks that way, and nothing works out which lines those are.
  // That is this: the choice in App Settings, turned into per-line decorations
  // and kept current as the text changes.
  useEffect(() => {
    const editor = editorRef.current;
    const rtl = monaco?.editor?.TextDirection?.RTL;
    if (!editor || !monaco || rtl === undefined) return;

    const apply = () => {
      const model = editor.getModel();
      if (!model) return;
      if (!rtlLinesRef.current) rtlLinesRef.current = editor.createDecorationsCollection([]);
      const collection = rtlLinesRef.current;
      const flips = readFlips();
      // A pair of regexes decides whether a line is worth segmenting, so an
      // ordinary document costs two tests per line rather than a scan of it —
      // six milliseconds over twenty thousand lines of Hebrew, measured. The
      // pass runs whatever the setting says, because someone who has turned the
      // direction handling off still wants to be shown the invisible character
      // that is quietly moving their text about.
      const forced = editorTextDir === 'rtl' ? 'rtl' : editorTextDir === 'ltr' ? 'ltr' : null;
      const decorations = [];
      let open: OpenBlock = null;
      for (let line = 1; line <= model.getLineCount(); line++) {
        const content = model.getLineContent(line);
        // Whether this line began inside a fenced raw block or a display
        // formula, which the scanner cannot see from the line alone.
        const inside = open;
        open = blockAfter(content, open);
        if (INVISIBLE.test(content)) {
          for (const found of content.matchAll(INVISIBLE_ALL)) {
            decorations.push({
              range: new monaco.Range(line, found.index + 1, line, found.index + 2),
              options: {
                description: 'invisible-character',
                inlineClassName: 'bidi-mark',
                hoverMessage: { value: invisibleName(found[0]) },
              },
            });
          }
        }
        const mixed = HAS_RTL.test(content);
        const side = flips.get(line) || forced
          || (inside || !mixed ? 'ltr' : lineDirection(content));
        if (side === 'rtl') decorations.push({
          // The whole line, not a point on it. Monaco decides a view line's
          // direction by asking which decorations cover that view line, and a
          // wrapped paragraph is several view lines: a marker at column 1
          // reaches only the first of them, leaving the rest of a Hebrew
          // paragraph running the other way.
          range: new monaco.Range(line, 1, line, model.getLineMaxColumn(line)),
          options: { description: 'text-direction', textDirection: rtl },
        });
        // Everything the scanner calls code — maths, raw, labels, #calls — is
        // fenced off from the bidi pass so its delimiters stay put. Lines that
        // mix scripts need it, and so does any line laid out right-to-left even
        // if every character in it is Latin: under the forced setting
        // `#set page(paper: "a4")` renders as `set page(paper: "a4")#`, the
        // hash carried to the far end as a neutral at the start of the line.
        if (!mixed && side !== 'rtl') continue;
        // Inside one of those blocks the whole line is code, delimiters and
        // all; elsewhere the scanner says which stretches are.
        const segments = inside
          ? [{ start: 0, end: content.length, code: true }]
          : segmentLine(content);
        for (const segment of segments) {
          if (!segment.code) continue;
          decorations.push({
            range: new monaco.Range(line, segment.start + 1, line, segment.end + 1),
            // An empty span at either end carries the isolate character as
            // generated content, so the stretch is fenced by the character the
            // standard uses rather than by a style that only approximates it.
            options: {
              description: 'bidi-isolate',
              beforeContentClassName: 'bidi-open',
              afterContentClassName: 'bidi-close',
            },
          });
        }
      }
      // Deliberately unconditional. Skipping the write when the same lines came
      // back looks like an easy saving, and it is about a millisecond per pass,
      // but a whole-document replacement — a collaborator's edit, a reload
      // after an external change — throws the decorations away while the
      // collection still reports holding them. Nothing cheap can tell that
      // apart from "nothing changed", and the failure is a document that
      // silently stops laying itself out right until you switch tabs.
      collection.set(decorations);
    };

    applyDirectionRef.current = apply;
    apply();
    // Typing the first Hebrew letter of a line should turn it round, but not
    // once per keystroke while the sentence is still being written.
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => { clearTimeout(timer); timer = setTimeout(apply, 150); };
    const subscriptions = [editor.onDidChangeModelContent(schedule), editor.onDidChangeModel(apply)];
    return () => {
      clearTimeout(timer);
      subscriptions.forEach(s => s.dispose());
    };
  }, [editorTextDir, monaco, editorReady, readFlips]);

  // Katvan also isolates inline maths and code automatically, so a formula in
  // a Hebrew sentence keeps its pieces in order. That is not reachable
  // through Monaco: it renders a line as one span per token, CSS isolation
  // applied per span lets the pieces reorder against each other (`$x = 1$`
  // measured as `$ 1= x$`), and injected view-only text is drawn as visible
  // [U+2068] placeholders. Doing it properly means real characters in the
  // file, which is what Insert → Text Direction does on a selection.

  const proof = useProofread(monaco, editorRef, activeTab?.path, activeTab?.content, PROOFREAD_FEATURE_ENABLED && proofreadEnabled);

  useEffect(() => { if (monaco) setupTypstLanguage(monaco); }, [monaco]);

  // What the buffer holds, so an ordinary keystroke can be told from text
  // arriving behind the editor's back without reading the whole document out
  // again on every key.
  const editorTextRef = useRef<string | null>(null);
  // Set while the reconciliation below is writing, so the editor's change
  // handler can tell that edit apart from a keystroke. Without it, text the app
  // pushed into the buffer — the version just read back from disk, say — would
  // come straight back as "the user typed something", marking a file dirty that
  // had only this moment been brought level with the disk.
  const reconcilingRef = useRef(false);
  // True while the editor's text is being replaced as a whole behind its back
  // (the wrapper's controlled value, then the guard putting the caret back), so
  // the caret moves that come with it are known not to be the writer's own.
  const replacingRef = useRef(false);
  // Counts edits made in the editor. A tab carrying anything but the newest
  // number holds text the buffer has already moved past.
  const editorVersionRef = useRef(0);
  // Monaco's React wrapper keeps the editor in step with the `value` prop by
  // replacing the entire document in one edit whenever the two disagree. Monaco
  // reads that as every line being new: it drops the tokens for the whole file
  // and every marker in it, so the text goes flat — no syntax colours, no
  // spell-check underlines — until it has tokenised the file again. On a short
  // file that is a frame or two; on a manuscript, with a compile and a PDF
  // re-render competing for the same thread, it is long enough to watch, and it
  // arrives on the beat of auto-compile, because saving is what makes the app's
  // copy of the text and the editor's copy disagree in the first place.
  //
  // So reconcile first, and only across the span that actually differs. A
  // layout effect runs before the wrapper's own effect, so by the time that one
  // compares prop against buffer they already match and it does nothing.
  useLayoutEffect(() => {
    const editor = editorRef.current;
    const text = activeTab?.content;
    if (!editor || !activeTab || text === undefined) return;
    // A shared session's buffer belongs to the CRDT binding, which writes it
    // directly; React's copy is deliberately a beat behind there.
    if (collab && isProjectTextPath(activeTab.path)) return;
    if (text === editorTextRef.current) return;
    // This tab's text came from the editor, and the editor has typed since.
    // It is an echo of an older keystroke, not something to write back.
    if (activeTab.editorVersion !== undefined && activeTab.editorVersion < editorVersionRef.current) return;
    const model = editor.getModel();
    if (!model || model.uri.path.replace(/^\//, '') !== activeTab.path) return;
    const current = model.getValue();
    editorTextRef.current = text;
    if (current === text) return;
    // Shared head and tail stay put; only the middle is rewritten. Splitting a
    // surrogate pair would turn one character into two broken halves, so step
    // back off a lone high surrogate at either boundary.
    const limit = Math.min(current.length, text.length);
    let head = 0;
    while (head < limit && current.charCodeAt(head) === text.charCodeAt(head)) head++;
    if (head > 0 && head < limit && current.charCodeAt(head - 1) >= 0xd800 && current.charCodeAt(head - 1) <= 0xdbff) head--;
    let tail = 0;
    while (tail < limit - head
      && current.charCodeAt(current.length - 1 - tail) === text.charCodeAt(text.length - 1 - tail)) tail++;
    if (tail > 0 && current.charCodeAt(current.length - tail) >= 0xdc00 && current.charCodeAt(current.length - tail) <= 0xdfff) tail--;
    const from = model.getPositionAt(head);
    const to = model.getPositionAt(current.length - tail);
    reconcilingRef.current = true;
    try {
      editor.executeEdits('hilbert-reconcile', [{
        range: {
          startLineNumber: from.lineNumber, startColumn: from.column,
          endLineNumber: to.lineNumber, endColumn: to.column,
        },
        text: text.slice(head, text.length - tail),
        forceMoveMarkers: true,
      }]);
      editor.pushUndoStop();
    } finally {
      reconcilingRef.current = false;
    }
  });
  const lspModelHashesRef = useRef<Record<string, string | undefined>>({});
  useEffect(() => {
    const onModelOpened = (event: Event) => {
      const detail = (event as CustomEvent<{ file: string; content: string; diskHash?: string }>).detail;
      if (!detail?.file) return;
      lspModelHashesRef.current[detail.file] = detail.diskHash;
      setTabs(prev => prev.some(tab => tab.path === detail.file)
        ? prev
        : [...prev, { path: detail.file, content: detail.content, isDirty: false, diskHash: detail.diskHash }]);
    };
    window.addEventListener('hilbert:lsp-model-opened', onModelOpened);
    return () => window.removeEventListener('hilbert:lsp-model-opened', onModelOpened);
  }, []);
  // A newline has to be the same number of characters on both machines. Monaco
  // takes a buffer's line ending from whatever the file happened to contain, so
  // a file written on Windows makes that editor count two characters per line
  // break while the shared document counts one. Every position past the first
  // line break then means something different on each side: text arrives in the
  // wrong place and the cursors drift apart by a character per line. Put every
  // buffer on LF.
  useEffect(() => {
    if (!monaco) return;
    const toLf = (model: any) => {
      if (model.getEOL() !== '\n') model.setEOL(monaco.editor.EndOfLineSequence.LF);
    };
    monaco.editor.getModels().forEach(toLf);
    const created = monaco.editor.onDidCreateModel(toLf);
    return () => created.dispose();
  }, [monaco]);
  // Issue #50: the paths in #include, #import, image(...) and the like are links. Cmd/Ctrl+click opens
  // the file in Hilbert (a package import opens its Typst Universe page). The link carries what to open in
  // its own address, so the opener needs nothing from the model that made it.
  useEffect(() => {
    if (!monaco) return;
    const encode = (value: unknown) => btoa(unescape(encodeURIComponent(JSON.stringify(value))))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const decode = (text: string) => JSON.parse(decodeURIComponent(escape(atob(text.replace(/-/g, '+').replace(/_/g, '/')))));
    const links = monaco.languages.registerLinkProvider('typst', {
      provideLinks: (model: any) => {
        const fromFile = String(model.uri.path || '').replace(/^\/+/, '');
        const out: any[] = [];
        const count = model.getLineCount();
        for (let n = 1; n <= count && out.length < 2000; n++) {
          const text = model.getLineContent(n);
          if (!text.includes('"')) continue;
          for (const link of typstPathLinks(text)) {
            const target = link.kind === 'file' ? resolveTypstPath(fromFile, link.raw) : null;
            out.push({
              range: { startLineNumber: n, startColumn: link.startColumn, endLineNumber: n, endColumn: link.endColumn },
              url: `hilbert-open:///${encode({ link, fromFile })}`,
              tooltip: link.kind === 'package'
                ? (universeUrl(link) ? `Open ${link.name} ${link.version} on Typst Universe` : `${link.raw} is a local package`)
                : target ? `Open ${target}` : 'Points outside the project',
            });
          }
        }
        return { links: out };
      },
    });
    const opener = monaco.editor.registerLinkOpener({
      open: async (resource: any) => {
        if (resource?.scheme !== 'hilbert-open') return false;
        try {
          const { link, fromFile } = decode(String(resource.path || '').replace(/^\/+/, ''));
          openTypstPathRef.current(link, fromFile);
        } catch { /* a link this code did not make */ }
        return true;
      },
    });
    return () => { links.dispose(); opener.dispose(); };
  }, [monaco]);
  useEffect(() => {
    if (!monaco) return;
    const subscriptions = new Map<any, { dispose: () => void }>();
    const attach = (model: any) => {
      if (subscriptions.has(model) || model.getLanguageId() !== 'typst') return;
      subscriptions.set(model, model.onDidChangeContent(() => {
        if (editorRef.current?.getModel() === model) return;
        const path = model.uri.path.replace(/^\//, '');
        const content = model.getValue();
        setTabs(prev => {
          if (!prev.some(tab => tab.path === path)) {
            return [...prev, {
              path,
              content,
              isDirty: true,
              diskHash: lspModelHashesRef.current[path],
            }];
          }
          return prev.map(tab => tab.path === path ? { ...tab, content, isDirty: true } : tab);
        });
      }));
    };
    monaco.editor.getModels().forEach(attach);
    const created = monaco.editor.onDidCreateModel(attach);
    return () => {
      created.dispose();
      subscriptions.forEach(subscription => subscription.dispose());
    };
  }, [monaco]);
  // Keep the editor's image-path autocomplete (inside image("…")) in sync with
  // the workspace's image files.
  useEffect(() => { setWorkspaceImages(workspaceImages); }, [workspaceImages]);
  useEffect(() => { 
    // Restore the last project (folder + tabs + cursor) if one was saved, else load
    // the default workspace. Runs once.
    if (!restoredRef.current) {
      restoredRef.current = true;
      (async () => {
        // In the desktop app the page is served by the backend itself, so the
        // first probe succeeds immediately. Give a slow dev boot up to 30s,
        // then proceed anyway so a genuinely dead backend still surfaces.
        let recoveryKey = '';
        for (let i = 0; i < 60; i++) {
          try {
            const response = await fetch(`${API}/workspace/root`);
            if (response.ok) {
              const data = await response.json();
              recoveryKey = typeof data.root === 'string' && data.root ? data.root : window.location.origin;
              break;
            }
          }
          catch { await new Promise(r => setTimeout(r, 500)); }
        }
        selectRecoveryWorkspace(recoveryKey || window.location.origin);
        try { await restoreSessionOrDefault(); } finally {
          startupRestoredRef.current.settled = true;
          startupRestoredRef.current.resolve();
        }
        // Publish readiness after the session's pane positions are in state.
        // Otherwise the cached PDF can mount at page one in the render between
        // these two operations and consume an empty one-shot view restore.
        setBackendReady(true);
      })();
    }
    fetch(`${API}/lsp/status`)
      .then(response => response.ok ? response.json() : null)
      .then(status => {
        if (!status?.available) return;
        const w = (window as any);
        if (!w._hasLoggedTinymist) {
          w._hasLoggedTinymist = true;
          w.logTiming(`Tinymist available${status.version ? ` (${status.version})` : ''}`);
        }
      })
      .catch(() => {});
  }, [selectRecoveryWorkspace]);

  useEffect(() => {
    let frame: number | null = null;
    let point = { x: 0, y: 0 };
    const applyResize = () => {
      frame = null;
      if (isResizingSidebar.current) {
        setSidebarWidth(Math.max(150, Math.min(point.x, 600)));
      } else if (isResizingEditor.current) {
        const { sidebarVisible: sidebarIsVisible, sidebarWidth: currentSidebarWidth, mirrored: isMirrored } = resizeLayoutRef.current;
        const offset = (sidebarIsVisible ? currentSidebarWidth : 0) + 5;
        // Leave room for the sidebar, both resizers and a minimum preview width so
        // the PDF pane (and its toolbar) never gets pushed off-screen.
        const maxEditor = window.innerWidth - offset - 5 - 320;
        // Mirrored, the editor is the pane on the right, so it grows as the
        // handle moves left rather than right.
        const wanted = isMirrored ? window.innerWidth - point.x - 5 : point.x - offset;
        setEditorWidth(Math.max(200, Math.min(wanted, maxEditor)));
      } else if (isResizingTree.current) {
        const top = sidebarRef.current?.getBoundingClientRect().top ?? 0;
        const total = sidebarRef.current?.clientHeight ?? 600;
        setTreeHeight(Math.max(80, Math.min(point.y - top, total - 140)));
      } else if (isResizingProblems.current) {
        // Drag the handle up → the Problems panel grows (it's anchored to the
        // bottom); delta-based so it works regardless of the panels below it.
        const dy = problemsResizeStart.current.y - point.y;
        const total = sidebarRef.current?.clientHeight ?? 600;
        setProblemsHeight(Math.max(60, Math.min(problemsResizeStart.current.height + dy, total - 200)));
      }
    };
    const handlePointerMove = (e: PointerEvent) => {
      if (!isResizingSidebar.current && !isResizingEditor.current
          && !isResizingTree.current && !isResizingProblems.current) return;
      point = { x: e.clientX, y: e.clientY };
      // Pen/touch hardware can report far more moves than the screen can draw.
      // One layout update per animation frame is both smoother and much cheaper.
      if (frame === null) frame = window.requestAnimationFrame(applyResize);
    };
    const finishResize = () => {
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
        applyResize();
      }
      isResizingSidebar.current = false;
      isResizingEditor.current = false;
      isResizingTree.current = false;
      isResizingProblems.current = false;
      document.body.style.cursor = 'default';
      document.body.classList.remove('is-resizing');
    };
    document.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerup', finishResize);
    document.addEventListener('pointercancel', finishResize);
    window.addEventListener('blur', finishResize);
    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerup', finishResize);
      document.removeEventListener('pointercancel', finishResize);
      window.removeEventListener('blur', finishResize);
    };
  }, []);

  // Settings that should outlive the window, mirrored to a file the backend owns.
  //
  // localStorage stays the fast path — it is read synchronously as each piece of
  // state is created, so the editor comes up at the size you chose instead of
  // flashing the default first. What it cannot do is survive a change of origin,
  // and the origin carries the port: the app asks for 3001 and takes any free
  // port when something already holds it, so a second window, a process that
  // outlived its window, or an unrelated program on 3001 hands the webview a
  // different origin and an empty store. The editor then reopens at 14pt as
  // though it had never been told otherwise. The file is the copy that survives
  // that, so it gets the last word at startup.
  const settingsSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settingsLoadedRef = useRef(false);
  // Bumped once the file has been read, so the save below runs even when reading
  // it changed nothing. That is the case that matters for anyone upgrading: their
  // choices are still only in localStorage, and without a write here the file
  // stays empty until they happen to change a setting again — so the first time
  // the port moved, the settings they had been using for months would go.
  const [settingsLoaded, setSettingsLoaded] = useState(0);
  const [prefsRevision, setPrefsRevision] = useState(0);

  useEffect(() => {
    let abandoned = false;
    const clamp = (value: unknown, low: number, high: number) =>
      typeof value === 'number' && Number.isFinite(value) ? Math.max(low, Math.min(value, high)) : null;
    (async () => {
      try {
        const saved = await (await fetch(`${API}/settings`)).json();
        if (abandoned || !saved || typeof saved !== 'object') return;
        const size = clamp(saved.fontSize, 6, 96);
        if (size) setEditorFontSize(size);
        if (isTextDirection(saved.textDirection)) setEditorTextDir(saved.textDirection);
        if (isThemeId(saved.theme)) setTheme(saved.theme);
        const delay = clamp(saved.compileDelay, 0, 10000);
        if (delay !== null) setCompileDelay(delay);
        if (HISTORY_INTERVALS.includes(saved.historyInterval)) setHistoryInterval(saved.historyInterval);
        if (typeof saved.linuxHideTitleBar === 'boolean') setHideTitleBar(saved.linuxHideTitleBar);
        if (['auto', 'on', 'off'].includes(saved.linuxGpuDrawing)) setGpuDrawing(saved.linuxGpuDrawing);
        if (['show', 'hover', 'hide'].includes(saved.tabCloseButton)) setTabCloseButton(saved.tabCloseButton);
        if (typeof saved.typewriter === 'boolean') setTypewriter(saved.typewriter);
        if (saved.panels && typeof saved.panels === 'object') setPanels(p => ({ ...p, ...saved.panels }));
        // Sizes are clamped on the way back in as well as while dragging: a file
        // written by a bigger screen shouldn't be able to push the preview off
        // this one, and a hand-edited one shouldn't be able to break the layout.
        const layout = saved.layout || {};
        const sidebar = clamp(layout.sidebar, 150, 600);
        if (sidebar) setSidebarWidth(sidebar);
        const editor = clamp(layout.editor, 200, Math.max(200, window.innerWidth - 320));
        if (editor) setEditorWidth(editor);
        const tree = clamp(layout.tree, 80, 900);
        if (tree) setTreeHeight(tree);
        const problems = clamp(layout.problems, 60, 900);
        if (problems) setProblemsHeight(problems);
        applyInterpreters(saved.interpreters);
        applyPlotFormat(saved.plotFormat);
        applySnippetPrefs(saved.snippets);
        // Native windows can have different loopback ports, so carry this
        // preference through the shared settings file there. Browser-hosted
        // visitors keep their own local toolbar instead of changing everyone
        // else's controls on the central server.
        if (IS_NATIVE_APP && Array.isArray(saved.toolbarHidden)) {
          setHiddenToolbarTools(normalizeHiddenToolbarTools(saved.toolbarHidden));
        }
      } catch {}
      // Even when the read failed. Otherwise nothing would ever be saved and the
      // next launch would be back to defaults for a second time.
      if (abandoned) return;
      settingsLoadedRef.current = true;
      setSettingsLoaded(n => n + 1);
    })();
    return () => { abandoned = true; };
  }, []);

  useEffect(() => {
    // Before the file has had its say, this state is only the defaults; writing
    // it back would erase the very thing being restored.
    if (!settingsLoadedRef.current) return;
    if (settingsSaveTimer.current) clearTimeout(settingsSaveTimer.current);
    settingsSaveTimer.current = setTimeout(() => {
      fetch(`${API}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fontSize: editorFontSize,
          textDirection: editorTextDir,
          theme,
          compileDelay,
          historyInterval,
          panels,
          layout: { sidebar: sidebarWidth, editor: editorWidth, tree: treeHeight, problems: problemsHeight },
          interpreters: allInterpreters(),
          plotFormat: getPlotFormat(),
          snippets: allSnippetPrefs(),
          ...(IS_NATIVE_APP ? { toolbarHidden: hiddenToolbarTools } : {}),
          linuxHideTitleBar: hideTitleBar,
          linuxGpuDrawing: gpuDrawing,
          tabCloseButton,
          typewriter,
        }),
      }).catch(() => {});
    }, 400);
  }, [settingsLoaded, prefsRevision, editorFontSize, editorTextDir, theme, compileDelay, historyInterval, panels, sidebarWidth, editorWidth, treeHeight, problemsHeight, hiddenToolbarTools, hideTitleBar, gpuDrawing, tabCloseButton, typewriter]);

  // Interpreter choices are made in two different dialogs and land in
  // localStorage rather than in this component's state, so nothing above would
  // notice them without this.
  useEffect(() => {
    const onChange = () => setPrefsRevision(n => n + 1);
    window.addEventListener(PREFS_CHANGED, onChange);
    return () => window.removeEventListener(PREFS_CHANGED, onChange);
  }, []);

  // When a folder is opened in the browser via the File System Access API, this
  // holds a writable handle to the real folder on disk so edits are saved back
  // to it (not just the app's working copy). Null in the desktop app (which
  // already points the backend straight at the folder) and in fallback mode.
  const dirHandleRef = useRef<any>(null);

  // Write a file back to the opened on-disk folder (browser File System Access).
  const syncToDisk = async (path: string, content: string): Promise<boolean> => {
    const root = dirHandleRef.current;
    if (!root) return true;
    try {
      const parts = path.split('/');
      let dir = root;
      for (let i = 0; i < parts.length - 1; i++) dir = await dir.getDirectoryHandle(parts[i], { create: true });
      const fh = await dir.getFileHandle(parts[parts.length - 1], { create: true });
      const w = await fh.createWritable();
      await w.write(content);
      await w.close();
      return true;
    } catch {
      return false;
    }
  };

  // `ours` is false when the server did not write what is on disk itself.
  const readFileState = async (path: string): Promise<{ content: string; hash?: string; ours?: boolean }> => {
    const response = await fetch(`${API}/workspace/file/state?path=${encodeURIComponent(path)}`);
    if (!response.ok) throw new Error(`Could not inspect ${path} (${response.status}).`);
    const state = await response.json();
    return { content: state.content || '', hash: state.hash || undefined, ours: state.ours };
  };

  const showExternalConflict = (tab: Tab, disk: { content: string; hash?: string }) => {
    if (!disk.hash) return;
    // Whatever is in the editor now, not the snapshot whoever noticed the
    // conflict was holding. That snapshot can be several keystrokes behind by
    // the time a slow write comes back, and it is the text "Keep mine and
    // overwrite" writes — so the button meant to preserve the user's work was
    // able to undo the last thing they typed.
    const live = tabsRef.current.find(item => item.path === tab.path);
    const local = live ? live.content : tab.content;
    // Both sides identical means there is nothing to choose between and no
    // question worth interrupting anyone with.
    if (local === disk.content) return;
    setExternalConflict(current => current || {
      path: tab.path,
      local,
      disk: disk.content,
      diskHash: disk.hash!,
    });
  };

  const openRecoveredDraft = useCallback((draft: EmergencyDraft, diskHash?: string) => {
    setTabs(prev => prev.some(tab => tab.path === draft.path)
      ? prev.map(tab => tab.path === draft.path
        ? { ...tab, content: draft.content, diskHash, isDirty: true }
        : tab)
      : [...prev, { path: draft.path, content: draft.content, diskHash, isDirty: true }]);
    setActiveTabPath(draft.path);
  }, []);

  // Recover only when the server still carries the exact base the local draft
  // was written from. A separately changed server file is presented for an
  // explicit decision and is never silently overwritten.
  useEffect(() => {
    if (!booted || !workspaceRecoveryKey || recoveredWorkspaceRef.current === workspaceRecoveryKey) return;
    recoveredWorkspaceRef.current = workspaceRecoveryKey;
    setDraftRecoveryReady(false);
    let cancelled = false;
    void (async () => {
      const conflicts: RecoveryConflict[] = [];
      try {
        const drafts = await listEmergencyDrafts(workspaceRecoveryKey);
        for (const draft of drafts) {
          if (cancelled || !isProjectTextPath(draft.path)) continue;
          let disk: { content: string; hash?: string };
          try {
            disk = await readFileState(draft.path);
          } catch {
            // Keep the local copy untouched. A later reload when the server is
            // reachable will inspect it before anything can be replayed.
            continue;
          }
          const disposition = classifyEmergencyDraft(draft, disk);
          if (disposition === 'already-saved') {
            await removeEmergencyDraft(workspaceRecoveryKey, draft.path, draft.content);
          } else if (disposition === 'safe-to-replay') {
            openRecoveredDraft(draft, disk.hash);
          } else {
            conflicts.push({ draft, disk });
          }
        }
      } finally {
        if (!cancelled) {
          setRecoveryConflicts(conflicts);
          setShowRecoveryDrafts(conflicts.length > 0);
          setDraftRecoveryReady(true);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [booted, workspaceRecoveryKey, openRecoveredDraft]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every unsaved text buffer gets an independent device-local recovery copy.
  // IndexedDB is the normal store; emergencyDrafts.ts falls back to localStorage
  // where IndexedDB is disabled. Writes are debounced and bounded to dirty text
  // tabs, so a large project does not cause a periodic full-workspace snapshot.
  useEffect(() => {
    if (!draftRecoveryReady || !workspaceRecoveryKey) return;
    const dirty = tabs.filter(tab => tab.isDirty && isProjectTextPath(tab.path));
    if (!dirty.length) {
      setRecoverySaveState('idle');
      return;
    }
    setRecoverySaveState('saving');
    const timer = window.setTimeout(() => {
      void Promise.all(dirty.map(tab => putEmergencyDraft(createEmergencyDraft(
        workspaceRecoveryKey,
        tab.path,
        tab.content,
        tab.diskHash,
      )))).then(() => setRecoverySaveState('saved')).catch(() => {
        setRecoverySaveState('failed');
        notify('Could not create a local recovery copy. Keep this page open and copy important text elsewhere.');
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [draftRecoveryReady, workspaceRecoveryKey, tabs]);

  // What this app itself last put on disk for a path, recorded the moment the
  // write returns instead of on the next render. Tab state is too slow to be a
  // save's precondition: a compile that starts before the previous one's hash
  // has landed in state sends a hash the file no longer carries, and the backend
  // answers a stale precondition with the same 409 it uses for a real outside
  // edit. In a shared session — where arriving edits keep tabs modified and
  // compiles frequent — that fired the "changed outside Hilbert" prompt at
  // random while nothing outside Hilbert had touched the file.
  const lastWrittenRef = useRef(new Map<string, { content: string; hash: string }>());

  // The file the shared session has bound to the editor. Its buffer IS the
  // merged document, so nothing may replace it from disk: the editor takes its
  // value as a prop, and setting that value applies one edit spanning the whole
  // model, which the binding faithfully turns into "delete everything, insert
  // this" — the exact whole-document overwrite the rest of this file exists to
  // prevent. Only the bookkeeping about what is on disk may be updated.
  const isBoundToSession = (path: string) =>
    !!collabRef.current && path === activeTabPathRef.current && isProjectTextPath(path);

  // Take the copy on disk as the tab's content. Used when the version on disk is
  // known to be the better one: the merged text a shared session just wrote, or
  // this app's own earlier save that the tab lost track of.
  const adoptDiskVersion = (path: string, content: string, hash: string) => {
    lastWrittenRef.current.set(path, { content, hash });
    setTabs(prev => prev.map(t => {
      if (t.path !== path) return t;
      if (isBoundToSession(path)) return { ...t, diskHash: hash };
      return { ...t, content, diskHash: hash, isDirty: false };
    }));
  };

  // A file open here changed on disk while its buffer had unsaved edits. Inside
  // a shared session that is the session writing its merged version, and that
  // version already contains this peer's own edits — they reached the document
  // through the Monaco binding while the file was in front of them. So there are
  // no two sides to choose between, and the prompt only ever offered to throw
  // the collaborators' work away. Outside a session it is a real outside edit
  // and the user decides.
  const resolveDiskChange = (tab: Tab, disk: { content: string; hash?: string; ours?: boolean }) => {
    // The file already holds what this tab holds. However the two got there,
    // they agree, so record the hash and say nothing.
    if (disk.hash && disk.content === tab.content) {
      adoptDiskVersion(tab.path, disk.content, disk.hash);
      return;
    }
    const shared = collabRef.current?.workspace;
    // The active Monaco buffer is already the CRDT document. Hosted browsers
    // also share one physical server workspace, so another participant's
    // autosave can reach the disk watcher before the workspace metadata event.
    // Treat the binding itself as sufficient proof instead of opening a false
    // "changed outside" conflict during that startup-sized race. Unless the
    // server says it did not write this version: then it came from outside the
    // session (the desktop app on the same folder, say), and the person decides.
    if (disk.hash && disk.ours !== false && (isBoundToSession(tab.path) || shared?.metaOf(tab.path)?.kind === 'text')) {
      adoptDiskVersion(tab.path, disk.content, disk.hash);
      return;
    }
    showExternalConflict(tab, disk);
  };

  // Pull a changed file back into a tab that has no unsaved edits. The bound
  // file is deliberately left alone — see isBoundToSession.
  const reloadFromDisk = (path: string, disk: { content: string; hash?: string; ours?: boolean }) => {
    if (isBoundToSession(path) && disk.ours === false) {
      const tab = tabsRef.current.find(item => item.path === path);
      if (tab) showExternalConflict(tab, disk);
      return;
    }
    if (isBoundToSession(path)) {
      setTabs(prev => prev.map(item => item.path === path ? { ...item, diskHash: disk.hash } : item));
      return;
    }
    // The save check compares the disk with what this app last wrote before the tab's own hash, so the
    // reloaded text has to become that too; left behind, the next save after a reload reported the very
    // change it had just taken in as a conflict, and the save did not happen.
    const open = tabsRef.current.find(item => item.path === path);
    if (open && !open.isDirty && disk.hash) lastWrittenRef.current.set(path, { content: disk.content, hash: disk.hash });
    setTabs(prev => prev.map(item => item.path === path && !item.isDirty
      ? { ...item, content: disk.content, diskHash: disk.hash, isDirty: false }
      : item));
    // During a shared session a background file changes because a collaborator
    // edited it, not because something outside Hilbert did — the reload is
    // right, but the "external change" wording would be misleading.
    if (!projectSessionRef.current) notify(`Reloaded ${path} after an external change.`);
  };

  // Files with a save on the way to disk, and the queue that keeps those saves
  // one at a time. Two writes of the same file could otherwise be in the air
  // together — the debounced compile starts one, then Ctrl+S or the next
  // compile starts another before the first has answered — and the second one
  // carries a precondition the first has already made obsolete. The server
  // answers that with the same 409 it uses for a genuine outside edit, so the
  // app announced that the file had "changed outside Hilbert" about a change it
  // had made itself, and offered to put the older of its own two versions back.
  // Any delay on the write makes this the normal case rather than a rare one: a
  // folder synced by Google Drive, a network share, an antivirus filter driver.
  const savesInFlight = useRef(new Map<string, Promise<unknown>>());
  const saveGeneration = useRef(new Map<string, number>());

  const writeTabNow = (tab: Tab): Promise<string> => {
    const generation = (saveGeneration.current.get(tab.path) ?? 0) + 1;
    saveGeneration.current.set(tab.path, generation);
    const queued = (savesInFlight.current.get(tab.path) ?? Promise.resolve())
      .then(() => writeIfStillWanted(tab, generation), () => writeIfStillWanted(tab, generation));
    // Settled or not, this file is free again — but only if nothing newer has
    // taken its place in the queue behind us.
    const done = queued.catch(() => {}).then(() => {
      if (savesInFlight.current.get(tab.path) === done) savesInFlight.current.delete(tab.path);
    });
    savesInFlight.current.set(tab.path, done);
    return queued;
  };

  // Waiting saves collapse to the newest one. Compile-on-type asks for a save
  // every hundred milliseconds, so a write that takes a second — which is what
  // a synced folder costs — leaves ten of them queued, each about to put text
  // on disk that the next one immediately replaces. Left to drain, the file
  // trailed the editor by fifteen seconds after typing stopped; the last of
  // those saves carries every keystroke the others were going to write anyway.
  const writeIfStillWanted = (tab: Tab, generation: number): Promise<string> => {
    if (saveGeneration.current.get(tab.path) !== generation) {
      const known = lastWrittenRef.current.get(tab.path);
      return Promise.resolve(known?.hash || tab.diskHash || '');
    }
    return writeTabExclusive(tab);
  };

  const writeTabExclusive = async (tab: Tab): Promise<string> => {
    const authored = lastWrittenRef.current.get(tab.path);
    let expected = authored?.hash || tab.diskHash;
    if (!expected) {
      const disk = await readFileState(tab.path);
      expected = disk.hash;
      if (disk.hash && disk.content !== tab.content) {
        if (!isBoundToSession(tab.path)) {
          showExternalConflict(tab, disk);
          throw new Error('external-conflict');
        }
        // A collaborator may have autosaved the same hosted workspace before
        // this tab learned its initial disk hash. The bound CRDT buffer is the
        // merged source of truth; use the observed hash as the save precondition.
      }
    }
    // Deliberately not abortable. A superseded compile cancels its own typst
    // run, but cancelling a save already in flight can leave the file written
    // while the reply carrying its new hash is thrown away — and every later
    // save then fails its precondition against a file we wrote ourselves.
    const post = async (ifMatch?: string) => {
      const headers: Record<string, string> = { 'Content-Type': 'text/plain' };
      if (ifMatch) headers['If-Match'] = ifMatch;
      const response = await fetch(`${API}/workspace/file?path=${encodeURIComponent(tab.path)}`, {
        method: 'POST', body: tab.content, headers,
      });
      return { response, data: await response.json().catch(() => ({} as any)) };
    };
    let { response, data } = await post(expected);
    // Read the note of our own last write again rather than trusting the one
    // taken before the round trip: writes to other files, or one this queue does
    // not cover, can have landed in between.
    const wrote = lastWrittenRef.current.get(tab.path);
    if (response.status === 409 && data.hash
      && (data.content === authored?.content || data.content === wrote?.content
        || data.content === tab.content)) {
      // The file holds this app's own previous save, or already holds the very
      // text this save is carrying; only our note of its hash was stale.
      // Nothing outside Hilbert happened, so save against what is there.
      ({ response, data } = await post(data.hash));
    }
    if (response.status === 409) {
      const shared = collabRef.current?.workspace;
      // All of this assumes the session wrote what is on disk. When the server
      // says it did not (`ours` is false: the desktop app, or another program,
      // changed the file while a browser had it open), fall through and ask.
      if (data.hash && data.ours !== false && (isBoundToSession(tab.path) || shared?.metaOf(tab.path)?.kind === 'text')) {
        if (isBoundToSession(tab.path)) {
          // This buffer is the session's merged document, so it is the version
          // to keep, and nothing is being discarded by writing it. Saving it
          // against the hash the rejection carried looks more careful but is
          // the wrong shape here: the file is being written by everyone in the
          // session, so it can change again between the rejection and the
          // retry, and that second rejection was reaching the person as a
          // conflict prompt over their collaborators' text.
          ({ response, data } = await post());
        } else {
          // A shared file this editor is not holding: what is on disk is the
          // merged document the session wrote, and this buffer is a snapshot
          // that fell behind it. Asking the user to pick a side would be
          // offering to overwrite their collaborators.
          adoptDiskVersion(tab.path, data.content || '', data.hash);
          throw new Error('external-conflict');
        }
      }
      if (response.status === 409) {
        showExternalConflict(tab, { content: data.content || '', hash: data.hash });
        throw new Error('external-conflict');
      }
    }
    if (!response.ok) throw new Error(`Could not save ${tab.path} (${response.status}).`);
    if (!await syncToDisk(tab.path, tab.content)) {
      throw new Error(`Could not save ${tab.path} back to the opened folder. Check its write permission.`);
    }
    const hash = data.hash || expected || '';
    if (hash) lastWrittenRef.current.set(tab.path, { content: tab.content, hash });
    const recoveryKey = workspaceRecoveryKeyRef.current;
    if (recoveryKey) void removeEmergencyDraft(recoveryKey, tab.path, tab.content);
    // Nothing is pushed to a shared session here. Every tab this runs for is one
    // the editor has bound, so the session already has each keystroke from the
    // Monaco binding; a buffer holding merged remote edits looks modified too,
    // and offering it back would replace the shared text with this peer's stale
    // copy. See ProjectSync.onLocalText.
    return hash;
  };

  const writeTab = async (tab: Tab): Promise<string> => {
    setActiveSaves(count => count + 1);
    try {
      const hash = await writeTabNow(tab);
      setSaveError(null);
      return hash;
    } catch (error) {
      if (!(error instanceof Error && error.message === 'external-conflict')) {
        setSaveError(error instanceof Error ? error.message : 'Could not save the file.');
      }
      throw error;
    } finally {
      setActiveSaves(count => Math.max(0, count - 1));
    }
  };

  // A refresh re-runs the bounded walk, so folders the user had opened come back
  // marked unread. Carry their contents across rather than making them click
  // again after every save.
  const carryOpenedFolders = (next: FileNode[], previous: FileNode[]): FileNode[] =>
    next.map(node => {
      if (node.type !== 'directory') return node;
      if (node.truncated && loadedDirsRef.current.has(node.path)) {
        const before = findNode(previous, node.path);
        if (before?.children?.length) return { ...node, children: before.children, truncated: false };
      }
      return node.children ? { ...node, children: carryOpenedFolders(node.children, previous) } : node;
    });

  const fetchTree = async () => {
    try {
      const res = await fetch(`${API}/workspace`);
      if (res.ok) {
        const next: FileNode[] = await res.json();
        setFileTree(prev => carryOpenedFolders(next, prev));
        const w = (window as any);
        if (!w._hasLoggedBackend) {
          w._hasLoggedBackend = true;
          w.logTiming('Backend connected');
          w.logTiming('Workspace indexed');
        }
      }
    } catch(e) {}
  };

  // A compile is also how files written by something else — a script, a
  // plotting run — reach the tree. But with a short compile delay that is every
  // few keystrokes, and each reload redraws the whole tree. Once within a second
  // and a half is soon enough to notice a new file.
  const treeRefreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshTreeSoon = () => {
    if (treeRefreshTimer.current) return;
    treeRefreshTimer.current = setTimeout(() => {
      treeRefreshTimer.current = null;
      void fetchTreeRef.current();
    }, 1500);
  };
  const fetchTreeRef = useRef(fetchTree);
  fetchTreeRef.current = fetchTree;
  useEffect(() => () => { if (treeRefreshTimer.current) clearTimeout(treeRefreshTimer.current); }, []);

  const filePathsUnder = (path: string): string[] => {
    const out: string[] = [];
    const walk = (nodes: FileNode[]) => {
      for (const node of nodes) {
        if (node.type === 'file' && (node.path === path || node.path.startsWith(path + '/'))) out.push(node.path);
        if (node.children) walk(node.children);
      }
    };
    walk(fileTree);
    return out;
  };

  const mirrorLocalPath = async (path: string, knownText?: string, includeOpen = false) => {
    const sync = projectSessionRef.current?.sync;
    if (!sync || sync.applyingRemote) return;
    if (isProjectTextPath(path)) {
      if (!includeOpen && path === activeTabPathRef.current) return;
      let content = knownText;
      if (content === undefined) {
        const response = await fetch(`${API}/workspace/file?path=${encodeURIComponent(path)}`);
        if (!response.ok) return;
        content = await response.text();
      }
      sync.onLocalText(path, content);
    } else {
      await sync.onLocalBinary(path);
    }
  };

  // Everything under `path` that a shared session would need told about. The
  // React file tree lags behind the folder — a file a collaborator just sent, or
  // one a code run produced a moment ago, is only there after the next fetchTree
  // — so a folder delete driven by the tree alone quietly leaves those files live
  // in the shared model, where they come back on the next join and cannot be
  // deleted again. The model knows exactly what the session holds, so take both.
  const sharedPathsUnder = (path: string): string[] => {
    const paths = new Set(filePathsUnder(path));
    const workspace = collabRef.current?.workspace;
    if (workspace) {
      for (const file of workspace.list()) {
        if (file.path === path || file.path.startsWith(path + '/')) paths.add(file.path);
      }
    }
    return [...paths];
  };

  const mirrorLocalDelete = (path: string) => {
    const sync = projectSessionRef.current?.sync;
    if (!sync || sync.applyingRemote) return;
    const files = sharedPathsUnder(path);
    for (const file of files.length ? files : [path]) sync.onLocalRemove(file);
  };

  const mirrorLocalRename = async (from: string, to: string) => {
    const sync = projectSessionRef.current?.sync;
    if (!sync || sync.applyingRemote) return;
    const files = sharedPathsUnder(from);
    const moved = files.length ? files : [from];
    for (const oldPath of moved) sync.onLocalRemove(oldPath);
    for (const oldPath of moved) {
      const newPath = oldPath === from ? to : to + oldPath.slice(from.length);
      await mirrorLocalPath(newPath, undefined, true);
    }
  };

  const mirrorLocalCopy = async (from: string, to: string) => {
    const sync = projectSessionRef.current?.sync;
    if (!sync || sync.applyingRemote) return;
    const files = sharedPathsUnder(from);
    const copied = files.length ? files : [from];
    for (const oldPath of copied) {
      const newPath = oldPath === from ? to : to + oldPath.slice(from.length);
      await mirrorLocalPath(newPath, undefined, true);
    }
  };


  // Finish one compile and retain only the newest pending request. Continuous
  // typing must not repeatedly restart a slow compile before it can finish.
  const compileAbortRef = useRef<AbortController | null>(null);

  // Long enough that a heavy document compiling normally never trips it, short
  // enough to answer "is it working on it, or is it stuck?" while the person is
  // still looking at the screen.
  const COMPILE_SLOW_MS = 8000;
  // The backend gives up on its own well before this; if we reach it, something
  // below it never answered, and the editor should say so rather than sit on a
  // spinner that also makes saving look dead.
  const COMPILE_CEILING_MS = 180000;

  const performCompile = useCallback(async (mainFile: string) => {
    const ac = new AbortController();
    compileAbortRef.current = ac;
    setIsCompiling(true);
    setCompileStalled(false);
    let gaveUp = false;
    const slowTimer = window.setTimeout(() => {
      if (compileAbortRef.current === ac) setCompileStalled(true);
    }, COMPILE_SLOW_MS);
    const ceilingTimer = window.setTimeout(() => { gaveUp = true; ac.abort(); }, COMPILE_CEILING_MS);
    const compileStarted = performance.now();
    let saveEnded = compileStarted;
    try {
      const saved = new Map<string, { hash: string; content: string }>();
      for (const tab of tabs) {
        if (!tab.isDirty) continue;
        const hash = await writeTab(tab);
        saved.set(tab.path, { hash, content: tab.content });
        // Edits made during the write still need a subsequent save and compile.
        setTabs(prev => prev.map(item => item.path === tab.path
          ? { ...item, diskHash: hash, isDirty: item.content !== tab.content }
          : item));
        // Cancellation stops between saves, never in the middle of a write.
        if (ac.signal.aborted) return;
      }

      // What each open file held for this compile, so its errors can later be
      // recognised as belonging to an older version of the text.
      const compiledFrom: Record<string, string> = {};
      for (const tab of tabs) compiledFrom[tab.path] = saved.get(tab.path)?.content ?? tab.content;
      saveEnded = performance.now();
      const res = await fetch(`${API}/compile?main=${encodeURIComponent(mainFile)}`, { method: 'POST', signal: ac.signal });
      if (ac.signal.aborted) return;
      // Save and compile timings, beside the preview's own (see PdfPreview).
      const timings: { save: number; compile: number; at: number }[] = ((window as any).__hilbertCompileTimings ||= []);
      timings.push({ save: saveEnded - compileStarted, compile: performance.now() - saveEnded, at: performance.now() });
      if (timings.length > 50) timings.shift();
      noteServedCycle(res.headers.get('x-hilbert-preview-cycle'));
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const msg = errData.error || 'Compilation failed.';
        setErrorsCompiledFrom(compiledFrom);
        setErrorLogs(msg);
        setCompileError(msg);
        return;
      }

      const blob = await res.blob();
      if (ac.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      // Let go of the old one a moment later, not now: the viewer may still be
      // reading it. Revoking under a load in flight makes the browser fail that
      // request outright, which is a preview that goes blank between compiles
      // rather than one that changes over.
      setPdfUrl(prev => { if (prev) releaseLater(prev); return url; });
      setPdfMain(mainFile);
      setErrorLogs(null);
      setCompileError(null);

      const w = (window as any);
      if (!w._hasLoggedCompile) {
        w._hasLoggedCompile = true;
        w.logTiming('First compile');
      }

      // Same rule as above: what reached disk is clean, anything typed since is
      // not, and declaring it clean would leave that text out of the preview
      // with nothing scheduled to bring it back.
      setTabs(prev => prev.map(t => {
        const written = saved.get(t.path);
        if (!written) return t;
        return { ...t, isDirty: t.content !== written.content, diskHash: written.hash };
      }));
      refreshTreeSoon();
    } catch (error) {
      if (gaveUp) {
        const msg = `The Typst engine hasn't answered in ${COMPILE_CEILING_MS / 1000} seconds, so this compile was abandoned. `
          + 'Recompile to try again — and if it keeps happening, Help → Copy diagnostics has the detail worth reporting.';
        setErrorLogs(msg);
        setCompileError(msg);
        return;
      }
      if (ac.signal.aborted) return;
      if (error instanceof Error && error.message === 'external-conflict') return;
      const networkFailure = error instanceof TypeError
        || (error instanceof Error && /fetch|network|load failed|connection/i.test(error.message));
      const msg = networkFailure
        ? "Couldn't reach Hilbert's document service. Your text remains in the editor; Hilbert will retry when the connection returns."
        : String(error);
      setErrorLogs(msg);
      setCompileError(msg);
    } finally {
      window.clearTimeout(slowTimer);
      window.clearTimeout(ceilingTimer);
      // A cancelled job must not clear another job's status.
      if (compileAbortRef.current === ac) { compileAbortRef.current = null; setIsCompiling(false); setCompileStalled(false); }
    }
  }, [tabs]);
  const performCompileRef = useRef(performCompile);
  performCompileRef.current = performCompile;
  const compileQueueRef = useRef<ReturnType<typeof createLatestTask<string>> | null>(null);
  if (!compileQueueRef.current) compileQueueRef.current = createLatestTask(main => performCompileRef.current(main));
  const compileTypst = useCallback((main = 'main.typ') => compileQueueRef.current!.request(main), []);
  // The last watcher compile this window has shown. See the wait on
  // /preview/changes below.
  const previewCycleSeenRef = useRef(0);
  const previewEpochRef = useRef('');
  // "epoch:cycle" from a compile reply. A new epoch is a restarted backend whose
  // count began again, so the count is taken as it is rather than compared.
  const noteServedCycle = (value: string | null) => {
    const [epoch, raw] = (value || '').split(':');
    const cycle = Number(raw);
    if (!epoch || !Number.isFinite(cycle)) return;
    if (epoch !== previewEpochRef.current) {
      previewEpochRef.current = epoch;
      previewCycleSeenRef.current = cycle;
    } else if (cycle > previewCycleSeenRef.current) {
      previewCycleSeenRef.current = cycle;
    }
  };
  useEffect(() => () => {
    compileQueueRef.current?.cancelPending();
    compileAbortRef.current?.abort();
  }, []);

  // The panel has already shown what the version holds, so there is nothing
  // left to ask. What the file held a moment ago is kept as a version first,
  // which makes a restore something that can itself be undone.
  const restoreHistory = (h: HistoryEntry) => {
    const open = tabsRef.current.find(t => t.path === h.path);
    const now = liveText(h.path) ?? open?.content;
    if (now !== undefined && now !== h.content) snapshotHistory(h.path, now, 'before-restore');
    setTabs(prev => {
      if (!prev.find(t => t.path === h.path)) {
        return [...prev, { path: h.path, content: h.content, isDirty: true }];
      }
      return prev.map(t => t.path === h.path ? { ...t, content: h.content, isDirty: true } : t);
    });
  };

  // Remember the last .typ file the user had open. When they switch to a
  // non-.typ tab (a .bib, .toml, .svg, …) we keep previewing that last .typ
  // instead of trying to compile the non-Typst file.
  const [lastTypPath, setLastTypPath] = useState<string>('');
  useEffect(() => {
    if (activeTabPath && activeTabPath.endsWith('.typ')) setLastTypPath(activeTabPath);
  }, [activeTabPath]);

  // The project's root/entry file — what the preview compiles. Multi-file
  // projects (templates, theses) have chapters that are `#include`d into a root
  // file and can't compile on their own (they reference a bibliography/labels
  // defined in the root). So instead of compiling whatever tab is active, we
  // compile the root, so editing any chapter updates the whole-document preview.
  const [mainOverride, setMainOverride] = useState<string | null>(null); // explicit "Set as main file"
  const [detectedEntry, setDetectedEntry] = useState<string | null>(null); // from typst.toml
  const treeHasPath = useCallback((target: string): boolean => {
    const walk = (nodes: FileNode[]): boolean => nodes.some(n => n.path === target || (n.children ? walk(n.children) : false));
    return walk(fileTree);
  }, [fileTree]);
  // Read the entrypoint from a root typst.toml if the project has one.
  useEffect(() => {
    if (!fileTree.some(n => n.type === 'file' && n.name === 'typst.toml')) { setDetectedEntry(null); return; }
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(`${API}/workspace/file?path=typst.toml`);
        if (!r.ok || cancelled) return;
        const m = (await r.text()).match(/entrypoint\s*=\s*"([^"]+\.typ)"/);
        if (m && !cancelled && treeHasPath(m[1])) setDetectedEntry(m[1]);
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, [fileTree, treeHasPath]);
  const currentMain = useMemo(() =>
    (mainOverride && treeHasPath(mainOverride)) ? mainOverride :
    (detectedEntry && treeHasPath(detectedEntry)) ? detectedEntry :
    treeHasPath('main.typ') ? 'main.typ' :
    (activeTabPath && activeTabPath.endsWith('.typ') ? activeTabPath : (lastTypPath || 'main.typ')),
    [mainOverride, detectedEntry, activeTabPath, lastTypPath, treeHasPath]);
  const currentMainRef = useRef(currentMain);
  currentMainRef.current = currentMain;

  // A file the document reads can change outside Hilbert: a .txt behind #read,
  // a figure redrawn by a script, a .bib from a reference manager. `typst watch`
  // notices and recompiles by itself, but the preview only ever fetched a PDF
  // after asking for a compile, so it went on showing the old one until the
  // next keystroke (issue #39). One request stays open here and comes back when
  // the watcher has finished a compile; a compile this window did not ask for
  // is then fetched and shown.
  const previewWatchRef = useRef({ ready: false, compiling: false, dirty: false, conflict: false });
  previewWatchRef.current = { ready: backendReady, compiling: isCompiling, dirty: tabs.some(t => t.isDirty), conflict: !!externalConflict };
  useEffect(() => {
    if (!backendReady) return;
    const controller = new AbortController();
    const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    (async () => {
      let observed: number | null = null;
      while (!controller.signal.aborted) {
        try {
          const query = observed === null ? '' : `?after=${observed}&epoch=${encodeURIComponent(previewEpochRef.current)}`;
          const response = await fetch(`${API}/preview/changes${query}`, { signal: controller.signal });
          if (!response.ok) { await pause(5000); continue; }
          const { cycle, epoch } = await response.json();
          if (typeof cycle !== 'number') { await pause(5000); continue; }
          // A restarted backend counts from the start again.
          if (typeof epoch === 'string' && epoch !== previewEpochRef.current) {
            const restarted = previewEpochRef.current !== '';
            previewEpochRef.current = epoch;
            previewCycleSeenRef.current = cycle;
            observed = cycle;
            // A backend that has just started is not watching anything until
            // asked to compile once; without that, a file changed from now on
            // would go unnoticed, and what is on screen may already be old.
            const state = previewWatchRef.current;
            if (restarted && state.ready && !state.compiling && !state.conflict) compileTypst(currentMainRef.current);
            continue;
          }
          if (observed !== null && cycle < observed) { observed = cycle; continue; }
          if (observed === null) {
            // Whatever has happened up to now is already on screen.
            observed = cycle;
            previewCycleSeenRef.current = Math.max(previewCycleSeenRef.current, cycle);
            continue;
          }
          if (cycle <= observed) continue;
          observed = cycle;
          // A compile of this window's own lands here too; its reply carries
          // the cycle, so give that reply a moment to arrive first.
          await pause(300);
          const state = previewWatchRef.current;
          if (cycle > previewCycleSeenRef.current && state.ready && !state.compiling && !state.dirty && !state.conflict) {
            previewCycleSeenRef.current = cycle;
            compileTypst(currentMainRef.current);
          }
        } catch {
          if (controller.signal.aborted) return;
          await pause(3000);
        }
      }
    })();
    return () => controller.abort();
  }, [backendReady, compileTypst]);
  // Declared after currentMain because tinymist has to be told which file the
  // document is compiled from: a chapter checked on its own reports every
  // reference that lives in another file as missing.
  const tinymist = useTinymistDiagnostics(monaco, editorRef, activeTab?.path, activeTab?.content, currentMain);

  const [lastCompiledPath, setLastCompiledPath] = useState<string>('');

  // Remember how the tree was left — which folders stood open, and which file was
  // marked as the one to compile. Both used to live only in React state, so every
  // launch reopened the whole tree and quietly fell back to main.typ in the
  // preview however the user had set it.
  useEffect(() => {
    if (!booted) return;
    sessionRef.current.expandedDirs = [...expandedDirs];
    sessionRef.current.mainFile = mainOverride;
    scheduleSaveSession();
  }, [expandedDirs, mainOverride, booted]);

  // A folder that was open last time can come back from the walk unread, since the
  // walk stops short on big or unrelated directories. Read those once so the tree
  // really is as it was left instead of silently closed. Anything already read is
  // skipped inside expandTruncatedDir, so this settles after one pass.
  useEffect(() => {
    if (!booted) return;
    for (const path of expandedDirs) {
      if (findNode(fileTree, path)?.truncated) void expandTruncatedDir(path);
    }
  }, [fileTree, expandedDirs, booted]);

  // Record a version-history snapshot for one file. Called only on an explicit
  // save, so each entry is an intentional version the user chose to keep — not
  // one snapshot per second of compile-on-type. Skips a no-op save (unchanged
  // since the last snapshot) and keeps only the newest few per file, since each
  // entry holds a full copy of the document.
  const HISTORY_PER_FILE = 40;
  const snapshotHistory = useCallback((path: string, content: string, kind: HistoryEntry['kind'] = 'save') => {
    setHistory(prev => {
      const last = prev.filter(h => h.path === path).pop();
      if (last && last.content === content) return prev;
      const next = [...prev, { id: Math.random().toString(), timestamp: Date.now(), path, content, kind }];
      const seen: Record<string, number> = {};
      const kept: typeof next = [];
      for (let i = next.length - 1; i >= 0; i--) {
        const h = next[i];
        seen[h.path] = (seen[h.path] || 0) + 1;
        if (seen[h.path] <= HISTORY_PER_FILE) kept.push(h);
      }
      return kept.reverse();
    });
  }, []);

  // Versions outlive the app: read back when a project opens, and each new one
  // written as it is kept. Only the new ones are sent — the backend merges them
  // into what it has — so a save costs one copy of the document, not forty. The
  // hosted server declines, and there they last as long as the page, as they
  // always did.
  const historyWritten = useRef(new Set<string>());
  const historyRef = useRef(history);
  historyRef.current = history;
  const historyWorkspaceRef = useRef('');
  historyWorkspaceRef.current = workspaceRecoveryKey;
  // The project whose saved versions have been read. Until then nothing is
  // written, so nothing kept in the first moment after opening is taken for
  // the whole list.
  const [historyReadyFor, setHistoryReadyFor] = useState('');
  const historyReadyRef = useRef('');
  historyReadyRef.current = historyReadyFor;
  // Bumped when a project is (re)opened, so the same folder opened again reads
  // its versions back in rather than showing an empty list.
  const [historyEpoch, setHistoryEpoch] = useState(0);
  const writeNewHistory = useCallback((workspace: string, entries: HistoryEntry[]) => {
    const byPath = new Map<string, HistoryEntry[]>();
    for (const entry of entries) {
      if (historyWritten.current.has(entry.id)) continue;
      historyWritten.current.add(entry.id);
      byPath.set(entry.path, [...(byPath.get(entry.path) || []), entry]);
    }
    for (const [path, fresh] of byPath) {
      fetch(`${API}/history/versions`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace, path, entries: fresh }),
      }).then(r => { if (!r.ok && r.status !== 404) throw new Error(); })
        // Not kept: tried again with the next version of the file.
        .catch(() => { for (const entry of fresh) historyWritten.current.delete(entry.id); });
    }
  }, []);
  const flushHistory = () => {
    const workspace = historyWorkspaceRef.current;
    if (workspace && historyReadyRef.current === workspace) writeNewHistory(workspace, historyRef.current);
  };
  useEffect(() => {
    if (!workspaceRecoveryKey) return;
    setHistoryReadyFor('');
    let cancelled = false;
    fetch(`${API}/history/versions?workspace=${encodeURIComponent(workspaceRecoveryKey)}`)
      .then(r => (r.ok ? r.json() : []))
      .then((saved: HistoryEntry[]) => {
        if (cancelled || !Array.isArray(saved)) return;
        const valid = saved.filter(h => typeof h?.id === 'string' && typeof h?.path === 'string'
          && typeof h?.content === 'string' && Number.isFinite(h?.timestamp));
        for (const entry of valid) historyWritten.current.add(entry.id);
        const known = new Set(valid.map(v => v.id));
        // Whatever was kept this session before the list arrived stays too.
        setHistory(prev => [...valid, ...prev.filter(p => !known.has(p.id))]
          .sort((a, b) => a.timestamp - b.timestamp));
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setHistoryReadyFor(workspaceRecoveryKey); });
    return () => { cancelled = true; };
  }, [workspaceRecoveryKey, historyEpoch]);
  useEffect(() => {
    if (workspaceRecoveryKey && historyReadyFor === workspaceRecoveryKey) writeNewHistory(workspaceRecoveryKey, history);
  }, [history, workspaceRecoveryKey, historyReadyFor, writeNewHistory]);

  // A version on the timer the writer chose, for every open file that has
  // changed since the last tick — nothing is kept for a file left alone. Each
  // file is measured against its text when it was opened, and then against the
  // text at the last tick, so ten untouched tabs do not become ten versions.
  const tabsForHistory = useRef(tabs);
  tabsForHistory.current = tabs;
  const textAtLastTick = useRef(new Map<string, string>());
  useEffect(() => {
    const seen = textAtLastTick.current;
    const open = new Set<string>();
    for (const tab of tabs) {
      open.add(tab.path);
      if (!seen.has(tab.path)) seen.set(tab.path, tab.content);
    }
    for (const path of seen.keys()) if (!open.has(path)) seen.delete(path);
  }, [tabs]);
  useEffect(() => {
    if (!historyInterval) return;
    const timer = window.setInterval(() => {
      for (const tab of tabsForHistory.current) {
        if (!isProjectTextPath(tab.path) || tab.path.toLowerCase().endsWith('.excalidraw')) continue;
        if (textAtLastTick.current.get(tab.path) === tab.content) continue;
        textAtLastTick.current.set(tab.path, tab.content);
        snapshotHistory(tab.path, tab.content, 'auto');
      }
    }, historyInterval * 60_000);
    return () => window.clearInterval(timer);
  }, [historyInterval, snapshotHistory]);

  // If the user enabled WebDAV auto-sync, push the project on every save.
  const webdavAutoSync = useCallback(() => {
    if (localStorage.getItem('webdav_autosync') !== 'true') return;
    const url = localStorage.getItem('webdav_url');
    if (!url) return;
    fetch(`${API}/webdav/sync`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, username: localStorage.getItem('webdav_user') || '', password: localStorage.getItem('webdav_pass') || '', projectName })
    }).catch(() => {});
  }, [projectName]);

  // Points at the latest runNotebook (defined further down). Held in a ref so an
  // intentional save can trigger it without pulling it into save's dependencies.

  // The text of `path` as the editor holds it this instant, if it is the file
  // on screen.
  const liveText = useCallback((path: string): string | undefined => {
    const model = editorRef.current?.getModel?.();
    if (!model || model.uri?.path?.replace(/^\//, '') !== path.replace(/^\//, '')) return undefined;
    return model.getValue();
  }, []);

  const saveActiveFile = useCallback(async () => {
    if (!activeTab) return;
    // A whiteboard saves itself. Its editor holds the drawing; this tab's
    // content is only whatever was written the last time, because moving a shape
    // doesn't come back through React. Saving from here would write that stale
    // copy over the file — two writes racing on one Ctrl+S, and whichever landed
    // second decided both what was on disk and what each of them believed was
    // there. When they disagreed the next save failed its precondition and the
    // app reported the file as changed outside Hilbert. It could also lose the
    // drawing outright, by putting the older copy back.
    if (activeTab.path.toLowerCase().endsWith('.excalidraw')) {
      await whiteboardCommandsRef.current?.save();
      return;
    }
    const generation = projectGenerationRef.current;
    try {
      // What the editor holds right now. State hears of a keystroke a render
      // later, and Ctrl+S pressed straight after typing arrived before it did:
      // the save, and the version kept, were missing the last few characters.
      const tab = { ...activeTab, content: liveText(activeTab.path) ?? activeTab.content };
      const hash = await writeTab(tab);
      // Another project was opened while the write was out. The file is saved;
      // but a version kept now would be filed under the new project.
      if (projectGenerationRef.current !== generation) return;
      snapshotHistory(tab.path, tab.content);   // keep a version, this save only
      // The text itself is left alone. The write took a moment, and anything
      // typed during it is already in the editor and on its way into state;
      // putting the text from before the write back here would delete it.
      setTabs(prev => prev.map(t => t.path === tab.path ? { ...t, isDirty: t.content !== tab.content, diskHash: hash } : t));
      fetchTree();
      compileTypst(currentMain);
      webdavAutoSync();
    } catch (e) {
      if (e instanceof Error && e.message === 'external-conflict') return;
      notify(e instanceof Error ? e.message : 'Could not save the file.');
    }
  }, [activeTab, currentMain, compileTypst, snapshotHistory, webdavAutoSync, liveText]);

  // Move through the open files without reaching for the tab strip. Both read
  // the live refs rather than the rendered values, because the key handler is
  // installed once and would otherwise be looking at the first render's tabs.
  const stepTab = useCallback((delta: number) => {
    const open = tabsRef.current;
    if (open.length < 2) return;
    const at = open.findIndex(t => t.path === activeTabPathRef.current);
    const next = (((at < 0 ? 0 : at + delta) % open.length) + open.length) % open.length;
    setActiveTabPath(open[next].path);
  }, []);
  // ⌘9 means the last file, as it does in a browser, however many are open.
  const gotoTab = useCallback((n: number) => {
    const open = tabsRef.current;
    if (!open.length) return;
    setActiveTabPath(open[n >= 8 ? open.length - 1 : Math.min(n, open.length - 1)].path);
  }, []);

  // Global shortcuts. Routed through a ref so the handler never captures stale
  // state; ⌘S is intercepted so the browser "Save As" dialog never appears.
  // ⌘B/⌘I/⌘E only fire inside the code editor (they'd be rude in modal inputs);
  // the ⌘⇧ dialogs work anywhere except while typing in another field.
  const shortcutRef = useRef<Record<string, () => void>>({});
  shortcutRef.current = {
    'S-e': () => insertNumberedEquation(),
    'S-m': () => setShowMatrixStudio(true),
    'S-p': () => setShowSymbolPicker(true),
    'S-g': () => setShowEqGallery(true),
    'S-l': () => setShowFlowchart(true),
    'S-f': () => setShowFeynman(true),
    'S-k': () => setCodeRunner({ initialLang: 'python' }),
    'S-u': () => computeSelection(),
    'S-y': () => setShowHandwriting(true),
    'S-b': () => insertCodeBlock(),
    'S-h': () => insertHRule(),
    'S-t': () => insertTaggedComment(),
    'b': () => wrapSelection('*', '*'),
    'i': () => wrapSelection('_', '_'),
    'e': () => wrapSelection('$', '$'),
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      if (key === 's' && !e.shiftKey) { e.preventDefault(); saveActiveFile(); return; }
      if (key === 'k' && !e.shiftKey) { e.preventDefault(); setShowPalette(v => !v); return; }
      // Left alone, the webview prints the app window itself (issue #48).
      if (key === 'p' && !e.shiftKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); void printPreviewRef.current(); return; }
      // Switching files. Ctrl+Tab and Ctrl/⌘+PageUp/PageDown work everywhere;
      // ⌘⌥←/→ is the macOS habit. These have to beat Monaco, which takes Tab
      // for indentation, so they stop the event as well as consuming it. Not
      // while a dialog is up: changing the file underneath an open tool is
      // never what the key was meant for.
      const cycles = e.key === 'Tab' || e.key === 'PageUp' || e.key === 'PageDown'
        || (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'));
      const jumps = /^[1-9]$/.test(e.key) && !e.shiftKey && !e.altKey;
      if ((cycles || jumps) && !document.querySelector('.modal-overlay')) {
        e.preventDefault();
        e.stopPropagation();
        if (jumps) gotoTab(Number(e.key) - 1);
        else stepTab(e.key === 'PageUp' || e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey) ? -1 : 1);
        return;
      }
      if (key === 'n' && e.shiftKey) { e.preventDefault(); toggleNumberingRef.current(); return; }
      // Comment toggle, handled here rather than inside the editor. Monaco binds
      // it to the physical US slash key, so it never fires on a layout where "/"
      // needs a modifier (AZERTY, QWERTZ); matching the character the layout
      // actually produced does. This listener is on the window in the capture
      // phase, which is the only place that reliably beats Monaco's own — an
      // earlier attempt sat on the editor's DOM node, a child of the container
      // Monaco listens on, so both handlers ran and the second toggle undid the
      // first. Stopping the event here keeps the toggle to exactly one.
      if ((e.key === '/' || e.code === 'NumpadDivide') && !e.altKey) {
        if (!(e.target as HTMLElement)?.closest?.('.monaco-editor')) return;
        e.preventDefault();
        e.stopPropagation();
        toggleCommentRef.current();
        return;
      }
      const action = shortcutRef.current[`${e.shiftKey ? 'S-' : ''}${key}`];
      if (!action) return;
      const t = e.target as HTMLElement;
      const inMonaco = !!t.closest?.('.monaco-editor');
      const inField = !inMonaco && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (inField) return;                    // don't hijack typing in dialogs
      if (!e.shiftKey && !inMonaco) return;   // ⌘B/⌘I/⌘E are editor-only
      e.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [saveActiveFile]);

  useEffect(() => {
    if (!backendReady || !draftRecoveryReady) return;
    // A conflict dialog is a question waiting on an answer, and until it gets
    // one every save fails its precondition. Retrying on a timer just asks the
    // same failing question forever: nothing reaches the preview, saving looks
    // dead, and the status bar sits on "Compiling…" with no compile ever
    // actually being sent. Wait for the person to choose.
    if (externalConflict) return;
    const hasDirty = tabs.some(t => t.isDirty);
    if (hasDirty || currentMain !== lastCompiledPath) {
      const timeoutId = setTimeout(() => {
        compileTypst(currentMain);
        setLastCompiledPath(currentMain);
      }, hasDirty ? effectiveCompileDelay(compileDelay) : 50);
      return () => clearTimeout(timeoutId);
    }
  }, [backendReady, draftRecoveryReady, externalConflict, tabs, compileTypst, currentMain, lastCompiledPath, compileDelay]);

  // A failed network save leaves the tab dirty. That state used to remain
  // unchanged, so the normal change-driven autosave had nothing to wake it when
  // the hosted server returned. Retry only after an actual backend-reachability
  // failure, only while no compile is running, and never while a conflict waits
  // for a person's decision.
  useEffect(() => {
    const hasDirty = tabs.some(tab => tab.isDirty);
    const backendFailure = !!compileError && /couldn.t reach|failed to fetch|networkerror|load failed/i.test(compileError);
    if (!backendReady || !draftRecoveryReady || !hasDirty || !backendFailure || isCompiling || externalConflict) return;
    const timer = window.setTimeout(() => compileTypst(currentMain), 5000);
    return () => window.clearTimeout(timer);
  }, [backendReady, draftRecoveryReady, tabs, compileError, isCompiling, externalConflict, compileTypst, currentMain]);

  // Leaving the window, or closing it. Switching to another app writes the files
  // there and then rather than after the usual pause, so what is on disk is what
  // was last seen. Closing cannot wait for a save to be confirmed, so a copy of
  // anything still unsaved is sent on its way as the page goes, and the next
  // start puts it back.
  const leavingRef = useRef({ tabs, key: workspaceRecoveryKey, ready: draftRecoveryReady, main: currentMain, active: activeTabPath, canSave: false });
  leavingRef.current = { tabs, key: workspaceRecoveryKey, ready: draftRecoveryReady, main: currentMain, active: activeTabPath,
    // The same holds as for the save after a pause: not before the backend has
    // answered, and not while a question about a changed file waits on a reply.
    canSave: backendReady && !externalConflict };

  // Export reads the files from disk, so whatever is on screen is saved first.
  // When that cannot happen (a question about a changed file is waiting), the
  // export stops rather than quietly leaving the unsaved text out.
  const saveForExport = async () => {
    const { ready, canSave, tabs: open, active } = leavingRef.current;
    const unsaved = open.filter(tab => isProjectTextPath(tab.path))
      .map(tab => ({ tab, text: (tab.path === active ? liveText(tab.path) : undefined) ?? tab.content }))
      .filter(({ tab, text }) => tab.isDirty || text !== tab.content);
    if (!unsaved.length) return;
    if (!ready || !canSave) throw new Error('Some open files are not saved yet. Answer any question about a file changed outside Hilbert, then export again.');
    await Promise.all(unsaved.map(({ tab, text }) => writeTab({ ...tab, content: text })));
    // A newer save of the same file (the one when the window loses focus, say)
    // takes the place of ours in its queue, and ours then returns before that
    // one has written anything, and that one can still fail. Wait for the
    // queue to empty, then believe only what the file itself holds.
    for (const { tab } of unsaved) {
      for (let pending = savesInFlight.current.get(tab.path), n = 0; pending && n < 20; pending = savesInFlight.current.get(tab.path), n++) {
        await pending;
      }
    }
    for (const { tab, text } of unsaved) {
      const disk = await readFileState(tab.path);
      const now = (tab.path === leavingRef.current.active ? liveText(tab.path) : undefined)
        ?? tabsRef.current.find(t => t.path === tab.path)?.content;
      if (disk.content !== text && disk.content !== now) throw new Error(`Could not save ${tab.path}.`);
      setTabs(prev => prev.map(t => t.path === tab.path ? { ...t, isDirty: t.content !== disk.content, diskHash: disk.hash } : t));
    }
  };
  useEffect(() => {
    const saveNow = () => {
      const { ready, canSave, tabs: open, active, main } = leavingRef.current;
      if (!ready || !canSave) return;
      // Straight through each file's own save queue, not by way of a compile: a
      // compile already running would hold the save until it finished. The
      // text is the editor's own for the file on screen — state may not have
      // heard of the last keystrokes yet — and state is left to catch up by
      // itself, since writing an older copy into it is what reorders typing.
      const writes: Promise<unknown>[] = [];
      for (const tab of open) {
        if (!isProjectTextPath(tab.path)) continue;
        const text = (tab.path === active ? liveText(tab.path) : undefined) ?? tab.content;
        if (!tab.isDirty && text === tab.content) continue;
        writes.push(writeTab({ ...tab, content: text }).then(hash => {
          setTabs(prev => prev.map(t => t.path === tab.path ? { ...t, isDirty: t.content !== text, diskHash: hash } : t));
        }).catch(() => { /* the save after the next pause tries again */ }));
      }
      if (writes.length) void Promise.all(writes).then(() => compileTypst(main));
    };
    const onHidden = () => { if (document.visibilityState === 'hidden') saveNow(); };
    const onExit = () => {
      const { key, ready, tabs: open, active } = leavingRef.current;
      if (!key || !ready) return;
      for (const tab of open) {
        if (!isProjectTextPath(tab.path)) continue;
        const text = (tab.path === active ? liveText(tab.path) : undefined) ?? tab.content;
        if (!tab.isDirty && text === tab.content) continue;
        putEmergencyDraftOnExit(createEmergencyDraft(key, tab.path, text, tab.diskHash));
      }
    };
    window.addEventListener('blur', saveNow);
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onExit);
    window.addEventListener('beforeunload', onExit);
    return () => {
      window.removeEventListener('blur', saveNow);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onExit);
      window.removeEventListener('beforeunload', onExit);
    };
  }, [compileTypst, liveText]);

  // Recompile after a collaborator's change lands (see remoteApplyRev). Reads
  // the current main file fresh, so a late image or an edit to an included file
  // updates the preview without the joiner having to touch anything.
  useEffect(() => {
    if (!backendReady || !remoteApplyRev) return;
    const id = setTimeout(() => compileTypst(currentMain), 150);
    return () => clearTimeout(id);
  }, [remoteApplyRev, backendReady]);   // eslint-disable-line react-hooks/exhaustive-deps

  // Stable so @monaco-editor/react doesn't dispose+resubscribe the content
  // listener on every render; identity only changes when the active tab does.
  const handleEditorChange = useCallback((value: string | undefined) => {
    if (reconcilingRef.current) return;
    if (value !== undefined && activeTabPath) {
      const version = ++editorVersionRef.current;
      // The user is editing, so any cursor position still waiting to be restored
      // from the last session is stale — applying it now would move them
      // mid-keystroke, which is exactly the jump this used to cause.
      pendingCursorRef.current = null;
      editorTextRef.current = value;
      setTabs(prev => prev.map(t => t.path === activeTabPath
        ? { ...t, content: value, isDirty: true, editorVersion: version } : t));
    }
  }, [activeTabPath]);

  // Until the first successful compile of a session there is no "last good
  // preview", so an error on the very first build used to take over the whole
  // pane. The previous session's built PDF is still on disk — show that from
  // the start, and the error state stays a footnote under a visible document.
  useEffect(() => {
    if (!backendReady) return;
    (async () => {
      try {
        const r = await fetch(`${API}/preview/last`);
        if (!r.ok) return;
        const blob = await r.blob();
        if (!blob.size) return;
        const url = URL.createObjectURL(blob);
        // A compile may have finished while this fetch ran — its result wins.
        setPdfUrl(prev => { if (prev) { releaseLater(url); return prev; } return url; });
      } catch {}
    })();
  }, [backendReady]);

  useEffect(() => {
    if (!backendReady) return;
    let stopped = false;
    let checking = false;
    const checkOpenFiles = async () => {
      if (document.hidden || checking || stopped || projectSessionRef.current?.sync.applyingRemote) return;
      checking = true;
      try {
        // One batched request for every open text tab, instead of a request per
        // tab: the hashes come back together and only changed files are fetched.
        const watched = tabsRef.current.filter(t => /\.(typ|bib|txt|md|csv|json|ya?ml|toml|xml|tex|html|css|js)$/i.test(t.path));
        if (!watched.length) return;
        // Which save of each file this check started after. A save that starts
        // and finishes while the check is reading would otherwise go unseen: the
        // check would then apply the older copy it read, over the tab that save
        // had just written, and the newest typing would vanish from the editor.
        const savesAtStart = new Map(watched.map(t => [t.path, saveGeneration.current.get(t.path)]));
        const savedSince = (path: string) => saveGeneration.current.get(path) !== savesAtStart.get(path);
        let states: Record<string, string | null> = {};
        try {
          const r = await fetch(`${API}/workspace/files/state`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paths: watched.map(t => t.path) }),
          });
          if (!r.ok) return;
          states = (await r.json()).states || {};
        } catch { return; }
        for (const tab of watched) {
          if (projectSessionRef.current?.sync.applyingRemote) return;
          // A save of our own is on its way to this file. It reaches the disk
          // before its reply reaches us, so between those two moments the file
          // holds text we wrote while our note of what we wrote is still the
          // previous one — and reading it here would report our own save as an
          // outside edit. Leave the file to the next tick.
          if (savesInFlight.current.has(tab.path) || savedSince(tab.path)) continue;
          const hash = states[tab.path];
          const current = tabsRef.current.find(item => item.path === tab.path);
          if (!hash || stopped || !current || (current.diskHash && hash === current.diskHash)) continue;
          const disk = await readFileState(tab.path).catch(() => null);
          if (!disk?.hash || stopped) continue;
          // Re-read the tab: a keystroke may have landed during the fetch, and a
          // decision made on the stale snapshot could overwrite it. The updaters
          // below also skip dirty tabs for the same reason — a tab that turned
          // dirty mid-flight gets the conflict prompt on the next tick instead.
          const fresh = tabsRef.current.find(item => item.path === tab.path);
          if (!fresh || savesInFlight.current.has(tab.path) || savedSince(tab.path)) continue;
          // The batched hashes above are a screening pass, and a save of our own
          // can land between that request and this read. Judge the conflict on
          // what the file holds now: if it matches the tab's baseline, or the
          // last content this app wrote there, nothing outside Hilbert changed
          // it and there is nothing to resolve.
          if (disk.hash === fresh.diskHash) continue;
          const authored = lastWrittenRef.current.get(fresh.path);
          if (authored && disk.hash === authored.hash) {
            setTabs(prev => prev.map(item => item.path === fresh.path
              ? { ...item, diskHash: disk.hash } : item));
            continue;
          }
          if (!fresh.diskHash) {
            if (disk.content === fresh.content) {
              setTabs(prev => prev.map(item => item.path === fresh.path ? { ...item, diskHash: disk.hash } : item));
            } else if (fresh.isDirty) {
              resolveDiskChange(fresh, disk);
            } else {
              reloadFromDisk(fresh.path, disk);
            }
            continue;
          }
          if (fresh.isDirty) {
            resolveDiskChange(fresh, disk);
          } else {
            reloadFromDisk(fresh.path, disk);
          }
        }
      } finally {
        checking = false;
      }
    };
    const timer = window.setInterval(checkOpenFiles, 2000);
    const visible = () => { if (!document.hidden) void checkOpenFiles(); };
    document.addEventListener('visibilitychange', visible);
    checkOpenFiles();
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [backendReady]);

  const openFileRef = useRef<(path: string) => Promise<void>>(async () => {});
  
  // Opening a file reads it before showing it, and two files asked for in quick
  // succession come back in whichever order the two reads happen to take. The
  // file asked for last is the one wanted, however slow it is to read, or the
  // editor lands on a file nobody asked for — usually the larger, older one.
  // A read still on its way when the project is closed belongs to that project
  // and has no business opening a tab in the next one.
  const openTicketRef = useRef(0);
  const projectGenerationRef = useRef(0);

  // The live tab list, not this render's: the file tree is memoised and calls an
  // older copy of this function, whose `tabs` could still hold a tab closed since,
  // and then the file was made active without being opened ("No file selected").
  const openFile = async (path: string) => {
    const ticket = ++openTicketRef.current;
    const generation = projectGenerationRef.current;
    const ext = (path.split('.').pop() || '').toLowerCase();
    // Images and PDFs are binary: open them as a preview tab rather than reading
    // their bytes as text, which would fill the editor with garbage.
    if (IMG_EXT.includes(ext) || ext === 'pdf') {
      if (!tabsRef.current.find(t => t.path === path)) {
        setTabs(prev => prev.some(t => t.path === path) ? prev : markPinned([...prev, { path, content: '', isDirty: false }]));
      }
    } else {
      if (!tabsRef.current.find(t => t.path === path)) {
        try {
          const state = await readFileState(path);
          if (projectGenerationRef.current !== generation) return;
          setTabs(prev => prev.some(t => t.path === path) ? prev : markPinned([...prev, {
            path, content: state.content, isDirty: false, diskHash: state.hash,
          }]));
        } catch (e) {}
      }
    }

    if (projectGenerationRef.current !== generation || ticket !== openTicketRef.current) return;
    setActiveTabPath(path);
  };
  openFileRef.current = openFile;

  // Close several tabs at once (the tab menu's Close Others / to the Right). One
  // update, so the tab that becomes active is one that is still open.
  const closeTabs = (paths: string[], keepActive?: string) => {
    if (!paths.length) return;
    const gone = new Set(paths);
    if (tabsRef.current.some(t => gone.has(t.path) && t.pinned)) savePins(tabsRef.current.filter(t => !gone.has(t.path)));
    for (const path of paths) {
      modelLastUsedRef.current.delete(path);
      // Dispose the Monaco model for this file. @monaco-editor/react keeps every
      // model it creates in Monaco's global registry, so without this each
      // opened-then-closed file leaves a model holding the whole document behind —
      // a slow leak over a long editing session.
      if (monaco) {
        const model = monaco.editor.getModels().find(m => m.uri.path.replace(/^\//, '') === path);
        try { model?.dispose(); } catch {}
      }
    }
    setTabs(prev => {
      const newTabs = prev.filter(t => !gone.has(t.path));
      if (keepActive && newTabs.some(t => t.path === keepActive)) setActiveTabPath(keepActive);
      else if (gone.has(activeTabPath) && newTabs.length > 0) setActiveTabPath(newTabs[newTabs.length - 1].path);
      else if (newTabs.length === 0) setActiveTabPath('');
      return newTabs;
    });
  };
  const closeTab = (e: React.MouseEvent | null, path: string) => {
    e?.stopPropagation();
    closeTabs([path]);
  };
  // Issue #54: pin or unpin from the tab's right-click menu. Pinning moves the tab
  // to the end of the pinned group at the left; unpinning puts it just after it.
  const togglePin = (path: string) => {
    const next = orderPinned(tabsRef.current.map(t => (t.path === path ? { ...t, pinned: !t.pinned } : t)));
    setTabs(next);
    savePins(next);
  };

  const createNewFile = (basePath?: string | React.MouseEvent) => {
    const dir = typeof basePath === 'string' ? basePath : undefined;
    // Issue #49: Hilbert is a Typst editor, so a name typed with no extension gets .typ; the box (remembered)
    // keeps a name as typed, for the extensionless files common on Unix (Makefile, LICENSE).
    let addTyp = true;
    try { addTyp = localStorage.getItem('hilbert.newFileAddsTyp') !== 'off'; } catch { /* default on */ }
    setInputModal({
      title: 'New File',
      submitLabel: 'Create',
      fields: [
        { key: 'name', label: 'File name', default: dir ? `${dir}/` : '', placeholder: 'chapters/intro', hint: 'Use a slash for a subfolder, e.g. chapters/intro' },
        { key: 'addTyp', label: 'Add .typ when the name has no extension', type: 'checkbox', default: addTyp ? 'true' : 'false' },
      ],
      onSubmit: async (v) => {
        let name = (v.name || '').trim();
        if (!name || name.endsWith('/')) return;
        const wantTyp = v.addTyp !== 'false';
        try { localStorage.setItem('hilbert.newFileAddsTyp', wantTyp ? 'on' : 'off'); } catch { /* only a convenience */ }
        // An extension is a dot inside the last part of the path; a leading dot (.gitignore) counts as named.
        const base = name.slice(name.lastIndexOf('/') + 1);
        if (wantTyp && !base.includes('.')) name += '.typ';
        // Never over a file that is already there: that emptied it.
        const created = await fetch(`${API}/workspace/file?create=1&path=${encodeURIComponent(name)}`, { method: 'POST', body: '' });
        if (created.status === 409) { notify(`${name} already exists, so it was opened instead.`, 'info'); openFile(name); return; }
        await mirrorLocalPath(name, '', true);
        fetchTree();
        openFile(name);
      },
    });
  };

  // Ctrl/Cmd+P (issue #48): print the compiled PDF, not the app window.
  const printPreview = async () => {
    if (!pdfUrl) { notify('Nothing to print yet: the preview has not compiled.', 'info'); return; }
    notify('Preparing the pages to print…', 'info');
    try {
      const { printPdf } = await import('./printPdf');
      await printPdf(pdfUrl);
    } catch (error) {
      notify(`Could not print: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const printPreviewRef = useRef(printPreview);
  printPreviewRef.current = printPreview;

  const createNewFolder = (basePath?: string | React.MouseEvent) => {
    const dir = typeof basePath === 'string' ? basePath : undefined;
    setInputModal({
      title: 'New Folder',
      submitLabel: 'Create',
      fields: [{ key: 'name', label: 'Folder name', default: dir ? `${dir}/` : '', placeholder: 'images', hint: 'Use a slash for nested folders, e.g. assets/figures' }],
      onSubmit: async (v) => {
        const name = (v.name || '').trim().replace(/\/+$/, '');
        if (!name) return;
        await fetch(`${API}/workspace/mkdir?path=${encodeURIComponent(name)}`, { method: 'POST' });
        fetchTree();
      },
    });
  };

  const handleNodeClick = (e: React.MouseEvent, path: string, isDir: boolean) => {
    if (e && e.stopPropagation) e.stopPropagation();
    if (renamingPath === path) return;
    const treeEl = document.querySelector('.file-tree') as HTMLElement;
    if (treeEl) treeEl.focus();
    
    if (e && (e.ctrlKey || e.metaKey)) {
      setSelectedPaths(prev => prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path]);
      setLastSelectedPath(path);
    } else if (e.shiftKey && lastSelectedPath) {
      const elements = Array.from(document.querySelectorAll('.tree-node [data-path]'));
      const paths = elements.map(el => el.getAttribute('data-path') as string);
      const startIdx = paths.indexOf(lastSelectedPath);
      const endIdx = paths.indexOf(path);
      if (startIdx !== -1 && endIdx !== -1) {
        const min = Math.min(startIdx, endIdx);
        const max = Math.max(startIdx, endIdx);
        const range = paths.slice(min, max + 1);
        setSelectedPaths(prev => Array.from(new Set([...prev, ...range])));
      }
    } else {
      setSelectedPaths([path]);
      setLastSelectedPath(path);
      if (!isDir) openFile(path);
    }
  };

  const handleNodeContextMenu = (e: React.MouseEvent, node: FileNode, type: 'file' | 'folder') => {
    e.preventDefault();
    e.stopPropagation();
    setActiveMenu(null);
    setEditorMenu(null);
    if (!selectedPaths.includes(node.path)) {
      setSelectedPaths([node.path]);
      setLastSelectedPath(node.path);
    }
    setContextMenu({ x: e.clientX, y: e.clientY, node, type });
  };

  const findTreeNode = (path: string, nodes: FileNode[] = fileTree): FileNode | null => {
    for (const node of nodes) {
      if (node.path === path) return node;
      if (node.children) {
        const found = findTreeNode(path, node.children);
        if (found) return found;
      }
    }
    return null;
  };

  const stageFileClipboard = (type: 'copy' | 'cut') => {
    // If both a folder and something inside it are selected, copying the folder
    // already includes the child. Staging both produces a duplicate request and
    // can make a successful multi-item operation look half-failed.
    const roots = selectedPaths.filter(path =>
      !selectedPaths.some(other => other !== path && path.startsWith(other + '/')));
    const entries = roots.map(path => ({ path, isDir: findTreeNode(path)?.type === 'directory' }));
    if (entries.length) setFileClipboard({ entries, type });
  };

  const copiedEntryName = (name: string, isDir: boolean, attempt: number) => {
    const dot = isDir ? -1 : name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    return `${stem}_copy${attempt > 1 ? `_${attempt}` : ''}${ext}`;
  };

  const pasteFileClipboard = async (targetDir: string) => {
    const staged = fileClipboard;
    if (!staged?.entries.length) return;
    const failed: typeof staged.entries = [];
    const pasted: string[] = [];

    for (const entry of staged.entries) {
      if (entry.isDir && (targetDir === entry.path || targetDir.startsWith(entry.path + '/'))) {
        notify(`Cannot ${staged.type} “${entry.path}” inside itself.`);
        failed.push(entry);
        continue;
      }

      const name = entry.path.split('/').pop() || '';
      const destination = (candidate: string) => targetDir ? `${targetDir}/${candidate}` : candidate;
      let toPath = destination(name);
      let response: Response | null = null;
      let copyAttempt = toPath === entry.path ? 1 : 0;

      // Copying beside the source should create a sibling rather than asking
      // the backend to overwrite the source. A pre-existing name gets the same
      // bounded, deterministic treatment. Cut keeps collision semantics strict:
      // silently renaming a move would be surprising.
      for (;;) {
        if (copyAttempt > 0) {
          if (staged.type !== 'copy' || copyAttempt > 100) break;
          toPath = destination(copiedEntryName(name, entry.isDir, copyAttempt));
        }
        response = await fetch(`${API}/workspace/${staged.type === 'cut' ? 'rename' : 'copy'}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: entry.path, to: toPath }),
        }).catch(() => null);
        if (!response) break;
        if (response.ok || response.status !== 409) break;
        copyAttempt++;
      }

      if (!response?.ok) {
        const detail = await response?.json().catch(() => ({}));
        notify(`Could not ${staged.type} “${entry.path}”: ${detail?.error || 'destination unavailable'}`);
        failed.push(entry);
        continue;
      }

      if (staged.type === 'cut') {
        await mirrorLocalRename(entry.path, toPath);
        setTabs(prev => prev.map(tab => {
          if (tab.path === entry.path) return { ...tab, path: toPath };
          if (tab.path.startsWith(entry.path + '/')) return { ...tab, path: toPath + tab.path.slice(entry.path.length) };
          return tab;
        }));
        if (activeTabPath === entry.path) setActiveTabPath(toPath);
        else if (activeTabPath.startsWith(entry.path + '/')) setActiveTabPath(toPath + activeTabPath.slice(entry.path.length));
      } else {
        await mirrorLocalCopy(entry.path, toPath);
      }
      pasted.push(toPath);
    }

    if (staged.type === 'cut') setFileClipboard(failed.length ? { ...staged, entries: failed } : null);
    if (pasted.length) {
      setSelectedPaths(pasted);
      setLastSelectedPath(pasted[pasted.length - 1]);
    }
    fetchTree();
  };

  const handleDragStart = (e: React.DragEvent, path: string) => {
    e.stopPropagation();
    const dragPaths = selectedPaths.includes(path) ? selectedPaths : [path];
    e.dataTransfer.setData('text/plain', JSON.stringify(dragPaths));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleFileTreeKeyDown = async (e: React.KeyboardEvent) => {
    const pasteShortcut = e.key.toLowerCase() === 'v' && (e.metaKey || e.ctrlKey);
    if (selectedPaths.length === 0 && !pasteShortcut) return;

    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      await trashFromTree(selectedPaths);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleRename();
    } else if (e.key.toLowerCase() === 'c' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      stageFileClipboard('copy');
    } else if (e.key.toLowerCase() === 'x' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      stageFileClipboard('cut');
    } else if (e.key.toLowerCase() === 'v' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (!fileClipboard) return;
      // Paste into the first selected folder, or the parent of the first selected file
      let targetDir = '';
      if (selectedPaths.length > 0) {
        const first = selectedPaths[0];
        const isSelectedDir = findTreeNode(first)?.type === 'directory';
        targetDir = isSelectedDir ? first : (first.includes('/') ? first.substring(0, first.lastIndexOf('/')) : '');
      }
      await pasteFileClipboard(targetDir);
    }
  };

  // Dragging OS files in reads as a "copy"; dragging tree nodes around is a "move".
  const dropEffectFor = (e: React.DragEvent) =>
    Array.from(e.dataTransfer.types).includes('Files') ? 'copy' : 'move';

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = dropEffectFor(e);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = dropEffectFor(e);
  };

  const handleDrop = async (e: React.DragEvent, targetDir: string) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      // 1. Handle OS file drops (uploads). Some webviews (notably macOS WKWebView)
      // populate dataTransfer.items but leave dataTransfer.files empty for
      // non-image files, so gather from both and de-dupe by name+size.
      const dropped: File[] = [];
      if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
        for (const it of Array.from(e.dataTransfer.items)) {
          if (it.kind === 'file') { const f = it.getAsFile(); if (f) dropped.push(f); }
        }
      }
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        for (const f of Array.from(e.dataTransfer.files)) {
          if (!dropped.some(d => d.name === f.name && d.size === f.size)) dropped.push(f);
        }
      }
      if (dropped.length > 0) {
        const files = dropped;
        for (const file of files) {
          const wanted = targetDir ? `${targetDir}/${file.name}` : file.name;
          const arrayBuffer = await file.arrayBuffer();
          // A file dropped in never replaces one already there: it gets a free
          // name next to it instead.
          const response = await fetch(`${API}/workspace/upload?unique=1&path=${encodeURIComponent(wanted)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: arrayBuffer
          });
          const placed = response.ok ? ((await response.json().catch(() => ({}))).path || wanted) : null;
          if (!placed) { notify(`Could not add ${file.name}.`); continue; }
          if (placed !== wanted) notify(`${file.name} was already there, so the new one is ${placed.split('/').pop()}.`, 'info');
          await mirrorLocalPath(placed);
        }
        fetchTree();
        return;
      }

      // 2. Handle Internal File tree drag and drop
      const data = e.dataTransfer.getData('text/plain');
      if (!data) return;
      const pathsToMove: string[] = JSON.parse(data);
      let successCount = 0;
      for (const p of pathsToMove) {
        if (p === targetDir || targetDir.startsWith(p + '/')) continue;
        const filename = p.split('/').pop() || '';
        const newPath = targetDir ? `${targetDir}/${filename}` : filename;
        if (p !== newPath) {
          const res = await fetch(`${API}/workspace/rename`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: p, to: newPath })
          });
          if (res.ok) {
            await mirrorLocalRename(p, newPath);
            moveViews(p, newPath);
            successCount++;
            setTabs(prev => prev.map(t => {
              if (t.path === p) return { ...t, path: newPath };
              if (t.path.startsWith(p + '/')) return { ...t, path: newPath + t.path.substring(p.length) };
              return t;
            }));
            if (activeTabPath === p) setActiveTabPath(newPath);
            else if (activeTabPath.startsWith(p + '/')) setActiveTabPath(newPath + activeTabPath.substring(p.length));
          } else {
            const err = await res.json();
            notify(`Failed to move ${p}: ${err.error || 'Unknown error'}`);
          }
        }
      }
      if (successCount > 0) setSelectedPaths([]);
      fetchTree();
    } catch (err: any) {
      notify(`Drag and drop failed: ${err.message || err}`);
    }
  };

  const handleRename = (node?: FileNode) => {
    const paths = node && !selectedPaths.includes(node.path) ? [node.path] : (selectedPaths.length > 0 ? selectedPaths : (node ? [node.path] : []));
    if (paths.length === 0) return;
    if (paths.length === 1) {
      const p = paths[0];
      setRenamingPath(p);
      setRenameValue(p.split('/').pop() || '');
    } else {
      setInputModal({
        title: `Rename ${paths.length} items`,
        submitLabel: 'Rename',
        fields: [{ key: 'pattern', label: 'Name pattern', default: 'file_#', hint: '# is replaced by a number (1, 2, 3, …); the extension is kept' }],
        onSubmit: async (v) => {
          const pattern = (v.pattern || '').trim();
          if (!pattern) return;
          let i = 1;
          for (const p of paths) {
            const parent = p.includes('/') ? p.substring(0, p.lastIndexOf('/')) : '';
            const originalName = p.split('/').pop() || '';
            const match = originalName.match(/(\.[^.]+)$/);
            const ext = match ? match[1] : '';
            let newName = pattern.replace('#', String(i++));
            if (ext && !newName.endsWith(ext)) newName += ext;
            const newPath = parent ? `${parent}/${newName}` : newName;
            const response = await fetch(`${API}/workspace/rename`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: p, to: newPath })
            });
            if (response.ok) await mirrorLocalRename(p, newPath);
          }
          fetchTree();
        },
      });
    }
  };

  const commitRename = async (node: FileNode, newName: string) => {
    setRenamingPath(null);
    if (!newName || newName === node.name) return;
    const parentPath = node.path.includes('/') ? node.path.substring(0, node.path.lastIndexOf('/')) : '';
    const newPath = parentPath ? `${parentPath}/${newName}` : newName;
    try {
      const res = await fetch(`${API}/workspace/rename`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: node.path, to: newPath })
      });
      if (!res.ok) throw new Error('Rename failed');
      await mirrorLocalRename(node.path, newPath);
      moveViews(node.path, newPath);
      if (node.type === 'file') {
        setTabs(prev => prev.map(t => t.path === node.path ? { ...t, path: newPath } : t));
        if (activeTabPath === node.path) setActiveTabPath(newPath);
      } else {
        setTabs(prev => prev.map(t => t.path.startsWith(node.path + '/') ? { ...t, path: newPath + t.path.substring(node.path.length) } : t));
        if (activeTabPath.startsWith(node.path + '/')) setActiveTabPath(newPath + activeTabPath.substring(node.path.length));
      }
      fetchTree();
    } catch {}
  };

  // Delete in the file tree moves things to the Trash (issue #42). The tree is
  // the folder on disk, not a list of names, so the question says that plainly
  // and points to Close Folder for someone who only wants the list gone.
  const trashFromTree = async (chosen: string[]) => {
    // A folder takes what is inside it along, so a file chosen inside a chosen
    // folder is not sent on its own as well.
    const paths = chosen.filter(p => !chosen.some(q => q !== p && p.startsWith(q + '/')));
    if (!paths.length) return;
    const one = paths.length === 1;
    const what = one ? `“${paths[0].split('/').pop()}”` : `${paths.length} items`;
    const message = `Move ${what} to the Trash?\n\n`
      + `This takes ${one ? 'it' : 'them'} out of the folder on your disk, not only out of this list. `
      + `Folders go with everything inside them. You can get ${one ? 'it' : 'them'} back from the Trash `
      + `(the Recycle Bin on Windows).\n\nTo clear the list without deleting anything, use File → Close Folder.`;
    if (!await confirmDialog(message, { danger: true, confirmLabel: 'Move to Trash' })) return;
    const moved: string[] = [], failed: string[] = [];
    let intoProject = false;
    for (const path of paths) {
      try {
        const response = await fetch(`${API}/workspace/file?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) { failed.push(path); continue; }
        moved.push(path);
        if (data.trash === 'project') intoProject = true;
        mirrorLocalDelete(path);
      } catch { failed.push(path); }
    }
    const gone = (path: string) => moved.some(p => path === p || path.startsWith(p + '/'));
    setTabs(prev => {
      const remaining = prev.filter(t => !gone(t.path));
      if (gone(activeTabPath)) setActiveTabPath(remaining.length ? remaining[remaining.length - 1].path : '');
      return remaining;
    });
    setSelectedPaths([]);
    fetchTree();
    if (failed.length) notify(`Could not move ${failed.length === 1 ? `“${failed[0].split('/').pop()}”` : `${failed.length} items`} to the Trash, so ${failed.length === 1 ? 'it was' : 'they were'} not deleted.`);
    else if (intoProject) notify(`Moved ${what} to the project's .hilbert/trash folder, since there is no Trash to use here.`, 'info');
    else notify(`Moved ${what} to the Trash.`, 'info');
  };
  const deleteEntry = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    e.stopPropagation();
    void trashFromTree([path]);
  };

  // A file brought in from outside the project never quietly replaces one that
  // is already there. 'ask' offers to replace it, the old one going to the
  // Trash first; 'keepBoth' puts the new one under a free name beside it.
  // Gives the path written, or null when nothing was.
  const placeNewFile = async (path: string, body: string | ArrayBuffer, mode: 'ask' | 'keepBoth' = 'ask'): Promise<string | null> => {
    const write = (query: string) => fetch(`${API}/workspace/upload?${query}&path=${encodeURIComponent(path)}`,
      { method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' } });
    if (mode === 'keepBoth') {
      const response = await write('unique=1');
      return response.ok ? ((await response.json().catch(() => ({}))).path || path) : null;
    }
    const first = await write('create=1');
    if (first.ok) return path;
    if (first.status !== 409) return null;
    // The same text already there (a diagram's data file saved again): nothing to ask.
    if (typeof body === 'string') {
      const there = await fetch(`${API}/workspace/raw?path=${encodeURIComponent(path)}`).then(r => r.ok ? r.text() : null).catch(() => null);
      if (there === body) return path;
    }
    if (!await confirmDialog(`${path} is already in the project. Replace it?\n\nThe one there now goes to the Trash (the Recycle Bin on Windows), so you can get it back.`, { danger: true, confirmLabel: 'Replace' })) return null;
    const trashed = await fetch(`${API}/workspace/file?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
    if (!trashed.ok) { notify(`Could not move the old ${path} to the Trash, so it was not replaced.`); return null; }
    mirrorLocalDelete(path);
    return (await write('create=1')).ok ? path : null;
  };

  const handleDuplicate = async (node?: FileNode) => {
    const pathsToCopy = node && !selectedPaths.includes(node.path) ? [node.path] : selectedPaths;
    if (pathsToCopy.length === 0) return;
    if (pathsToCopy.length === 1) {
      const path = pathsToCopy[0];
      const match = path.match(/^(.*?)(\.[^.]+)?$/);
      const suggested = `${match?.[1]}_copy${match?.[2] || ''}`;
      setInputModal({
        title: `Duplicate ${path.split('/').pop()}`,
        submitLabel: 'Duplicate',
        fields: [{ key: 'name', label: 'New name', default: suggested }],
        onSubmit: async (v) => {
          const newName = (v.name || '').trim();
          if (!newName || newName === path) return;
          try {
            const response = await fetch(`${API}/workspace/copy`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ from: path, to: newName })
            });
            if (response.ok) await mirrorLocalCopy(path, newName);
            fetchTree();
          } catch {}
        },
      });
    } else {
      for (const p of pathsToCopy) {
        const match = p.match(/^(.*?)(\.[^.]+)?$/);
        const newPath = `${match?.[1]}_copy${match?.[2] || ''}`;
        const response = await fetch(`${API}/workspace/copy`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: p, to: newPath }) });
        if (response.ok) await mirrorLocalCopy(p, newPath);
      }
      fetchTree();
    }
  };
  // Upload any file (images included) into the workspace, optionally into a folder.
  const uploadAsset = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.onchange = () => {
      const files = Array.from(input.files || []);
      if (!files.length) return;
      // Images belong with the other assets by default; source files, data and
      // everything else go to the project root unless the user says otherwise.
      const allImages = files.every(f => IMG_EXT.includes((f.name.split('.').pop() || '').toLowerCase()));
      const label = files.length === 1 ? `Upload ${files[0].name}` : `Upload ${files.length} files`;
      setInputModal({
        title: label,
        submitLabel: 'Upload',
        fields: [{ key: 'folder', label: 'Destination folder', default: allImages ? 'images' : '', placeholder: '(project root)', hint: 'Leave blank to upload into the project root' }],
        onSubmit: async (v) => {
          const folder = (v.folder || '').trim().replace(/^\/+|\/+$/g, '');
          const placed: string[] = [];
          for (const file of files) {
            const path = await placeNewFile(folder ? `${folder}/${file.name}` : file.name, await file.arrayBuffer());
            if (!path) continue;
            placed.push(path);
            await mirrorLocalPath(path);
          }
          await fetchTree();
          if (files.length === 1 && placed.length === 1) {
            const file = files[0];
            const path = placed[0];
            const ext = (file.name.split('.').pop() || '').toLowerCase();
            if (IMG_EXT.includes(ext)) insertCode(`\n#figure(\n  image("${path}", width: 80%),\n  caption: [],\n)\n`);
          }
        },
      });
    };
    input.click();
  };

  // Read the family name out of a .ttf/.otf name table so we can pre-fill the
  // #set text(font: …) call — Typst matches fonts by their internal family name,
  // which often differs from the file name.
  const readFontFamily = (buf: ArrayBuffer): string | null => {
    try {
      const dv = new DataView(buf);
      const numTables = dv.getUint16(4);
      let nameOff = -1;
      for (let i = 0; i < numTables; i++) {
        const rec = 12 + i * 16;
        const tag = String.fromCharCode(dv.getUint8(rec), dv.getUint8(rec + 1), dv.getUint8(rec + 2), dv.getUint8(rec + 3));
        if (tag === 'name') { nameOff = dv.getUint32(rec + 8); break; }
      }
      if (nameOff < 0) return null;
      const count = dv.getUint16(nameOff + 2);
      const strOff = nameOff + dv.getUint16(nameOff + 4);
      let best: string | null = null, bestScore = -1;
      for (let i = 0; i < count; i++) {
        const r = nameOff + 6 + i * 12;
        const platformID = dv.getUint16(r), nameID = dv.getUint16(r + 6);
        const len = dv.getUint16(r + 8), off = dv.getUint16(r + 10);
        if (nameID !== 1 && nameID !== 16) continue;
        const start = strOff + off; let s = '';
        if (platformID === 3 || platformID === 0) { for (let j = 0; j < len; j += 2) s += String.fromCharCode(dv.getUint16(start + j)); }
        else { for (let j = 0; j < len; j++) s += String.fromCharCode(dv.getUint8(start + j)); }
        s = s.replace(/\0/g, '').trim();
        if (!s) continue;
        const score = (nameID === 16 ? 2 : 1) + (platformID === 3 ? 0.5 : 0);
        if (score > bestScore) { bestScore = score; best = s; }
      }
      return best;
    } catch { return null; }
  };

  // Set (or replace) the document font in the first `#set text(font: …)` rule,
  // inserting one near the top if none exists yet.
  const applyDocumentFont = (fam: string) => {
    const editor = editorRef.current, model = editor?.getModel();
    if (!editor || !model || !fam) return;
    const text = model.getValue();
    const m = text.match(/#set\s+text\([^)]*\bfont:\s*"[^"]*"/);
    if (m) {
      const start = text.indexOf(m[0]);
      const newStr = m[0].replace(/font:\s*"[^"]*"/, `font: "${fam}"`);
      const from = model.getPositionAt(start), to = model.getPositionAt(start + m[0].length);
      editor.executeEdits('font', [{ range: { startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: to.lineNumber, endColumn: to.column } as any, text: newStr, forceMoveMarkers: true }]);
      editor.focus();
    } else {
      insertAtTop(`#set text(font: "${fam}")\n`);
    }
  };

  // Import a .ttf/.otf into <workspace>/fonts and point the document at it.
  const importFont = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ttf,.otf';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const buf = await file.arrayBuffer();
      const detected = readFontFamily(buf) || file.name.replace(/\.(ttf|otf)$/i, '');
      const fontPath = await placeNewFile('fonts/' + file.name, buf);
      if (!fontPath) return;
      await mirrorLocalPath(fontPath);
      await fetchTree();
      setInputModal({
        title: 'Import Font',
        submitLabel: 'Use font',
        fields: [{ key: 'family', label: 'Font family name', default: detected, hint: 'Auto-detected from the file — edit if needed. Used in #set text(font: "…")' }],
        onSubmit: (v) => { if (v.family && v.family.trim()) applyDocumentFont(v.family.trim()); },
      });
    };
    input.click();
  };

  // Open a text file from disk into the workspace and a new tab.
  const openFromDisk = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.typ,.bib,.txt,.md,.csv,.json,.yml,.yaml,.tex';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const text = await file.text();
      // Brought in beside any file of the same name, never over it.
      const name = await placeNewFile(file.name, text, 'keepBoth');
      if (!name) { notify(`Could not add ${file.name} to the project.`); return; }
      if (name !== file.name) notify(`${file.name} is already in the project, so this one is ${name}.`, 'info');
      await mirrorLocalPath(name, text, true);
      await fetchTree();
      setTabs(prev => prev.find(t => t.path === name)
        ? prev.map(t => t.path === name ? { ...t, content: text, isDirty: false } : t)
        : [...prev, { path: name, content: text, isDirty: false }]);
      setActiveTabPath(name);
    };
    input.click();
  };

  // Import an entire folder (with subfolders) from disk into the workspace.
  const openFolderFromDisk = () => {
    const input = document.createElement('input');
    input.type = 'file';
    (input as any).webkitdirectory = true;
    input.multiple = true;
    input.onchange = async () => {
      const files = Array.from(input.files || []);
      if (!files.length) return;
      if (files.length > 400 && !await confirmDialog(`Import ${files.length} files? This may take a moment.`, { confirmLabel: 'Import' })) return;
      const TEXT_EXT = ['typ', 'bib', 'txt', 'md', 'csv', 'json', 'yml', 'yaml', 'toml', 'xml', 'tex', 'html', 'css', 'js'];
      let renamed = 0;
      for (const f of files) {
        const rel = (f as any).webkitRelativePath || f.name;
        if (rel.includes('/.') || rel.includes('node_modules/')) continue;
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        // Beside any file of the same name, never over it.
        if (TEXT_EXT.includes(ext)) {
          const text = await f.text();
          const placed = await placeNewFile(rel, text, 'keepBoth');
          if (placed) { await mirrorLocalPath(placed, text, true); if (placed !== rel) renamed++; }
        } else {
          const placed = await placeNewFile(rel, await f.arrayBuffer(), 'keepBoth');
          if (placed) { await mirrorLocalPath(placed); if (placed !== rel) renamed++; }
        }
      }
      if (renamed) notify(`${renamed} file${renamed === 1 ? ' was' : 's were'} already in the project, so the imported ${renamed === 1 ? 'one has' : 'ones have'} new names beside them.`, 'info');
      await fetchTree();
    };
    input.click();
  };

  // Find a sensible file to open in a freshly-opened folder (prefer main.typ,
  // then any .typ, searching nested folders last).
  const findFirstTyp = (nodes: FileNode[]): string | null => {
    const main = nodes.find(n => n.type === 'file' && n.name === 'main.typ');
    if (main) return main.path;
    const anyTyp = nodes.find(n => n.type === 'file' && n.name.endsWith('.typ'));
    if (anyTyp) return anyTyp.path;
    for (const n of nodes) if (n.type === 'directory' && n.children) { const r = findFirstTyp(n.children); if (r) return r; }
    return null;
  };

  // After the workspace contents change (root switch or import), reload the tree,
  // reset the editor, name the project after the folder, and open a starter file.
  const loadWorkspace = async (projectDisplayName?: string) => {
    // Whatever the last project was still reading, it is not wanted here.
    projectGenerationRef.current++;
    openTicketRef.current++;
    compileQueueRef.current?.cancelPending();
    compileAbortRef.current?.abort();
    setTabs([]);
    setActiveTabPath('');
    // Fold state, the chosen main file and the record of which folders have been
    // read all describe the project being left, and paths in the new one can
    // collide with them.
    setExpandedDirs(new Set());
    setMainOverride(null);
    setRestoredPdfView(undefined);
    pendingTreeRestoreRef.current = { scrollTop: 0, attempts: 0 };
    delete sessionRef.current.pdfView;
    sessionRef.current.treeScrollTop = 0;
    loadedDirsRef.current.clear();
    // Versions kept in the old project but not yet written go out now, under
    // the old project's name, before its list is cleared.
    flushHistory();
    setHistory([]);
    setHistoryEpoch(n => n + 1);
    setErrorLogs(null);
    setPdfUrl(prev => { if (prev) releaseLater(prev); return null; });
    setPdfMain(null);
    if (projectDisplayName) setProjectName(projectDisplayName);
    const tree: FileNode[] = await (await fetch(`${API}/workspace`)).json();
    setFileTree(tree);
    // Monaco keeps one model per path. A new project whose filenames match the old
    // one's (main.typ, nearly always) would otherwise land on the previous
    // document's model — carrying its undo history across projects. The tabs were
    // cleared above, so the editor is detached and these are safe to drop.
    monaco?.editor.getModels().forEach(m => m.dispose());
    // Open a starter file directly (don't route through openFile, whose closure
    // still holds the pre-switch tab list).
    // The project's pinned tabs come back with it (issue #54).
    const generation = projectGenerationRef.current;
    const first = findFirstTyp(tree);
    const wanted = [...pinnedPaths(projectViews(), viewKey())];
    if (first && !wanted.includes(first)) wanted.push(first);
    const opened: Tab[] = [];
    for (const path of wanted) {
      const ext = (path.split('.').pop() || '').toLowerCase();
      if (IMG_EXT.includes(ext) || ext === 'pdf') { opened.push({ path, content: '', isDirty: false }); continue; }
      try {
        const r = await fetch(`${API}/workspace/file?path=${encodeURIComponent(path)}`);
        if (r.ok) opened.push({ path, content: await r.text(), isDirty: false });
      } catch { /* a pinned file that is gone stays closed */ }
    }
    if (projectGenerationRef.current !== generation || !opened.length) return;
    setTabs(markPinned(opened));
    setActiveTabPath(first && opened.some(t => t.path === first) ? first : opened[0].path);
  };

  // Reopen the tabs saved in the last session, restoring the active tab and cursor.
  // Returns false if nothing could be reopened (e.g. the files were deleted), so the
  // caller can fall back to the default startup.
  const restoreTabsFromSession = async (sess: any): Promise<boolean> => {
    const paths: string[] = Array.isArray(sess.openPaths) ? sess.openPaths : [];
    const loaded: Tab[] = [];
    for (const p of paths) {
      const ext = (p.split('.').pop() || '').toLowerCase();
      if (IMG_EXT.includes(ext) || ext === 'pdf') { loaded.push({ path: p, content: '', isDirty: false }); continue; }
      try {
        const r = await fetch(`${API}/workspace/file?path=${encodeURIComponent(p)}`);
        if (r.ok) loaded.push({ path: p, content: await r.text(), isDirty: false });
      } catch {}
    }
    // The reads take time, and a file opened from outside meanwhile wins.
    if (startupRestoredRef.current.overtaken) return true;
    if (!loaded.length) return false;
    setTabs(markPinned(loaded));
    const active = loaded.find(t => t.path === sess.activePath) ? sess.activePath : loaded[loaded.length - 1].path;
    setActiveTabPath(active);
    if (sess.cursor) pendingCursorRef.current = { path: active, line: sess.cursor.line, column: sess.cursor.column, scrollTop: sess.scrollTop };
    return true;
  };

  // The fresh-start document: an unsaved main.typ holding the starter template.
  // Set as the *initial* content of its model, so undo has nothing behind it.
  const seedDefaultTab = () => {
    setTabs([{ path: 'main.typ', content: DEFAULT_CODE, isDirty: true }]);
    setActiveTabPath('main.typ');
  };

  // With no session to restore, open the workspace's existing main.typ (clean,
  // with its disk hash) rather than seeding the starter template over it — a
  // dirty template would otherwise read as an external change against the file
  // already on disk. Only a workspace without a main.typ gets the template.
  const openEntryOrSeed = async (stillWanted: () => boolean = () => true) => {
    try {
      const disk = await readFileState('main.typ');
      if (!stillWanted()) return;
      if (disk.hash) {
        setTabs([{ path: 'main.typ', content: disk.content, isDirty: false, diskHash: disk.hash }]);
        setActiveTabPath('main.typ');
        return;
      }
    } catch {}
    if (stillWanted()) seedDefaultTab();
  };

  // On launch, switch to the previous folder and reopen its tabs. The guarded
  // backend endpoint handles native paths in both the Tauri webview and browser
  // frontend, so this must not depend on an injected window.desktop helper.
  const restoreSessionOrDefault = async () => {
    // How many handed-over files had opened when the restore began; the
    // backend refuses its project switch once that has changed.
    let handed: number | undefined;
    try {
      const peek = await (await fetch(`${API}/app/pending-open?peek=1`)).json();
      if (Number.isFinite(peek?.handed)) handed = peek.handed;
    } catch {}
    let sess: any = null;
    try { sess = await (await fetch(`${API}/session`)).json(); } catch {}
    // Slow enough that a file handed over by the system opened first: that file
    // is what the writer asked for, and the old project must not replace it.
    const overtaken = () => startupRestoredRef.current.overtaken;
    if (overtaken()) { setBooted(true); return; }
    // Before the tabs, and whether or not any of them can be reopened: the fold
    // state and the chosen main file belong to the project, not to the tabs.
    if (sess) {
      sessionRef.current.views = sanitizeViews(sess.views);
      // Copy only validated view fields into the live object that later session
      // writes replace. Without this, the first cursor/tab save after startup
      // drops PDF/tree positions before those panes have mounted to report them.
      if (Number.isFinite(sess.treeScrollTop) && sess.treeScrollTop >= 0) {
        sessionRef.current.treeScrollTop = sess.treeScrollTop;
        pendingTreeRestoreRef.current = {
          scrollTop: sess.treeScrollTop,
          activePath: typeof sess.activePath === 'string' ? sess.activePath : undefined,
          attempts: 0,
        };
      } else if (typeof sess.activePath === 'string') {
        pendingTreeRestoreRef.current = { activePath: sess.activePath, attempts: 0 };
      }
      const pdf = sess.pdfView;
      if (pdf && Number.isFinite(pdf.page) && Number.isFinite(pdf.fraction)
        && Number.isFinite(pdf.horizontal) && Number.isFinite(pdf.zoom)) {
        const view: PdfViewState = {
          page: Math.max(0, Math.floor(pdf.page)),
          fraction: Math.max(0, Math.min(1, pdf.fraction)),
          horizontal: Math.max(0, Math.min(1, pdf.horizontal)),
          zoom: Math.max(0.25, Math.min(8, pdf.zoom)),
          dark: !!pdf.dark,
        };
        sessionRef.current.pdfView = view;
        setRestoredPdfView(view);
      }
      if (Array.isArray(sess.expandedDirs)) setExpandedDirs(new Set(sess.expandedDirs));
      if (typeof sess.mainFile === 'string') setMainOverride(sess.mainFile);
    }
    if (sess && Array.isArray(sess.openPaths) && sess.openPaths.length) {
      try {
        if (sess.workspacePath) {
          if (overtaken()) { setBooted(true); return; }
          const switchRoot = () => fetch(`${API}/workspace/root`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: sess.workspacePath, unlessOpenedSince: handed }) });
          let res = await switchRoot();
          // The count is shared by every window. Refused while this window has
          // opened nothing, the file went to another window, and this one
          // should still come back as it was.
          for (let retry = 0; res.status === 409 && !overtaken() && retry < 5; retry++) {
            try {
              const peek = await (await fetch(`${API}/app/pending-open?peek=1`)).json();
              if (peek?.waiting) break;
              handed = Number.isFinite(peek?.handed) ? peek.handed : undefined;
            } catch { break; }
            if (overtaken()) break;
            res = await switchRoot();
          }
          if (overtaken() || res.status === 409) { setBooted(true); return; }
          if (res.ok) {
            workspacePathRef.current = sess.workspacePath;
            selectRecoveryWorkspace(sess.workspacePath);
            setProjectName(sess.workspacePath.replace(/[/\\]+$/, '').split(/[/\\]/).pop() || 'Project');
          }
        }
        const tree = await (await fetch(`${API}/workspace`)).json();
        if (overtaken()) { setBooted(true); return; }
        setFileTree(tree);
        if (await restoreTabsFromSession(sess)) { setBooted(true); return; }
      } catch {}
    }
    if (overtaken()) { setBooted(true); return; }
    await openEntryOrSeed(() => !overtaken());
    setBooted(true);
    fetchTree();
  };

  const TEXT_EXT = ['typ', 'bib', 'txt', 'md', 'csv', 'json', 'yml', 'yaml', 'toml', 'xml', 'tex', 'html', 'css', 'js'];

  // Recursively import an on-disk folder (File System Access handle) into the
  // backend workspace so Typst can compile it. The handle is kept so edits are
  // written straight back to the real files.
  const importDirHandle = async (dirHandle: any, prefix: string) => {
    for await (const entry of dirHandle.values()) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.kind === 'directory') { await importDirHandle(entry, rel); continue; }
      const file = await entry.getFile();
      const ext = (entry.name.split('.').pop() || '').toLowerCase();
      if (TEXT_EXT.includes(ext)) {
        await fetch(`${API}/workspace/file?path=${encodeURIComponent(rel)}`, { method: 'POST', body: await file.text(), headers: { 'Content-Type': 'text/plain' } });
      } else {
        await fetch(`${API}/workspace/upload?path=${encodeURIComponent(rel)}`, { method: 'POST', body: await file.arrayBuffer(), headers: { 'Content-Type': 'application/octet-stream' } });
      }
    }
  };

  // "Open Folder" (VS Code style): make the chosen folder the project.
  // - Desktop app → repoints the backend straight at the folder on disk.
  // - Chrome/Edge → File System Access API: native picker + edits saved back to
  //   the real folder.
  // - Other browsers → folder picker that imports a working copy (no write-back).
  // Desktop: repoint the backend at an absolute path (also used by Open Recent).
  const openFolderPathAsRootRef = useRef<(folder: string) => Promise<void>>(async () => {});
  const openFolderPathAsRoot = async (folder: string, ensure = false, remember = true) => {
    // What is typed and not yet saved goes to disk before the folder changes;
    // once the tabs are gone there is nothing left to save it from.
    try { await saveForExport(); }
    catch (error) {
      notify(`${error instanceof Error && error.message !== 'external-conflict' ? error.message.replace(/export again\.$/, 'try again.') : 'Could not save the open files.'} The folder was not changed.`);
      return;
    }
    try {
      if (collabRef.current) disposeProjectSession();
      const res = await fetch(`${API}/workspace/root`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: folder, ensure }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { notify(data.error || 'Could not open that folder.'); return; }
      dirHandleRef.current = null;   // desktop backend edits the folder directly
      workspacePathRef.current = folder;   // remember this project for session restore
      selectRecoveryWorkspace(folder);
      const name = folder.replace(/[/\\]+$/, '').split(/[/\\]/).pop() || 'Project';
      await loadWorkspace(name);
      if (remember) addRecentFolder({ name, path: folder });
    } catch { notify('Could not reach the local server.'); }
  };
  openFolderPathAsRootRef.current = openFolderPathAsRoot;

  // File → Close Folder: the tree stops showing this folder and Hilbert goes
  // back to its own folder. Nothing on disk is touched. Without it, the only
  // way to empty the list was Delete, which empties the folder (issue #42).
  const closeFolder = async () => {
    try {
      const info = await (await fetch(`${API}/workspace/root`)).json();
      if (info.hosted) { notify('A hosted workspace stays open on the server.', 'info'); return; }
      if (!info.defaultRoot) return;
      if (info.root === info.defaultRoot) { notify('This is Hilbert’s own folder, so there is no other folder to close.', 'info'); return; }
      if (collabRef.current && !await confirmDialog('Closing the folder ends the shared session for this window. Close it?', { confirmLabel: 'Close Folder' })) return;
      await openFolderPathAsRoot(info.defaultRoot, true, false);
    } catch { notify('Could not close the folder.'); }
  };
  // The backend is already on this project; the window only needs to know it.
  const adoptProjectRef = useRef<(root: string) => Promise<void>>(async () => {});
  adoptProjectRef.current = async (root: string) => {
    workspacePathRef.current = root;
    selectRecoveryWorkspace(root);
    setProjectName(root.replace(/[/\\]+$/, '').split(/[/\\]/).pop() || 'Project');
    await fetchTree();
  };

  // Chrome/Edge: writable directory handle → edits reflect on disk (also used by
  // Open Recent, where the handle comes back out of IndexedDB).
  const openDirHandleAsRoot = async (dir: any, ask = true) => {
    try {
      if (dir.requestPermission && (await dir.requestPermission({ mode: 'readwrite' })) !== 'granted') {
        notify('Write permission is needed so your edits save back to the folder.', 'info'); return;
      }
      if (ask && !await confirmDialog(`Open “${dir.name}” as the workspace? Your edits will be saved back to this folder on disk.`, { confirmLabel: 'Open' })) return;
      if (collabRef.current) disposeProjectSession();
      await fetch(`${API}/workspace/clear`, { method: 'POST' });
      workspacePathRef.current = null;   // web-imported working copy: no native path to reopen
      selectRecoveryWorkspace(`${window.location.origin}::folder:${dir.name}`);
      dirHandleRef.current = dir;
      await importDirHandle(dir, '');
      await loadWorkspace(dir.name);
      const key = `dir:${dir.name}`;
      try { await idbPut(key, dir); addRecentFolder({ name: dir.name, idb: key }); } catch { /* recents are best-effort */ }
    } catch { notify('Could not open that folder.'); }
  };

  // Files the system asked Hilbert to open: "Open with" in Finder or Explorer,
  // or a path given on the command line. The backend queues them, because at a
  // cold start there is no window yet to open anything. They are collected once
  // the last session has been put back — collecting sooner lets the restore
  // land afterwards and put the old project back over the file just opened —
  // and again when the backend says there are more, or the window comes to the
  // front.
  //
  // One collection runs at a time and takes a file at a time. Running two at
  // once let an older batch finish last and leave its file in front; taking a
  // batch at once meant deciding for every file whether it was in the open
  // project before the first of them had switched to another.
  const startupRestoredRef = useRef((() => {
    let resolve!: () => void;
    const promise = new Promise<void>(done => { resolve = done; });
    // `settled` once the restore is over; `overtaken` if a file opened before
    // it was, so a restore that turns up late leaves that file alone.
    // `waited` is whether one collection has already given up waiting on it.
    return { promise, resolve, settled: false, overtaken: false, waited: false };
  })());
  const collectingRef = useRef<Promise<void> | null>(null);
  const collectAgainRef = useRef(false);
  const collectFilesToOpen = useCallback(async () => {
    if (collectingRef.current) { collectAgainRef.current = true; return collectingRef.current; }
    const run = (async () => {
      // Restore normally takes a moment. If the backend never answers it, a
      // file handed over must still open rather than wait for ever behind it.
      const startup = startupRestoredRef.current;
      if (!startup.settled) {
        await Promise.race([startup.promise, new Promise(done => setTimeout(done, startup.waited ? 0 : 15000))]);
        startup.waited = true;
      }
      do {
        collectAgainRef.current = false;
        if (!startup.settled) {
          // Still restoring. Overtake it only for a file actually waiting: a
          // slow restore with nothing to open instead should be left to finish.
          let waiting = false;
          try {
            const res = await fetch(`${API}/app/pending-open?peek=1`);
            waiting = res.ok && !!(await res.json()).waiting;
          } catch {}
          if (!waiting) continue;
          if (!startup.settled) {
            // The backend refuses the restore's project switch from here on,
            // so it cannot land after the file whatever it is held up by.
            // Everything that waits for startup — compiling, saving the
            // session, draft recovery — would otherwise wait on it too.
            startup.overtaken = true;
            startup.settled = true;
            startup.resolve();
            setBooted(true);
            setBackendReady(true);
          }
        }
        // Until the queue is empty: the backend takes each file off as it hands
        // it over, so this ends however many were queued.
        for (;;) {
          let answer: { file?: { path: string; folder?: string; inWorkspace: boolean } | null; more?: boolean; root?: string };
          try {
            const res = await fetch(`${API}/app/pending-open`);
            if (!res.ok) break;
            answer = await res.json();
          } catch { break; }
          const file = answer?.file;
          if (!file?.path) break;
          // One file that will not open should not keep the rest from opening.
          try {
            if (file.inWorkspace) {
              // Opened ahead of the restore, or with no session to restore,
              // the window has not been told which project the backend has,
              // and the session would be saved without one.
              if (answer.root && !workspacePathRef.current) await adoptProjectRef.current(answer.root);
              await openFileRef.current(file.path);
            } else if (file.folder) {
              await openFolderPathAsRootRef.current(file.folder);
              await openFileRef.current(file.path);
            }
          } catch {}
          if (!answer.more) break;
        }
      } while (collectAgainRef.current);
    })();
    collectingRef.current = run;
    try { await run; } finally { collectingRef.current = null; }
  }, []);

  useEffect(() => {
    const w = window as typeof window & { __hilbertCollectFiles?: () => Promise<void> };
    // The desktop shell calls this when it hands over a file, because a window
    // already in front gets no focus event to prompt a collection.
    w.__hilbertCollectFiles = collectFilesToOpen;
    void collectFilesToOpen();
    const onFocus = () => { void collectFilesToOpen(); };
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      if (w.__hilbertCollectFiles === collectFilesToOpen) delete w.__hilbertCollectFiles;
    };
  }, [collectFilesToOpen]);

  // A picture chosen or dropped in a dialog is copied into the project's
  // `images` folder and referred to from there, because a Typst document can
  // only read what is inside its own root — a path to somewhere else on the
  // computer compiles here and for nobody else. The backend picks the name, so
  // that nothing already there is replaced: `Photo.png` and `photo.png` are one
  // file on most Mac and Windows disks, and two pictures added at once could
  // otherwise both find the same name free.
  const addPictureToProject = async (file: File): Promise<string | null> => {
    const clean = file.name.replace(/[\\/:*?"<>|]+/g, '-').replace(/^\.+/, '').trim() || 'picture';
    try {
      const res = await fetch(`${API}/workspace/upload?unique=1&path=${encodeURIComponent(`images/${clean}`)}`, {
        method: 'POST', body: await file.arrayBuffer(), headers: { 'Content-Type': 'application/octet-stream' },
      });
      if (!res.ok) return null;
      const { path } = await res.json();
      await fetchTree();
      return typeof path === 'string' ? path : null;
    } catch { return null; }
  };

  const openRecentFolder = async (r: RecentFolder) => {
    if (r.path) { await openFolderPathAsRoot(r.path); return; }
    if (r.idb) {
      try {
        const h = await idbGet(r.idb);
        if (!h) throw new Error('gone');
        await openDirHandleAsRoot(h, false);
      } catch { notify('Could not reopen this folder — open it once via File → Open Folder…'); }
    }
  };

  const openFolderAsRoot = async () => {
    const desktop = (window as any).desktop;
    if (desktop?.pickFolder) {
      const folder: string | null = await desktop.pickFolder();
      if (!folder || !folder.trim()) return;
      await openFolderPathAsRoot(folder);
      return;
    }

    if ((window as any).showDirectoryPicker) {
      let dir: any;
      try { dir = await (window as any).showDirectoryPicker({ mode: 'readwrite' }); }
      catch { return; } // cancelled
      await openDirHandleAsRoot(dir);
      return;
    }

    // Fallback (Safari/Firefox): folder picker that imports a working copy.
    const input = document.createElement('input');
    input.type = 'file';
    (input as any).webkitdirectory = true;
    input.multiple = true;
    input.onchange = async () => {
      const files = Array.from(input.files || []);
      if (!files.length) return;
      const rootName = (((files[0] as any).webkitRelativePath || files[0].name).split('/')[0]) || 'Project';
      if (!await confirmDialog(`Open “${rootName}” as the workspace? This browser can't save edits back to disk, so a working copy is imported (${files.length} files). Use the desktop app or Chrome to edit the folder in place.`, { confirmLabel: 'Open' })) return;
      try {
        await fetch(`${API}/workspace/clear`, { method: 'POST' });
        dirHandleRef.current = null;
        for (const f of files) {
          const rel = (f as any).webkitRelativePath || f.name;
          if (rel.includes('/.') || rel.includes('node_modules/')) continue;
          const dest = rel.split('/').slice(1).join('/') || f.name;   // drop the folder's own name
          const ext = (f.name.split('.').pop() || '').toLowerCase();
          if (TEXT_EXT.includes(ext)) {
            await fetch(`${API}/workspace/file?path=${encodeURIComponent(dest)}`, { method: 'POST', body: await f.text(), headers: { 'Content-Type': 'text/plain' } });
          } else {
            await fetch(`${API}/workspace/upload?path=${encodeURIComponent(dest)}`, { method: 'POST', body: await f.arrayBuffer(), headers: { 'Content-Type': 'application/octet-stream' } });
          }
        }
        await loadWorkspace(rootName);
      } catch { notify('Could not import that folder.'); }
    };
    input.click();
  };

  // Open the data-import dialog (CSV/Excel/JSON/…) with preview + options.
  const insertDataFile = () => setShowDataImport(true);

  // Called by DataImportModal once the user has chosen a file, sheet and options:
  // write the (possibly Excel-converted) data into the workspace and drop the
  // matching Typst read snippet at the cursor.
  const handleDataImport = async ({ filename, content, snippet }: { filename: string; content: string; snippet: string }) => {
    if (!await placeNewFile(filename, content)) return;
    await mirrorLocalPath(filename, content, true);
    await fetchTree();
    insertCode('\n' + snippet + '\n\n');
    setShowDataImport(false);
    notify(`Imported ${filename}`, 'success');
  };
  
  const handleInitTemplate = async (result: string | { code: string; entrypoint?: string }) => {
    setShowTemplateInstaller(false);
    await fetchTree();   // show every file the template created, not just the entry
    await projectSessionRef.current?.sync.publishWorkspace();
    const entry = typeof result === 'string' ? 'main.typ' : (result.entrypoint || 'main.typ');
    const code = typeof result === 'string' ? result : result.code;
    setMainOverride(entry);   // preview compiles the template's root, not its chapters
    setTabs([{ path: entry, content: code, isDirty: false }]);
    setActiveTabPath(entry);
    compileTypst(entry);
  };

  // Write a built-in (offline) starter into the open folder. Unlike the Universe
  // templates above, these ship in the app; they land in the current workspace
  // as real files and open as a new tab, without discarding what's already open.
  const handleUseBuiltin = async (tpl: BuiltinTemplate) => {
    setShowTemplateInstaller(false);
    let existing: string[] = [];
    try {
      const res = await fetch(`${API}/workspace`);
      if (res.ok) {
        const tree = await res.json();
        if (Array.isArray(tree)) existing = tree.map((n: any) => n.path);
      }
    } catch { /* offline read of our own workspace — ignore */ }

    // Don't clobber an existing file of the same name: bump slides.typ → slides-1.typ.
    const dot = tpl.entry.lastIndexOf('.');
    const base = dot > 0 ? tpl.entry.slice(0, dot) : tpl.entry;
    const ext = dot > 0 ? tpl.entry.slice(dot) : '';
    let entry = tpl.entry;
    for (let i = 1; existing.includes(entry); i++) entry = `${base}-${i}${ext}`;

    for (const f of tpl.files) {
      const target = f.path === tpl.entry ? entry : f.path;
      if (f.keepExisting && existing.includes(target)) continue;
      await fetch(`${API}/workspace/file?path=${encodeURIComponent(target)}`, {
        method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: f.content,
      });
      await mirrorLocalPath(target, f.content, true);
    }

    await fetchTree();
    const content = tpl.files.find(f => f.path === tpl.entry)!.content;
    setMainOverride(entry);
    setTabs(prev => prev.some(t => t.path === entry) ? prev : [...prev, { path: entry, content, isDirty: false }]);
    setActiveTabPath(entry);
    compileTypst(entry);
  };

  const insertCode = (text: string) => {
    if (slideCaptureRef.current) { slideCaptureRef.current.insert(text); return; }
    insertCodeRaw(text);
  };

  // Write Maths by Hand: Typst goes in as is inside maths, else as a display
  // equation; LaTeX the converter could not take goes in through mitex.
  const insertHandwritten = (value: { typst: string } | { latex: string }) => {
    if ('latex' in value) { insertEquationFromLatex(value.latex); return; }
    const editor = editorRef.current;
    const model = editor?.getModel();
    const selection = editor?.getSelection();
    let context: OpenBlock = null;
    if (model && selection) {
      const prefix = model.getValueInRange({ startLineNumber: 1, startColumn: 1,
        endLineNumber: selection.startLineNumber, endColumn: selection.startColumn });
      for (const line of prefix.split('\n')) context = blockAfter(line, context);
    }
    insertCode(context || model?.getLanguageId() !== 'typst' ? value.typst + ' ' : '$ ' + value.typst + ' $');
  };

  const graphemeSafeSelection = (model: any, selection: any) => {
    if (!selection || selection.isEmpty() || !monaco) return selection;
    const source = model.getValue();
    const rawStart = model.getOffsetAt({ lineNumber: selection.startLineNumber, column: selection.startColumn });
    const rawEnd = model.getOffsetAt({ lineNumber: selection.endLineNumber, column: selection.endColumn });
    const safe = snapUtf16RangeToGraphemes(source, rawStart, rawEnd);
    if (safe.start === rawStart && safe.end === rawEnd) return selection;
    const start = model.getPositionAt(safe.start);
    const end = model.getPositionAt(safe.end);
    return new monaco.Range(start.lineNumber, start.column, end.lineNumber, end.column);
  };

  const insertCodeRaw = (text: string) => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;
    editor.focus();
    // Insert at the cursor. If a selection is active (e.g. left over from a PDF
    // double-click or symbol pick), collapse to its end so we insert *after* it
    // rather than overwriting the selected text. With no cursor, append at EOF.
    const sel = editor.getSelection();
    let range;
    if (sel) {
      const source = model.getValue();
      const rawEnd = model.getOffsetAt({ lineNumber: sel.endLineNumber, column: sel.endColumn });
      const safeEnd = snapUtf16OffsetToGrapheme(source, rawEnd, 'forward');
      const end = model.getPositionAt(safeEnd);
      range = { startLineNumber: end.lineNumber, startColumn: end.column, endLineNumber: end.lineNumber, endColumn: end.column } as any;
    } else {
      const last = model.getLineCount();
      const col = model.getLineMaxColumn(last);
      range = { startLineNumber: last, startColumn: col, endLineNumber: last, endColumn: col } as any;
    }
    editor.executeEdits('insert', [{ range, text, forceMoveMarkers: true }]);
    editor.focus();
  };

  // Run every ```python / ```julia code block in the active file as ONE
  // persistent session per language, so variables carry across blocks like a
  // Jupyter notebook, then write each block's output back into the document just
  // below it. A previous auto-generated output block is replaced, not stacked.
  const [notebookRunning, setNotebookRunning] = useState(false);
  const runNotebook = async () => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model || !activeTab) return;
    // The run belongs to this file, whatever the editor is showing by the time
    // it finishes.
    const notebookPath = activeTab.path;
    const content = model.getValue();

    // Line-anchored so a fence printed *inside* a cell's output can't be mistaken
    // for a real cell on a later run.
    type Cell = { lang: 'python' | 'julia'; code: string; end: number; result?: any };
    const scanCells = (text: string): Cell[] => {
      const re = /^```(python|julia)[^\n]*\n([\s\S]*?)^```/gm;
      const out: Cell[] = [];
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) {
        out.push({ lang: m[1] as 'python' | 'julia', code: m[2].replace(/\n$/, ''), end: re.lastIndex });
      }
      return out;
    };
    const cells = scanCells(content);
    if (!cells.length) { notify('No ```python or ```julia code blocks found in this file.', 'info'); return; }

    setNotebookRunning(true);
    try {
      for (const lang of ['python', 'julia'] as const) {
        const group = cells.filter(c => c.lang === lang);
        if (!group.length) continue;
        // Use the interpreter the user picked in the code runner (e.g. a conda
        // env with numpy), not just the default one the backend detected first.
        const bin = getInterpreter(lang);
        const res = await fetch(`${API}/notebook/run`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lang, cells: group.map(c => c.code), bin, plotFormat: getPlotFormat() }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.results) {
          notify(`Notebook run failed (${lang}): ${data.error || data.stderr || res.statusText}`);
          return;
        }
        group.forEach((c, i) => { c.result = data.results[i]; });
      }

      // Keep one bounded, reproducible output snapshot across the whole run.
      // Cell source and all pre-existing document content remain untouched.
      const retainedResults = limitNotebookResults(cells.map(cell => cell.result || {}));
      cells.forEach((cell, index) => { cell.result = retainedResults[index]; });

      // The backend promotes generated plots into the project. Publish every
      // image before inserting Typst references to it, so collaborators never
      // receive a document that points at a local-only asset.
      const generatedImages = new Set<string>();
      for (const cell of cells) {
        for (const image of (cell.result?.images || [])) {
          if (typeof image === 'string' && image) generatedImages.add(image);
        }
      }
      for (const image of generatedImages) await mirrorLocalPath(image);
      if (generatedImages.size) void fetchTree();

      // EPS is the one format a backend may simply not have — Julia's default GR
      // does not — and the harness falls back to the PDF rather than losing the
      // figure. Without a word about it the setting just looks ignored. Only the
      // harness's own captures count; a file the cell named itself was never
      // following this setting in the first place.
      const captured = [...generatedImages].filter(p => /\/nb_(cell|plot)_?\d+\.[^./\\]+$/.test(p));
      if (getPlotFormat() === 'eps' && captured.length && !captured.some(p => p.toLowerCase().endsWith('.eps'))) {
        notify('No EPS was written — this plotting backend cannot produce one (Julia\'s default GR backend, for instance). The figures went into the document as PDF.');
      }

      const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
      const stripExt = (p: string) => p.replace(/\.[^./\\]+$/, '');
      // A printer's LaTeX comes wrapped in whatever delimiters it favours, and
      // mitex wants the maths on its own.
      const bareLatex = (tex: string) => tex.trim()
        .replace(/^\$\$([\s\S]*)\$\$$/, '$1')
        .replace(/^\\\[([\s\S]*)\\\]$/, '$1')
        .replace(/^\\\(([\s\S]*)\\\)$/, '$1')
        .replace(/^\$([\s\S]*)\$$/, '$1')
        // Only the command itself, not a longer name that starts the same way.
        .replace(/\\displaystyle(?![A-Za-z])\s*/g, '')
        .trim();

      // Whether mitex can actually typeset it. A printer can emit a command
      // mitex does not know, and that would not fail here — it would fail when
      // the document itself next compiles, with the writer left to work out
      // why. Checked once per distinct result, before anything is inserted.
      const typesets = async (tex: string) => {
        try {
          const probe = `#import "@preview/mitex:0.2.7": mitex\n#set page(width: auto, height: auto, margin: 2pt)\n#mitex("${esc(tex)}")\n`;
          const res = await fetch(`${API}/template/render-preview`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entry: 'p.typ', files: [{ path: 'p.typ', content: probe }] }),
          });
          return res.ok;
        } catch { return false; }
      };
      const outputBlock = (r: any) => {
        const parts: string[] = [];
        const so = (r?.stdout || '').replace(/\n+$/, '');
        const er = (r?.error || '').replace(/\n+$/, '');
        if (so) parts.push(`  #raw(block: true, "${esc(so)}")`);
        // A symbolic result — SymPy, Symbolics.jl — comes back as LaTeX and is
        // typeset instead of printed as a line of code, unless the typesetter
        // cannot read it, in which case the plain result goes in as before.
        const tex = r?.typeset ? bareLatex(r.latex) : '';
        if (tex) parts.push(`  #align(center, mitex("${esc(tex)}"))`);
        else if (r?.plain) parts.push(`  #raw(block: true, "${esc(String(r.plain).replace(/\n+$/, ''))}")`);
        if (er) parts.push(`  #text(fill: red, raw(block: true, "${esc(er)}"))`);
        // An EPS run also leaves a PDF of the same figure. Embed the PDF and
        // name the EPS instead of drawing it twice — and Typst cannot read EPS
        // anyway, so a #image pointing at one would fail the compile.
        const images: string[] = (r?.images || []).filter((p: unknown) => typeof p === 'string');
        for (const img of images) {
          if (embeddableInTypst(img)) {
            parts.push(`  #image("${img}", width: 70%)`);
          } else if (!images.some(other => other !== img && embeddableInTypst(other) && stripExt(other) === stripExt(img))) {
            parts.push(`  #text(fill: gray)[Saved \`${img}\` — Typst cannot embed this format.]`);
          }
        }
        const inner = parts.length ? parts.join('\n') : '  #text(fill: gray)[(no output)]';
        return `// >>> nb-output — auto-generated; re-run replaces this\n#block(fill: luma(245), inset: 6pt, radius: 3pt, width: 100%)[\n${inner}\n]\n// <<< nb-output`;
      };

      // The run can take seconds, and the document is editable the whole time —
      // splicing into the snapshot the run started from would erase anything
      // typed meanwhile. Re-scan the editor's CURRENT text and splice into that;
      // outputs pair with cells by position, so this only needs the cell layout
      // (count and languages) to still match. If it doesn't — a cell was added,
      // removed, or its language changed mid-run — keep the document untouched.
      // Checked before the document is read: the check waits on the compiler,
      // and anything typed meanwhile must still be there afterwards.
      const checked = new Map<string, boolean>();
      for (const cell of cells) {
        const tex = bareLatex(typeof cell.result?.latex === 'string' ? cell.result.latex : '');
        if (!tex) continue;
        if (!checked.has(tex)) checked.set(tex, await typesets(tex));
        cell.result.typeset = checked.get(tex);
      }

      const live = model.getValue();
      const liveCells = scanCells(live);
      if (liveCells.map(c => c.lang).join() !== cells.map(c => c.lang).join()) {
        notify('The code cells changed while the notebook was running — outputs were not inserted. Run it again.');
        return;
      }
      liveCells.forEach((c, i) => { c.result = cells[i].result; });
      // Splice outputs in back-to-front so earlier offsets stay valid.
      let next = live;
      for (let i = liveCells.length - 1; i >= 0; i--) {
        const c = liveCells[i];
        const after = next.slice(c.end);
        const existing = after.match(/^\s*\/\/ >>> nb-output[\s\S]*?\n\/\/ <<< nb-output[^\n]*/);
        const removeLen = existing ? existing[0].length : 0;
        next = next.slice(0, c.end) + '\n' + outputBlock(c.result) + next.slice(c.end + removeLen);
      }
      // Once, add the show rule that badges python/julia code blocks with their
      // language logo in the compiled PDF (logos live in .hilbert/logos/).
      next = repairLogoPaths(next);
      if (!next.includes(NB_LOGO_MARKER)) next = NB_LOGO_SHOW_RULE + next;
      // Typeset results need mitex imported, once, at the top.
      if (liveCells.some(c => c.result?.typeset) && !importsMitex(next)) {
        next = NB_MITEX_RULE + next;
      }

      if (editor.getModel() === model) {
        editor.executeEdits('notebook', [{ range: model.getFullModelRange(), text: next, forceMoveMarkers: true }]);
        editor.pushUndoStop();
      } else {
        // Another file is on screen now. The output belongs to the notebook's
        // own text, and since the editor is not showing it, nothing else will
        // notice the change — so its tab is told directly.
        model.pushEditOperations([], [{ range: model.getFullModelRange(), text: next }], () => null);
        const version = ++editorVersionRef.current;
        setTabs(prev => prev.map(t => (t.path === notebookPath
          ? { ...t, content: next, isDirty: true, editorVersion: version } : t)));
      }
    } catch (e: any) {
      notify('Notebook run error: ' + (e?.message || e));
    } finally {
      setNotebookRunning(false);
    }
  };

  // Replace the current selection with `text` (wrapping it), or insert at the
  // cursor when nothing is selected.
  const replaceOrInsert = (sel: any, editor: any, model: any, text: string) => {
    if (sel && model && !sel.isEmpty()) {
      editor.executeEdits('wrap', [{ range: graphemeSafeSelection(model, sel), text, forceMoveMarkers: true }]);
      editor.focus();
    } else insertCode(text);
  };

  // --- Shared selection helper ------------------------------------------------
  // Many insert-* functions begin with the same 3-line boilerplate to grab the
  // editor, model, selection, and selected text (with a fallback default).
  // This helper extracts that pattern so callers can just write:
  //   const ctx = getSelectionCtx('fallback');
  const getSelectionCtx = (fallback = '') => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    const rawSelection = editor?.getSelection();
    const sel = rawSelection && model ? graphemeSafeSelection(model, rawSelection) : rawSelection;
    const inner = sel && model && !sel.isEmpty() ? model.getValueInRange(sel).trim() : fallback;
    return { editor, model, sel, inner };
  };

  // Insert content near the top of the document, just after the preamble
  // (leading #import / #set / comment / blank lines). Used for title, author,
  // institute and abstract, which belong at the top regardless of the cursor.
  const insertAtTop = (text: string) => {
    if (slideCaptureRef.current) { slideCaptureRef.current.ensure(text.trim().split('\n')[0], text.trim()); return; }
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;
    const total = model.getLineCount();
    const lines: string[] = [];
    for (let i = 1; i <= total; i++) lines.push(model.getLineContent(i));
    const line = preambleInsertLine(lines);
    editor.executeEdits('insert-top', [{
      range: { startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 } as any,
      text: text.startsWith('\n') ? text.slice(1) : text,
      forceMoveMarkers: true
    }]);
    editor.focus();
  };

  // Slide Studio decks live between these markers; the token after the opening
  // marker is the serialized layout, so the studio can reopen and re-edit them.
  const DECK_RE = /\/\/ >>> hilbert-slides (\S+)[\s\S]*?\/\/ <<< hilbert-slides\n?/;

  const openSlideStudio = () => {
    const m = editorRef.current?.getModel();
    const match = m ? m.getValue().match(DECK_RE) : null;
    setSlideDeckToken(match ? match[1] : null);
    setShowSlideStudio(true);
  };

  const insertDeck = (code: string) => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (editor && model) {
      const match = model.getValue().match(DECK_RE);
      if (match && match.index !== undefined) {
        const start = model.getPositionAt(match.index);
        const end = model.getPositionAt(match.index + match[0].length);
        editor.executeEdits('slides', [{
          range: new monaco!.Range(start.lineNumber, start.column, end.lineNumber, end.column),
          text: code,
          forceMoveMarkers: true,
        }]);
        editor.focus();
        return;
      }
    }
    // Straight to the editor: the studio is still mounted (and capturing) when
    // it hands the finished deck over.
    insertCodeRaw(code);
  };

  const ensurePinit = () => {
    const m = editorRef.current?.getModel();
    if (m && !m.getValue().includes('@preview/pinit')) insertAtTop('#import "@preview/pinit:0.2.2": *\n');
  };

  const insertPinHighlight = () => {
    ensurePinit();
    insertCode('\nA simple #pin(1)highlighted phrase#pin(2) in the flow of text.\n#pinit-highlight(1, 2)\n#pinit-point-from(2)[And a note about it.]\n');
  };

  const insertPinArrow = () => {
    ensurePinit();
    insertCode('\nFrom here#pin(1) #h(6em) #pin(2)to there.\n#pinit-arrow(1, 2, end-dy: -0.4em)\n');
  };

  // Keep the printer's LaTeX intact, including multiline matrices and braces.
  const insertEquationFromLatex = (latex: string, codeBlock?: string) => {
    if (!latex.trim()) return;
    ensureRule('@preview/mitex', '#import "@preview/mitex:0.2.7": mitex');
    const body = '#mitex(' + JSON.stringify(latex.trim()) + ')';
    insertCode('\n' + (codeBlock ? codeBlock + '\n' : '') + body + '\n\n');
  };

  // Ensure a document-level set rule exists exactly once, then run a follow-up insert.
  const ensureRule = (marker: string, rule: string) => {
    if (slideCaptureRef.current) { slideCaptureRef.current.ensure(marker, rule); return; }
    if (!activeTab) return;
    if (!activeTab.content.includes(marker)) {
      const editor = editorRef.current;
      const model = editor?.getModel();
      if (editor && model) {
        editor.executeEdits('rule', [{ range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 } as any, text: rule + '\n', forceMoveMarkers: true }]);
      }
    }
  };

  const wrapSelection = (before: string, after: string) => {
    if (!editorRef.current) return;
    const editor = editorRef.current;
    editor.focus();
    const rawSelection = editor.getSelection();
    const model = editor.getModel();
    if (!rawSelection || !model) return;
    const selection = graphemeSafeSelection(model, rawSelection);
    
    if (selection.isEmpty()) {
       insertCode(before + after);
       return;
    }

    const text = model.getValueInRange(selection);
    const newText = before + text + after;
    
    editor.executeEdits('formatting', [{
      range: selection,
      text: newText,
      forceMoveMarkers: true
    }]);
    editor.focus();
  };

  // Turn the caret's line round by hand, for the times the first-strong rule
  // reads a line differently from the person who wrote it. Cycles through the
  // three states rather than toggling two, so there is always a way back to
  // letting the line decide for itself.
  // A flip belongs to the line, not to a character in it, so the range must
  // not stretch as the line is typed into.
  const showFlips = (rtlLines: number[], ltrLines: number[]) => {
    const editor = editorRef.current;
    if (!editor || !monaco) return;
    if (!flipRtlRef.current) flipRtlRef.current = editor.createDecorationsCollection([]);
    if (!flipLtrRef.current) flipLtrRef.current = editor.createDecorationsCollection([]);
    const asDecorations = (numbers: number[], side: string) => numbers.map(n => ({
      range: new monaco.Range(n, 1, n, 1),
      options: {
        description: `flip-${side}`,
        stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
      },
    }));
    flipRtlRef.current.set(asDecorations(rtlLines, 'rtl'));
    flipLtrRef.current.set(asDecorations(ltrLines, 'ltr'));
  };
  // Flips are kept per file and project in the session file, each with its
  // line's text, so they survive a reload, a tab switch (Monaco drops an
  // editor's decorations from a file it stops showing) and edits made elsewhere.
  const flipPathOf = (model: any) => (model ? String(model.uri.path || '').replace(/^\/+/, '') : null);
  const saveFlips = () => {
    const model = editorRef.current?.getModel();
    const path = flipPathOf(model);
    if (!model || !path) return;
    const list: LineFlip[] = [];
    for (const [ref, side] of [[flipRtlRef, 'rtl'], [flipLtrRef, 'ltr']] as const) {
      for (const r of (ref.current?.getRanges() || []) as any[]) {
        list.push({ line: r.startLineNumber, side, text: model.getLineContent(r.startLineNumber) });
      }
    }
    list.sort((a, b) => a.line - b.line);
    if (setFlips(projectViews(), viewKey(), path, list)) scheduleSaveSession();
  };
  const restoreFlips = () => {
    const model = editorRef.current?.getModel();
    const path = flipPathOf(model);
    const saved = path ? flipsFor(projectViews(), viewKey(), path) : undefined;
    const placed = model && saved?.length
      ? placeFlips(saved, model.getLineCount(), (n: number) => model.getLineContent(n)) : [];
    showFlips(placed.filter(f => f.side === 'rtl').map(f => f.line), placed.filter(f => f.side === 'ltr').map(f => f.line));
    applyDirectionRef.current?.();
  };
  const flipMemoryRef = useRef({ saveFlips, restoreFlips });
  flipMemoryRef.current = { saveFlips, restoreFlips };

  // Find, matching a word whether or not it carries vowel marks (Arabic
  // harakat, Hebrew niqqud) or accents. Monaco's Find cannot ignore them, but
  // it takes a regular expression, so the word goes in as one that allows a mark
  // after every letter. The word comes from the selection or from what is in the
  // Find box; choosing this again on the pattern it put there reuses the word.
  const marklessFindRef = useRef<{ word: string; pattern: string } | null>(null);
  const findIgnoringMarks = () => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    const finder = editor?.getContribution('editor.contrib.findController') as any;
    if (!editor || !model || !finder) return;
    const state = finder.getState();
    const selection = editor.getSelection();
    const selected = selection && !selection.isEmpty() && selection.startLineNumber === selection.endLineNumber
      ? model.getValueInRange(selection) : '';
    const last = marklessFindRef.current;
    const typed = state.isRegex && last && state.searchString === last.pattern ? last.word
      : state.isRegex ? '' : state.searchString;
    const word = (selected || typed || '').trim();
    finder.start({
      forceRevealReplace: false, seedSearchStringFromSelection: 'none', seedSearchStringFromNonEmptySelection: false,
      seedSearchStringFromGlobalClipboard: false, shouldFocus: 1, shouldAnimate: true, updateSearchScope: false, loop: true,
    });
    if (!word) {
      notify('Type the word in Find, then choose Find Ignoring Vowel Marks again', 'info');
      return;
    }
    const pattern = markInsensitivePattern(word);
    marklessFindRef.current = { word, pattern };
    state.change({ searchString: pattern, isRegex: true, wholeWord: false }, false);
    notify(hasMarks(word) ? `Finding “${word}” with or without its marks` : `Finding “${word}”, marked or not`, 'info');
  };

  const flipLineDirection = () => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    const at = editor?.getPosition();
    if (!editor || !model || !at || !monaco) return;
    const line = at.lineNumber;

    if (!flipRtlRef.current) flipRtlRef.current = editor.createDecorationsCollection([]);
    if (!flipLtrRef.current) flipLtrRef.current = editor.createDecorationsCollection([]);

    const lines = (ref: React.MutableRefObject<any>) =>
      (ref.current.getRanges() as any[]).map(r => r.startLineNumber).filter(n => n !== line);
    const rtlLines = lines(flipRtlRef);
    const ltrLines = lines(flipLtrRef);

    const current = readFlips().get(line);
    const next = current === undefined ? 'rtl' : current === 'rtl' ? 'ltr' : undefined;
    if (next === 'rtl') rtlLines.push(line);
    if (next === 'ltr') ltrLines.push(line);

    showFlips(rtlLines, ltrLines);
    saveFlips();
    applyDirectionRef.current();

    notify(next === 'rtl' ? `Line ${line} forced right-to-left`
      : next === 'ltr' ? `Line ${line} forced left-to-right`
      : `Line ${line} follows its own text again`, 'info');
  };
  flipLineDirectionRef.current = flipLineDirection;

  // Fence a run of text off from the bidi algorithm, so a phrase in the other
  // script stops being dragged to the wrong end of the line. "auto" lets the
  // run pick its own side from its first strong character; the other two say
  // outright which one it is. The marks are invisible and travel with the
  // text, in the source and in the PDF alike.
  const isolateSelection = (side: 'rtl' | 'ltr' | 'auto') => {
    const editor = editorRef.current;
    const selection = editor?.getSelection();
    if (!editor) return;
    const [open, close] = isolateMarks(side);
    if (!selection || selection.isEmpty()) {
      // Nothing selected, so leave the pair around the cursor and put the
      // caret between them, ready to type into.
      insertCode(open + close);
      const at = editor.getPosition();
      if (at) editor.setPosition({ lineNumber: at.lineNumber, column: at.column - 1 });
      editor.focus();
      return;
    }
    wrapSelection(open, close);
  };

  // Comment or uncomment the current line, or every line the selection touches —
  // with several cursors, every line any of them is on (issue #51). It only
  // uncomments when all of them are already commented, which is what makes the
  // one key a toggle.
  const toggleComment = () => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    const selections = editor?.getSelections();
    if (!editor || !model || !selections?.length) return;

    const ranges = selections.map((selection: any) => {
      const first = selection.startLineNumber;
      // A selection that stops at the very start of a line doesn't reach into it.
      const last = selection.endLineNumber > first && selection.endColumn === 1
        ? selection.endLineNumber - 1
        : selection.endLineNumber;
      return { first, last };
    });
    const edits = commentEditsForRanges(ranges, n => model.getLineContent(n), commentTokenFor(activeTabRef.current?.path || ''));
    if (!edits.length) return;

    editor.pushUndoStop();
    editor.executeEdits('hilbert.comment', edits as any);
    editor.pushUndoStop();
    editor.focus();
  };
  toggleCommentRef.current = toggleComment;

  // Issue #50: open what a path in the source points at. A file opens in its own tab (an image or a PDF
  // as a preview); a .typ that does not exist yet can be created; a package import opens its Typst
  // Universe page, or says it is a local package.
  const pathExists = async (path: string) => {
    try { return (await fetch(`${API}/workspace/raw?path=${encodeURIComponent(path)}`, { method: 'HEAD' })).ok; } catch { return false; }
  };
  // The folders on the way to `target` that do not exist, outermost first, and the folder names beside
  // the outermost one (to spot a typo).
  const missingFolders = async (target: string): Promise<{ missing: string[], siblings: string[] }> => {
    const parts = target.split('/').slice(0, -1);
    const missing: string[] = [];
    let siblings: string[] = [];
    for (let i = parts.length; i >= 0; i--) {
      const dir = parts.slice(0, i).join('/');
      if (!dir) {
        siblings = fileTreeRef.current.filter(n => n.type === 'directory').map(n => n.name);
        break;
      }
      const response = await fetch(`${API}/workspace/subtree?path=${encodeURIComponent(dir)}`).catch(() => null);
      if (response?.ok) {
        const children: FileNode[] = await response.json().catch(() => []);
        siblings = children.filter(n => n.type === 'directory').map(n => n.name);
        break;
      }
      missing.unshift(dir);
    }
    return { missing, siblings };
  };
  pathExistsRef.current = pathExists;

  const openTypstPath = async (link: TypstPathLink, fromFile: string) => {
    if (link.kind === 'package') {
      const url = universeUrl(link);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
      else notify(`${link.raw} is a local package, kept outside this project.`, 'info');
      return;
    }
    const target = resolveTypstPath(fromFile, link.raw);
    if (!target) { notify(`"${link.raw}" points outside the project.`, 'info'); return; }
    if (await pathExists(target)) { await openFileRef.current(target); return; }
    if (!target.toLowerCase().endsWith('.typ')) { notify(`${target} was not found in the project.`, 'info'); return; }
    // Creating the file makes any folder on its way. A folder that is not there yet is often a typo in the
    // path (content/ch3 for content/ch-3), so say which, and name a folder with a close name if one exists.
    const { missing, siblings } = await missingFolders(target);
    let message = `${target} does not exist yet. Create it?`;
    if (missing.length) {
      const first = missing[0], name = first.split('/').pop()!, parent = first.includes('/') ? first.slice(0, first.lastIndexOf('/') + 1) : '';
      const near = similarName(name, siblings);
      message = `${target} does not exist yet.\n\nThe folder ${missing[missing.length - 1]}/ does not exist either. Creating the file would also create `
        + (missing.length > 1 ? `the folders ${missing.map(d => d + '/').join(', ')}` : 'that folder') + '. Check the path for a typo.'
        + (near ? `\n\nDid you mean the folder ${parent}${near}/? It already exists.` : '');
    }
    if (!(await confirmDialog(message, missing.length ? { confirmLabel: 'Create File and Folder', danger: true } : { confirmLabel: 'Create' }))) return;
    const created = await fetch(`${API}/workspace/file?create=1&path=${encodeURIComponent(target)}`, { method: 'POST', body: '' });
    if (!created.ok && created.status !== 409) { notify(`Could not create ${target}.`); return; }
    if (created.ok) await mirrorLocalPath(target, '', true);
    void fetchTree();
    await openFileRef.current(target);
  };
  openTypstPathRef.current = (link, fromFile) => { void openTypstPath(link, fromFile); };

  // --- Insert helpers (all driven by the styled InputModal) -------------------
  const docLabels = () => {
    if (!activeTab) return [];
    return Array.from(new Set(
      Array.from(activeTab.content.matchAll(/<([a-zA-Z_][\w:.\-]*)>/g)).map(m => m[1])
    ));
  };

  // Visual page setup → generates a `#set page(...)` rule (paper size, per-side
  // margins, header/footer, page numbers) and drops it at the top of the file,
  // where page setup belongs.
  const insertPageSetup = () => setInputModal({
    title: 'Page Setup',
    submitLabel: 'Apply',
    fields: [
      { key: 'paper', label: 'Paper size', type: 'select', default: 'a4', options: ['a4', 'a5', 'a3', 'a6', 'us-letter', 'us-legal', 'iso-b5', 'presentation-16-9', 'custom'] },
      { key: 'width', label: 'Custom width', placeholder: '21cm', hint: 'Only used when paper = custom' },
      { key: 'height', label: 'Custom height', placeholder: '29.7cm', hint: 'Only used when paper = custom' },
      { key: 'mtop', label: 'Top margin', placeholder: 'e.g. 2.5cm', hint: 'Leave any margin blank to keep the default' },
      { key: 'mbottom', label: 'Bottom margin', placeholder: 'e.g. 2.5cm' },
      { key: 'mleft', label: 'Left margin', placeholder: 'e.g. 2cm' },
      { key: 'mright', label: 'Right margin', placeholder: 'e.g. 2cm' },
      { key: 'header', label: 'Header text', placeholder: 'optional' },
      { key: 'footer', label: 'Footer text', placeholder: 'optional' },
      { key: 'pagenum', label: 'Page numbers', type: 'select', default: 'bottom center', options: ['none', 'bottom center', 'bottom right', 'bottom left', 'top center', 'top right'] },
    ],
    onSubmit: (v) => {
      const esc = (s: string) => s.replace(/([\[\]#])/g, '\\$1');
      const lines: string[] = [];
      if (v.paper === 'custom' && (v.width || v.height)) {
        if (v.width) lines.push(`  width: ${v.width},`);
        if (v.height) lines.push(`  height: ${v.height},`);
      } else {
        lines.push(`  paper: "${v.paper}",`);
      }
      const m: string[] = [];
      if (v.mtop?.trim()) m.push(`top: ${v.mtop.trim()}`);
      if (v.mbottom?.trim()) m.push(`bottom: ${v.mbottom.trim()}`);
      if (v.mleft?.trim()) m.push(`left: ${v.mleft.trim()}`);
      if (v.mright?.trim()) m.push(`right: ${v.mright.trim()}`);
      if (m.length) lines.push(`  margin: (${m.join(', ')}),`);
      if (v.header?.trim()) lines.push(`  header: [${esc(v.header.trim())}],`);
      const pn = v.pagenum;
      if (pn && pn !== 'none') {
        const horiz = pn.includes('right') ? 'right' : pn.includes('left') ? 'left' : 'center';
        const vert = pn.startsWith('top') ? 'top' : 'bottom';
        if (v.footer?.trim()) {
          // Combine footer text with the page number so they don't clash.
          lines.push(`  footer: [${esc(v.footer.trim())} #h(1fr) #context counter(page).display()],`);
        } else {
          lines.push(`  numbering: "1",`);
          lines.push(`  number-align: ${vert} + ${horiz},`);
        }
      } else if (v.footer?.trim()) {
        lines.push(`  footer: [${esc(v.footer.trim())}],`);
      }
      insertAtTop(`#set page(\n${lines.join('\n')}\n)\n\n`);
    },
  });

  const insertTitleBlock = () => setInputModal({
    title: 'Insert Title Block',
    fields: [
      { key: 'title', label: 'Document title', default: 'Document Title' },
      { key: 'author', label: 'Author(s)', default: '', placeholder: 'Author name' },
      { key: 'email', label: 'Email', default: '', placeholder: 'you@example.com' },
      { key: 'institute', label: 'Institute / Affiliation', default: '', placeholder: 'Affiliation' },
    ],
    onSubmit: async (v) => {
      const email = v.email ? `#link("mailto:${v.email}")[${v.email.replace(/@/g, '\\@')}]` : '';
      const byline = [v.author, v.institute && `#text(fill: gray)[${v.institute}]`, email].filter(Boolean).join(' \\\n  ');
      // Typst carries the title itself: it goes into the PDF's metadata, which
      // is what a reader's window title and its accessibility tools read, and
      // `#title()` puts that same title on the page. Writing it out by hand as
      // bold centred text leaves the document with no title at all as far as
      // anything but a human eye is concerned.
      if (atLeast(await typstVersion(), '0.15.0')) {
        const meta = [`title: [${v.title}]`, v.author && `author: ("${v.author.replace(/"/g, '\\"')}",)`].filter(Boolean).join(', ');
        insertAtTop(`#set document(${meta})\n\n#title()\n${byline ? `\n#align(center)[\n  ${byline}\n]\n` : ''}\n`);
        return;
      }
      insertAtTop(
`#align(center)[
  #text(17pt, weight: "bold")[${v.title}]
${byline ? `
  #v(0.4em)
  ${byline}
` : ''}]

`);
    }
  });

  // What the compiler on PATH will accept. `#set document(title:)` and the
  // `#title()` element arrived in Typst 0.15, and a document using them does
  // not compile for someone still on 0.14, so the older shape is kept for them.
  const typstVersionRef = useRef<Promise<string> | null>(null);
  const typstVersion = () => (typstVersionRef.current ??= fetch(`${API}/toolchain/status`)
    .then(r => r.json())
    .then(d => String(d?.typst?.version || ''))
    .catch(() => ''));
  const atLeast = (version: string, want: string) => {
    const [a, b] = [version, want].map(v => v.split('.').map(n => Number(n) || 0));
    for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
    return true;
  };

  const insertAuthor = () => setInputModal({
    title: 'Insert Author',
    fields: [
      { key: 'author', label: 'Author name', default: '', placeholder: 'Author name' },
      { key: 'email', label: 'Email (optional)', default: '', placeholder: 'you@example.com' },
    ],
    onSubmit: (v) => insertAtTop(`#align(center)[${v.author}${v.email ? ` \\\n  #link("mailto:${v.email}")[${v.email.replace(/@/g, '\\@')}]` : ''}]\n`)
  });

  const insertInstitute = () => setInputModal({
    title: 'Insert Institute',
    fields: [{ key: 'inst', label: 'Institute / Affiliation', default: 'University' }],
    onSubmit: (v) => insertAtTop(`#align(center)[#text(fill: gray)[${v.inst}]]\n`)
  });

  const insertAbstract = () => {
    insertAtTop(
`#align(center)[
  #set par(justify: true)
  #box(width: 85%)[
    #text(weight: "bold")[Abstract] \\
    Write your abstract here.
  ]
]

`);
  };

  const insertHeading = () => setInputModal({
    title: 'Insert Heading',
    fields: [
      { key: 'text', label: 'Heading text', default: 'Section' },
      { key: 'level', label: 'Level (1 = section, 2 = subsection, ...)', type: 'number', default: '1' },
    ],
    onSubmit: (v) => { const n = Math.max(1, parseInt(v.level) || 1); insertCode(`\n${'='.repeat(n)} ${v.text}\n\n`); }
  });

  const insertNumberedEquation = () => setInputModal({
    title: 'Insert Numbered Equation',
    fields: [
      { key: 'body', label: 'Equation body (Typst math)', default: 'E = m c^2' },
      { key: 'label', label: 'Reference label (optional)', placeholder: 'energy', hint: 'Referenced later as @eq:label' },
    ],
    onSubmit: (v) => {
      ensureRule('math.equation(numbering', '#set math.equation(numbering: "(1)")');
      const tag = v.label ? ` <eq:${v.label}>` : '';
      insertCode(`\n$ ${v.body} $${tag}\n\n`);
    }
  });

  // Wrap a block in #align(center)[...] when the "center" checkbox is on.
  const centerWrap = (text: string, center: string) =>
    center === 'true' ? `\n#align(center)[\n${text.trim()}\n]\n\n` : `\n${text.trim()}\n\n`;

  const MAT_DELIMS: Record<string, string> = { '( )': '', '[ ]': 'delim: "[",', '{ }': 'delim: "{",', '| |': 'delim: "|",', '‖ ‖': 'delim: "||",', 'none': 'delim: #none,' };
  const insertMatrix = () => setInputModal({
    title: 'Insert Matrix',
    fields: [
      { key: 'rows', label: 'Rows', type: 'number', default: '2' },
      { key: 'cols', label: 'Columns', type: 'number', default: '2' },
      { key: 'delim', label: 'Brackets', type: 'select', default: '( )', options: Object.keys(MAT_DELIMS) },
      { key: 'align', label: 'Cell alignment', type: 'select', default: 'center', options: ['center', 'left', 'right'] },
      { key: 'vline', label: 'Vertical line after column (0 = none)', type: 'number', default: '0', hint: 'Draws an augmentation line — e.g. for [A|b].' },
      { key: 'hline', label: 'Horizontal line after row (0 = none)', type: 'number', default: '0' },
      { key: 'linecolor', label: 'Line colour', type: 'select', default: 'default', options: ['default', 'red', 'blue', 'green', 'orange', 'gray', 'purple'], hint: 'Colour of the augmentation lines.' },
      { key: 'linethickness', label: 'Line thickness', default: '0.5pt' },
      { key: 'center', label: 'Center on page', type: 'checkbox', default: 'false' },
    ],
    onSubmit: (v) => {
      const r = Math.max(1, parseInt(v.rows) || 1), c = Math.max(1, parseInt(v.cols) || 1);
      const vl = parseInt(v.vline) || 0, hl = parseInt(v.hline) || 0;
      const opts: string[] = [];
      if (MAT_DELIMS[v.delim]) opts.push('  ' + MAT_DELIMS[v.delim]);
      if (v.align !== 'center') opts.push(`  align: ${v.align},`);
      if (vl > 0 || hl > 0) {
        const parts: string[] = [];
        if (vl > 0) parts.push(`vline: ${vl}`);
        if (hl > 0) parts.push(`hline: ${hl}`);
        const s = strokeExpr(v.linethickness, v.linecolor);
        if (s) parts.push(`stroke: ${s}`);
        opts.push(`  augment: #(${parts.join(', ')}),`);
      }
      let mat = '$ mat(\n' + (opts.length ? opts.join('\n') + '\n' : '');
      for (let i = 0; i < r; i++) mat += '  ' + Array(c).fill('0').join(', ') + (i < r - 1 ? ';' : '') + '\n';
      mat += ') $';
      insertCode(centerWrap(mat, v.center));
    }
  });

  // Matrix Studio output: inject only the #let helpers the generated matrix
  // actually references (each helper is inserted at most once by ensureSetup).
  const insertMatrixBody = (body: string) => {
    // Border-drawing matrices use the pavemat package.
    if (body.includes('pavemat(')) ensureSetup('@preview/pavemat', '#import "@preview/pavemat:0.2.0": pavemat');
    // Code-array output can ship reusable array/matrix operation helpers.
    if (body.includes('mat-transpose') || body.includes('mat-mul') || body.includes('mat-show'))
      ensureSetup('#let mat-transpose', [
        '#let mat-transpose(a) = range(a.at(0).len()).map(j => a.map(row => row.at(j)))',
        '#let mat-add(a, b) = a.enumerate().map(((i, row)) => row.enumerate().map(((j, x)) => x + b.at(i).at(j)))',
        '#let mat-scale(a, s) = a.map(row => row.map(x => x * s))',
        '#let mat-mul(a, b) = a.map(row => range(b.at(0).len()).map(j => range(b.len()).fold(0, (acc, k) => acc + row.at(k) * b.at(k).at(j))))',
        '#let mat-show(a) = math.equation(math.mat(..a))',
      ].join('\n'));
    if (body.includes('cellbox(')) ensureSetup('#let cellbox', '#let cellbox(body, fill: none) = box(fill: fill, inset: 3pt, radius: 2pt, baseline: 3pt)[#body]');
    if (body.includes('hatch(')) ensureSetup('#let hatch(', '#let hatch(c) = tiling(size: (5pt, 5pt), line(start: (0%, 100%), end: (100%, 0%), stroke: 0.6pt + c))');
    if (body.includes('hatchx(')) ensureSetup('#let hatchx(', '#let hatchx(c) = tiling(size: (5pt, 5pt), { place(line(start: (0%, 100%), end: (100%, 0%), stroke: 0.6pt + c)); place(line(start: (0%, 0%), end: (100%, 100%), stroke: 0.6pt + c)) })');
    if (body.includes('hatchd(')) ensureSetup('#let hatchd(', '#let hatchd(c) = tiling(size: (5pt, 5pt), place(dx: 2pt, dy: 2pt, circle(radius: 0.7pt, fill: c)))');
    insertCode(body);
  };

  const insertTable = () => setInputModal({
    title: 'Insert Table',
    fields: [
      { key: 'rows', label: 'Rows (incl. header)', type: 'number', default: '3' },
      { key: 'cols', label: 'Columns', type: 'number', default: '3' },
      { key: 'header', label: 'Bold coloured header row', type: 'checkbox', default: 'true' },
      { key: 'headercolor', label: 'Header colour', type: 'select', default: 'blue', options: ['blue', 'gray', 'green', 'orange', 'purple', 'red'] },
      { key: 'stripe', label: 'Zebra striping', type: 'checkbox', default: 'false' },
      { key: 'colwidths', label: 'Column widths', default: '', placeholder: 'blank = equal · e.g. auto  or  1fr 2fr auto', hint: 'One token per column (space/comma separated): auto, 1fr, 3cm, 30%. One token → applied to all. Blank → equal columns.' },
      { key: 'align', label: 'Horizontal alignment', type: 'select', default: 'left', options: ['left', 'center', 'right'] },
      { key: 'colalign', label: 'Per-column alignment', default: '', placeholder: 'blank = same for all · e.g. left center right', hint: 'Override alignment per column, one token each (left/center/right). Blank uses the single alignment above.' },
      { key: 'valign', label: 'Vertical alignment', type: 'select', default: 'horizon', options: ['horizon', 'top', 'bottom'] },
      { key: 'inset', label: 'Cell padding', default: '7pt', placeholder: '7pt · or "x: 8pt, y: 4pt"' },
      { key: 'border', label: 'Border', type: 'select', default: 'all lines', options: ['all lines', 'none', 'horizontal only'] },
      { key: 'borderthickness', label: 'Border thickness', default: '0.5pt' },
      { key: 'bordercolor', label: 'Border colour', type: 'select', default: 'gray', options: ['gray', 'black', 'blue', 'red', 'green'] },
      { key: 'center', label: 'Center on page', type: 'checkbox', default: 'false' },
    ],
    onSubmit: (v) => {
      const r = Math.max(1, parseInt(v.rows) || 1), c = Math.max(1, parseInt(v.cols) || 1);
      const hdr = v.header === 'true', stripe = v.stripe === 'true';
      const bcol = v.bordercolor === 'gray' ? 'luma(200)' : v.bordercolor;
      const bstroke = `${(v.borderthickness || '0.5pt').trim()} + ${bcol}`;
      const strokeMap: Record<string, string> = {
        'all lines': `  stroke: ${bstroke},`,
        'none': '  stroke: none,',
        'horizontal only': `  stroke: (x, y) => (top: ${bstroke}, bottom: ${bstroke}),`,
      };
      const valign = v.valign || 'horizon';
      // Column sizing: blank → N equal columns; one token → repeated; many → a tuple.
      const widthTokens = (v.colwidths || '').trim().split(/[\s,]+/).filter(Boolean);
      const columns = widthTokens.length === 0 ? `${c}`
        : widthTokens.length === 1 ? `(${widthTokens[0]},) * ${c}`
        : `(${widthTokens.join(', ')})`;
      // Alignment: per-column list if given, else a single alignment.
      const alignTokens = (v.colalign || '').trim().split(/[\s,]+/).filter(Boolean);
      const alignExpr = alignTokens.length > 0
        ? `(${alignTokens.map(a => `${a} + ${valign}`).join(', ')})`
        : `${v.align} + ${valign}`;
      const inset = (v.inset || '7pt').trim().includes(':') ? `(${(v.inset).trim()})` : (v.inset || '7pt').trim();
      const lines: string[] = [`  columns: ${columns},`, `  align: ${alignExpr},`, `  inset: ${inset},`, strokeMap[v.border] || strokeMap['all lines']];
      // Fill: header row + optional zebra.
      const fillParts: string[] = [];
      if (hdr) fillParts.push(`if y == 0 { ${v.headercolor}.lighten(70%) }`);
      if (stripe) fillParts.push(`if calc.odd(y) { luma(245) }`);
      if (fillParts.length) lines.push(`  fill: (x, y) => ${fillParts.join(' else ')},`);
      let body = '';
      for (let i = 0; i < r; i++) {
        if (i === 0 && hdr) body += '  table.header(' + Array(c).fill('[*Head*]').join(', ') + '),\n';
        else body += '  ' + Array(c).fill('[]').join(', ') + ',\n';
      }
      const t = `#table(\n${lines.join('\n')}\n${body})`;
      insertCode(centerWrap(t, v.center));
    }
  });

  // ---- Math: conditional (cases), cancel, over/under braces ------------------
  const insertCases = () => setInputModal({
    title: 'Insert Conditional / Piecewise Equation',
    fields: [
      { key: 'name', label: 'Left-hand side', default: 'f(x)' },
      { key: 'n', label: 'Number of cases', type: 'number', default: '2' },
    ],
    onSubmit: (v) => {
      const n = Math.max(1, parseInt(v.n) || 2);
      const rows: string[] = [];
      for (let i = 0; i < n; i++) rows.push(i < n - 1 ? `  ${i === 0 ? 'x' : '-x'} & "if" x ${i === 0 ? '>= 0' : '< 0'}` : `  0 & "otherwise"`);
      insertCode(`\n$ ${v.name} = cases(\n${rows.join(',\n')}\n) $\n\n`);
    }
  });

  // A stroke string "thickness + color" (drops the parts left at their default).
  const strokeExpr = (thickness: string, color: string, defColor = 'default') => {
    const p: string[] = [];
    if (thickness && thickness.trim()) p.push(thickness.trim());
    if (color && color !== defColor) p.push(color);
    return p.length ? p.join(' + ') : '';
  };

  const insertCancel = () => {
    const { editor, model, sel, inner } = getSelectionCtx('x');
    setInputModal({
      title: 'Cross Out / Strike Through',
      fields: [
        { key: 'target', label: 'Apply to', type: 'select', default: 'a word / text', options: ['a word / text', 'an equation term'], hint: 'Text uses strike/overlay; equation uses cancel().' },
        { key: 'style', label: 'Style', type: 'select', default: 'line through', options: ['line through', 'diagonal', 'cross (X)'] },
        { key: 'body', label: 'Content', default: inner },
        { key: 'usecolor', label: 'Custom line colour', type: 'checkbox', default: 'false' },
        { key: 'color', label: 'Line colour', type: 'color', default: 'rgb("#ef4444")' },
        { key: 'thickness', label: 'Line thickness', default: '1pt' },
      ],
      submitLabel: 'Insert',
      onSubmit: (v) => {
        const stroke = strokeExpr(v.thickness, v.usecolor === 'true' ? v.color : 'default');
        let code: string;
        if (v.target.startsWith('an equation')) {
          const args: string[] = [v.body];
          if (v.style === 'cross (X)') args.push('cross: #true');
          if (v.style === 'diagonal') args.push('inverted: #true');
          if (stroke) args.push(`stroke: #(${stroke})`);
          code = sel && model && !sel.isEmpty() ? `cancel(${args.join(', ')})` : `$ cancel(${args.join(', ')}) $`;
        } else if (v.style === 'line through') {
          code = `#strike(${stroke ? `stroke: ${stroke}` : ''})[${v.body}]`;
        } else {
          const s = stroke || '1pt';
          // Percentage line coords resolve against the *page*, not the box — so
          // `line(end: (100%, ...))` drew the X across the whole page. Measure the
          // body and draw the strokes to its actual size so they cover only the text.
          const diag = `place(top + left, line(start: (0pt, sz.height), end: (sz.width, 0pt), stroke: ${s}))`;
          const anti = `place(top + left, line(start: (0pt, 0pt), end: (sz.width, sz.height), stroke: ${s}))`;
          const strokes = v.style === 'cross (X)' ? `${diag}\n  ${anti}` : diag;
          code = `#box(baseline: 0pt, context {\n  let b = [${v.body}]\n  let sz = measure(b)\n  b\n  ${strokes}\n})`;
        }
        replaceOrInsert(sel, editor, model, code);
      }
    });
  };

  // Rotate any content — equations included.
  const insertRotate = () => {
    const { editor, model, sel, inner } = getSelectionCtx('$ E = m c^2 $');
    setInputModal({
      title: 'Rotate Content / Equation',
      fields: [
        { key: 'body', label: 'Content', type: 'textarea', default: inner },
        { key: 'angle', label: 'Angle (degrees, + = counter-clockwise)', default: '45' },
        { key: 'reflow', label: 'Reserve rotated space in layout', type: 'checkbox', default: 'true' },
      ],
      submitLabel: 'Insert',
      onSubmit: (v) => {
        const a = /deg|rad/.test(v.angle) ? v.angle : `${v.angle}deg`;
        const reflow = v.reflow === 'true' ? ', reflow: true' : '';
        // origin: center + horizon pivots about the middle; wrapping in align keeps
        // a (full-width) block equation tight and centred instead of swinging off-page.
        replaceOrInsert(sel, editor, model, `\n#align(center)[#rotate(${a}, origin: center + horizon${reflow})[${v.body}]]\n\n`);
      }
    });
  };

  const insertBrace = () => setInputModal({
    title: 'Insert Over / Under Brace',
    fields: [
      { key: 'kind', label: 'Type', type: 'select', default: 'underbrace', options: ['underbrace', 'overbrace', 'underbracket', 'overbracket'] },
      { key: 'body', label: 'Content', default: '1 + 2 + dots.c + n' },
      { key: 'annot', label: 'Annotation (optional)', placeholder: 'e.g. n "terms"' },
    ],
    onSubmit: (v) => {
      const args = v.annot ? `${v.body}, ${v.annot}` : v.body;
      insertCode(`\n$ ${v.kind}(${args}) $\n\n`);
    }
  });

  // ---- Text: underline / highlight / box, with colour ------------------------
  const insertUnderline = () => {
    const { editor, model, sel, inner } = getSelectionCtx('text');
    setInputModal({
      title: 'Underline (with colour)',
      fields: [
        { key: 'body', label: 'Text', default: inner },
        { key: 'usecolor', label: 'Custom colour (else follows text)', type: 'checkbox', default: 'false' },
        { key: 'color', label: 'Colour', type: 'color', default: 'rgb("#ef4444")' },
        { key: 'thickness', label: 'Thickness', default: '1pt' },
        { key: 'offset', label: 'Offset from text', default: '2pt' },
        { key: 'background', label: 'Behind the text', type: 'checkbox', default: 'false' },
      ],
      submitLabel: 'Insert',
      onSubmit: (v) => {
        const a: string[] = [];
        const strokeParts: string[] = [];
        if (v.thickness && v.thickness !== '1pt') strokeParts.push(v.thickness);
        if (v.usecolor === 'true') strokeParts.push(v.color);
        if (strokeParts.length) a.push(`stroke: ${strokeParts.join(' + ')}`);
        if (v.offset && v.offset !== '2pt') a.push(`offset: ${v.offset}`);
        if (v.background === 'true') a.push('background: true');
        const args = a.length ? `(${a.join(', ')})` : '';
        replaceOrInsert(sel, editor, model, `#underline${args}[${v.body}]`);
      }
    });
  };

  // Factory for simple colour-wrapper inserts (highlight, text colour, etc.)
  const insertColorWrap = (title: string, colorLabel: string, defaultColor: string, fn: string, prop: string) => () => {
    const { editor, model, sel, inner } = getSelectionCtx('text');
    setInputModal({
      title,
      fields: [
        { key: 'body', label: 'Text', default: inner },
        { key: 'color', label: colorLabel, type: 'color', default: defaultColor },
      ],
      submitLabel: 'Insert',
      onSubmit: (v) => replaceOrInsert(sel, editor, model, `#${fn}(${prop}: ${v.color})[${v.body}]`)
    });
  };
  const insertHighlight = insertColorWrap('Highlight / Background Colour', 'Background colour', 'rgb("#fff59d")', 'highlight', 'fill');
  const insertTextColor = insertColorWrap('Text Colour', 'Colour', 'rgb("#ef4444")', 'text', 'fill');

  const setSelectionFontSizePrompt = () => setInputModal({
    title: 'Font Size',
    fields: [{ key: 'pt', label: 'Size (pt)', type: 'number', default: '12' }],
    submitLabel: 'Apply',
    onSubmit: (v) => setSelectionFontSize(v.pt)
  });

  const insertBox = () => {
    const { editor, model, sel, inner } = getSelectionCtx('content');
    setInputModal({
      title: 'Box Selection — fill, texture, border',
      fields: [
        { key: 'body', label: 'Content', type: 'textarea', default: inner },
        { key: 'kind', label: 'Layout', type: 'select', default: 'block (own line)', options: ['block (own line)', 'box (inline)'] },
        { key: 'fill', label: 'Fill / texture', type: 'select', default: 'solid', options: ['none', 'solid', 'gradient', 'cross-hatch', 'diagonal-hatch', 'dots'] },
        { key: 'fillcolor', label: 'Fill colour', type: 'color', default: 'rgb("#ffd54a")' },
        { key: 'fillcolor2', label: 'Gradient second colour', type: 'color', default: 'rgb("#a855f7")', hint: 'Only used for the gradient fill.' },
        { key: 'border', label: 'Border style', type: 'select', default: 'solid', options: ['solid', 'dashed', 'dotted', 'none'] },
        { key: 'thickness', label: 'Border thickness', default: '1pt' },
        { key: 'bordercolor', label: 'Border colour', type: 'color', default: 'rgb("#334155")' },
        { key: 'radius', label: 'Corner radius', default: '4pt' },
        { key: 'inset', label: 'Padding', default: '8pt' },
      ],
      submitLabel: 'Insert',
      onSubmit: (v) => {
        const fn = v.kind.startsWith('block') ? 'block' : 'box';
        const a: string[] = [];
        const th = (v.thickness || '1pt').trim();
        if (v.fill === 'cross-hatch' || v.fill === 'diagonal-hatch') {
          const hs = `${th} + ${v.fillcolor}`;
          const l1 = `#place(line(start: (0%, 0%), end: (100%, 100%), stroke: ${hs}))`;
          const l2 = `#place(line(start: (100%, 0%), end: (0%, 100%), stroke: ${hs}))`;
          a.push(`fill: tiling(size: (6pt, 6pt))[${l1}${v.fill === 'cross-hatch' ? l2 : ''}]`);
        } else if (v.fill === 'dots') {
          a.push(`fill: tiling(size: (8pt, 8pt))[#place(center + horizon, circle(radius: 1.5pt, fill: ${v.fillcolor}))]`);
        } else if (v.fill === 'gradient') {
          a.push(`fill: gradient.linear(${v.fillcolor}, ${v.fillcolor2})`);
        } else if (v.fill === 'solid') a.push(`fill: ${v.fillcolor}`);
        if (v.border !== 'none') {
          if (v.border === 'solid') a.push(`stroke: ${th} + ${v.bordercolor}`);
          else a.push(`stroke: (paint: ${v.bordercolor}, thickness: ${th}, dash: "${v.border}")`);
        }
        if (v.radius && v.radius !== '0pt') a.push(`radius: ${v.radius}`);
        if (v.inset) a.push(`inset: ${v.inset}`);
        const code = `#${fn}(${a.join(', ')})[${v.body}]`;
        replaceOrInsert(sel, editor, model, v.kind.startsWith('block') ? `\n${code}\n\n` : code);
      }
    });
  };

  // ---- Layout: alignment -----------------------------------------------------
  const insertAlign = () => {
    const { editor, model, sel, inner } = getSelectionCtx('content');
    setInputModal({
      title: 'Align Content',
      fields: [
        { key: 'body', label: 'Content', type: 'textarea', default: inner },
        { key: 'h', label: 'Horizontal', type: 'select', default: 'center', options: ['left', 'center', 'right', '—'] },
        { key: 'v', label: 'Vertical', type: 'select', default: '—', options: ['—', 'top', 'horizon', 'bottom'] },
      ],
      submitLabel: 'Insert',
      onSubmit: (v) => {
        const parts = [v.h, v.v].filter(x => x && x !== '—');
        const align = parts.length ? parts.join(' + ') : 'center';
        replaceOrInsert(sel, editor, model, `\n#align(${align})[\n  ${v.body}\n]\n\n`);
      }
    });
  };

  const insertImage = () => setInputModal({
    title: 'Insert Image',
    fields: [
      { key: 'path', label: 'Image path', default: 'image.png' },
      { key: 'width', label: 'Width', default: '80%' },
      { key: 'caption', label: 'Caption (optional)', placeholder: 'leave blank for a plain image' },
      { key: 'center', label: 'Center on page', type: 'checkbox', default: 'true' },
    ],
    onSubmit: (v) => {
      const img = v.caption
        ? `#figure(\n  image("${v.path}", width: ${v.width}),\n  caption: [${v.caption}],\n)`
        : `#image("${v.path}", width: ${v.width})`;
      insertCode(centerWrap(img, v.center));
    }
  });

  const insertWhiteboard = () => {
    setInputModal({
      title: 'New Whiteboard (Excalidraw)',
      fields: [
        { key: 'name', label: 'Diagram name (without extension)', default: 'whiteboard_1' },
      ],
      submitLabel: 'Create & Open',
      onSubmit: async (v) => {
        const base = v.name || 'whiteboard_1';
        const excalidrawFile = `white_board/${base}.excalidraw`;
        const svgFile = `white_board/${base}.svg`;
        const dummySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><text y="50">Please save drawing...</text></svg>`;
        const svgBlob = new Blob([dummySvg], { type: 'image/svg+xml' });
        
        const created = await fetch(`${API}/workspace/file?create=1&path=${encodeURIComponent(excalidrawFile)}`, { method: 'POST', body: '' });
        if (created.status === 409) { notify(`A drawing called ${base} already exists. Choose another name.`); return; }
        await fetch(`${API}/workspace/upload?create=1&path=${encodeURIComponent(svgFile)}`, { method: 'POST', body: svgBlob, headers: { 'Content-Type': 'application/octet-stream' } });
        await mirrorLocalPath(excalidrawFile);
        await mirrorLocalPath(svgFile);
        
        fetchTree();
        insertCode(centerWrap(`#image("${svgFile}", width: 60%)`, 'true'));
        openFile(excalidrawFile);
      }
    });
  };

  // Wrap the selected element (figure/table/plot/image/…) in a numbered #figure
  // with a caption, so it gets a "Figure N" number and can be cross-referenced.
  const wrapInFigure = () => {
    const { editor, model, sel, inner: selected } = getSelectionCtx('');
    if (!editor || !model) return;
    editor.focus();
    setInputModal({
      title: 'Wrap in Figure',
      fields: [
        { key: 'caption', label: 'Caption', default: 'Caption' },
        { key: 'label', label: 'Label (optional)', placeholder: 'plot1', hint: 'Referenced later as @fig:plot1' },
      ],
      submitLabel: 'Wrap',
      onSubmit: (v) => {
        // Wrap the selection as a [content] block so any number of markup
        // statements (#set, #diagram, #image, #table, …) stay valid inside figure.
        const inner = selected || '#image("image.png", width: 80%)';
        const tag = v.label ? ` <fig:${v.label}>` : '';
        const fig = `#figure(\n  [${inner}],\n  caption: [${v.caption}],\n)${tag}`;
        if (sel && !sel.isEmpty()) {
          editor.executeEdits('wrap-figure', [{ range: sel, text: fig, forceMoveMarkers: true }]);
          editor.focus();
        } else {
          insertCode('\n' + fig + '\n\n');
        }
      }
    });
  };


  // Insert a commutative diagram drawn in quiver: add the fletcher import once,
  // then drop in the exported diagram code (stripping quiver's permalink comment).
  // quiver labels are LaTeX (it renders them with KaTeX) and its fletcher export
  // pastes them into Typst math verbatim — so `\bullet` arrives as an escape and
  // fails with "unknown variable: ullet". Translate the common macros.
  const insertQuiverDiagram = (code: string) => {
    ensureRule('@preview/fletcher', '#import "@preview/fletcher:0.5.8" as fletcher: diagram, node, edge');
    const clean = code.replace(/^\/\/[^\n]*\n/, '').trim()
      .replace(/\[\$(.*?)\$\]/g, (m, inner) =>
        inner.includes('\\') || /[{}]/.test(inner) ? `[$${latexMathToTypst(inner)}$]` : m);
    insertCode(`\n${clean}\n\n`);
    setShowQuiver(false);
  };

  // Insert a ready-made physics equation (Insert → Physics & Cosmology),
  // pulling in physica when the snippet needs it.
  const insertPhysicsEq = (eq: typeof PHYSICS_EQS[number]) => {
    if (eq.physica) ensureRule('@preview/physica', '#import "@preview/physica:0.9.8": *');
    insertCode(`\n$ ${eq.code} $\n\n`);
  };

  // Insert a Monaco snippet (with ${1:…} tab-stops) at the cursor so the reader
  // can Tab through the blanks. Falls back to plain text if the snippet
  // controller isn't available.
  const insertSnippet = (snippet: string) => {
    if (slideCaptureRef.current) {
      slideCaptureRef.current.insert(snippet.replace(/\$\{\d+:([^}]*)\}/g, '$1').replace(/\$\{\d+\}/g, '').replace(/\$\d+/g, ''));
      return;
    }
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const controller: any = editor.getContribution?.('snippetController2');
    if (controller && typeof controller.insert === 'function') controller.insert(snippet);
    else insertCode(snippet.replace(/\$\{\d+:([^}]*)\}/g, '$1').replace(/\$\{\d+\}/g, '').replace(/\$\d+/g, ''));
  };

  // Insert an equation-gallery template, wrapped in inline or display math.
  const insertEqTemplate = (t: EqTemplate, display: boolean) => {
    if (t.physica) ensureRule('@preview/physica', '#import "@preview/physica:0.9.8": *');
    insertSnippet(display ? `\n$ ${t.snippet} $\n\n` : `$ ${t.snippet} $`);
    setShowEqGallery(false);
  };

  const insertPhysicsTemplate = (t: EqTemplate, display: boolean) => {
    if (t.physica) ensureRule('@preview/physica', '#import "@preview/physica:0.9.8": *');
    insertSnippet(display ? `\n$ ${t.snippet} $\n\n` : `$ ${t.snippet} $`);
    setShowPhysics(false);
  };

  // Ensure a multi-line preamble block exists once, at the top of the document.
  // A multi-line setup block (e.g. #let theorem = …) is just a rule with an
  // extra trailing blank line — delegate to ensureRule to avoid duplicating the
  // once-only insert-at-top logic.
  const ensureSetup = (marker: string, block: string) => ensureRule(marker, block + '\n');

  const insertTheorem = () => setInputModal({
    title: 'Insert Theorem / Proof',
    fields: [
      { key: 'kind', label: 'Environment (each kind is numbered separately)', type: 'select', default: 'theorem', options: ['theorem', 'lemma', 'corollary', 'proposition', 'definition', 'remark', 'example', 'proof'] },
      { key: 'style', label: 'Style', type: 'select', default: 'plain', options: ['plain', 'boxed (coloured box)'], hint: 'Set once per document by the first theorem you insert.' },
      { key: 'name', label: 'Name / title (optional)', placeholder: 'e.g. Noether' },
      { key: 'label', label: 'Label (optional, plain style only)', placeholder: 'noether → @thm:noether' },
      { key: 'body', label: 'Statement', type: 'textarea', default: 'Statement here.' },
    ],
    onSubmit: (v) => {
      const boxed = v.style.startsWith('boxed');
      // Marker matches both setups (each defines `#let theorem =`).
      ensureSetup('#let theorem =', boxed ? THEOREM_SETUP_BOXED : THEOREM_SETUP);
      const body = v.body || '';
      if (v.kind === 'proof') { insertCode(`\n#proof[${body}]\n\n`); return; }
      const args = [];
      if (v.name) args.push(`name: "${v.name}"`);
      if (v.label && !boxed) args.push(`label: <thm:${v.label}>`); // boxed style isn't cross-referenceable
      const argStr = args.length ? `(${args.join(', ')})` : '';
      insertCode(`\n#${v.kind}${argStr}[${body}]\n\n`);
    }
  });

  const insertWebLink = () => setInputModal({
    title: 'Insert Web Link',
    fields: [
      { key: 'url', label: 'URL', default: 'https://' },
      { key: 'text', label: 'Link text (optional)', placeholder: 'leave blank to show the URL' },
    ],
    onSubmit: (v) => insertCode(v.text ? `#link("${v.url}")[${v.text}]` : `#link("${v.url}")`)
  });

  const insertCrossRef = () => setInputModal({
    title: 'Insert Cross-reference',
    fields: [{ key: 'label', label: 'Reference a label', default: docLabels()[0] ?? '', options: docLabels(), placeholder: 'eq:energy', hint: docLabels().length ? 'Pick an existing label from the list.' : 'No labels in this file yet — add one with Insert → Label.' }],
    submitLabel: 'Reference',
    onSubmit: (v) => { if (v.label) insertCode(`@${v.label}`); }
  });

  // Suggest label names from the context around the cursor: a slug of the nearest
  // heading, plus the conventional prefixes for the element type nearby.
  const labelSuggestions = (): string[] => {
    const editor = editorRef.current, model = editor?.getModel();
    const slug = (s: string) => s.toLowerCase().replace(/\*|_|`/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
    const out: string[] = [];
    if (editor && model) {
      const ln = editor.getPosition()?.lineNumber ?? 1;
      for (let k = ln; k >= Math.max(1, ln - 8); k--) {
        const line = model.getLineContent(k);
        const h = line.match(/^\s*=+\s+(.+?)\s*$/);
        if (h) { out.push(`sec:${slug(h[1])}`); break; }
        if (/figure\(|\bimage\(/.test(line)) out.push('fig:');
        else if (/#table\(|\btable\(/.test(line)) out.push('tab:');
        else if (/\$|math\.equation/.test(line)) out.push('eq:');
      }
    }
    for (const p of ['eq:', 'fig:', 'tab:', 'sec:']) if (!out.includes(p)) out.push(p);
    return out;
  };

  const insertLabel = () => {
    const sugg = labelSuggestions();
    setInputModal({
      title: 'Insert Label',
      fields: [{ key: 'label', label: 'Label name', default: sugg[0] || 'sec:intro', options: sugg, placeholder: 'eq:energy', hint: 'Attach to the preceding heading / equation / figure; reference it later with @name. Pick a suggestion or type your own.' }],
      submitLabel: 'Add Label',
      onSubmit: (v) => { if (v.label) insertCode(` <${v.label}>`); }
    });
  };

  // Best-effort Typst-math → sympy translation for the compute dialog.
  const typstToSympy = (s: string) => s.replace(/\$/g, '').replace(/\^/g, '**').replace(/\bdif\b/g, 'd').trim();

  // Compute on the current selection: send it to sympy (simplify / solve / diff /
  // integrate / numeric) and return the result as a typeset equation. Reuses the
  // existing code runner (equation mode → "Insert as equation").
  const computeSelection = () => {
    const { inner: selected } = getSelectionCtx('');
    setInputModal({
      title: 'Compute Selection (sympy)',
      fields: [
        { key: 'op', label: 'Operation', type: 'select', default: 'simplify', options: ['simplify', 'expand', 'factor', 'solve = 0', 'differentiate', 'integrate', 'numeric value'] },
        { key: 'expr', label: 'Expression (sympy syntax: ** for powers, * for ×)', type: 'textarea', default: typstToSympy(selected) || 'x**2 - 1' },
        { key: 'var', label: 'Variable', default: 'x' },
      ],
      submitLabel: 'Open in runner',
      onSubmit: (v) => {
        const expr = typstToSympy(v.expr);
        const va = (v.var || 'x').trim() || 'x';
        let code = expr;
        switch (v.op) {
          case 'simplify': code = `simplify(${expr})`; break;
          case 'expand': code = `expand(${expr})`; break;
          case 'factor': code = `factor(${expr})`; break;
          case 'solve = 0': {
            const eq = expr.includes('=') && !expr.includes('==')
              ? `Eq(${expr.split('=')[0]}, ${expr.split('=').slice(1).join('=')})`
              : `Eq(${expr}, 0)`;
            code = `solve(${eq}, ${va})`; break;
          }
          case 'differentiate': code = `diff(${expr}, ${va})`; break;
          case 'integrate': code = `integrate(${expr}, ${va})`; break;
          case 'numeric value': code = `N(${expr})`; break;
        }
        setCodeRunner({ initialLang: 'python', initialMode: 'equation', initialCode: code });
      }
    });
  };

  // Add a #bibliography(...) call at the end of the document if it isn't there yet.
  const ensureBibliography = () => {
    const editor = editorRef.current, model = editor?.getModel();
    if (!editor || !model) return;
    if (model.getValue().includes('#bibliography(')) return;
    const last = model.getLineCount();
    const col = model.getLineMaxColumn(last);
    editor.executeEdits('bib', [{ range: { startLineNumber: last, startColumn: col, endLineNumber: last, endColumn: col } as any, text: '\n\n#bibliography("refs.bib")\n', forceMoveMarkers: true }]);
    editor.focus();
  };

  // Toggle numbering on the heading or block-equation under the cursor.
  const toggleNumbering = () => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;
    const pos = editor.getPosition();
    if (!pos) return;
    const ln = pos.lineNumber;
    const line = model.getLineContent(ln);
    let next: string | null = null;

    const mHeadNum = line.match(/^(\s*)(=+)\s+(.*?)\s*$/);
    const mHeadUn = line.match(/^(\s*)#heading\(level:\s*(\d+),\s*numbering:\s*none\)\[(.*)\]\s*$/);
    const mEqUn = line.match(/^(\s*)#math\.equation\(block:\s*true,\s*numbering:\s*none,\s*(\$.*\$)\)\s*(<[^>]+>)?\s*$/);
    const mEqNum = line.match(/^(\s*)(\$.*\$)\s*(<[^>]+>)?\s*$/);

    if (mHeadUn) {
      next = `${mHeadUn[1]}${'='.repeat(Number(mHeadUn[2]))} ${mHeadUn[3]}`;
    } else if (mHeadNum) {
      next = `${mHeadNum[1]}#heading(level: ${mHeadNum[2].length}, numbering: none)[${mHeadNum[3]}]`;
    } else if (mEqUn) {
      next = `${mEqUn[1]}${mEqUn[2]}${mEqUn[3] ? ' ' + mEqUn[3] : ''}`;
    } else if (mEqNum) {
      next = `${mEqNum[1]}#math.equation(block: true, numbering: none, ${mEqNum[2]})${mEqNum[3] ? ' ' + mEqNum[3] : ''}`;
    }

    if (next === null) { setErrorLogs('Toggle numbering: place the cursor on a heading (= ...) or a block equation ($ ... $).'); return; }
    editor.executeEdits('toggle-numbering', [{
      range: { startLineNumber: ln, startColumn: 1, endLineNumber: ln, endColumn: line.length + 1 } as any,
      text: next, forceMoveMarkers: true
    }]);
    editor.focus();
  };
  toggleNumberingRef.current = toggleNumbering;

  // Turn equation numbering on/off for the whole document by flipping the
  // `#set math.equation(numbering: …)` rule (adds one if missing).
  const toggleEquationNumbering = () => {
    const editor = editorRef.current, model = editor?.getModel();
    if (!editor || !model) return;
    const text = model.getValue();
    const re = /#set\s+math\.equation\(numbering:\s*("[^"]*"|none|[^)]+)\)/;
    const m = text.match(re);
    if (m) {
      const off = m[1].trim() !== 'none';
      const newLine = `#set math.equation(numbering: ${off ? 'none' : '"(1)"'})`;
      const start = text.indexOf(m[0]);
      const from = model.getPositionAt(start), to = model.getPositionAt(start + m[0].length);
      editor.executeEdits('eq-num', [{ range: { startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: to.lineNumber, endColumn: to.column } as any, text: newLine, forceMoveMarkers: true }]);
      setErrorLogs(null);
    } else {
      ensureRule('math.equation(numbering', '#set math.equation(numbering: "(1)")');
    }
    editor.focus();
  };

  // Number / un-number *this* equation only (independent of the document-wide
  // toggle). Operates on the selection, or the equation on the current line.
  // A numbered equation becomes `#math.equation(block: true, numbering: "(1)", $…$)`
  // (centred + numbered, whatever the global setting); toggling flips it to `none`.
  const toggleThisEquationNumber = () => {
    const editor = editorRef.current, model = editor?.getModel();
    if (!editor || !model) return;
    editor.focus();
    const rawSelection = editor.getSelection();
    const sel = rawSelection ? graphemeSafeSelection(model, rawSelection) : rawSelection;
    let text: string, range: any;
    if (sel && !sel.isEmpty()) {
      text = model.getValueInRange(sel); range = sel;
    } else {
      const ln = editor.getPosition()?.lineNumber ?? 1;
      text = model.getLineContent(ln);
      range = { startLineNumber: ln, startColumn: 1, endLineNumber: ln, endColumn: model.getLineMaxColumn(ln) };
    }
    let out: string;
    const wrapped = text.match(/#math\.equation\(block:\s*true,\s*numbering:\s*(none|"[^"]*"),\s*(\$[\s\S]*\$)\s*\)/);
    if (wrapped) {
      // Already an explicit numbered/unnumbered equation → flip its numbering.
      const flip = wrapped[1] === 'none' ? '"(1)"' : 'none';
      out = text.replace(wrapped[0], `#math.equation(block: true, numbering: ${flip}, ${wrapped[2]})`);
    } else {
      // Find a $…$ (or treat the whole selection as the body) and number it.
      const eq = text.match(/\$[\s\S]*?\$/);
      const body = eq ? eq[0].slice(1, -1).trim() : text.trim();
      const equation = `#math.equation(block: true, numbering: "(1)", $ ${body} $)`;
      out = eq ? text.replace(eq[0], equation) : equation;
    }
    editor.executeEdits('eq-num-one', [{ range, text: out, forceMoveMarkers: true }]);
    editor.focus();
  };

  // Turn the selected lines into a bullet (-) or numbered (+) list. With no
  // selection, insert a small starter list.
  const makeList = (marker: '-' | '+') => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;
    editor.focus();
    const sel = editor.getSelection();
    if (!sel || sel.isEmpty()) {
      insertCode(`\n${marker} First item\n${marker} Second item\n${marker} Third item\n\n`);
      return;
    }
    const lines = [];
    for (let ln = sel.startLineNumber; ln <= sel.endLineNumber; ln++) {
      const text = model.getLineContent(ln);
      lines.push(text.trim() ? `${marker} ${text.replace(/^\s*[-+]\s+/, '')}` : text);
    }
    editor.executeEdits('list', [{
      range: { startLineNumber: sel.startLineNumber, startColumn: 1, endLineNumber: sel.endLineNumber, endColumn: model.getLineMaxColumn(sel.endLineNumber) } as any,
      text: lines.join('\n'), forceMoveMarkers: true
    }]);
    editor.focus();
  };

  const insertMultilineEquation = () => {
    ensureRule('math.equation(numbering', '#set math.equation(numbering: "(1)")');
    insertCode('\n$\n  a &= b + c \\\n    &= d + e\n$\n\n');
  };

  // Nest / un-nest list items by shifting the selected lines two spaces — Typst
  // reads indentation as list depth, so this turns items into sub-items.
  const shiftIndent = (dir: 1 | -1) => {
    const editor = editorRef.current, model = editor?.getModel();
    if (!editor || !model) return;
    editor.focus();
    const sel = editor.getSelection();
    if (!sel) return;
    const from = sel.startLineNumber, to = sel.isEmpty() ? sel.startLineNumber : sel.endLineNumber;
    const edits: any[] = [];
    for (let ln = from; ln <= to; ln++) {
      const t = model.getLineContent(ln);
      if (dir > 0) {
        if (t.trim()) edits.push({ range: { startLineNumber: ln, startColumn: 1, endLineNumber: ln, endColumn: 1 }, text: '  ', forceMoveMarkers: true });
      } else {
        const m = t.match(/^ {1,2}/);
        if (m) edits.push({ range: { startLineNumber: ln, startColumn: 1, endLineNumber: ln, endColumn: m[0].length + 1 }, text: '', forceMoveMarkers: true });
      }
    }
    if (edits.length) editor.executeEdits('indent', edits);
    editor.focus();
  };

  // Insert a nested list starter (list-inside-list) or a term/definition list.
  const insertNestedList = () => insertCode('\n- First point\n  - Sub-point\n  - Sub-point\n    + Numbered sub-sub-point\n- Second point\n\n');
  const insertTermList = () => insertCode('\n/ Term: its definition or explanation.\n/ Second term: another definition.\n\n');

  // Slide building blocks. The floating box is plain built-in Typst; the
  // subfigure grid and the fletcher diagram each pull a small package, imported
  // once at the top of the document (skipped if it's already there).
  const insertFloatingBox = () => insertCode(
    '\n// Floating text box — move it by changing dx/dy (0% = top-left, 100% = bottom-right).\n' +
    '#place(top + left, dx: 55%, dy: 25%, block(\n' +
    '  fill: yellow.lighten(60%), inset: 8pt, radius: 4pt, stroke: 0.5pt,\n' +
    ')[\n  Floating callout \\\n  placed anywhere\n])\n');

  const insertSubfigures = () => {
    ensureSetup('@preview/subpar', '#import "@preview/subpar:0.2.2"');
    // Unique suffix per insert so two subfigure blocks never clash on labels.
    const id = Math.random().toString(36).slice(2, 7);
    insertCode(
      '\n#subpar.grid(\n' +
      `  figure(rect(width: 100%, height: 3cm, fill: luma(230)), caption: [left]), <${id}-a>,\n` +
      `  figure(rect(width: 100%, height: 3cm, fill: luma(200)), caption: [right]), <${id}-b>,\n` +
      '  columns: (1fr, 1fr),\n' +
      `  caption: [Two panels, @${id}-a and @${id}-b.],\n` +
      `  label: <fig-${id}>,\n)\n\n`);
  };

  const insertFletcher = () => {
    ensureSetup('@preview/fletcher', '#import "@preview/fletcher:0.5.8" as fletcher: node, edge');
    insertCode(
      '\n#fletcher.diagram(\n  node-stroke: 0.5pt,\n' +
      '  node((0,0), [Input]), edge("->"),\n' +
      '  node((1,0), [Process]), edge("->"),\n' +
      '  node((2,0), [Output]),\n)\n\n');
  };

  // --- Text features: callouts, notes, quotes, typographic emphasis ----------
  // Self-contained callout (no external package): a coloured, left-ruled block
  // whose colour, icon and title follow the chosen kind.
  const CALLOUT_SETUP = `#let callout(body, kind: "note") = {
  let (c, ic, tt) = if kind == "warning" { (orange, "⚠", "Warning") } else if kind == "definition" { (purple, "❖", "Definition") } else if kind == "example" { (green, "▸", "Example") } else if kind == "important" { (red, "‼", "Important") } else { (blue, "ℹ", "Note") }
  block(fill: c.lighten(90%), stroke: (left: 3pt + c), radius: 4pt, inset: 10pt, width: 100%, breakable: true)[
    #text(fill: c.darken(15%), weight: "bold")[#ic #h(4pt) #tt]
    #v(3pt)
    #body
  ]
}`;
  // Margin note via the `drafting` package: notes auto-stack in the right margin
  // (no overlap even when several sit close together) and adapt to the page's
  // actual margin — unlike the old fixed-offset `place`, which collided with
  // dense text and piled notes on top of each other. Tufte-style: small grey
  // text, no box.
  const SIDENOTE_SETUP = `#import "@preview/drafting:0.2.2": margin-note
#let sidenote(body) = margin-note(stroke: none, text(size: 8.5pt, fill: gray.darken(25%), body))`;

  const insertCallout = () => setInputModal({
    title: 'Insert Callout / Admonition',
    fields: [
      { key: 'kind', label: 'Type', type: 'select', default: 'note', options: ['note', 'important', 'warning', 'definition', 'example'] },
      { key: 'body', label: 'Content', type: 'textarea', default: 'Your text here.' },
    ],
    submitLabel: 'Insert',
    onSubmit: (v) => { ensureSetup('#let callout', CALLOUT_SETUP); insertCode(`\n#callout(kind: "${v.kind}")[${v.body}]\n\n`); },
  });

  const insertFootnote = () => {
    const { editor, model, sel, inner } = getSelectionCtx('note text');
    if (sel && model && !sel.isEmpty()) replaceOrInsert(sel, editor, model, `#footnote[${inner}]`);
    else insertCode('#footnote[note text]');
  };

  const insertHRule = () => insertCode('\n#line(length: 100%, stroke: 0.5pt)\n');
  // Issue #56: a tagged comment, `// TODO (name, date): `, with the tag picked
  // from a short list. On an empty line it fills the line; after text it goes at
  // the end of the line, the way a note beside the text is usually written.
  const insertTaggedComment = () => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    const pos = editor?.getPosition();
    if (!editor || !model || !pos) return;
    const line = model.getLineContent(pos.lineNumber);
    const end = { lineNumber: pos.lineNumber, column: line.length + 1 };
    editor.setPosition(end);
    const escape = (t: string) => t.replace(/[\\$}]/g, m => `\\${m}`);
    const head = escape(taggedCommentHead('\u0000')).replace('\u0000', `\${1|${commentTags().join(',')}|}`);
    const snippet = `${line.trim() ? (line.endsWith(' ') ? '' : ' ') : ''}// ${head}: $0`;
    const controller: any = editor.getContribution?.('snippetController2');
    if (controller?.insert) controller.insert(snippet);
    else editor.executeEdits('tagged-comment', [{ range: new monaco!.Range(end.lineNumber, end.column, end.lineNumber, end.column), text: snippet.replace(/\$\{1\|([^,|]+)[^}]*\}/, '$1').replace('$0', '') }]);
    editor.focus();
  };

  const insertSideNote = () => setInputModal({
    title: 'Insert Margin / Side Note',
    fields: [{ key: 'body', label: 'Note (appears in the right margin)', type: 'textarea', default: 'side note' }],
    submitLabel: 'Insert',
    onSubmit: (v) => { ensureSetup('#let sidenote', SIDENOTE_SETUP); insertCode(`#sidenote[${v.body}]`); },
  });

  // Insert an empty fenced code block and drop the cursor on the blank line
  // inside it (⌘⇧B, or Insert → Code → Code Block).
  const insertCodeBlock = () => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) { insertCode('\n```\n\n```\n'); return; }
    const sel = editor.getSelection();
    const line = sel ? sel.startLineNumber : model.getLineCount();
    editor.executeEdits('code-block', [{
      range: { startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 } as any,
      text: '```\n\n```\n', forceMoveMarkers: true,
    }]);
    editor.setPosition({ lineNumber: line + 1, column: 1 });
    editor.focus();
  };

  const insertBlockQuote = () => setInputModal({
    title: 'Insert Block Quote',
    fields: [
      { key: 'body', label: 'Quotation', type: 'textarea', default: 'Quoted text.' },
      { key: 'author', label: 'Attribution (optional)', default: '', placeholder: 'e.g. Dirac, 1928' },
    ],
    submitLabel: 'Insert',
    onSubmit: (v) => { const attr = v.author ? `attribution: [${v.author}], ` : ''; insertCode(`\n#quote(block: true, ${attr})[${v.body}]\n\n`); },
  });

  const insertTracking = () => setInputModal({
    title: 'Letter Spacing (tracking)',
    fields: [{ key: 'amt', label: 'Tracking (em — try 0.08)', default: '0.08' }],
    submitLabel: 'Apply',
    onSubmit: (v) => { const { editor, model, sel, inner } = getSelectionCtx('spaced'); replaceOrInsert(sel, editor, model, `#text(tracking: ${v.amt}em)[${inner}]`); },
  });

  // Change the font size of the selected text (wraps in #text(size: ..pt)[...]).
  const setSelectionFontSize = (pt: string) => {
    if (!pt) return;
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;
    editor.focus();
    const rawSelection = editor.getSelection();
    const sel = rawSelection ? graphemeSafeSelection(model, rawSelection) : rawSelection;
    if (sel && !sel.isEmpty()) {
      const inner = model.getValueInRange(sel);
      editor.executeEdits('font-size', [{ range: sel, text: `#text(size: ${pt}pt)[${inner}]`, forceMoveMarkers: true }]);
    } else {
      insertCode(`#text(size: ${pt}pt)[text]`);
    }
    editor.focus();
  };

  const getOutline = () => {
    if (!activeTab) return [];
    const lines = activeTab.content.split('\n');
    const found = lines.map((line, i) => {
      const match = line.match(/^(=+)\s+(.*)/);
      if (!match) return null;
      return { level: match[1].length, text: headingTitle(match[2]), line: i + 1, children: 0 };
    }).filter(Boolean) as OutlineEntry[];
    // How many entries each heading owns, so one with nothing under it gets no
    // twisty and one that is collapsed knows how much to hide.
    for (let at = 0; at < found.length; at++) {
      let count = 0;
      while (at + count + 1 < found.length && found[at + count + 1].level > found[at].level) count++;
      found[at].children = count;
    }
    return found;
  };

  const jumpToLine = (line: number) => {
    if (!editorRef.current) return;
    editorRef.current.revealLineInCenter(line);
    editorRef.current.setPosition({ lineNumber: line, column: 1 });
    editorRef.current.focus();
  };

  // Parse `typst compile` diagnostics into structured, clickable problems.
  const parseProblems = (logs: string | null): EditorProblem[] => {
    if (!logs) return [];
    const lines = logs.split('\n');
    const out: EditorProblem[] = [];
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^\s*(error|warning):\s*(.*)$/);
      if (!m) continue;
      const prob: EditorProblem = { severity: m[1] as 'error' | 'warning', message: m[2].trim(), source: 'Typst compiler' };
      // The location line (┌─ file:line:col) usually follows within a few lines.
      let fromPackage = false;
      for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
        if (lines[j].includes('@preview/')) fromPackage = true; // location points inside a package
        // The whole path after the box-drawing arrow, spaces, backslashes and
        // drive letters included; a bare name would match a file of the same
        // name in another folder.
        const loc = lines[j].match(/─\s+(.+):(\d+):(\d+)\s*$/) || lines[j].match(/([\w./\\-]+):(\d+):(\d+)/);
        if (loc) { prob.file = loc[1].trim().replace(/\\/g, '/'); prob.line = Number(loc[2]); prob.col = Number(loc[3]); break; }
      }
      // Skip warnings that originate inside an imported package (e.g. mitex's own
      // deprecation notices) — the user can't act on them and they only add noise.
      if (fromPackage && prob.severity === 'warning') continue;
      out.push(prob);
    }
    return out;
  };
  const compileProblems = useMemo(() => parseProblems(errorLogs), [errorLogs]);
  const problems = useMemo(() => {
    // A compile error in the open file stops being true the moment the text it
    // came from is edited. Once tinymist has checked the text as it is now and
    // found no errors, the old ones go, instead of waiting out the compile
    // delay and the next compile. An error from compiling the current text, or
    // in another file, always stays.
    const tab = activeTab;
    // Only an exact match: the path as the project names it, or an absolute
    // path that ends in it. Anything looser keeps the error.
    // Only an exact match: the path as the project names it, or the absolute
    // path of that file in this project. A package in the cache can have a
    // file of the same name, and its errors are not the open file's.
    const root = (workspacePathRef.current || '').replace(/\\/g, '/').replace(/\/+$/, '');
    const isOpenFile = (file?: string) => {
      if (!tab || !file) return false;
      const f = file.replace(/\\/g, '/').replace(/^\.\//, ''), t = tab.path.replace(/\\/g, '/');
      return f === t || (!!root && f.toLowerCase() === `${root}/${t}`.toLowerCase());
    };
    const fixedSince = !!tab && tinymist.checked?.path === tab.path && tinymist.checked.content === tab.content
      && tinymist.checked.errors === 0 && errorsCompiledFrom[tab.path] !== undefined && errorsCompiledFrom[tab.path] !== tab.content;
    const fromCompile = fixedSince ? compileProblems.filter(problem => !isOpenFile(problem.file)) : compileProblems;
    if (!fromCompile.length) return tinymist.problems;
    // Compiler errors describe the actual PDF build. Keep Tinymist's warnings,
    // information and hints without duplicating speculative LSP errors.
    return [...fromCompile, ...tinymist.problems.filter(problem => problem.severity !== 'error')];
  }, [compileProblems, tinymist.problems, tinymist.checked, activeTab, errorsCompiledFrom]);

  // The last non-empty error list. Diagnostics are cleared and re-published on
  // every recompile, so mid-cycle the list is briefly empty — showing the held
  // copy instead keeps the Problems card from collapsing and re-growing on each
  // keystroke while an error is on screen.
  const lastErrsRef = useRef<EditorProblem[]>([]);

  const jumpToProblem = async (p: EditorProblem) => {
    if (!p.line) return;
    if (p.file && p.file !== activeTabPath && !p.file.includes('@preview')) {
      // The path as the compiler gave it, made relative to the project when it
      // is absolute; the bare name only when nothing in the project has the
      // whole path, so a chapter is not confused with a same-named file.
      const root = (workspacePathRef.current || '').replace(/\\/g, '/').replace(/\/+$/, '');
      const full = p.file.replace(/\\/g, '/').replace(/^\.\//, '');
      const relative = root && full.toLowerCase().startsWith(root.toLowerCase() + '/') ? full.slice(root.length + 1) : full;
      const base = relative.split('/').pop() || relative;
      const known = (path: string) => tabs.some(t => t.path === path) || !!findNode(fileTree, path);
      const target = known(relative) ? relative : known(base) ? base : null;
      if (target && target !== activeTabPath) await openFile(target);
      else if (!target) return;
    }
    const ed = editorRef.current;
    if (!ed) return;
    ed.revealLineInCenter(p.line);
    ed.setPosition({ lineNumber: p.line, column: p.col || 1 });
    ed.focus();
  };

  // Bidirectional PDF ↔ source sync. Both directions match a multi-word phrase
  // (not a lone word), so a word that repeats can't send you to the wrong line,
  // and both refuse to jump when the phrase can't be confidently pinned down.
  const syncDecorations = useRef<string[]>([]);

  const flashSourceRange = (line: number, col: number, len: number) => {
    const ed = editorRef.current; if (!ed) return;
    ed.revealLineInCenter(line);
    ed.setPosition({ lineNumber: line, column: col });
    ed.focus();
    const range = { startLineNumber: line, startColumn: col, endLineNumber: line, endColumn: col + Math.max(1, len) };
    syncDecorations.current = ed.deltaDecorations(syncDecorations.current, [{ range, options: { inlineClassName: 'sync-flash' } }]);
    setTimeout(() => { if (editorRef.current) syncDecorations.current = editorRef.current.deltaDecorations(syncDecorations.current, []); }, 1300);
  };

  const flashWhenFileReady = (path: string, line: number, column = 1, length = 0, wanted: () => boolean = () => true) => {
    let attempts = 0;
    const tryFlash = () => {
      if (!wanted()) return;
      const modelPath = editorRef.current?.getModel()?.uri.path.replace(/^\//, '');
      if (activeTabRef.current?.path === path && modelPath === path) {
        flashSourceRange(line, column, length);
      } else if (attempts++ < 40) {
        setTimeout(tryFlash, 25);
      }
    };
    tryFlash();
  };

  // Flatten the active model into positioned word tokens, skipping line comments
  // so `// note` text can't be matched. Markup punctuation (#, =, *, _, $ …) is
  // dropped naturally since only word characters form tokens.
  const tokenizeSourceModel = (model: any): { w: string; line: number; col: number }[] => {
    const out: { w: string; line: number; col: number }[] = [];
    const lc = model.getLineCount();
    for (let ln = 1; ln <= lc; ln++) {
      const text = model.getLineContent(ln);
      const ci = text.indexOf('//');
      for (const t of tokenizeLine(text)) {
        if (ci !== -1 && t.offset >= ci) break;
        out.push({ w: t.w, line: ln, col: t.offset + 1 });
      }
    }
    return out;
  };

  // One Typst query per successful PDF revision, shared by both navigation
  // directions. A blob URL is unique to a compile, so it is a natural cache key
  // and stale equation coordinates cannot survive a recompile or workspace swap.
  const getCompiledMathMap = useCallback((): Promise<CompiledEquation[]> => {
    if (!pdfUrl) return Promise.resolve([]);
    const revision = `${currentMain}\0${pdfUrl}`;
    const cached = compiledMathCacheRef.current;
    if (cached?.revision === revision) return cached.promise;
    const promise = (async () => {
      const response = await fetch(`${API}/workspace/math-locations?main=${encodeURIComponent(currentMain)}`);
      if (!response.ok) throw new Error(`math locations ${response.status}`);
      const data = await response.json();
      const raw: any[] = Array.isArray(data?.equations) ? data.equations : [];
      // Counted over everything the query returned, not over what survives the
      // checks below, so it stays in step with a scan of the source.
      let blocks = 0;
      return raw.flatMap((entry, equationIndex): CompiledEquation[] => {
        if (!Array.isArray(entry) || entry.length < 2) return [];
        const block = entry[2] === true;
        if (block) blocks++;
        const printed = Number(entry[3]);
        const number = block && Number.isFinite(printed) && printed > 0 ? printed : null;
        const page = Number(entry[0]?.page);
        const x = Number.parseFloat(String(entry[0]?.x));
        const y = Number.parseFloat(String(entry[0]?.y));
        if (!Number.isFinite(page) || !Number.isFinite(x) || !Number.isFinite(y)) return [];
        const glyphs: string[] = [];
        collectCompiledMathGlyphs(entry[1], glyphs);
        return [{
          position: { page, x, y },
          words: tokenizeRenderedText(glyphs.join(' ')),
          equationIndex,
          block,
          number,
          blockOrdinal: blocks,
        }];
      });
    })().catch(() => {
      // Do not poison this PDF revision after a transient process/startup error.
      if (compiledMathCacheRef.current?.promise === promise) compiledMathCacheRef.current = null;
      return [];
    });
    compiledMathCacheRef.current = { revision, promise };
    return promise;
  }, [currentMain, pdfUrl]);

  // Reverse: a PDF word (with its neighbours) → the exact source location.
  // Typst records where every glyph on the page was written. The backend lays
  // the document out again and reads that position off the glyph under the
  // pointer, which is exact where matching words can only be likely. Answers
  // false when it cannot say, and the matching in `reverseSync` takes over.
  const jumpToWritten = async (p: SyncPayload, stillCurrent: () => boolean): Promise<boolean> => {
    const point = p.documentPosition;
    if (!point?.width || !point.height || !point.pages) return false;
    let answer: any;
    try {
      const res = await fetch(`${API}/sync/jump`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ main: currentMainRef.current, page: point.page, x: point.x, y: point.y,
          pages: point.pages, width: point.width, height: point.height, shows: point.shows }),
      });
      if (!res.ok) return false;
      answer = await res.json();
    } catch { return false; }
    // Answered after a newer double-click: that one decides where to go, and
    // this one must not fall back to matching against whatever is open now.
    if (!stillCurrent()) return true;

    if (answer?.found === 'package') {
      setErrorLogs(`That text is written by the ${answer.package} package, not anywhere in this project.`);
      return true;
    }
    if (answer?.found !== 'source' || typeof answer.path !== 'string') return false;
    const { path, line, column } = answer as { path: string; line: number; column: number };
    if (!stillCurrent()) return true;

    const lineText = async () => {
      const model = editorRef.current?.getModel();
      if (activeTabRef.current?.path === path && model && line <= model.getLineCount()) return model.getLineContent(line);
      try {
        const res = await fetch(`${API}/workspace/file?path=${encodeURIComponent(path)}`);
        return res.ok ? (await res.text()).split('\n')[line - 1] ?? '' : '';
      } catch { return ''; }
    };
    const text = await lineText();
    // The word around the column, to highlight. Chinese, Japanese and Thai put
    // no spaces between words, so where the browser can split words properly it
    // does; otherwise a run of letters, digits and combining marks. Never `_`,
    // which in Typst is emphasis in prose and a subscript in math.
    const at = column - 1;
    let before = text.slice(0, at).match(/[\p{L}\p{N}\p{M}]*$/u)?.[0] ?? '';
    let after = text.slice(at).match(/^[\p{L}\p{N}\p{M}]*/u)?.[0] ?? '';
    const Segmenter = (Intl as { Segmenter?: new (locale?: string, options?: { granularity: string }) => { segment(t: string): Iterable<{ segment: string; index: number; isWordLike?: boolean }> } }).Segmenter;
    if (Segmenter && (before || after)) {
      const run = before + after;
      const cut = before.length;
      let last = null;
      for (const piece of new Segmenter(undefined, { granularity: 'word' }).segment(run)) {
        last = piece;
        const end = piece.index + piece.segment.length;
        if (piece.index <= cut && cut < end) { last = null; before = run.slice(piece.index, cut); after = run.slice(cut, end); break; }
      }
      // Nothing contains the cut when it sits at the very end of the run.
      if (last) { before = run.slice(last.index); after = ''; }
    }
    const word = before + after;

    // A `typst` on PATH of another version can break the lines of a page in
    // other places without changing the page's size, so there the answer has
    // to name the word that was clicked before it is believed. Prose only:
    // a formula's glyphs are seldom spelled the way its source is.
    if (!answer.sameTypst && !p.mathHint) {
      const clicked = (p.words[usableFocus(p.words, p.focus)] || '').toLowerCase();
      const found = word.toLowerCase();
      if (clicked && /^\p{L}+$/u.test(clicked) && !(found.includes(clicked) || (found && clicked.includes(found)))) return false;
    }

    const start = column - before.length;
    const length = Math.max(1, word.length);
    // Reading the file may have taken a while; by now the reader may have
    // double-clicked somewhere else, and that click decides where to go.
    if (!stillCurrent()) return true;
    if (activeTabRef.current?.path === path) {
      flashSourceRange(line, start, length);
    } else {
      setSelectedPaths([path]);
      setLastSelectedPath(path);
      await openFileRef.current(path);
      // Opening a file waits on a read; by then this click may be the older one.
      if (!stillCurrent()) return true;
      flashWhenFileReady(path, line, start, length, stillCurrent);
    }
    return true;
  };

  const reverseSyncClicks = useRef(0);
  const reverseSync = useCallback(async (p: SyncPayload) => {
    // The preview numbers its double-clicks; anything else asking for a jump
    // counts as the newest.
    const click = p.clickId ?? reverseSyncClicks.current + 1;
    reverseSyncClicks.current = Math.max(reverseSyncClicks.current, click);
    const current = () => click === reverseSyncClicks.current;
    if (await jumpToWritten(p, current)) return;
    if (!current()) return;
    const editor = editorRef.current; const model = editor?.getModel();
    if (!editor || !model) return;
    // Not always the token under the pointer: a digit is no use as an anchor,
    // because the PDF hands them over one span at a time and the source keeps
    // its numbers whole.
    const focusIndex = usableFocus(p.words, p.focus);
    let focusWord = p.words[focusIndex] || '';

    // A numbered equation says which one it is, right there on the page — and
    // that beats any amount of symbol matching, provided the number is turned
    // back into the right place.
    //
    // The obvious way, jumping to the nth `$ … $` in the file, assumes every
    // block equation is numbered. Papers are full of ones that are not, so the
    // count runs ahead of the numbering and the jump lands several equations
    // early. Typst knows what it printed, so ask it: the compiled map carries
    // each equation's number alongside which block equation it is.
    if (p.equationNumber) {
      const equations = await getCompiledMathMap();
      if (!current()) return;
      const printed = equations.find(equation => equation.number === p.equationNumber);
      const counted = blockEquationStart(model.getLinesContent(), printed ? printed.blockOrdinal : p.equationNumber);
      if (counted) {
        const sourceWords = new Set(tokenizeTypstMathSource(counted.text));
        const shown = p.words.filter(word => sourceWords.has(word)).length;
        const distinct = new Set(p.words).size;
        // Typst's own numbering can be taken at its word. A guessed ordinal has
        // to earn it, or a formula sharing a `nu` with the right one is enough
        // to send the jump to the wrong page.
        const agrees = printed
          ? shown > 0
          : shown >= Math.max(2, Math.round(distinct * 0.34));
        if (!p.words.length || agrees) {
          flashSourceRange(counted.line, counted.column, 1);
          return;
        }
      }
    }

    const src = tokenizeSourceModel(model);
    const prior = Math.round(p.docFraction * src.length);
    // The repeat counts occurrences of the word that was clicked, so it only
    // applies while that is still the word being matched.
    const res = focusWord
      ? bestMatch(src.map(s => s.w), p.words, focusIndex, prior, focusIndex === p.focus ? p.repeat : null)
      : null;
    const repeatedMathFocus = !!(p.mathHint && focusWord
      && src.reduce((count, token) => count + Number(token.w === focusWord), 0) > 1);
    if (res && !repeatedMathFocus) {
      const tok = src[res.index];
      flashSourceRange(tok.line, tok.col, tok.w.length);
      return;
    }

    // Overleaf can ask `synctex edit` for a source span at a PDF coordinate.
    // Typst has no SyncTeX file, but its evaluator can query the real positions
    // and structured bodies of compiled equation elements. Use that precise
    // document map only after the zero-latency text matcher misses. It handles
    // operators/fraction bars with no PDF text and imported math glyphs without
    // keeping a second preview process alive.
    let compiledMathWords: string[] = [];
    if (p.documentPosition) {
      const equations = await getCompiledMathMap();
      if (!current()) return;
      const point = p.documentPosition;
      const candidates = equations
          .filter(equation => equation.position.page === point.page)
          // A block equation's reported x is its containing block's left edge,
          // while the formula itself may be centred. Vertical distance is the
          // reliable discriminator; x only breaks close inline-equation ties.
          .sort((a, b) => (Math.abs(a.position.y - point.y) + Math.abs(a.position.x - point.x) * 0.04)
            - (Math.abs(b.position.y - point.y) + Math.abs(b.position.x - point.x) * 0.04));
        const nearest = candidates[0];
        if (nearest && Math.abs(nearest.position.y - point.y) <= 52) {
          compiledMathWords = nearest.words;
          if (compiledMathWords.length) {
            const srcWords = src.map(token => token.w);
            // PDF query results are in document order. When two formulas have
            // nearly identical text, use that ordinal to choose the matching
            // source occurrence; a whole-document PDF fraction is too coarse
            // for two adjacent equations near the top of a long document.
            const equationPrior = equations.length > 1
              ? Math.round(nearest.equationIndex / (equations.length - 1) * Math.max(0, src.length - 1))
              : prior;
            const preferred = focusWord ? compiledMathWords.indexOf(focusWord) : -1;
            const focuses = preferred >= 0
              ? [preferred, ...compiledMathWords.map((_, index) => index).filter(index => index !== preferred)]
              : compiledMathWords.map((_, index) => index);
            let winner: { index: number; score: number; distance: number } | null = null;
            for (const formulaFocus of focuses) {
              const match = bestMatch(srcWords, compiledMathWords, formulaFocus, equationPrior);
              if (!match) continue;
              const candidate = { index: match.index, score: match.score, distance: Math.abs(match.index - equationPrior) };
              if (!winner || candidate.score > winner.score
                || (candidate.score === winner.score && candidate.distance < winner.distance)) winner = candidate;
            }
            if (winner && (winner.score > 0 || compiledMathWords.length === 1)) {
              const token = src[winner.index];
              flashSourceRange(token.line, token.col, token.w.length);
              return;
            }
            if (!focusWord) {
              focusWord = compiledMathWords.find(word => /\p{L}/u.test(word) && word.length > 1)
                || compiledMathWords[0]
                || '';
            }
          }
        }
    }

    // Not in the active file — search the workspace, disambiguating by the
    // surrounding PDF words, and open the best-scoring file/line.
    if (focusWord) try {
      const contextWords = compiledMathWords.length ? compiledMathWords : p.words;
      const ctx = contextWords.filter(word => word !== focusWord);
      const resp = await fetch(`${API}/workspace/search?q=${encodeURIComponent(focusWord)}`);
      const hits = await resp.json();
      if (!current()) return;
      if (Array.isArray(hits) && hits.length) {
        let bestHit = hits[0], bestLine = hits[0].matches[0].lineNum, bestScore = -1;
        for (const hit of hits) for (const m of hit.matches) {
          const text = (m.text || '').toLowerCase();
          const score = ctx.reduce((n, w) => n + (text.includes(w) ? 1 : 0), 0);
          if (score > bestScore) { bestScore = score; bestHit = hit; bestLine = m.lineNum; }
        }
        setSelectedPaths([bestHit.path]);
        setLastSelectedPath(bestHit.path);
        await openFileRef.current(bestHit.path);
        if (!current()) return;
        flashWhenFileReady(bestHit.path, bestLine, 1, 0, current);
        return;
      }
    } catch {}
    // Genuinely couldn't locate it (e.g. rendered math) — say so, don't guess.
    setErrorLogs(focusWord
      ? `Couldn't locate “${focusWord}” in the source. The rendered content may come from a package or generated value.`
      : "Couldn't map that rendered object to source. Recompile and try the centre of the formula.");
  }, [getCompiledMathMap]);

  // Forward: the editor cursor → reveal & flash the matching word/equation in
  // the PDF. Prose stays synchronous; math shares the revision-cached compiled
  // equation map used by reverse sync.
  const forwardSync = useCallback(async () => {
    const ed = editorRef.current; const model = ed?.getModel();
    if (!ed || !model || !pdfRef.current) return;
    const pos = ed.getPosition(); if (!pos) return;
    const total = model.getLineCount();
    const cursorLineText = model.getLineContent(pos.lineNumber);
    const mathAtCursor = cursorIsInMath(model, pos.lineNumber, pos.column)
      || /#(?:math\.)?equation\s*\(/.test(cursorLineText);

    if (mathAtCursor) {
      const sourceWords = tokenizeTypstMathSource(mathSourceFragment(model, pos.lineNumber));
      const equations = await getCompiledMathMap();
      if (sourceWords.length && equations.length) {
        const ordinal = mathEquationOrdinal(model, pos.lineNumber);
        let best: { equation: CompiledEquation; score: number; ordinalDistance: number } | null = null;
        for (const equation of equations) {
          const score = orderedWordScore(sourceWords, equation.words);
          const candidate = { equation, score, ordinalDistance: Math.abs(equation.equationIndex - ordinal) };
          if (!best || candidate.score > best.score + 0.0001
            || (Math.abs(candidate.score - best.score) <= 0.0001 && candidate.ordinalDistance < best.ordinalDistance)) {
            best = candidate;
          }
        }
        if (best && best.score >= 0.35 && await pdfRef.current?.revealPosition(best.equation.position)) return;
      }
      // If Typst could not query a temporarily invalid document, the cached PDF
      // text can still resolve simple math names and variables.
      if (sourceWords.length) {
        const ok = await pdfRef.current?.revealSource({
          words: sourceWords,
          focus: Math.min(sourceWords.length - 1, Math.floor(sourceWords.length / 2)),
          docFraction: (pos.lineNumber - 0.5) / total,
          mathHint: true,
        });
        if (ok) return;
      }
      setErrorLogs('Couldn’t locate this equation in the current PDF. Recompile if the preview is stale.');
      return;
    }

    // Find prose at/near the cursor.
    let line = pos.lineNumber;
    let toks = tokenizeLine(model.getLineContent(line));
    for (let d = 1; !toks.length && d <= 6; d++) {
      if (pos.lineNumber - d >= 1 && (toks = tokenizeLine(model.getLineContent(pos.lineNumber - d))).length) { line = pos.lineNumber - d; break; }
      if (pos.lineNumber + d <= total && (toks = tokenizeLine(model.getLineContent(pos.lineNumber + d))).length) { line = pos.lineNumber + d; break; }
    }
    if (!toks.length) { setErrorLogs('Nothing to sync — place the cursor on a line with text.'); return; }

    let focus = 0, bestD = Infinity;
    const anchorCol = line === pos.lineNumber ? pos.column : 1;
    toks.forEach((t, i) => { const d = Math.abs(t.offset + 1 - anchorCol); if (d < bestD) { bestD = d; focus = i; } });
    const ok = await pdfRef.current.revealSource({
      words: toks.map(t => t.w), focus, docFraction: (line - 0.5) / total,
      repeat: wordRepeat(model, line, toks[focus]),
    });
    if (!ok) setErrorLogs('Couldn’t find this line in the current PDF. Recompile if the preview is stale.');
  }, [getCompiledMathMap]);

  useEffect(() => { forwardSyncRef.current = forwardSync; }, [forwardSync]);

  const formatBytes = (bytes: number, decimals = 1) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024, dm = decimals < 0 ? 0 : decimals, sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'], i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  const formatTime = (ms: number) => {
    if (!ms) return '';
    const date = new Date(ms);
    const isToday = new Date().toDateString() === date.toDateString();
    return (isToday ? 'Today ' : DAY_FORMAT.format(date) + ' ') + TIME_FORMAT.format(date);
  };

  const getGitStatusForPath = (path: string, isDir: boolean) => {
    if (isDir) {
      // Check if any file inside this dir is dirty or untracked
      const hasDirty = tabs.some(t => t.isDirty && t.path.startsWith(path + '/'));
      return hasDirty ? 'DIR' : null;
    }
    
    const tab = tabs.find(t => t.path === path);
    if (tab && tab.isDirty) return 'M';
    return null;
  };

  const jumpToSnippetLine = (path: string, lineNum: number) => {
    handleNodeClick({} as any, path, false);
    // Let the tab switch and monaco editor update, then jump
    setTimeout(() => {
      if (editorRef.current) {
        editorRef.current.revealLineInCenter(lineNum);
        editorRef.current.setPosition({ lineNumber: lineNum, column: 1 });
        editorRef.current.focus();
      }
    }, 50);
  };

  const renderTree = (nodes: FileNode[]) => {
    return nodes.map(node => (
      <div key={node.path} className="tree-node">
        {node.type === 'directory' ? (
          <div className={`tree-dir-container ${isDirOpen(node) ? 'open' : ''}`} onDragEnter={handleDragEnter} onDragOver={handleDragOver} onDrop={e => handleDrop(e, node.path)}>
            <div data-path={node.path} draggable={true} onDragStart={e => handleDragStart(e, node.path)} className={`tree-dir ${selectedPaths.includes(node.path) ? 'selected' : ''}`} onClick={(e) => { e.preventDefault(); if (!e.ctrlKey && !e.metaKey && !e.shiftKey && renamingPath !== node.path) toggleDir(node); handleNodeClick(e, node.path, true); }} onContextMenu={(e) => handleNodeContextMenu(e, node, 'folder')} style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
              <svg className="tree-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ marginRight: '2px', flexShrink: 0, transition: 'transform 0.12s ease' }}><polyline points="9 18 15 12 9 6"></polyline></svg>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
              {renamingPath === node.path ? (
                <input autoFocus value={renameValue} onChange={e => setRenameValue(e.target.value)} onBlur={() => setRenamingPath(null)} onKeyDown={e => { if (e.key === 'Enter') commitRename(node, renameValue); if (e.key === 'Escape') setRenamingPath(null); e.stopPropagation(); }} onClick={e => e.stopPropagation()} className="tree-name-input" style={{ flex: 1, background: 'var(--bg-color)', color: 'var(--text-color)', border: '1px solid var(--accent)', padding: '2px 4px', fontSize: 'inherit', outline: 'none' }} />
              ) : (
                <>
                  <span className="tree-name"><bdi>{node.name}</bdi></span>
                  {getGitStatusForPath(node.path, true) && <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)', marginLeft: 'auto', marginRight: '6px' }} />}
                  <button className="tree-del" title="Move folder to the Trash" aria-label="Move folder to the Trash" onClick={(e) => deleteEntry(e, node.path)}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>
                </>
              )}
            </div>
            <div className="tree-children">
              {loadingDirs.has(node.path) && (
                <div className="form-hint" style={{ margin: '2px 0 2px 26px', opacity: 0.7 }}>Reading folder…</div>
              )}
              {node.children && renderTree(node.children)}
            </div>
          </div>
        ) : (
          <div key={node.path} style={{ display: 'flex', flexDirection: 'column' }}>
            <div data-path={node.path} draggable={true} onDragStart={e => handleDragStart(e, node.path)} onDragEnter={handleDragEnter} onDragOver={handleDragOver} onDrop={e => {
              const parentDir = node.path.includes('/') ? node.path.substring(0, node.path.lastIndexOf('/')) : '';
              handleDrop(e, parentDir);
            }} className={`tree-file ${activeTabPath === node.path ? 'active' : ''} ${selectedPaths.includes(node.path) ? 'selected' : ''}`} onClick={(e) => handleNodeClick(e, node.path, false)} onContextMenu={(e) => handleNodeContextMenu(e, node, 'file')}
                 title={node.size !== undefined ? `${node.name}\n${formatBytes(node.size)}\nModified: ${formatTime(node.mtime || 0)}\n${node.name.endsWith('.typ') ? 'Typst Document' : 'File'}` : node.name}>
              <span style={{ width: '14px', flexShrink: 0 }} aria-hidden="true"></span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><polyline points="13 2 13 9 20 9"></polyline></svg>
              {renamingPath === node.path ? (
                <input autoFocus value={renameValue} onChange={e => setRenameValue(e.target.value)} onBlur={() => setRenamingPath(null)} onKeyDown={e => { if (e.key === 'Enter') commitRename(node, renameValue); if (e.key === 'Escape') setRenamingPath(null); e.stopPropagation(); }} onClick={e => e.stopPropagation()} className="tree-name-input" style={{ flex: 1, background: 'var(--bg-color)', color: 'var(--text-color)', border: '1px solid var(--accent)', padding: '2px 4px', fontSize: 'inherit', outline: 'none', marginLeft: '5px' }} />
              ) : (
                <>
                  <span className="tree-name"><bdi>{node.name}</bdi></span>
                  {node.path === currentMain && (
                    <span title="Main file — the preview compiles this" style={{ marginLeft: 'auto', marginRight: '4px', fontSize: '0.58rem', letterSpacing: '0.03em', fontWeight: 700, color: 'var(--accent)', border: '1px solid var(--accent)', borderRadius: '4px', padding: '0 4px', opacity: 0.85 }}>MAIN</span>
                  )}
                  {(() => {
                    const stat = getGitStatusForPath(node.path, false);
                    if (!stat) return null;
                    const color = '#f59e0b'; // Yellow for 'M'
                    return <span style={{ marginLeft: node.path === currentMain ? '0' : 'auto', marginRight: '4px', fontSize: '0.65rem', color, fontWeight: 'bold' }}>{stat}</span>;
                  })()}
                  <button className="tree-del" title="Move file to the Trash" aria-label="Move file to the Trash" onClick={(e) => deleteEntry(e, node.path)}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>
                </>
              )}
            </div>
            {node.matches && node.matches.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {node.matches.slice(0, 10).map((m, i) => (
                  <div key={i} className="tree-snippet tree-file" onClick={() => {
                     jumpToSnippetLine(node.path, m.lineNum);
                  }} style={{ paddingLeft: '32px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    <span style={{ color: 'var(--accent)', marginRight: '4px', opacity: 0.8 }}>{m.lineNum}:</span>
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.text}</span>
                  </div>
                ))}
                {node.matches.length > 10 && (
                  <div style={{ paddingLeft: '32px', fontSize: '0.7rem', color: 'var(--text-muted)', opacity: 0.7, paddingBottom: '4px' }}>
                    + {node.matches.length - 10} more matches
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    ));
  };

  const filterTree = useCallback((nodes: FileNode[], query: string, contentMatches: SearchResult[], dirtyTabMatches: SearchResult[]): FileNode[] => {
    if (!query) return nodes;
    const lowerQuery = query.toLowerCase();

    // Map of path to matches
    const allMatches = new Map<string, SearchSnippet[]>();
    for (const r of [...contentMatches, ...dirtyTabMatches]) {
      allMatches.set(r.path, r.matches);
    }

    const walk = (ns: FileNode[]): FileNode[] => {
      return ns.map(node => {
        if (node.type === 'directory') {
          const filteredChildren: FileNode[] = walk(node.children || []);
          if (filteredChildren.length > 0 || node.name.toLowerCase().includes(lowerQuery) || allMatches.has(node.path)) {
            return { ...node, children: filteredChildren };
          }
          return null;
        }
        
        const isNameMatch = node.name.toLowerCase().includes(lowerQuery);
        const fileMatches = allMatches.get(node.path);
        
        if (isNameMatch || fileMatches) {
          return { ...node, matches: fileMatches || [] };
        }
        return null;
      }).filter(Boolean) as FileNode[];
    };
    return walk(nodes);
  }, []);

  // Memoize derived views so typing doesn't re-walk the tree / re-scan headings
  // on every keystroke (they only depend on the tree and the active file).
  // The tree reads tabs only for the dirty markers, so key it on the set of
  // dirty paths — not the tabs array, whose identity changes on every keystroke.
  const dirtyPathsKey = useMemo(() => tabs.filter(t => t.isDirty).map(t => t.path).sort().join('\u0001'), [tabs]);
  useEffect(() => {
    if (!monaco || !activeTabPath) return;
    modelLastUsedRef.current.set(activeTabPath, ++modelUseClockRef.current);
    // Let Monaco finish switching before releasing old clean models. Dirty
    // buffers are never candidates, even when they exceed the normal limit.
    const timer = setTimeout(() => {
      const activeModel = editorRef.current?.getModel();
      const dirty = new Set(tabsRef.current.filter(tab => tab.isDirty).map(tab => tab.path));
      const open = new Set(tabsRef.current.map(tab => tab.path));
      for (const path of modelLastUsedRef.current.keys()) {
        if (!open.has(path)) modelLastUsedRef.current.delete(path);
      }
      const models = monaco.editor.getModels().filter((model: any) => open.has(model.uri.path.replace(/^\//, '')));
      const discard = new Set(inactiveModelsToDiscard(models.map((model: any) => {
        const path = model.uri.path.replace(/^\//, '');
        return {
          path,
          dirty: dirty.has(path),
          active: model === activeModel || path === activeTabPathRef.current,
          lastUsed: modelLastUsedRef.current.get(path) ?? 0,
        };
      })));
      for (const model of models) {
        const path = model.uri.path.replace(/^\//, '');
        if (!discard.has(path) || model === editorRef.current?.getModel() || dirty.has(path)) continue;
        try { model.dispose(); } catch {}
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [monaco, activeTabPath, dirtyPathsKey]);
  const dirtyTabMatches = useMemo<SearchResult[]>(() => {
    if (!treeSearch) return NO_SEARCH_RESULTS;
    const query = treeSearch.toLowerCase();
    return tabs.map(tab => {
      const matches: SearchSnippet[] = [];
      tab.content.split('\n').forEach((line, i) => {
        if (line.toLowerCase().includes(query)) matches.push({ lineNum: i + 1, text: line.trim() });
      });
      return matches.length ? { path: tab.path, matches } : null;
    }).filter(Boolean) as SearchResult[];
  }, [tabs, treeSearch]);
  const treeJsx = useMemo(() => renderTree(orderTree(filterTree(fileTree, treeSearch, searchContentResults, dirtyTabMatches), foldersFirst)), [fileTree, foldersFirst, activeTabPath, loadingDirs, renamingPath, renameValue, selectedPaths, expandedDirs, currentMain, dirtyPathsKey, treeSearch, searchContentResults, dirtyTabMatches, filterTree]);
  // Restore the tree only after its folders/files have rendered. A saved pixel
  // offset preserves the exact browsing place; if the tree shape changed, keep
  // the active file visible. Retry while lazily expanded directories arrive so
  // an early short tree cannot clamp a deep saved offset permanently to zero.
  useLayoutEffect(() => {
    if (!booted) return;
    const tree = fileTreeElRef.current;
    if (!tree) return;
    let frame = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const restore = () => {
      if (cancelled) return;
      const pending = pendingTreeRestoreRef.current;
      const activePath = pending?.activePath || activeTabPath;
      let shouldRevealActive = pending
        ? pending.scrollTop == null
        : lastTreeActiveRef.current !== activeTabPath;
      if (pending?.scrollTop != null) {
        const maximum = Math.max(0, tree.scrollHeight - tree.clientHeight);
        tree.scrollTop = Math.min(pending.scrollTop, maximum);
        pending.attempts += 1;
        if (pending.scrollTop <= maximum + 1) {
          // The exact saved browsing position wins over revealing the active
          // file again; revealing it here would immediately scroll back to the
          // top and overwrite the restored value in the next session save.
          pendingTreeRestoreRef.current = null;
        } else if (pending.attempts >= 8) {
          // The tree genuinely became shorter. Its clamped position is no
          // longer meaningful, so falling back to the active file is useful.
          pendingTreeRestoreRef.current = null;
          shouldRevealActive = true;
        } else {
          // Folder expansion and file enumeration are asynchronous. Give the
          // tree a few short chances to reach its full height even when no
          // React render happens between two directory responses.
          retryTimer = setTimeout(() => {
            frame = requestAnimationFrame(restore);
          }, 80);
        }
      }
      const activeElement = activePath
        ? Array.from(tree.querySelectorAll<HTMLElement>('[data-path]')).find(el => el.dataset.path === activePath)
        : undefined;
      if (activeElement && shouldRevealActive) {
        const item = activeElement.getBoundingClientRect();
        const viewport = tree.getBoundingClientRect();
        if (item.top < viewport.top || item.bottom > viewport.bottom) {
          activeElement.scrollIntoView({ block: 'center', inline: 'nearest' });
        }
      }
      // Sessions written before tree offsets existed still carry an active
      // path. Once it has been revealed, there is no offset work left pending;
      // retaining this marker would suppress every future onScroll save.
      if (pending && pending.scrollTop == null) {
        pending.attempts += 1;
        if (activeElement || pending.attempts >= 8) {
          pendingTreeRestoreRef.current = null;
        } else {
          retryTimer = setTimeout(() => {
            frame = requestAnimationFrame(restore);
          }, 80);
        }
      }
      lastTreeActiveRef.current = activeTabPath;
    };
    frame = requestAnimationFrame(restore);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [booted, fileTree, expandedDirs, loadingDirs, activeTabPath]);

  // The tab strip scrolls sideways but shows no scrollbar, so the wheel has to
  // drive it. A plain mouse only reports deltaY; leave a trackpad's own
  // sideways gesture alone.
  useEffect(() => {
    const strip = tabStripRef.current;
    if (!strip) return;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaX !== 0) return;
      if (strip.scrollWidth <= strip.clientWidth) return;
      event.preventDefault();
      // deltaY is in pixels for a trackpad but in lines (or pages) for plenty
      // of mice, where taking it literally would move the strip by three pixels
      // a notch.
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? strip.clientWidth
        : 1;
      strip.scrollLeft += event.deltaY * unit;
    };
    strip.addEventListener('wheel', onWheel, { passive: false });
    return () => strip.removeEventListener('wheel', onWheel);
  }, []);

  // Switching to a tab that has scrolled off the end has to bring it back
  // itself now that there is no bar to drag. Nudging scrollLeft rather than
  // calling scrollIntoView keeps the movement inside the strip — the latter
  // walks up the ancestors and can shift the whole editor pane. Measured off
  // rectangles because offsetLeft is relative to whichever ancestor happens to
  // be positioned, which is not this one.
  useEffect(() => {
    const strip = tabStripRef.current;
    const tab = strip?.querySelector<HTMLElement>('.tab.active');
    if (!strip || !tab) return;
    const view = strip.getBoundingClientRect();
    const box = tab.getBoundingClientRect();
    if (box.left < view.left) strip.scrollLeft -= view.left - box.left;
    else if (box.right > view.right) strip.scrollLeft += box.right - view.right;
  }, [activeTabPath, tabs.length]);

  const outline = useMemo(() => (sidebarVisible && panels.outline ? getOutline() : []), [activeTab?.content, sidebarVisible, panels.outline]);

  const toggleMenu = (e: React.MouseEvent, menuName: string) => {
    e.stopPropagation();
    setActiveMenu(activeMenu === menuName ? null : menuName);
  };
  // Native-menubar feel: once a menu is open, sliding along the bar switches menus.
  const menuProps = (name: string) => ({
    className: activeMenu === name ? 'menu-item open' : 'menu-item',
    onClick: (e: React.MouseEvent) => toggleMenu(e, name),
    onMouseEnter: () => { if (activeMenu && activeMenu !== name) setActiveMenu(name); },
  });

  const revealInFileManager = async (path?: string) => {
    try { await fetch(`${API}/workspace/reveal`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: path || '' }) }); } catch {}
  };
  // Launch a second, independent instance so two projects can be open at once.
  const openNewWindow = async () => {
    try {
      const response = await fetch(`${API}/app/new-window`, { method: 'POST' });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        notify(data.error || 'Could not open a new window.');
      }
    } catch {
      notify('Could not reach Hilbert to open a new window.');
    }
  };

  // A stable-ish identity for this session's cursor: a friendly name and a colour
  // derived from it, so a peer keeps the same colour across reconnects.
  const collabIdentity = () => {
    let name = localStorage.getItem('collab_name') || '';
    if (!name) { name = `Guest ${Math.floor(Math.random() * 900 + 100)}`; localStorage.setItem('collab_name', name); }
    const palette = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'];
    let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return { name, color: palette[h % palette.length] };
  };

  // Point the backend at a folder that already holds a previously joined copy of
  // this project, so a rejoin continues from those files rather than starting
  // empty. The session's own state overwrites whatever is stale (see the merge
  // in beginCollab), which is why an existing folder is safe to reuse here.
  const reuseJoinWorkspace = async (folder: string): Promise<boolean> => {
    try {
      const response = await fetch(`${API}/workspace/root`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: folder }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(data.error || 'Could not reopen that shared project folder.');
        return false;
      }
      // Already there: keep the open tabs so the rejoin is seamless.
      if (workspacePathRef.current !== folder) {
        dirHandleRef.current = null;
        workspacePathRef.current = folder;
        selectRecoveryWorkspace(folder);
        setTabs([]);
        setActiveTabPath('');
        setFileTree([]);
        setMainOverride(null);
        setDetectedEntry(null);
        setLastTypPath('');
        setLastCompiledPath('');
        // Fold state and the record of which folders have been read belong to the
        // project we are leaving; paths in the new one can collide with them.
        setExpandedDirs(new Set());
        loadedDirsRef.current.clear();
        setProjectName(folder.replace(/[/\\]+$/, '').split(/[/\\]/).pop() || 'Shared Project');
      }
      rememberSharedFolder(folder);
      return true;
    } catch {
      notify('Could not switch to that shared project folder.');
      return false;
    }
  };

  const chooseJoinWorkspace = async (): Promise<boolean> => {
    // The native folder picker is the permission step: the user chooses WHERE to
    // put the shared project, and we create a fresh folder inside it. Nothing in
    // the chosen location is touched — we only add a new, uniquely named folder.
    let parent = '';
    try {
      const picked = await fetch(`${API}/desktop/pick-folder`, { method: 'POST' });
      parent = String((await picked.json()).path || '').trim();
    } catch {}
    if (!parent) {
      notify('Choose where to save the shared project, then join.');
      return false;
    }
    const base = parent.replace(/[/\\]+$/, '');
    const sep = base.includes('\\') ? '\\' : '/';
    for (let attempt = 0; attempt < 25; attempt++) {
      const name = attempt === 0 ? 'Hilbert Shared Project' : `Hilbert Shared Project ${attempt + 1}`;
      const target = `${base}${sep}${name}`;
      try {
        const response = await fetch(`${API}/workspace/root`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: target, create: true, requireEmpty: true }),
        });
        if (response.status === 409) continue;   // that name already exists; try the next
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          notify(data.error || 'Could not prepare a folder for the shared project.');
          return false;
        }
        dirHandleRef.current = null;
        workspacePathRef.current = target;
        selectRecoveryWorkspace(target);
        setTabs([]);
        setActiveTabPath('');
        setFileTree([]);
        setMainOverride(null);
        setDetectedEntry(null);
        setLastTypPath('');
        setLastCompiledPath('');
        setExpandedDirs(new Set());
        loadedDirsRef.current.clear();
        setProjectName(name);
        rememberSharedFolder(target);
        return true;
      } catch {
        notify('Could not switch to the incoming project folder.');
        return false;
      }
    }
    notify('Could not find a free folder name for the shared project.');
    return false;
  };

  const beginCollab = async (
    invite: { url: string; room: string; key: string },
    mode: 'host' | 'join',
    hosted = false,
  ) => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (mode === 'host' && (!editor || !model || !activeTabPath || !isProjectTextPath(activeTabPath))) {
      notify('Open a text file before sharing the project.');
      return;
    }
    disposeProjectSession();
    try {
      const { startCollab } = await import('./collab');
      const [{ BinaryTransfer, ProjectSync }, { createBinarySocketChannel }, { createProjectFs, sha256Bytes }] =
        await Promise.all([
          import('./projectCollab'),
          import('./binarySocketChannel'),
          import('./projectFs'),
        ]);
      const handle = startCollab({
        invite,
        mode,
        user: collabIdentity(),
        initialFile: mode === 'host' ? {
          path: activeTabPath,
          model,
          editor,
          content: model.getValue(),
        } : undefined,
      });
      collabRef.current = handle;
      const channel = createBinarySocketChannel(invite);
      const transfer = new BinaryTransfer(channel, {
        hashBytes: sha256Bytes,
        peerId: crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''),
      });
      let refreshTimer = 0;
      const sync = new ProjectSync({
        model: handle.workspace,
        transfer,
        fs: createProjectFs(),
        hashBytes: sha256Bytes,
        onError: message => notify(message),
        onApplied: change => {
          remoteApplyPendingRef.current = true;
          if (change.type === 'removed') {
            setTabs(previous => {
              const remaining = previous.filter(tab => tab.path !== change.path);
              if (activeTabPathRef.current === change.path) {
                setActiveTabPath(remaining.length ? remaining[remaining.length - 1].path : '');
              }
              return remaining;
            });
          } else if (change.meta.kind === 'binary') {
            if (change.path.toLowerCase().endsWith('.excalidraw') &&
                tabsRef.current.some(tab => tab.path === change.path)) {
              // Excalidraw consumes JSON even though drawings travel through the
              // binary channel. Refresh the tab content and revision together;
              // the revision remounts the canvas with the received scene.
              void fetch(`${API}/workspace/file?path=${encodeURIComponent(change.path)}`)
                .then(response => response.ok ? response.text() : Promise.reject(new Error('read failed')))
                .then(content => setTabs(previous => previous.map(tab =>
                  tab.path === change.path
                    ? { ...tab, content, isDirty: false, binaryRevision: (tab.binaryRevision ?? 0) + 1 }
                    : tab)))
                .catch(() => notify(`Received ${change.path}, but could not refresh the open whiteboard.`));
            } else {
              setTabs(previous => previous.map(tab =>
                tab.path === change.path ? { ...tab, binaryRevision: (tab.binaryRevision ?? 0) + 1 } : tab));
            }
          } else if (tabsRef.current.some(tab => tab.path === change.path)) {
            // A text file the session just wrote from the shared document, open
            // here in a tab that is not the focused one (the focused file is
            // bound to Monaco and the sync leaves it alone). Take the written
            // version: leaving the old buffer in place shows stale text, and the
            // file watcher would go on to read the session's own write as an
            // edit made outside Hilbert.
            void readFileState(change.path)
              .then(state => { if (state.hash) adoptDiskVersion(change.path, state.content, state.hash); })
              .catch(() => {});
          }
          window.clearTimeout(refreshTimer);
          refreshTimer = window.setTimeout(() => { void fetchTree(); }, 80);
        },
        // Recompile once after the serialized remote apply queue settles. This
        // still catches late binary assets without compiling once per file
        // during a large initial project transfer.
        onApplyIdle: () => {
          if (!remoteApplyPendingRef.current) return;
          remoteApplyPendingRef.current = false;
          setRemoteApplyRev(rev => rev + 1);
        },
        onBinaryTransfer: pending => setCollab(current =>
          current?.room === invite.room ? { ...current, transferring: pending } : current),
      });
      projectSessionRef.current = {
        sync,
        transfer,
        channel,
        cleanup: () => window.clearTimeout(refreshTimer),
      };
      setCollab({
        room: invite.room,
        ticket: handle.ticket,
        peers: 1,
        status: 'connecting',
        transferring: 0,
        users: [],
      });
      let knownPeers = 0;
      handle.onPeers(peers => {
        setCollab(current => current?.room === invite.room ? { ...current, peers } : current);
        // Someone arriving may be the peer holding bytes an earlier fetch could
        // not get. Nothing in the shared model changes when that happens, so the
        // retry has to be asked for; it is a no-op unless something is missing.
        if (peers > knownPeers && projectSessionRef.current?.sync === sync) {
          void sync.resyncMissingBinaries();
        }
        knownPeers = peers;
      });
      handle.onUsers(users => setCollab(current =>
        current?.room === invite.room ? { ...current, users } : current));
      handle.onStatus(status => setCollab(current =>
        current?.room === invite.room ? { ...current, status } : current));
      handle.onReady(async () => {
        if (collabRef.current !== handle || projectSessionRef.current?.sync !== sync) return;
        sync.start();
        try {
          if (mode === 'host') {
            sync.setOpenPath(activeTabPath);
            await sync.publishWorkspace();
            if (collabRef.current !== handle) return;
            void fetchTree();
            if (!hosted) {
              if (await writeClipboard(handle.ticket)) {
                notify('Encrypted project sharing started — invitation copied to the clipboard.', 'success');
              } else {
                notify('Encrypted project sharing started. Use “Copy collaboration invitation” to share it.', 'success');
              }
            }
          } else {
            setCollab(current => current?.room === invite.room ? { ...current, transferring: Math.max(1, current.transferring) } : current);
            await sync.applyWorkspace();
            if (collabRef.current !== handle) return;
            // Rejoining a folder from an earlier session: files the session also
            // has were just overwritten with its version, so what is left to
            // settle are the local-only ones (publish them) and the ones deleted
            // while this peer was away (ask before removing anything).
            const tombstoned = await sync.reconcileLocalWorkspace();
            if (collabRef.current !== handle) return;
            if (tombstoned.length) {
              const list = tombstoned.slice(0, 8).join('\n');
              const more = tombstoned.length > 8 ? `\n…and ${tombstoned.length - 8} more` : '';
              const remove = await confirmDialog(
                `${tombstoned.length} file(s) in this folder were deleted from the shared project while you were away:\n\n${list}${more}\n\nRemove your copies too?`,
                { danger: true, confirmLabel: 'Remove' },
              );
              if (collabRef.current !== handle) return;
              if (remove) {
                await sync.removeLocalCopies(tombstoned);
                if (collabRef.current !== handle) return;
                setTabs(previous => previous.filter(tab => !tombstoned.includes(tab.path)));
              }
            }
            await fetchTree();
            const files = handle.workspace.list();
            const first = files.find(file => file.path === 'main.typ')
              ?? files.find(file => file.path.toLowerCase().endsWith('.typ'))
              ?? files.find(file => file.kind === 'text');
            if (first) {
              await openFileRef.current(first.path);
              sync.setOpenPath(first.path);
            }
            setCollab(current => current?.room === invite.room ? { ...current, transferring: 0 } : current);
            notify('Joined the encrypted shared project.', 'success');
          }
        } catch (error) {
          notify(error instanceof Error ? error.message : 'Could not synchronize the shared project.');
          disposeProjectSession();
        }
      });
      handle.onError(message => {
        if (collabRef.current === handle) notify(message);
      });
    } catch (error) {
      disposeProjectSession();
      notify(error instanceof Error ? error.message : 'Could not start collaboration.');
    }
  };

  const hostCollab = async () => {
    if (!editorRef.current?.getModel() || !activeTabPath || !isProjectTextPath(activeTabPath)) {
      notify('Open a text file before sharing the project.');
      return;
    }
    const protocol = await import('./collabProtocol');
    let urls: string[] = [];
    try {
      const response = await fetch(`${API}/collab/info`);
      if (response.ok) {
        const info = await response.json();
        urls = Array.isArray(info.urls) ? info.urls.filter((url: unknown) => typeof url === 'string') : [];
      }
    } catch {}
    const configured = configuredCollabServer();
    const suggested = configured || urls.find(url => !url.includes('127.0.0.1')) || urls[0] || '';
    setInputModal({
      title: 'Share this project live (experimental)',
      submitLabel: 'Share Project & Copy Invite',
      fields: [
        {
          key: 'server',
          label: 'Address collaborators can reach',
          default: suggested,
          placeholder: 'ws://10.20.30.40:3020',
          options: Array.from(new Set([...urls, ...(configured ? [configured] : [])])),
          hint: 'Use the detected campus/LAN address, or enter your own Hilbert server. The workspace API is never exposed.',
        },
        {
          key: 'name',
          label: 'Your display name',
          default: localStorage.getItem('collab_name') || '',
          placeholder: 'Your name',
        },
      ],
      onSubmit: async values => {
        const url = protocol.normalizeCollabServerUrl(values.server || '');
        if (!url) {
          notify('Enter a valid ws:// or wss:// collaboration server address.');
          return;
        }
        const name = (values.name || '').trim().slice(0, 48);
        if (name) localStorage.setItem('collab_name', name);
        const session = protocol.newCollabSession();
        await beginCollab({ url, ...session }, 'host');
      },
    });
  };

  const joinCollab = () => {
    // Offer every folder this machine has joined into before, plus the open
    // project when that is one of them — rejoining a session should continue
    // from the files already on disk, not start over in a new empty folder.
    const NEW_FOLDER = 'New folder…';
    const known = sharedFolders();
    const open = workspacePathRef.current;
    const openIsShared = !!open && known.includes(open);
    const choices = [
      ...(openIsShared ? [`Continue in this project (${projectName})`] : []),
      ...known.filter(folder => folder !== open),
      NEW_FOLDER,
    ];
    setInputModal({
      title: 'Join a shared project (experimental)',
      submitLabel: 'Join Project',
      fields: [
        {
          key: 'ticket',
          label: 'Invitation',
          placeholder: 'hilbert-collab://join?…',
          hint: 'The invitation contains a one-session encryption key. Share it only with intended collaborators.',
        },
        {
          key: 'folder',
          label: 'Save the project in',
          type: 'select',
          default: choices[0],
          options: choices,
          hint: choices.length > 1
            ? 'Reusing a folder you joined before keeps your copy; the session updates it to the latest version.'
            : 'Hilbert creates the folder for you — you only choose where it goes.',
        },
        {
          key: 'name',
          label: 'Your display name',
          default: localStorage.getItem('collab_name') || '',
          placeholder: 'Guest',
        },
      ],
      onSubmit: async values => {
        const { parseCollabTicket } = await import('./collabProtocol');
        const invite = parseCollabTicket(values.ticket || '');
        if (!invite) {
          notify('That invitation is invalid or uses the older unencrypted format.');
          return;
        }
        const name = (values.name || '').trim().slice(0, 48);
        if (name) localStorage.setItem('collab_name', name);
        const folder = values.folder || NEW_FOLDER;
        const reuse = folder === choices[0] && openIsShared ? open! : (folder === NEW_FOLDER ? '' : folder);
        const ready = reuse ? await reuseJoinWorkspace(reuse) : await chooseJoinWorkspace();
        if (!ready) return;
        await beginCollab(invite, 'join');
      },
    });
  };

  const stopCollab = () => {
    disposeProjectSession(true);
  };

  const retryCollab = () => {
    const handle = collabRef.current;
    const sync = projectSessionRef.current?.sync;
    if (!handle || !sync) return;
    handle.reconnect();
    void sync.resyncMissingBinaries();
    notify('Retrying the collaboration connection…', 'info');
  };

  // `--hosted-server` serves one persistent workspace and an authenticated
  // collaboration room on the same port. Every signed-in browser joins that
  // room automatically, so two people opening the server get live CRDT edits,
  // presence and shared generated assets instead of racing through plain disk
  // writes. The room key is returned only by the authenticated API.
  useEffect(() => {
    if (!booted || hostedCollabStartedRef.current || collabRef.current) return;
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model || !activeTabPath || !isProjectTextPath(activeTabPath)) return;
    hostedCollabStartedRef.current = true;
    void fetch(`${API}/hosted/info`)
      .then(async response => response.ok ? response.json() : null)
      .then(async info => {
        if (!info?.hosted || typeof info.room !== 'string' || typeof info.key !== 'string') return;
        const url = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}`;
        await beginCollab(
          { url, room: info.room, key: info.key },
          info.mode === 'join' ? 'join' : 'host',
          true,
        );
      })
      .catch(() => {
        // Ordinary desktop mode has no hosted session; a failed probe must not
        // affect local editing. Permit a later editor mount to retry only when
        // no collaboration was created.
        if (!collabRef.current) hostedCollabStartedRef.current = false;
      });
  }, [booted, activeTabPath, editorEpoch]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => {
    projectSessionRef.current?.sync.stop();
    projectSessionRef.current?.transfer.close();
    projectSessionRef.current?.channel.close();
    projectSessionRef.current?.cleanup();
    collabRef.current?.stop();
  }, []);

  useEffect(() => {
    const handle = collabRef.current;
    const sync = projectSessionRef.current?.sync;
    if (!handle || !sync) return;
    sync.setOpenPath(activeTabPath || null);
    const editor = editorRef.current;
    if (!editor || !activeTabPath || !isProjectTextPath(activeTabPath)) {
      handle.bindFile(null);
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      const currentEditor = editorRef.current;
      const currentModel = currentEditor?.getModel();
      // Bind only to the editor actually showing this file. Returning from an
      // image tab runs this while the editor is still being rebuilt, so the ref
      // can still hold the torn-down one — binding to that leaves the session
      // attached to a dead model, and everything typed afterwards stays local
      // while the app still reports a healthy connection. editorEpoch brings us
      // back here once the real editor exists.
      const uri = currentModel?.uri?.toString?.() || '';
      const wanted = encodeURI(activeTabPath).replace(/#/g, '%23');
      if (currentEditor && currentModel && (uri.endsWith(wanted) || uri.endsWith(activeTabPath))) {
        handle.bindFile(activeTabPath, currentModel, currentEditor);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeTabPath, collab?.room, editorEpoch]);

  const copyToClipboard = async (text: string) => {
    if (!await writeClipboard(text)) notify('Could not reach the system clipboard.');
  };

  // Which Typst it found, where, and the last few thousand lines of what the
  // engine has been doing. Windows in particular gives a windowed app nowhere to
  // print, so without this a report can only describe the symptom.
  const copyDiagnostics = async () => {
    try {
      const res = await fetch(`${API}/diagnostics`);
      if (!res.ok) throw new Error(`${res.status}`);
      const backend = await res.text();
      // Everything above comes from the engine; the rest only the window knows.
      // Each line here is something a bug report has had to be asked for by
      // hand: which auto-compile interval was set, how big the document is,
      // which webview is drawing it, and what the log says the machine's own
      // timings look like.
      const main = tabs.find(t => t.path === currentMain);
      const timings = (label: string, re: RegExp) => {
        const all = [...backend.matchAll(re)].map(m => Number(m[1])).filter(Number.isFinite).sort((a, b) => a - b);
        if (!all.length) return `${label} none recorded`;
        const at = (q: number) => all[Math.min(all.length - 1, Math.floor(all.length * q))];
        return `${label} ${all.length} runs, median ${Math.round(at(0.5))} ms, slowest ${Math.round(all[all.length - 1])} ms`;
      };
      const client = [
        '',
        `settings:  auto-compile ${compileDelay} ms · proofreading ${proofreadEnabled ? 'on' : 'off'}`
          + ` · theme ${theme} · editor ${editorFontSize}px · text ${editorTextDir}`,
        `document:  main ${currentMain}${main ? ` (${Math.round(main.content.length / 1024)} kB, ${main.content.split('\n').length} lines)` : ''}`
          + ` · ${tabs.length} file${tabs.length === 1 ? '' : 's'} open · ${document.querySelectorAll('.pdf-page').length || '?'} pages in the preview`,
        `display:   ${window.innerWidth}×${window.innerHeight} at ${window.devicePixelRatio}x`,
        `webview:   ${navigator.userAgent}`,
        timings('compiles:  ', /compiled successfully in ([\d.]+) ms/g),
        timings('preview:   ', /served the watcher's PDF \([\d]+ bytes\) in ([\d.]+) ms/g),
      ].join('\n');
      if (!await writeClipboard(backend + client)) throw new Error('clipboard-unavailable');
      notify('Diagnostics copied — paste them into the issue.');
    } catch (error) {
      notify(error instanceof Error && error.message === 'clipboard-unavailable'
        ? 'Diagnostics were collected, but the system clipboard was unavailable.'
        : 'Could not collect diagnostics.');
    }
  };
  const collectDirPaths = (nodes: FileNode[], acc: string[] = []): string[] => {
    for (const n of nodes) {
      if (n.type === 'directory') { acc.push(n.path); if (n.children) collectDirPaths(n.children, acc); }
    }
    return acc;
  };
  const collapseTree = () => setExpandedDirs(new Set());
  // Opens every folder the tree already holds. One whose contents were never read
  // stays shut and is fetched only when opened on its own, so this cannot drag an
  // unrelated checkout in by accident.
  const expandTree = () => setExpandedDirs(new Set(collectDirPaths(fileTree)));
  const copyAbsolutePath = async (path: string) => {
    try {
      const res = await fetch(`${API}/workspace/root`);
      const { root } = await res.json();
      const separator = String(root).includes('\\') ? '\\' : '/';
      const cleanRoot = String(root).replace(/[\\/]+$/, '');
      const displayPath = separator === '\\' ? path.replaceAll('/', '\\') : path;
      if (!await writeClipboard(`${cleanRoot}${separator}${displayPath}`)) {
        notify('Could not reach the system clipboard.');
      }
    } catch { notify('Could not copy the absolute path.'); }
  };

  const formatActiveDocument = async () => {
    if (!activeTab || !activeTab.path.endsWith('.typ') || !monaco || !editorRef.current) {
      notify('Open a Typst document to format it.');
      return;
    }
    try {
      const response = await fetch(`${API}/lsp/format`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file: activeTab.path, content: activeTab.content }),
      });
      const data = await response.json().catch(() => ({}));
      if (!data.available) {
        notify('Formatting is unavailable because Tinymist is not installed or could not start.');
        return;
      }
      const edits = (data.edits || []).map((edit: any) => ({
        range: new monaco.Range(
          edit.range.start.line + 1,
          edit.range.start.character + 1,
          edit.range.end.line + 1,
          edit.range.end.character + 1,
        ),
        text: edit.newText,
        forceMoveMarkers: true,
      }));
      if (!edits.length) {
        notify('The document is already formatted.');
        return;
      }
      editorRef.current.pushUndoStop();
      editorRef.current.executeEdits('typstyle', edits);
      editorRef.current.pushUndoStop();
      editorRef.current.focus();
    } catch {
      notify('Could not reach Tinymist to format the document.');
    }
  };

  const finishRecoveryConflict = (key: string) => {
    setRecoveryConflicts(prev => {
      const next = prev.filter(conflict => conflict.draft.key !== key);
      if (!next.length) setShowRecoveryDrafts(false);
      return next;
    });
  };

  const recoverLocalDraft = (conflict: RecoveryConflict) => {
    openRecoveredDraft(conflict.draft, conflict.disk.hash);
    finishRecoveryConflict(conflict.draft.key);
    notify(`Opened the local recovery copy of ${conflict.draft.path}. Save to replace the server version.`, 'info');
  };

  const useServerInsteadOfDraft = (conflict: RecoveryConflict) => {
    void removeEmergencyDraft(conflict.draft.workspace, conflict.draft.path, conflict.draft.content);
    finishRecoveryConflict(conflict.draft.key);
    notify(`Kept the server copy of ${conflict.draft.path}.`, 'success');
  };

  const hasUnsavedChanges = tabs.some(tab => tab.isDirty);
  const workspaceStatus = useMemo(() => deriveWorkspaceStatus({
    backendReady,
    hasDirty: hasUnsavedChanges,
    activeSaves,
    recovery: recoverySaveState,
    saveError,
    externalConflict: !!externalConflict,
    isCompiling,
    compileStalled,
    compileError,
    collaboration: collab ? {
      status: collab.status,
      peers: collab.peers,
      transferring: collab.transferring,
    } : null,
  }), [backendReady, hasUnsavedChanges, activeSaves, recoverySaveState, saveError,
    externalConflict, isCompiling, compileStalled, compileError, collab]);

  const openWorkspaceStatus = () => {
    if (workspaceStatus.action === 'collaboration') setShowDriveSync(true);
    if (workspaceStatus.action === 'problems') {
      setPanels(current => ({ ...current, preview: true }));
      setPreviewTab('problems');
    }
  };

  const editHistory = (action: 'undo' | 'redo') => {
    if (activeTabPath.toLowerCase().endsWith('.excalidraw')) {
      whiteboardCommandsRef.current?.[action]();
    } else if (isProjectTextPath(activeTabPath)) {
      editorRef.current?.trigger('command', action, null);
    }
  };

  // Everything reachable from the menus, exposed to the ⌘K palette. Built on
  // open (not memoised) so each command closes over current state.
  const paletteCommands = (): PaletteCommand[] => [
    { category: 'File', title: 'New File...', run: createNewFile },
    { category: 'File', title: 'Print PDF Preview...', hint: keys('⌘P'), run: () => { void printPreview(); } },
    { category: 'File', title: 'Open File...', run: openFromDisk },
    { category: 'File', title: 'Open Folder as Workspace...', run: openFolderAsRoot },
    ...(IS_NATIVE_APP ? [{ category: 'File', title: 'Close Folder', run: closeFolder }] : []),
    { category: 'File', title: 'Import Folder into Project...', run: openFolderFromDisk },
    { category: 'File', title: 'Import Font (.ttf / .otf)...', run: importFont },
    { category: 'File', title: 'New from Template...', run: () => setShowTemplateInstaller(true) },
    { category: 'File', title: 'Save', hint: keys('⌘S'), run: saveActiveFile },
    { category: 'File', title: 'Save As / Export...', run: () => setShowSaveAs(true) },
    { category: 'File', title: 'Sync / Share (Drive, WebDAV)...', run: () => setShowDriveSync(true) },
    { category: 'Edit', title: 'Undo', run: () => editHistory('undo') },
    { category: 'Edit', title: 'Redo', run: () => editHistory('redo') },
    { category: 'Edit', title: 'Find...', run: () => editorRef.current?.getAction('actions.find')?.run() },
    { category: 'Edit', title: 'Find & Replace...', run: () => editorRef.current?.getAction('editor.action.startFindReplaceAction')?.run() },
    { category: 'Edit', title: 'Find Ignoring Vowel Marks (Arabic, Hebrew, accents)', run: findIgnoringMarks },
    { category: 'Code', title: 'Go to Definition', run: () => editorRef.current?.getAction('editor.action.revealDefinition')?.run() },
    { category: 'Code', title: 'Find References', run: () => editorRef.current?.getAction('editor.action.goToReferences')?.run() },
    { category: 'Code', title: 'Rename Symbol', hint: 'F2', run: () => editorRef.current?.getAction('editor.action.rename')?.run() },
    { category: 'Code', title: 'Quick Fix / Code Actions', run: () => editorRef.current?.getAction('editor.action.quickFix')?.run() },
    { category: 'Code', title: 'Format Typst Document', run: formatActiveDocument },
    { category: 'Edit', title: 'Comment / Uncomment Lines', hint: keys('⌘/'), run: toggleComment },
    { category: 'Edit', title: 'Toggle Numbering (at cursor)', hint: keys('⌘⇧N'), run: toggleNumbering },
    { category: 'Edit', title: 'Toggle Equation Numbering (all)', run: toggleEquationNumbering },
    { category: 'Edit', title: 'Customize Toolbar...', run: () => setShowToolbarPreferences(true) },
    ...(recoveryConflicts.length ? [{ category: 'Edit', title: `Review Local Recovery Copies (${recoveryConflicts.length})...`, run: () => setShowRecoveryDrafts(true) }] : []),
    { category: 'Edit', title: 'Document Settings...', run: () => setShowEditSettings(true) },
    { category: 'Edit', title: 'Flip This Line’s Text Direction', hint: keys('⌘⇧X'), run: flipLineDirection },
    { category: 'Insert', title: 'Keep Selection Right-to-Left', run: () => isolateSelection('rtl') },
    { category: 'Insert', title: 'Keep Selection Left-to-Right', run: () => isolateSelection('ltr') },
    { category: 'Insert', title: 'Keep Selection Together (direction isolate)', run: () => isolateSelection('auto') },
    ...BIDI_MARKS.map(mark => ({ category: 'Insert', title: `${mark.label} (${mark.note.split(' — ')[0]})`, run: () => insertCode(mark.char) })),
    { category: 'File', title: 'New Window', run: openNewWindow },
    { category: 'Collaborate', title: 'Share this project live (experimental)…', run: hostCollab },
    { category: 'Collaborate', title: 'Join a shared project (experimental)…', run: joinCollab },
    { category: 'Collaborate', title: 'Set optional collaboration server…', run: () => setInputModal({
      title: 'Optional collaboration server',
      submitLabel: 'Save',
      fields: [{
        key: 'url',
        label: 'Server address',
        default: configuredCollabServer(),
        placeholder: 'wss://sync.example.edu:3020',
        hint: 'Optional: run “hilbert --sync-server” on a reachable machine. Clear this value to prefer direct hosting.',
      }],
      onSubmit: async values => {
        const raw = (values.url || '').trim();
        if (!raw) {
          localStorage.removeItem('collab_server');
          notify('Direct campus/LAN hosting will be preferred.', 'success');
          return;
        }
        const { normalizeCollabServerUrl } = await import('./collabProtocol');
        const url = normalizeCollabServerUrl(raw);
        if (!url) {
          notify('Enter a valid ws:// or wss:// address.');
          return;
        }
        localStorage.setItem('collab_server', url);
        notify(`Collaboration server set to ${url}`, 'success');
      },
    }) },
    ...(collab ? [{
      category: 'Collaborate',
      title: 'Copy collaboration invitation',
      run: async () => {
        const copied = await writeClipboard(collab.ticket);
        notify(copied ? 'Collaboration invitation copied.' : 'Could not copy the collaboration invitation.', copied ? 'success' : 'error');
      },
    }] : []),
    ...(collab ? [{ category: 'Collaborate', title: 'Leave the shared project', run: stopCollab }] : []),
    { category: 'View', title: 'Toggle Sidebar', run: toggleSidebar },
    { category: 'Edit', title: 'Insert Tagged Comment (TODO, NOTE, FIXME…)', hint: keys('⌘⇧T'), run: insertTaggedComment },
    { category: 'Edit', title: 'Snippets… (built-in, your own, import from VS Code)', run: () => { setSettingsTab('snippets'); setShowAppSettings(true); } },
    { category: 'View', title: 'Plain Text View (for Grammarly and other writing tools)', run: () => togglePlainText() },
    { category: 'View', title: 'Typewriter Mode (keep the cursor line in the middle)', run: () => setTypewriter(on => !on) },
    ...(Object.keys(PANEL_LABELS) as PanelKey[]).map(key => ({
      category: 'View', title: `Show / Hide ${PANEL_LABELS[key]}`, run: () => togglePanel(key),
    })),
    { category: 'View', title: 'Show Everything', run: () => { setPanels(DEFAULT_PANELS); setSidebarOpen(true); } },
    { category: 'View', title: 'Next Theme', run: () => setTheme(nextTheme) },
    ...THEMES.map(t => ({ category: 'View', title: `Theme: ${t.label} — ${t.note}`, run: () => setTheme(t.id) })),
    { category: 'View', title: 'Version History...', run: () => setShowHistoryModal(true) },
    { category: 'View', title: 'Recompile Document', run: () => compileTypst(currentMain) },
    { category: 'View', title: 'Preview HTML (experimental)', run: () => setShowHtmlPreview(true) },
    { category: 'View', title: 'Label Graph — what refers to what...', run: () => setShowLabelGraph(true) },
    { category: 'View', title: 'App Settings (interpreters, git, cloud)...', run: () => setShowAppSettings(true) },
    { category: 'Insert', title: 'Title Block...', run: insertTitleBlock },
    { category: 'Insert', title: 'Author...', run: insertAuthor },
    { category: 'Insert', title: 'Institute...', run: insertInstitute },
    { category: 'Insert', title: 'Abstract', run: insertAbstract },
    { category: 'Insert', title: 'Heading...', run: insertHeading },
    { category: 'Insert', title: 'Theorem / Proof / Lemma...', run: insertTheorem },
    { category: 'Math', title: 'Inline Equation', hint: keys('⌘E'), run: () => wrapSelection('$', '$') },
    { category: 'Math', title: 'Block Equation', run: () => insertCode('\n$ E = m c^2 $\n\n') },
    { category: 'Math', title: 'Multiline / Aligned Equation', run: insertMultilineEquation },
    { category: 'Math', title: 'Numbered Equation...', hint: keys('⌘⇧E'), run: insertNumberedEquation },
    { category: 'Math', title: 'Equation Templates...', hint: keys('⌘⇧G'), run: () => setShowEqGallery(true) },
    { category: 'Math', title: 'Insert Physics (physica)...', run: () => setShowPhysics(true) },
    { category: 'Math', title: 'Matrix Studio...', hint: keys('⌘⇧M'), run: () => setShowMatrixStudio(true) },
    { category: 'Math', title: 'Matrix (augmentation lines)...', run: insertMatrix },
    { category: 'Math', title: 'Conditional / Piecewise (cases)...', run: insertCases },
    { category: 'Math', title: 'Over / Under Brace...', run: insertBrace },
    { category: 'Math', title: 'Cancel / Strike Term...', run: insertCancel },
    { category: 'Math', title: 'Math & Physics Symbols...', hint: keys('⌘⇧P'), run: () => setShowSymbolPicker(true) },
    { category: 'Math', title: 'Write Maths by Hand → Typst...', hint: keys('⌘⇧Y'), run: () => setShowHandwriting(true) },
    { category: 'Math', title: 'Compute Selection (simplify / solve)...', hint: keys('⌘⇧U'), run: computeSelection },
    { category: 'Lists', title: 'Bullet List', run: () => makeList('-') },
    { category: 'Lists', title: 'Numbered List', run: () => makeList('+') },
    { category: 'Lists', title: 'Nested List', run: insertNestedList },
    { category: 'Lists', title: 'Term / Definition List', run: insertTermList },
    { category: 'Text', title: 'Callout / Admonition box...', run: insertCallout },
    { category: 'Text', title: 'Block Quote...', run: insertBlockQuote },
    { category: 'Text', title: 'Boxed Aside (coloured callout)...', run: () => setShowCalloutBuilder(true) },
    { category: 'Text', title: 'Footnote', run: insertFootnote },
    { category: 'Text', title: 'Margin / Side Note...', run: insertSideNote },
    { category: 'Text', title: 'Horizontal Line (full width)', hint: keys('⌘⇧H'), run: insertHRule },
    { category: 'Figures', title: 'Figure...', run: () => setShowFigureBuilder(true) },
    { category: 'Figures', title: 'Image...', run: insertImage },
    { category: 'Figures', title: 'Place Image (wrap, float, side by side)...', run: () => {
      const selection = editorRef.current?.getSelection();
      const model = editorRef.current?.getModel();
      const code = selection && model && !selection.isEmpty() ? model.getValueInRange(selection).trim() : '';
      setShowImagePlacer(code ? code : true);
    } },
    { category: 'Figures', title: 'Whiteboard / Sketch (Excalidraw)...', run: insertWhiteboard },
    { category: 'Figures', title: 'Table...', run: insertTable },
    { category: 'Figures', title: 'Import Data (CSV/Excel/JSON)...', run: insertDataFile },
    { category: 'Figures', title: 'Code Block', hint: keys('⌘⇧B'), run: insertCodeBlock },
    { category: 'Figures', title: 'Subfigures (side-by-side)...', run: insertSubfigures },
    { category: 'Slides', title: 'Slide Studio (drag & drop deck builder)...', run: openSlideStudio },
    { category: 'Slides', title: 'Pin highlight + arrow note (pinit)', run: insertPinHighlight },
    { category: 'Slides', title: 'Pin arrow between two words (pinit)', run: insertPinArrow },
    { category: 'Plots', title: 'Plot Studio (2D · data · 3D · Python)...', run: () => setShowPlotStudio(true) },
    { category: 'Plots', title: 'cetz Canvas (shapes & grid)...', run: () => setShowDiagramBuilder(true) },
    { category: 'Plots', title: 'Commutative Diagram (quiver)...', run: () => setShowQuiver(true) },
    { category: 'Plots', title: 'Feynman Diagram...', hint: keys('⌘⇧F'), run: () => setShowFeynman(true) },
    { category: 'Plots', title: 'Flow diagram (fletcher)...', run: insertFletcher },
    { category: 'Compute', title: 'Flowchart → Code...', hint: keys('⌘⇧L'), run: () => setShowFlowchart(true) },
    { category: 'Compute', title: 'Run Notebook (all code cells)', run: () => runNotebook() },
    { category: 'Compute', title: 'Run Python...', hint: keys('⌘⇧K'), run: () => setCodeRunner({ initialLang: 'python' }) },
    { category: 'Compute', title: 'Run Julia...', run: () => setCodeRunner({ initialLang: 'julia' }) },
    { category: 'Compute', title: 'Run Wolfram...', run: () => setCodeRunner({ initialLang: 'wolfram' }) },
    { category: 'References', title: 'Link (Web)...', run: insertWebLink },
    { category: 'References', title: 'Cross-reference (Internal)...', run: insertCrossRef },
    { category: 'References', title: 'Label...', run: insertLabel },
    { category: 'References', title: 'Reference & Label Manager...', run: () => setShowRefManager(true) },
    { category: 'References', title: 'Citations & Bibliography (DOI/arXiv/Zotero)...', run: () => setShowBibManager(true) },
    { category: 'Format', title: 'Bold', hint: keys('⌘B'), run: () => wrapSelection('*', '*') },
    { category: 'Format', title: 'Italic', hint: keys('⌘I'), run: () => wrapSelection('_', '_') },
    { category: 'Format', title: 'Underline', run: () => wrapSelection('#underline[', ']') },
    { category: 'Format', title: 'Superscript', run: () => wrapSelection('#super[', ']') },
    { category: 'Format', title: 'Subscript', run: () => wrapSelection('#sub[', ']') },
    { category: 'Format', title: 'Text Colour...', run: insertTextColor },
    { category: 'Format', title: 'Highlight / Background Colour...', run: insertHighlight },
    { category: 'Format', title: 'Page Setup (size, margins)...', run: insertPageSetup },
    { category: 'Format', title: 'Box Selection (fill, border)...', run: insertBox },
    { category: 'Format', title: 'Font Size...', run: setSelectionFontSizePrompt },
    { category: 'Format', title: 'Align Content...', run: insertAlign },
    { category: 'Format', title: 'Rotate (content or equation)...', run: insertRotate },
    { category: 'Format', title: 'Small Caps', run: () => wrapSelection('#smallcaps[', ']') },
    { category: 'Format', title: 'Strikethrough', run: () => wrapSelection('#strike[', ']') },
    { category: 'Format', title: 'Letter Spacing...', run: insertTracking },
    { category: 'Packages', title: 'Install Typst Package...', run: () => setShowPackageInstaller(true) },
    { category: 'Help', title: 'Features & Help...', run: () => setShowHelp(true) },
    ...(IS_NATIVE_APP ? [{ category: 'Help', title: 'Use in a Browser...', run: () => setShowBrowserServe(true) }] : []),
    { category: 'Help', title: 'Copy Diagnostics', run: () => copyDiagnostics() },
  ];

  return (
    <div className="app-container" onClick={() => { setActiveMenu(null); setColorPopAt(null); setHighlightPopAt(null); setFontSizePopAt(null); setContextMenu(null); setEditorMenu(null); setTabMenu(null); }} onContextMenu={() => { setActiveMenu(null); setColorPopAt(null); setHighlightPopAt(null); setFontSizePopAt(null); setContextMenu(null); setEditorMenu(null); setTabMenu(null); }}>
      <Toaster />
      {externalConflict && (
        <ExternalChangeModal
          conflict={externalConflict}
          onReload={() => {
            setTabs(prev => prev.map(tab => tab.path === externalConflict.path
              ? { ...tab, content: externalConflict.disk, diskHash: externalConflict.diskHash, isDirty: false }
              : tab));
            setExternalConflict(null);
          }}
          onKeep={() => {
            setTabs(prev => prev.map(tab => tab.path === externalConflict.path
              ? { ...tab, diskHash: externalConflict.diskHash, isDirty: true }
              : tab));
            setExternalConflict(null);
          }}
        />
      )}
      {showPalette && <CommandPalette commands={paletteCommands()} onClose={() => setShowPalette(false)} />}
      <header className="header">
        <div className="header-left">
          <div className="logo logo-btn" style={{ fontSize: '0.9rem', gap: '4px' }} title="About Hilbert" onClick={() => setShowAbout(true)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="logoGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a78bfa"/><stop offset="1" stopColor="#60a5fa"/></linearGradient></defs><path fillRule="evenodd" clipRule="evenodd" fill="url(#logoGrad)" d="M9.29289 1.29289C9.48043 1.10536 9.73478 1 10 1H18C19.6569 1 21 2.34315 21 4V9C21 9.55228 20.5523 10 20 10C19.4477 10 19 9.55228 19 9V4C19 3.44772 18.5523 3 18 3H11V8C11 8.55228 10.5523 9 10 9H5V20C5 20.5523 5.44772 21 6 21H10C10.5523 21 11 21.4477 11 22C11 22.5523 10.5523 23 10 23H6C4.34315 23 3 21.6569 3 20V8C3 7.73478 3.10536 7.48043 3.29289 7.29289L9.29289 1.29289ZM6.41421 7H9V4.41421L6.41421 7ZM11.2929 10.2929C11.63 9.95583 12.1581 9.90353 12.5547 10.1679C12.7377 10.29 13.138 10.4206 13.8692 10.5557C14.2116 10.619 14.5873 10.6773 15.0006 10.7413L15.0159 10.7436C15.42 10.8062 15.8556 10.8736 16.3008 10.9531C18.0592 11.2671 20.2179 11.8037 21.7071 13.2929C22.907 14.4928 23.2701 15.7765 23.1846 16.8892C23.1413 17.4519 22.9841 17.9568 22.7829 18.3687L23 18.5858C23.781 19.3668 23.781 20.6332 23 21.4142L21.4142 23C20.6332 23.781 19.3668 23.781 18.5858 23L18.3687 22.7829C17.9568 22.9841 17.4519 23.1413 16.8892 23.1846C15.7765 23.2701 14.4928 22.907 13.2929 21.7071C11.8037 20.2179 11.2671 18.0592 10.9531 16.3008C10.8736 15.8556 10.8062 15.42 10.7436 15.0159L10.7413 15.0006C10.6773 14.5873 10.619 14.2116 10.5557 13.8692C10.4206 13.138 10.29 12.7377 10.1679 12.5547C9.90353 12.1581 9.95583 11.63 10.2929 11.2929L10.7926 10.7931L10.7929 10.7929L11.2929 10.2929ZM15.0677 16.482L12.6124 14.0266C12.6482 14.2458 12.683 14.47 12.7177 14.6947L12.7186 14.7006L12.7187 14.7007C12.7821 15.1107 12.8465 15.527 12.9219 15.9492C13.2329 17.6908 13.6963 19.2821 14.7071 20.2929C15.5072 21.093 16.2235 21.2299 16.7358 21.1904C17.3109 21.1462 17.7121 20.8737 17.7929 20.7929C18.1834 20.4024 18.8166 20.4024 19.2071 20.7929L20 21.5858L21.5858 20L20.7929 19.2071C20.6054 19.0196 20.5 18.7652 20.5 18.5C20.5 18.2348 20.6054 17.9804 20.7929 17.7929C20.8737 17.7121 21.1462 17.3109 21.1904 16.7358C21.2299 16.2235 21.093 15.5072 20.2929 14.7071C19.2821 13.6963 17.6908 13.2329 15.9492 12.9219C15.527 12.8465 15.1107 12.7821 14.7007 12.7187L14.7006 12.7186L14.6947 12.7177C14.47 12.683 14.2458 12.6482 14.0266 12.6124L16.482 15.0677C16.6472 15.0236 16.8208 15 17 15C18.1046 15 19 15.8954 19 17C19 18.1046 18.1046 19 17 19C15.8954 19 15 18.1046 15 17C15 16.8208 15.0236 16.6472 15.0677 16.482Z"/></svg>
            Hilbert
          </div>
          <div className="menu-bar">
            <div {...menuProps('file')}>
              File
              {activeMenu === 'file' && (
                <div className="dropdown">
                  <div className="dropdown-item" onClick={createNewFile}>New File...</div>
                  <div className="dropdown-item" onClick={() => { openNewWindow(); setActiveMenu(null); }}>New Window</div>
                  <div className="dropdown-item" onClick={() => { openFromDisk(); setActiveMenu(null); }}>Open File...</div>
                  <div className="dropdown-item" onClick={() => { void printPreview(); setActiveMenu(null); }}>Print PDF Preview... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘P')}</span></div>
                  <div className="dropdown-item" onClick={() => { openFolderAsRoot(); setActiveMenu(null); }}>Open Folder... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.72rem' }}>as workspace</span></div>
                  {IS_NATIVE_APP && <div className="dropdown-item" onClick={() => { void closeFolder(); setActiveMenu(null); }}>Close Folder <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.72rem' }}>keeps the files</span></div>}
                  <div className="dropdown-item has-submenu">
                    <span>Open Recent</span><span className="submenu-arrow">›</span>
                    <div className="submenu">
                      {recentFolders.length === 0 && <div className="dropdown-item" style={{ opacity: 0.5, cursor: 'default' }} onClick={e => e.stopPropagation()}>No recent folders yet</div>}
                      {recentFolders.map(r => (
                        <div className="dropdown-item" key={(r.path ?? r.idb) + String(r.when)} onClick={() => { openRecentFolder(r); setActiveMenu(null); }}>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
                          {r.name}
                          <span style={{ marginLeft: 'auto', opacity: 0.45, fontSize: '0.7rem' }}>{r.path ? shortenPath(r.path) : 'this browser'}</span>
                        </div>
                      ))}
                      {recentFolders.length > 0 && <>
                        <div className="dropdown-divider"></div>
                        <div className="dropdown-item" onClick={() => { clearRecentFolders(); setActiveMenu(null); }}>Clear Recently Opened</div>
                      </>}
                    </div>
                  </div>
                  <div className="dropdown-item" onClick={() => { openFolderFromDisk(); setActiveMenu(null); }}>Import Folder into Project...</div>
                  <div className="dropdown-item" onClick={() => { importFont(); setActiveMenu(null); }}>Import Font (.ttf / .otf)...</div>
                  <div className="dropdown-item" onClick={() => setShowTemplateInstaller(true)}>New from Template...</div>
                  <div className="dropdown-divider"></div>
                  <div className="dropdown-item" onClick={() => { saveActiveFile(); setActiveMenu(null); }}>Save <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘S')}</span></div>
                  <div className="dropdown-item" onClick={() => { setShowSaveAs(true); setActiveMenu(null); }}>Save As / Export...</div>
                </div>
              )}
            </div>
            <div {...menuProps('edit')}>
              Edit
              {activeMenu === 'edit' && (
                <div className="dropdown">
                  <div className="dropdown-item" onClick={() => { setShowPalette(true); setActiveMenu(null); }}>Command Palette... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘K')}</span></div>
                  <div className="dropdown-divider"></div>
                  <div className="dropdown-item" onClick={() => { editHistory('undo'); setActiveMenu(null); }}>Undo</div>
                  <div className="dropdown-item" onClick={() => { editHistory('redo'); setActiveMenu(null); }}>Redo</div>
                  <div className="dropdown-divider"></div>
                  <div className="dropdown-item" onClick={() => { if (editorRef.current) void cutEditorSelection(editorRef.current); setActiveMenu(null); }}>Cut <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘X')}</span></div>
                  <div className="dropdown-item" onClick={() => { if (editorRef.current) void copyEditorSelection(editorRef.current); setActiveMenu(null); }}>Copy <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘C')}</span></div>
                  <div className="dropdown-item" onClick={() => { if (editorRef.current) void pasteEditorClipboard(editorRef.current); setActiveMenu(null); }}>Paste <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘V')}</span></div>
                  <div className="dropdown-divider"></div>
                  <div className="dropdown-item" onClick={() => { editorRef.current?.getAction('actions.find')?.run(); setActiveMenu(null); }}>Find...</div>
                  <div className="dropdown-item" onClick={() => { editorRef.current?.getAction('editor.action.startFindReplaceAction')?.run(); setActiveMenu(null); }}>Find &amp; Replace...</div>
                  <div className="dropdown-item" onClick={() => { findIgnoringMarks(); setActiveMenu(null); }}
                    title="Finds كتب in كَتَبَ and שלום in שָׁלוֹם: the selected word, or the one in Find, matched with or without vowel marks and accents">Find Ignoring Vowel Marks</div>
                  <div className="dropdown-divider"></div>
                  <div className="dropdown-header">Typst code</div>
                  <div className="dropdown-item" onClick={() => { editorRef.current?.getAction('editor.action.revealDefinition')?.run(); setActiveMenu(null); }}>Go to Definition</div>
                  <div className="dropdown-item" onClick={() => { editorRef.current?.getAction('editor.action.goToReferences')?.run(); setActiveMenu(null); }}>Find References</div>
                  <div className="dropdown-item" onClick={() => { editorRef.current?.getAction('editor.action.rename')?.run(); setActiveMenu(null); }}>Rename Symbol <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>F2</span></div>
                  <div className="dropdown-item" onClick={() => { editorRef.current?.getAction('editor.action.quickFix')?.run(); setActiveMenu(null); }}>Quick Fix / Code Actions</div>
                  <div className="dropdown-item" onClick={() => { formatActiveDocument(); setActiveMenu(null); }}>Format Typst Document</div>
                  <div className="dropdown-divider"></div>
                  <div className="dropdown-item" onClick={() => { toggleComment(); setActiveMenu(null); }}>Comment / Uncomment Lines <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘/')}</span></div>
                  <div className="dropdown-divider"></div>
                  <div className="dropdown-item" onClick={() => { toggleNumbering(); setActiveMenu(null); }}>Toggle Numbering (at cursor) <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧N')}</span></div>
                  <div className="dropdown-item" onClick={() => { insertTaggedComment(); setActiveMenu(null); }}>Insert Tagged Comment (TODO, NOTE…) <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧T')}</span></div>
                  <div className="dropdown-item" onClick={() => { setSettingsTab('snippets'); setShowAppSettings(true); setActiveMenu(null); }}>Snippets...</div>
                  <div className="dropdown-item" onClick={() => { toggleEquationNumbering(); setActiveMenu(null); }}>Toggle Equation Numbering (all)</div>
                  <div className="dropdown-divider"></div>
                  <div className="dropdown-item" onClick={() => { setShowToolbarPreferences(true); setActiveMenu(null); }}>Customize Toolbar...</div>
                  {recoveryConflicts.length > 0 && (
                    <div className="dropdown-item" onClick={() => { setShowRecoveryDrafts(true); setActiveMenu(null); }}>
                      Review Local Recovery Copies <span style={{ marginLeft: 'auto', opacity: 0.65 }}>{recoveryConflicts.length}</span>
                    </div>
                  )}
                  <div className="dropdown-item" onClick={() => { setShowEditSettings(true); setActiveMenu(null); }}>Document Settings...</div>
                </div>
              )}
            </div>
            <div {...menuProps('view')}>
              View
              {activeMenu === 'view' && (
                // Clicks here don't close the menu (the app-level handler is
                // stopped), so several panels can be toggled in one visit.
                <div className="dropdown" onClick={e => e.stopPropagation()}>
                  <div className="dropdown-item" onClick={() => { setShowLabelGraph(true); setActiveMenu(null); }}>
                    <span className="dropdown-check"></span>Label Graph...
                  </div>
                  <div className="dropdown-item" onClick={() => { setShowHtmlPreview(true); setActiveMenu(null); }}>
                    <span className="dropdown-check"></span>HTML Preview
                    <span style={{ marginLeft: 'auto', color: '#d97706', fontSize: '0.65rem' }}>experimental</span>
                  </div>
                  <div className="dropdown-divider"></div>
                  {(['tree', 'outline', 'problems'] as const).map(key => (
                    <div key={key} className="dropdown-item" onClick={() => togglePanel(key)}>
                      <span className="dropdown-check">{panels[key] ? '✓' : ''}</span>{PANEL_LABELS[key]}
                    </div>
                  ))}
                  <div className="dropdown-item" onClick={() => { toggleFoldersFirst(); setActiveMenu(null); }}>
                    <span className="dropdown-check">{foldersFirst ? '✓' : ''}</span>Folders First in File Tree
                  </div>
                  <div className="dropdown-divider"></div>
                  {(['editor', 'preview'] as const).map(key => (
                    <div key={key} className="dropdown-item" onClick={() => togglePanel(key)}>
                      <span className="dropdown-check">{panels[key] ? '✓' : ''}</span>{PANEL_LABELS[key]}
                    </div>
                  ))}
                  <div className="dropdown-divider"></div>
                  <div className="dropdown-item" onClick={toggleSidebar}>
                    <span className="dropdown-check">{sidebarVisible ? '✓' : ''}</span>Sidebar
                  </div>
                  <div className="dropdown-item" onClick={() => { togglePlainText(); setActiveMenu(null); }}
                    title="The open file as an ordinary text box, which Grammarly and other writing tools can read and correct">
                    <span className="dropdown-check">{plainText ? '✓' : ''}</span>Plain Text View (for Grammarly)
                  </div>
                  <div className="dropdown-item" onClick={() => { setTypewriter(on => !on); setActiveMenu(null); }}
                    title="Keep the line you are writing in the middle of the editor; the text scrolls past it">
                    <span className="dropdown-check">{typewriter ? '✓' : ''}</span>Typewriter Mode
                  </div>
                  <div className="dropdown-item" onClick={() => { setPanels(DEFAULT_PANELS); setSidebarOpen(true); setActiveMenu(null); }}>
                    <span className="dropdown-check"></span>Show Everything
                  </div>
                </div>
              )}
            </div>
            <div {...menuProps('insert')}>
              Insert
              {activeMenu === 'insert' && (
                <div className="dropdown">
                  <div className="dropdown-header">Structure</div>
                  <div className="dropdown-item has-submenu">
                    <span>Document</span><span className="submenu-arrow">›</span>
                    <div className="submenu">
                      <div className="dropdown-item" onClick={() => { insertTitleBlock(); setActiveMenu(null); }}>Title Block...</div>
                      <div className="dropdown-item" onClick={() => { insertAuthor(); setActiveMenu(null); }}>Author...</div>
                      <div className="dropdown-item" onClick={() => { insertInstitute(); setActiveMenu(null); }}>Institute...</div>
                      <div className="dropdown-item" onClick={() => { insertAbstract(); setActiveMenu(null); }}>Abstract</div>
                      <div className="dropdown-item" onClick={() => { insertHeading(); setActiveMenu(null); }}>Heading...</div>
                      <div className="dropdown-item" onClick={() => { insertTheorem(); setActiveMenu(null); }}>Theorem / Proof / Lemma...</div>
                    </div>
                  </div>
                  <div className="dropdown-item has-submenu">
                    <span>Math</span><span className="submenu-arrow">›</span>
                    <div className="submenu">
                      <div className="dropdown-header">Equations</div>
                      <div className="dropdown-item" onClick={() => { wrapSelection('$', '$'); setActiveMenu(null); }}>Inline Equation <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘E')}</span></div>
                      <div className="dropdown-item" onClick={() => { insertCode('\n$ E = m c^2 $\n\n'); setActiveMenu(null); }}>Block Equation</div>
                      <div className="dropdown-item" onClick={() => { insertMultilineEquation(); setActiveMenu(null); }}>Multiline / Aligned Equation</div>
                      <div className="dropdown-item" onClick={() => { insertNumberedEquation(); setActiveMenu(null); }}>Numbered Equation... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧E')}</span></div>
                      <div className="dropdown-header">Templates &amp; Structures</div>
                      <div className="dropdown-item" onClick={() => { setShowEqGallery(true); setActiveMenu(null); }}>Equation Templates... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧G')}</span></div>
                      <div className="dropdown-item" onClick={() => { setShowPhysics(true); setActiveMenu(null); }}>Insert Physics... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>physica</span></div>
                      <div className="dropdown-item" onClick={() => { setShowMatrixStudio(true); setActiveMenu(null); }}>Matrix Studio (fill, borders, code array)... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧M')}</span></div>
                      <div className="dropdown-item" onClick={() => { insertMatrix(); setActiveMenu(null); }}>Matrix (augmentation lines)...</div>
                      <div className="dropdown-item" onClick={() => { insertCases(); setActiveMenu(null); }}>Conditional / Piecewise (cases)...</div>
                      <div className="dropdown-item" onClick={() => { insertBrace(); setActiveMenu(null); }}>Over / Under Brace...</div>
                      <div className="dropdown-item" onClick={() => { insertCancel(); setActiveMenu(null); }}>Cancel / Strike Term...</div>
                      <div className="dropdown-header">Symbols &amp; Compute</div>
                      <div className="dropdown-item" onClick={() => { setShowSymbolPicker(true); setActiveMenu(null); }}>Math &amp; Physics Symbols... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧P')}</span></div>
                      <div className="dropdown-item" onClick={() => { setShowHandwriting(true); setActiveMenu(null); }}>Write Maths by Hand → Typst (experimental)... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧Y')}</span></div>
                      <div className="dropdown-item" onClick={() => { computeSelection(); setActiveMenu(null); }}>Compute Selection (simplify / solve)... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧U')}</span></div>
                    </div>
                  </div>
                  <div className="dropdown-item has-submenu">
                    <span>Physics &amp; Cosmology</span><span className="submenu-arrow">›</span>
                    <div className="submenu">
                      {PHYSICS_EQS.map((eq, i) => (
                        <React.Fragment key={eq.name}>
                          {i > 0 && PHYSICS_EQS[i - 1].group !== eq.group && <div className="dropdown-divider"></div>}
                          <div className="dropdown-item" onClick={() => { insertPhysicsEq(eq); setActiveMenu(null); }}>
                            {eq.name} <span style={{ marginLeft: 'auto', opacity: 0.45, fontSize: '0.72rem' }}>{eq.group}</span>
                          </div>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                  <div className="dropdown-item has-submenu">
                    <span>Lists</span><span className="submenu-arrow">›</span>
                    <div className="submenu">
                      <div className="dropdown-item" onClick={() => { makeList('-'); setActiveMenu(null); }}>Bullet List</div>
                      <div className="dropdown-item" onClick={() => { makeList('+'); setActiveMenu(null); }}>Numbered List</div>
                      <div className="dropdown-item" onClick={() => { insertNestedList(); setActiveMenu(null); }}>Nested List (list-in-list)</div>
                      <div className="dropdown-item" onClick={() => { insertTermList(); setActiveMenu(null); }}>Term / Definition List</div>
                      <div className="dropdown-divider"></div>
                      <div className="dropdown-item" onClick={() => { shiftIndent(1); setActiveMenu(null); }}>Indent → nest deeper <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘]')}</span></div>
                      <div className="dropdown-item" onClick={() => { shiftIndent(-1); setActiveMenu(null); }}>Outdent → nest shallower <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘[')}</span></div>
                    </div>
                  </div>
                  <div className="dropdown-item has-submenu">
                    <span>Text &amp; Notes</span><span className="submenu-arrow">›</span>
                    <div className="submenu">
                      <div className="dropdown-item" onClick={() => { insertCallout(); setActiveMenu(null); }}>Callout / Admonition box...</div>
                      <div className="dropdown-item" onClick={() => { insertBlockQuote(); setActiveMenu(null); }}>Block Quote...</div>
                      <div className="dropdown-item" onClick={() => { setShowCalloutBuilder(true); setActiveMenu(null); }}>Boxed Aside...</div>
                      <div className="dropdown-item" onClick={() => { insertFootnote(); setActiveMenu(null); }}>Footnote</div>
                      <div className="dropdown-item" onClick={() => { insertSideNote(); setActiveMenu(null); }}>Margin / Side Note...</div>
                      <div className="dropdown-item" onClick={() => { insertHRule(); setActiveMenu(null); }}>Horizontal Line (full width) <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧H')}</span></div>
                    </div>
                  </div>
                  <div className="dropdown-item has-submenu">
                    <span>Text Direction</span><span className="submenu-arrow">›</span>
                    <div className="submenu">
                      <div className="dropdown-item" onClick={() => { flipLineDirection(); setActiveMenu(null); }}>Flip This Line <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧X')}</span></div>
                      <div className="dropdown-divider"></div>
                      <div className="dropdown-item" onClick={() => { isolateSelection('rtl'); setActiveMenu(null); }}>Keep Selection Right-to-Left</div>
                      <div className="dropdown-item" onClick={() => { isolateSelection('ltr'); setActiveMenu(null); }}>Keep Selection Left-to-Right</div>
                      <div className="dropdown-item" onClick={() => { isolateSelection('auto'); setActiveMenu(null); }}>Keep Selection Together</div>
                      <div className="dropdown-divider"></div>
                      <div className="dropdown-header">Marks</div>
                      {BIDI_MARKS.map(mark => (
                        <div className="dropdown-item" key={mark.id} onClick={() => { insertCode(mark.char); setActiveMenu(null); }}>
                          {mark.label} <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.72rem' }}>{mark.note.split(' — ')[0]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="dropdown-header">Figures &amp; Data</div>
                  <div className="dropdown-item has-submenu">
                    <span>Media &amp; Tables</span><span className="submenu-arrow">›</span>
                    <div className="submenu">
                      <div className="dropdown-item" onClick={() => { setShowFigureBuilder(true); setActiveMenu(null); }}>Figure...</div>
                      <div className="dropdown-item" onClick={() => { insertImage(); setActiveMenu(null); }}>Image...</div>
                      <div className="dropdown-item" onClick={() => { insertWhiteboard(); setActiveMenu(null); }}>Whiteboard / Sketch (Excalidraw)...</div>
                      <div className="dropdown-item" onClick={() => { insertTable(); setActiveMenu(null); }}>Table...</div>
                      <div className="dropdown-item" onClick={() => { insertDataFile(); setActiveMenu(null); }}>Import Data (CSV/Excel/JSON)...</div>
                      <div className="dropdown-item" onClick={() => { insertCodeBlock(); setActiveMenu(null); }}>Code Block <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧B')}</span></div>
                    </div>
                  </div>
                  <div className="dropdown-item" onClick={() => { const sel = editorRef.current?.getSelection(); const model = editorRef.current?.getModel(); const code = sel && model && !sel.isEmpty() ? model.getValueInRange(sel).trim() : ''; setShowImagePlacer(code ? code : true); setActiveMenu(null); }}>Place Image (wrap your text / float / below)...</div>
                  <div className="dropdown-item has-submenu">
                    <span>Plots</span><span className="submenu-arrow">›</span>
                    <div className="submenu">
                      <div className="dropdown-header">Plots</div>
                      <div className="dropdown-item" onClick={() => { setShowPlotStudio(true); setActiveMenu(null); }}>Plot Studio (2D · data · 3D · Python)...</div>
                      <div className="dropdown-item" onClick={() => { setShowDiagramBuilder(true); setActiveMenu(null); }}>cetz Canvas (shapes &amp; grid)...</div>
                      <div className="dropdown-header">Diagrams</div>
                      <div className="dropdown-item" onClick={() => { setShowQuiver(true); setActiveMenu(null); }}>Commutative Diagram (quiver)...</div>
                      <div className="dropdown-item" onClick={() => { setShowFeynman(true); setActiveMenu(null); }}>Feynman Diagram (visual)... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧F')}</span></div>
                      <div className="dropdown-header">Slides</div>
                      <div className="dropdown-item" onClick={() => { insertFloatingBox(); setActiveMenu(null); }}>Floating text box (place anywhere)...</div>
                      <div className="dropdown-item" onClick={() => { insertFletcher(); setActiveMenu(null); }}>Flow diagram (fletcher)...</div>
                    </div>
                  </div>
                  <div className="dropdown-item" onClick={() => { insertSubfigures(); setActiveMenu(null); }}>Subfigures (side-by-side, labelled a/b)...</div>
                  <div className="dropdown-header">Compute &amp; References</div>
                  <div className="dropdown-item has-submenu">
                    <span>Compute</span><span className="submenu-arrow">›</span>
                    <div className="submenu">
                      <div className="dropdown-item" onClick={() => { setShowFlowchart(true); setActiveMenu(null); }}>Flowchart → Code (build logic visually)... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧L')}</span></div>
                      <div className="dropdown-divider"></div>
                      <div className="dropdown-item" onClick={() => { runNotebook(); setActiveMenu(null); }}>Run Notebook (all ```python / ```julia cells, variables persist)</div>
                      <div className="dropdown-item" onClick={() => { setCodeRunner({ initialLang: 'python' }); setActiveMenu(null); }}>Run Python... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘⇧K')}</span></div>
                      <div className="dropdown-item" onClick={() => { setCodeRunner({ initialLang: 'julia' }); setActiveMenu(null); }}>Run Julia...</div>
                      <div className="dropdown-item" onClick={() => { setCodeRunner({ initialLang: 'wolfram' }); setActiveMenu(null); }}>Run Wolfram...</div>
                    </div>
                  </div>
                  <div className="dropdown-item has-submenu">
                    <span>References</span><span className="submenu-arrow">›</span>
                    <div className="submenu">
                      <div className="dropdown-item" onClick={() => { insertWebLink(); setActiveMenu(null); }}>Link (Web)...</div>
                      <div className="dropdown-item" onClick={() => { insertCrossRef(); setActiveMenu(null); }}>Cross-reference (Internal)...</div>
                      <div className="dropdown-item" onClick={() => { insertLabel(); setActiveMenu(null); }}>Label...</div>
                      <div className="dropdown-divider"></div>
                      <div className="dropdown-item" onClick={() => { setShowRefManager(true); setActiveMenu(null); }}>Reference &amp; Label Manager...</div>
                      <div className="dropdown-item" onClick={() => { setShowBibManager(true); setActiveMenu(null); }}>Citations &amp; Bibliography (DOI/arXiv/Zotero)...</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div {...menuProps('formatting')}>
              Formatting
              {activeMenu === 'formatting' && (
                <div className="dropdown">
                  <div className="dropdown-header">Text</div>
                  <div className="dropdown-item" onClick={() => { wrapSelection('*', '*'); setActiveMenu(null); }}>Bold <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘B')}</span></div>
                  <div className="dropdown-item" onClick={() => { wrapSelection('_', '_'); setActiveMenu(null); }}>Italic <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘I')}</span></div>
                  <div className="dropdown-item" onClick={() => { wrapSelection('#underline[', ']'); setActiveMenu(null); }}>Underline</div>
                  <div className="dropdown-item" onClick={() => { wrapSelection('#super[', ']'); setActiveMenu(null); }}>Superscript</div>
                  <div className="dropdown-item" onClick={() => { wrapSelection('#sub[', ']'); setActiveMenu(null); }}>Subscript</div>
                  <div className="dropdown-header">Colour &amp; Emphasis</div>
                  <div className="dropdown-item" onClick={() => { insertTextColor(); setActiveMenu(null); }}>Text Colour...</div>
                  <div className="dropdown-item" onClick={() => { insertUnderline(); setActiveMenu(null); }}>Underline (colour, background)...</div>
                  <div className="dropdown-item" onClick={() => { insertHighlight(); setActiveMenu(null); }}>Highlight / Background Colour...</div>
                  <div className="dropdown-item" onClick={() => { insertCancel(); setActiveMenu(null); }}>Cross Out / Strike Through...</div>
                  <div className="dropdown-header">Layout</div>
                  <div className="dropdown-item" onClick={() => { insertPageSetup(); setActiveMenu(null); }}>Page Setup (size, margins, header/footer)...</div>
                  <div className="dropdown-item" onClick={() => { insertBox(); setActiveMenu(null); }}>Box Selection (fill, border, texture)...</div>
                  <div className="dropdown-item" onClick={() => { setSelectionFontSizePrompt(); setActiveMenu(null); }}>Font Size...</div>
                  <div className="dropdown-item" onClick={() => { insertAlign(); setActiveMenu(null); }}>Align Content...</div>
                  <div className="dropdown-item" onClick={() => { insertRotate(); setActiveMenu(null); }}>Rotate (content or equation)...</div>
                  <div className="dropdown-header">Typography</div>
                  <div className="dropdown-item" onClick={() => { wrapSelection('#smallcaps[', ']'); setActiveMenu(null); }}>Small Caps</div>
                  <div className="dropdown-item" onClick={() => { wrapSelection('#strike[', ']'); setActiveMenu(null); }}>Strikethrough (text)</div>
                  <div className="dropdown-item" onClick={() => { insertTracking(); setActiveMenu(null); }}>Letter Spacing...</div>
                  <div className="dropdown-item" onClick={() => { insertCode('~'); setActiveMenu(null); }}>Non-breaking Space  (~)</div>
                </div>
              )}
            </div>
            <div {...menuProps('slides')}>
              Slides
              {activeMenu === 'slides' && (
                <div className="dropdown">
                  <div className="dropdown-item" onClick={() => { openSlideStudio(); setActiveMenu(null); }}>
                    Slide Studio (drag &amp; drop deck builder)...
                    <span style={{ marginLeft: 'auto', fontSize: '0.6rem', fontWeight: 600, padding: '1px 6px', borderRadius: 999, background: 'rgba(217,119,6,0.14)', color: '#d97706', border: '1px solid rgba(217,119,6,0.4)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>experimental</span>
                  </div>
                  <div className="dropdown-divider"></div>
                  <div className="dropdown-header">Pin annotations (pinit)</div>
                  <div className="dropdown-item" onClick={() => { insertPinHighlight(); setActiveMenu(null); }}>Highlight words + arrow note</div>
                  <div className="dropdown-item" onClick={() => { insertPinArrow(); setActiveMenu(null); }}>Arrow between two words</div>
                </div>
              )}
            </div>
            <div {...menuProps('packages')}>
              Packages
              {activeMenu === 'packages' && (
                <div className="dropdown">
                  <div className="dropdown-item" onClick={() => setShowPackageInstaller(true)}>Install Typst Package...</div>
                </div>
              )}
            </div>
            <div {...menuProps('help')}>
              Help
              {activeMenu === 'help' && (
                <div className="dropdown">
                  <div className="dropdown-item" onClick={() => { setShowHelp(true); setActiveMenu(null); }}>Features &amp; Help...</div>
                  <div className="dropdown-item" onClick={() => { setShowPalette(true); setActiveMenu(null); }}>Command Palette... <span style={{ marginLeft: 'auto', opacity: 0.5, fontSize: '0.75rem' }}>{keys('⌘K')}</span></div>
                  {IS_NATIVE_APP && <div className="dropdown-item" onClick={() => { setShowBrowserServe(true); setActiveMenu(null); }}>Use in a Browser...</div>}
                  <div className="dropdown-item" onClick={() => { copyDiagnostics(); setActiveMenu(null); }}>Copy Diagnostics</div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="project-center">
          {editingTitle ? (
            <input
              className="project-title-input"
              autoFocus
              defaultValue={projectName}
              onClick={(e) => e.stopPropagation()}
              onBlur={(e) => { const v = e.target.value.trim(); if (v) setProjectName(v); setEditingTitle(false); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { const v = (e.target as HTMLInputElement).value.trim(); if (v) setProjectName(v); setEditingTitle(false); }
                if (e.key === 'Escape') setEditingTitle(false);
              }}
            />
          ) : (
            <div className="project-title" title="Click to rename project" onClick={(e) => { e.stopPropagation(); setEditingTitle(true); }}>
              {projectName} <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </div>
          )}
          {workspaceStatus.action ? (
            <button
              type="button"
              className={`workspace-status ${workspaceStatus.tone} actionable`}
              title={`${workspaceStatus.label}. ${workspaceStatus.detail}`}
              aria-label={`${workspaceStatus.label}. ${workspaceStatus.detail}`}
              aria-busy={workspaceStatus.busy}
              onClick={(event) => { event.stopPropagation(); openWorkspaceStatus(); }}
            >
              <span className="workspace-status-dot" aria-hidden="true" />
              <span className="workspace-status-label">{workspaceStatus.label}</span>
            </button>
          ) : (
            <span
              className={`workspace-status ${workspaceStatus.tone}`}
              title={`${workspaceStatus.label}. ${workspaceStatus.detail}`}
              aria-label={`${workspaceStatus.label}. ${workspaceStatus.detail}`}
              aria-live="polite"
              aria-busy={workspaceStatus.busy}
            >
              <span className="workspace-status-dot" aria-hidden="true" />
              <span className="workspace-status-label">{workspaceStatus.label}</span>
            </span>
          )}
        </div>

        <div className="header-right">
          {collab && (
            <button
              className="theme-toggle"
              onClick={() => setShowDriveSync(true)}
              style={{
                color: collab.status === 'connected' || collab.status === 'synced' ? '#34d399' : '#f59e0b',
                borderColor: collab.status === 'connected' || collab.status === 'synced' ? '#34d399' : '#f59e0b',
              }}
              title={`End-to-end encrypted shared project — experimental (${collab.peers} here, ${collab.status}${collab.transferring ? `, receiving ${collab.transferring} asset(s)` : ''}). Click for sharing details.`}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
              <span style={{ marginLeft: 4, fontSize: '0.7rem', fontWeight: 700 }}>
                {collab.transferring ? 'receiving…' : collab.peers}
              </span>
            </button>
          )}
          {PROOFREAD_FEATURE_ENABLED && proof.available && (
            <button
              className="theme-toggle"
              onClick={() => { setProofreadEnabled(v => !v); if (!proofreadEnabled && !sidebarVisible) toggleSidebar(); }}
              style={proofreadEnabled ? { color: '#34d399', borderColor: '#34d399' } : undefined}
              title={proofreadEnabled
                ? `Proofreading on — spelling (Nuspell) + grammar/style (Harper)${proof.issues.length ? ` · ${proof.issues.length} issue(s)` : ''}. Click to turn off.`
                : 'Proofreading off — click to check spelling & grammar as you type'}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2" /><path d="M9 20h6" /><path d="M12 4v16" />
                <path d="M16 15l2 2 4-4" />
              </svg>
              {proofreadEnabled && proof.issues.length > 0 && (
                <span style={{ marginLeft: 4, fontSize: '0.7rem', fontWeight: 700 }}>{proof.issues.length}</span>
              )}
            </button>
          )}
          <button className="theme-toggle" onClick={() => setTheme(nextTheme)}
            title={`Interface theme: ${themeInfo(theme).label} — click for ${themeInfo(nextTheme(theme)).label}. All five are in Settings; the PDF preview has its own toggle.`}>
            {themeInfo(theme).dark
              ? <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
              : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="M4.93 4.93l1.41 1.41"></path><path d="M17.66 17.66l1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="M4.93 19.07l1.41-1.41"></path><path d="M17.66 6.34l1.41-1.41"></path></svg>}
          </button>
          <div className="header-meta" title={pdfWords != null ? 'Words in the rendered document' : 'Words in the source (compile to count the rendered document)'}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="4" y1="7" x2="20" y2="7"></line><line x1="4" y1="12" x2="20" y2="12"></line><line x1="4" y1="17" x2="14" y2="17"></line></svg>
            {pdfWords != null ? pdfWords : stats.words} words
          </div>
          <div className="header-sep"></div>
          <button className="header-icon-btn" title="Version history" onClick={() => setShowHistoryModal(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v5h5"></path><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"></path><path d="M12 7v5l4 2"></path></svg>
          </button>
          <a className="header-icon-btn" href="https://github.com/aburousan/hilbert-editor" target="_blank" rel="noopener noreferrer" title="Source code on GitHub">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 .5C5.73.5.5 5.73.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.53-1.34-1.3-1.7-1.3-1.7-1.06-.72.08-.71.08-.71 1.17.08 1.79 1.2 1.79 1.2 1.04 1.79 2.73 1.27 3.4.97.11-.75.41-1.27.74-1.56-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 2.9-.39c.98 0 1.97.13 2.9.39 2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.25 5.68.42.36.8 1.08.8 2.18 0 1.57-.01 2.84-.01 3.23 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5z"></path></svg>
          </a>
          <button className="btn-share" onClick={() => setShowDriveSync(true)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg> Share
          </button>
        </div>
      </header>

      <div className="toolbar">
        <div className="toolbar-group">
          {toolbarToolVisible('sidebar') && <button className="tool-btn" onClick={toggleSidebar} title="Toggle Sidebar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line></svg>
          </button>}
          
          {toolbarToolVisible('undo') && <button className="tool-btn" onClick={() => editHistory('undo')} title="Undo"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 14 4 9 9 4"></polyline><path d="M20 20v-7a4 4 0 0 0-4-4H4"></path></svg></button>}
          {toolbarToolVisible('redo') && <button className="tool-btn" onClick={() => editHistory('redo')} title="Redo"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 14 20 9 15 4"></polyline><path d="M4 20v-7a4 4 0 0 1 4-4h12"></path></svg></button>}
          {toolbarDividerBefore('text') && <div className="toolbar-divider"></div>}
          {toolbarToolVisible('bold') && <button className="tool-btn" onClick={() => wrapSelection('*', '*')} title={`Bold  (${keys('⌘B')})`}><b>B</b></button>}
          {toolbarToolVisible('italic') && <button className="tool-btn" onClick={() => wrapSelection('_', '_')} title={`Italic  (${keys('⌘I')})`}><i>I</i></button>}
          {toolbarToolVisible('underline') && <button className="tool-btn" onClick={() => wrapSelection('#underline[', ']')} title="Underline — for a coloured/offset underline use Formatting ▸ Underline…"><span style={{ textDecoration: 'underline' }}>U</span></button>}
          {toolbarToolVisible('font-size') && <button className="tool-btn" title="Text size — resize the selected text"
            onClick={(e) => {
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              setColorPopAt(null); setHighlightPopAt(null);
              setFontSizePopAt(p => p ? null : { x: r.left, y: r.bottom + 6 });
            }}>
            <span style={{ fontWeight: 700, letterSpacing: '-1px' }}><span style={{ fontSize: 15 }}>A</span><span style={{ fontSize: 10 }}>A</span></span>
            <span style={{ fontSize: 8, opacity: 0.7, marginLeft: 1 }}>▾</span>
          </button>}
          {toolbarToolVisible('font-size') && fontSizePopAt && (
            <div className="fontsize-menu" style={{ position: 'fixed', left: fontSizePopAt.x, top: fontSizePopAt.y }} onClick={e => e.stopPropagation()}>
              <div className="fontsize-menu-scroll">
                {FONT_SIZE_PRESETS.map(s => (
                  <button key={s} className={`fontsize-item ${s === fontSizeVal ? 'active' : ''}`}
                    onClick={() => { setFontSizeVal(s); setSelectionFontSize(String(s)); setFontSizePopAt(null); }}>
                    {s}<span className="fontsize-item-unit">pt</span>
                  </button>
                ))}
              </div>
              <button className="fontsize-item fontsize-custom"
                onClick={() => { setFontSizePopAt(null); setSelectionFontSizePrompt(); }}>Custom…</button>
            </div>
          )}
          {toolbarToolVisible('text-color') && <button className="tool-btn" title="Text colour — pick a colour to apply to the selection"
            onClick={(e) => {
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              setColorPopAt(p => p ? null : { x: r.left, y: r.bottom + 6 });
            }}>
            <span style={{ color: textColor, borderBottom: `2.5px solid ${textColor}`, lineHeight: 1.05 }}>A</span>
            <span style={{ fontSize: 8, opacity: 0.7, marginLeft: 1 }}>▾</span>
          </button>}
          {toolbarToolVisible('text-color') && colorPopAt && (
            <div className="color-pop" style={{ position: 'fixed', left: colorPopAt.x, top: colorPopAt.y }} onClick={e => e.stopPropagation()}>
              {TEXT_COLORS.map(c => (
                <button key={c} className="color-swatch" style={{ background: c, boxShadow: c === textColor ? '0 0 0 2px var(--accent)' : 'none' }}
                  onClick={() => { setTextColor(c); setColorPopAt(null); wrapSelection(`#text(fill: rgb("${c}"))[`, ']'); }} title={`Colour the selection ${c}`} />
              ))}
              <label className="color-swatch color-custom" title="Pick a custom colour, then Apply below">
                <input type="color" value={textColor} onChange={e => setTextColor(e.target.value)} />
                <span>+</span>
              </label>
              <button className="color-more color-apply" title={`Apply ${textColor} to the selection`}
                onClick={() => { setColorPopAt(null); wrapSelection(`#text(fill: rgb("${textColor}"))[`, ']'); }}>
                <span className="color-chip" style={{ background: textColor }}></span> Apply to selection
              </button>
              <button className="color-more" onClick={() => { setColorPopAt(null); insertTextColor(); }}>Full colour grid…</button>
            </div>
          )}
          {toolbarToolVisible('highlight') && <button className="tool-btn" title="Highlight — mark the selection with a background colour"
            onClick={(e) => {
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              setColorPopAt(null); setFontSizePopAt(null);
              setHighlightPopAt(p => p ? null : { x: r.left, y: r.bottom + 6 });
            }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11l-6 6v3h3l6-6"></path><path d="M22 6l-4-4-9 9 4 4z"></path></svg>
            <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: highlightColor, marginLeft: 2, border: '1px solid rgba(0,0,0,0.15)' }}></span>
          </button>}
          {toolbarToolVisible('highlight') && highlightPopAt && (
            <div className="color-pop" style={{ position: 'fixed', left: highlightPopAt.x, top: highlightPopAt.y }} onClick={e => e.stopPropagation()}>
              {HIGHLIGHT_COLORS.map(c => (
                <button key={c} className="color-swatch" style={{ background: c, boxShadow: c === highlightColor ? '0 0 0 2px var(--accent)' : 'none' }}
                  onClick={() => { setHighlightColor(c); setHighlightPopAt(null); wrapSelection(`#highlight(fill: rgb("${c}"))[`, ']'); }} title={`Highlight the selection ${c}`} />
              ))}
              <label className="color-swatch color-custom" title="Pick a custom highlight colour, then Apply below">
                <input type="color" value={highlightColor} onChange={e => setHighlightColor(e.target.value)} />
                <span>+</span>
              </label>
              <button className="color-more color-apply" title={`Highlight the selection ${highlightColor}`}
                onClick={() => { setHighlightPopAt(null); wrapSelection(`#highlight(fill: rgb("${highlightColor}"))[`, ']'); }}>
                <span className="color-chip" style={{ background: highlightColor }}></span> Highlight selection
              </button>
              <button className="color-more" onClick={() => { setHighlightPopAt(null); insertHighlight(); }}>Full colour grid…</button>
            </div>
          )}
          {toolbarDividerBefore('math') && <div className="toolbar-divider"></div>}
          {/* Math — the core of physics/maths note-taking */}
          {toolbarToolVisible('inline-math') && <button className="tool-btn" onClick={() => wrapSelection('$', '$')} title={`Inline math — a symbol in running text   $x$   (${keys('⌘E')})`}><span style={{ fontFamily: "'iA Writer Mono', ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 12.5, fontWeight: 600, letterSpacing: '-0.5px' }}>$x$</span></button>}
          {toolbarToolVisible('display-equation') && <button className="tool-btn" onClick={insertMultilineEquation} title="Display / aligned equation (its own line)"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3" y="5" width="18" height="14" rx="2.5"></rect><line x1="8" y1="10.5" x2="16" y2="10.5" strokeWidth="2"></line><line x1="8" y1="13.5" x2="16" y2="13.5" strokeWidth="2"></line></svg></button>}
          {toolbarToolVisible('equation-numbering') && <button className="tool-btn" onClick={toggleEquationNumbering} title="Toggle equation numbering for the whole document  (1), (2), … on/off"><span style={{ fontWeight: 700, fontSize: 12.5, letterSpacing: '-0.5px' }}>(1)</span></button>}
          {toolbarToolVisible('single-equation-number') && <button className="tool-btn" onClick={toggleThisEquationNumber} title="Number / un-number THIS equation (the selection or current line)"><span style={{ fontWeight: 700, fontSize: 14 }}>№</span></button>}
          {toolbarToolVisible('center') && <button className="tool-btn" onClick={() => wrapSelection('#align(center)[', ']')} title="Center the selection on the page"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="6"></line><line x1="21" y1="12" x2="3" y2="12"></line><line x1="18" y1="18" x2="6" y2="18"></line></svg></button>}
          {toolbarToolVisible('matrix') && <button className="tool-btn" onClick={() => setShowMatrixStudio(true)} title={`Matrix — visual grid editor  (${keys('⌘⇧M')})`}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M7 3H4v18h3"></path><path d="M17 3h3v18h-3"></path><circle cx="9.5" cy="9" r="1.15" fill="currentColor" stroke="none"></circle><circle cx="14.5" cy="9" r="1.15" fill="currentColor" stroke="none"></circle><circle cx="9.5" cy="15" r="1.15" fill="currentColor" stroke="none"></circle><circle cx="14.5" cy="15" r="1.15" fill="currentColor" stroke="none"></circle></svg></button>}
          {toolbarToolVisible('symbols') && <button className="tool-btn" onClick={() => setShowSymbolPicker(true)} title={`Greek &amp; physics symbols  (${keys('⌘⇧P')})`}><b style={{ fontSize: 15 }}>Ω</b></button>}
          {toolbarToolVisible('draw-symbol') && <button className="tool-btn" onClick={() => setShowHandwriting(true)} title={`Write maths by hand, or draw one symbol  (${keys('⌘⇧Y')})`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"></path><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path><path d="M2 2l7.586 7.586"></path><circle cx="11" cy="11" r="2"></circle></svg></button>}
          {toolbarDividerBefore('structure') && <div className="toolbar-divider"></div>}
          {/* Structure */}
          {toolbarToolVisible('heading') && <button className="tool-btn" onClick={insertHeading} title="Heading / section"><b style={{ fontSize: 14 }}>H</b></button>}
          {toolbarToolVisible('bullet-list') && <button className="tool-btn" onClick={() => makeList('-')} title="Bullet list"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><circle cx="3.5" cy="6" r="1.2" fill="currentColor"></circle><circle cx="3.5" cy="12" r="1.2" fill="currentColor"></circle><circle cx="3.5" cy="18" r="1.2" fill="currentColor"></circle></svg></button>}
          {toolbarToolVisible('numbered-list') && <button className="tool-btn" onClick={() => makeList('+')} title="Numbered list"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="10" y1="6" x2="21" y2="6"></line><line x1="10" y1="12" x2="21" y2="12"></line><line x1="10" y1="18" x2="21" y2="18"></line><text x="2" y="8" fontSize="7" fill="currentColor" stroke="none">1</text><text x="2" y="14" fontSize="7" fill="currentColor" stroke="none">2</text><text x="2" y="20" fontSize="7" fill="currentColor" stroke="none">3</text></svg></button>}
          {toolbarDividerBefore('objects') && <div className="toolbar-divider"></div>}
          {/* Figures, tables, references */}
          {toolbarToolVisible('figure') && <button className="tool-btn" onClick={wrapInFigure} title="Figure — image with caption &amp; number"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="14" rx="1"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 13 16 9 5 17"></polyline><line x1="7" y1="21" x2="17" y2="21"></line></svg></button>}
          {toolbarToolVisible('table') && <button className="tool-btn" onClick={insertTable} title="Table"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="1"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="3" y1="15" x2="21" y2="15"></line><line x1="9" y1="3" x2="9" y2="21"></line></svg></button>}
          {toolbarToolVisible('label') && <button className="tool-btn" onClick={insertLabel} title="Add label / tag (anchor) — reference it later with @name"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg></button>}
          {toolbarToolVisible('cross-reference') && <button className="tool-btn" onClick={insertCrossRef} title="Cross-reference a labelled equation / figure / section  (@)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg></button>}
          {toolbarDividerBefore('code') && <div className="toolbar-divider"></div>}
          {toolbarToolVisible('code-block') && <button className="tool-btn" onClick={insertCodeBlock} title="Code block — insert a fenced ``` code block"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg></button>}
          {toolbarToolVisible('run-notebook') && <button className="tool-btn" onClick={() => runNotebook()} disabled={notebookRunning} title="Run Notebook — execute every ```python / ```julia block in this file as one session (variables persist), output written below each block"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="8 6 3 12 8 18"></polyline><polyline points="16 6 21 12 16 18"></polyline><line x1="13" y1="4" x2="11" y2="20"></line></svg>{notebookRunning && <span className="spinner" style={{ marginLeft: 4 }} />}</button>}
        </div>

        <div className="toolbar-group">
          {toolbarToolVisible('save') && <button className="tool-btn" onClick={saveActiveFile} title={`Save (${keys('⌘S')})`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg></button>}
          {hasCodeCells && <button className="tool-btn primary" onClick={() => runNotebook()} disabled={notebookRunning}
            title="Run Notebook — execute every ```python / ```julia block in this file as one session (variables persist), output written below each block">
             {notebookRunning ? 'Running…' : 'Run Notebook'}
          </button>}
          {toolbarToolVisible('recompile') && <button className="tool-btn primary" title={`Force Compile ${currentMain}`} onClick={() => compileTypst(currentMain)}>
             Recompile
          </button>}
        </div>
      </div>

      <div className={`workspace${mirrored ? ' mirrored' : ''}`} style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {sidebarVisible && (
          <>
            <div ref={sidebarRef} className="sidebar" style={{ width: sidebarWidth, minWidth: sidebarWidth, maxWidth: sidebarWidth, flex: 'none', display: 'flex', flexDirection: 'column' }}>
              {panels.tree && (
              <div className="sidebar-section" style={{ ...(stretchSection === 'tree' ? { flex: 1, minHeight: 80 } : { height: treeHeight, flex: 'none' }), display: 'flex', flexDirection: 'column', borderBottom: '1px solid var(--border-color)' }}>
                <div className="sidebar-header" style={{ padding: '6px 14px', background: 'var(--panel-bg)', fontSize: '0.68rem', fontWeight: 600, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-muted)', opacity: 0.75, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)' }}>
                  File Tree
                  <span style={{ display: 'flex', gap: 10 }}>
                    <svg className="tree-action" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ cursor: 'pointer', color: isSearchVisible ? 'var(--accent)' : 'inherit' }} onClick={() => { setIsSearchVisible(!isSearchVisible); if (isSearchVisible) setTreeSearch(''); }}><title>Search files</title><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    <svg className="tree-action" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ cursor: 'pointer' }} onClick={createNewFile}><title>New file</title><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="12" y1="12" x2="12" y2="18"></line><line x1="9" y1="15" x2="15" y2="15"></line></svg>
                    <svg className="tree-action" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ cursor: 'pointer' }} onClick={createNewFolder}><title>New folder</title><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path><line x1="12" y1="11" x2="12" y2="17"></line><line x1="9" y1="14" x2="15" y2="14"></line></svg>
                    <svg className="tree-action" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ cursor: 'pointer' }} onClick={uploadAsset}><title>Upload file / image</title><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
                  </span>
                </div>
                {isSearchVisible && (
                  <div style={{ padding: '6px 10px', background: 'var(--panel-bg)', display: 'flex' }}>
                    <input 
                      autoFocus
                      type="text" 
                      placeholder="Search files..." 
                      value={treeSearch}
                      onChange={e => setTreeSearch(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Escape') {
                          setIsSearchVisible(false);
                          if (!treeSearch) setTreeSearch('');
                        }
                      }}
                      style={{ 
                        flex: 1, 
                        padding: '4px 8px', 
                        fontSize: '0.8rem', 
                        background: 'var(--bg-color)', 
                        color: 'var(--text-color)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '4px',
                        outline: 'none'
                      }}
                    />
                  </div>
                )}
                <div className="file-tree" ref={fileTreeElRef} tabIndex={0} style={{ flex: 1, overflowY: 'auto', outline: 'none' }} onScroll={(event) => {
                  // A direct DOM read avoids a React state update on every wheel
                  // tick. The existing 500 ms session debounce collapses writes.
                  if (pendingTreeRestoreRef.current) return;
                  sessionRef.current.treeScrollTop = event.currentTarget.scrollTop;
                  scheduleSaveSession();
                }} onKeyDown={handleFileTreeKeyDown} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setActiveMenu(null); setEditorMenu(null); setContextMenu({ x: e.clientX, y: e.clientY, type: 'empty' }); }} onClick={() => { setSelectedPaths([]); setLastSelectedPath(null); }} onDragEnter={handleDragEnter} onDragOver={handleDragOver} onDrop={e => handleDrop(e, '')}>
                  {treeJsx}
                </div>
              </div>
              )}

              {/* A divider only earns its place between two visible sections,
                  and only when the one above it is the fixed-height one. */}
              {panels.tree && stretchSection !== 'tree' && (panels.outline || panels.problems) && (
              <div className="resizer-h" onPointerDown={(e) => {
                e.preventDefault();
                isResizingTree.current = true;
                document.body.style.cursor = 'row-resize';
                document.body.classList.add('is-resizing');
              }} />
              )}

              {panels.outline && (
              <div className="sidebar-section" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 80 }}>
                <div className="sidebar-header" style={{ padding: '6px 14px', background: 'var(--panel-bg)', fontSize: '0.68rem', fontWeight: 600, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                  <div className="outline-tabs">
                    <button className={outlineMode === 'outline' ? 'active' : ''} onClick={() => chooseOutlineMode('outline')}>File Outline</button>
                    <button className={outlineMode === 'comments' ? 'active' : ''} onClick={() => chooseOutlineMode('comments')}
                      title="Tagged comments such as // TODO: and // NOTE (name, date):">Comments</button>
                  </div>
                </div>
                {outlineMode === 'comments' ? (
                <div className="outline-list" style={{ flex: 1, overflowY: 'auto', padding: '10px' }}>
                  <Suspense fallback={null}>
                    <TaggedCommentsList
                      activePath={activeTabPath}
                      openTabs={tabs}
                      onTagsChanged={() => taggedDecorationsRef.current?.refresh()}
                      onJump={(path, line, column) => {
                        if (path === activeTabPath && editorRef.current) {
                          editorRef.current.revealLineInCenter(line);
                          editorRef.current.setPosition({ lineNumber: line, column });
                          editorRef.current.focus();
                          return;
                        }
                        void openFileRef.current(path).then(() => flashWhenFileReady(path, line, column, 0));
                      }}
                    />
                  </Suspense>
                </div>
                ) : (
                <div className="outline-list" style={{ flex: 1, overflowY: 'auto', padding: '10px' }}>
                  {outline.length === 0 && (
                    <div style={{ color: 'var(--text-muted)', fontSize: '12px', textAlign: 'center', marginTop: '20px' }}>No headings found.</div>
                  )}
                  {outline.map((item, i) => {
                    // Anything under a folded heading stays out of the list.
                    const hidden = outline.some((other, j) =>
                      j < i && other.level < item.level && foldedHeadings.has(other.line) && j + other.children >= i);
                    if (hidden) return null;
                    // A Hebrew heading belongs against the right edge of the
                    // list and an English one against the left, the same way
                    // each reads in the file itself.
                    const side = editorTextDir === 'auto'
                      ? (HAS_RTL.test(item.text) ? lineDirection(item.text) : 'ltr')
                      : editorTextDir;
                    const indent = `${(item.level - 1) * 12}px`;
                    const folded = foldedHeadings.has(item.line);
                    return (
                      <div key={item.line} onClick={() => jumpToLine(item.line)} dir={side} style={{
                        padding: '4px 0', cursor: 'pointer', fontSize: '13px', color: 'var(--text-main)',
                        borderBottom: '1px solid transparent', display: 'flex', alignItems: 'flex-start', gap: 4,
                        flexDirection: side === 'rtl' ? 'row-reverse' : 'row',
                        textAlign: side === 'rtl' ? 'right' : 'left',
                        paddingLeft: side === 'rtl' ? 0 : indent,
                        paddingRight: side === 'rtl' ? indent : 0,
                      }} className="outline-item">
                        {item.children > 0 ? (
                          <button
                            className="outline-twisty"
                            title={folded ? 'Show what is under this heading' : 'Hide what is under this heading'}
                            aria-expanded={!folded}
                            onClick={event => {
                              event.stopPropagation();
                              setFoldedHeadings(previous => {
                                const next = new Set(previous);
                                if (!next.delete(item.line)) next.add(item.line);
                                return next;
                              });
                            }}
                          >
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                              strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
                              style={{ transform: folded ? (side === 'rtl' ? 'rotate(180deg)' : 'none') : 'rotate(90deg)' }}>
                              <path d="M9 6l6 6-6 6" />
                            </svg>
                          </button>
                        ) : <span className="outline-twisty outline-twisty-empty" />}
                        <span style={{ flex: 1, minWidth: 0 }}>{item.text}</span>
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
              )}

              {panels.problems && (panels.tree || panels.outline) && (
              <div className="resizer-h" onPointerDown={(e) => {
                e.preventDefault();
                isResizingProblems.current = true;
                problemsResizeStart.current = { y: e.clientY, height: problemsHeight };
                document.body.style.cursor = 'row-resize';
                document.body.classList.add('is-resizing');
              }} />
              )}

              {panels.problems && (
              <div className="sidebar-section problems-section" style={{ ...(stretchSection === 'problems' ? { flex: 1, minHeight: 80 } : { flex: 'none', height: problemsHeight }), display: 'flex', flexDirection: 'column', borderTop: '1px solid var(--border-color)' }}>
                <div className="sidebar-header" style={{ padding: '6px 14px', background: 'var(--panel-bg)', fontSize: '0.68rem', fontWeight: 600, letterSpacing: '0.07em', textTransform: 'uppercase', opacity: 0.85, color: problems.some(p => p.severity === 'error') ? '#f87171' : 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Problems</span>
                  {problems.length > 0 && <span className="problem-badge">{problems.length}</span>}
                </div>
                <div className="problems-list" style={{ flex: 1, overflowY: 'auto', padding: '6px' }}>
                  {problems.length === 0 ? (
                    <div style={{ color: '#4ade80', fontSize: '12px', padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
                      No problems — compiles cleanly.
                    </div>
                  ) : problems.map((p, i) => (
                    <div key={i} className="problem-item" onClick={() => jumpToProblem(p)} title={p.message}>
                      <span className={`problem-dot ${p.severity}`}></span>
                      <div style={{ minWidth: 0 }}>
                        <div className="problem-msg">{p.message}</div>
                        {p.line && <div className="problem-loc">{(p.file || activeTabPath)}:{p.line}:{p.col}</div>}
                        {p.source && <div className="problem-loc">{p.source}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              )}

              {PROOFREAD_FEATURE_ENABLED && proof.available && proofreadEnabled && (
                <ProofreadPanel
                  issues={proof.issues}
                  busy={proof.busy}
                  checked={proof.checked}
                  reading={proof.reading}
                  dismissedCount={proof.dismissedCount}
                  onJump={proof.jumpTo}
                  onApply={proof.applySuggestion}
                  onApplyAll={proof.applyToAll}
                  onIgnore={proof.ignoreWord}
                  onDismiss={proof.dismiss}
                  onRestore={proof.restoreDismissed}
                  onManageDictionaries={(search) => { setSettingsSearch(search || ''); setSettingsTab('spelling'); setShowAppSettings(true); }}
                />
              )}

              <div style={{ padding: '9px 14px', borderTop: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '7px', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.78rem' }} onClick={() => { setSettingsTab('general'); setShowAppSettings(true); }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
                App Settings
              </div>
            </div>
            <div className="resizer" onPointerDown={(e) => {
              e.preventDefault();
              isResizingSidebar.current = true;
              document.body.style.cursor = 'col-resize';
              document.body.classList.add('is-resizing');
            }} />
          </>
        )}
        {/* Hidden panes stay mounted behind display:none rather than being torn
            down — Monaco would lose its undo history and the preview its scroll
            and zoom. The dragged width only applies while both are on screen;
            alone, a pane takes the whole area. */}
        <div className="editor-pane" onClick={() => setIsSearchVisible(false)} style={{
          ...(panels.editor && panels.preview
            ? { width: editorWidth, minWidth: 240, maxWidth: `calc(100% - ${sidebarVisible ? sidebarWidth : 0}px - 250px)`, flex: '0 1 auto' }
            : { flex: 1, minWidth: 0 }),
          display: panels.editor ? 'flex' : 'none',
          flexDirection: 'column',
          order: mirrored ? 3 : 0,
        }}>
          <div className={`tabs close-${tabCloseButton}`} ref={tabStripRef}>
            {tabs.map(tab => (
              <div
                key={tab.path}
                className={`tab ${activeTabPath === tab.path ? 'active' : ''} ${tab.pinned ? 'pinned' : ''}`}
                title={tab.pinned ? `${tab.path} (pinned)` : undefined}
                onClick={() => setActiveTabPath(tab.path)}
                // Issue #53: the middle button closes a tab, as in browsers and VS Code. Holding it
                // down would otherwise start autoscroll on Windows and Linux. A pinned tab stays.
                onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }}
                onAuxClick={(e) => { if (e.button !== 1) return; e.preventDefault(); if (!tab.pinned) closeTab(e, tab.path); }}
                onContextMenu={(e) => {
                  e.preventDefault(); e.stopPropagation();
                  setActiveMenu(null); setContextMenu(null); setEditorMenu(null);
                  setTabMenu({ x: e.clientX, y: e.clientY, path: tab.path });
                }}
              >
                {tab.pinned && (
                  <svg className="tab-pin" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-label="Pinned">
                    <path d="M12 17v5" /><path d="M9 10.8V5h6v5.8l2.6 3.2a1 1 0 0 1-.8 1.6H7.2a1 1 0 0 1-.8-1.6z" /><path d="M8 5h8" />
                  </svg>
                )}
                <bdi>{tab.pinned ? tab.path.split('/').pop() : tab.path}</bdi> {tab.isDirty && '*'}
                {!tab.pinned && <button className="tab-close" title="Close (middle-click also closes)" onClick={(e) => closeTab(e, tab.path)}>×</button>}
              </div>
            ))}
            {pdfUrl && activeTabPath.endsWith('.typ') && (
              <button
                className="tab-sync-btn"
                style={{ marginLeft: 'auto', flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: 5, padding: '0 10px', background: 'transparent', border: 'none', borderLeft: '1px solid var(--border-color)', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.72rem', whiteSpace: 'nowrap' }}
                onClick={() => forwardSync()}
                title="Reveal the cursor's line in the PDF preview (Ctrl/Cmd+Alt+J). Double-click a word in the PDF to jump back to the source."
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14" /><path d="M13 6l6 6-6 6" />
                </svg>
                Find in PDF
              </button>
            )}
          </div>
          <div className="editor-container" style={{ flex: 1, position: 'relative', display: 'flex', flexDirection: 'column' }}>
            {plainText && activeTab && (() => {
              void modelTick;
              const ed = editorRef.current;
              const model = ed?.getModel();
              if (!ed || !model || String(model.uri.path || '').replace(/^\/+/, '') !== activeTab.path) return null;
              return (
                <Suspense fallback={null}>
                  <PlainTextView key={activeTab.path} editor={ed} model={model} fontSize={editorFontSize}
                    dir={editorTextDir === 'rtl' ? 'rtl' : editorTextDir === 'ltr' ? 'ltr' : 'auto'}
                    onClose={() => togglePlainText(false)} />
                </Suspense>
              );
            })()}
            {activeTab ? (
              (() => {
                const ext = (activeTabPath.split('.').pop() || '').toLowerCase();
                // The crop/rotate editor works on a <canvas>, which rasterises to
                // PNG — fine for raster images, but it would silently destroy a
                // vector SVG (and SVGs often report no pixel size, breaking crop).
                // So the editor is raster-only; SVG gets a plain preview.
                const RASTER_EXT = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'];
                const rawSrc = assetUrl || '';
                if ((RASTER_EXT.includes(ext) || ext === 'svg' || ext === 'pdf') && !rawSrc) {
                  return <div className="empty-state">{assetPreviewError || `Loading ${activeTabPath}…`}</div>;
                }
                if (RASTER_EXT.includes(ext)) {
                  return (
                    <Suspense fallback={null}><ImageEditor
                      path={activeTabPath}
                      initialSrc={rawSrc}
                      onSave={async (buf) => {
                         await fetch(`${API}/workspace/upload?path=${encodeURIComponent(activeTabPath)}`, { method: 'POST', body: buf, headers: { 'Content-Type': 'application/octet-stream' } });
                         await mirrorLocalPath(activeTabPath);
                         setTabs(prev => prev.map(t => t.path === activeTabPath
                           ? { ...t, binaryRevision: (t.binaryRevision ?? 0) + 1 }
                           : t));
                      }}
                    /></Suspense>
                  );
                }
                if (ext === 'svg') {
                  return (
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--panel-bg)' }}>
                      <div style={{ display: 'flex', gap: '10px', padding: '10px 20px', background: 'var(--bg-color)', borderBottom: '1px solid var(--border-color)', alignItems: 'center' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-color)' }}>{activeTabPath}</div>
                        <div style={{ flex: 1 }}></div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', background: 'var(--panel-bg)', padding: '3px 8px', borderRadius: '5px', border: '1px solid var(--border-color)' }}>Vector image · preview only</span>
                      </div>
                      <div style={{ flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
                        <img src={rawSrc} style={{ maxWidth: '80vw', maxHeight: 'calc(100vh - 160px)', objectFit: 'contain' }} alt={activeTabPath} />
                      </div>
                      <div style={{ padding: '10px 20px', color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center' }}>
                        Cropping and rotating are available for raster images (PNG / JPG) only — SVGs are vector graphics.
                      </div>
                    </div>
                  );
                }
                if (ext === 'pdf') {
                  // View an ordinary PDF (dropped/uploaded, not the compile output)
                  // with the same zoom/fit/page-size viewer used for the preview.
                  return (
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', minWidth: 0 }}>
                      <PdfPreview url={rawSrc} onReverseSync={NOOP_REVERSE_SYNC} downloadName={activeTabPath.split('/').pop()} />
                    </div>
                  );
                }
                if (ext === 'excalidraw') {
                  return (
                    <Boundary name="Whiteboard" onClose={() => { const rem = tabs.filter(t => t.path !== activeTabPath); setTabs(rem); setActiveTabPath(rem.length ? rem[rem.length - 1].path : ''); }}>
                    <Suspense fallback={<div className="empty-state">Loading whiteboard...</div>}><ExcalidrawEditor
                      key={`${activeTabPath}:${activeTab.binaryRevision ?? 0}`}
                      path={activeTabPath}
                      commandsRef={whiteboardCommandsRef}
                      theme={themeInfo(theme).dark ? 'dark' : 'light'}
                      initialContent={activeTab.content}
                      onSave={async (jsonContent, svgBlob) => {
                        // Save the .excalidraw file, and write down the hash it
                        // came back with. This write goes straight to the API
                        // rather than through writeTab, so nothing else records
                        // it — and the next save presents whatever hash the tab
                        // was still carrying, which by then describes the file as
                        // it was before this drawing existed. That fails its own
                        // precondition, and the editor reports the file as having
                        // "changed outside Hilbert" about a change it just made
                        // itself. Choosing "keep mine" wrote again the same way,
                        // so the dialog came straight back, every save, forever.
                        const response = await fetch(`${API}/workspace/file?path=${encodeURIComponent(activeTabPath)}`, { method: 'POST', body: jsonContent });
                        const saved = await response.json().catch(() => ({} as any));
                        if (!response.ok) throw new Error(saved.error || `Could not save ${activeTabPath}`);
                        if (saved.hash) lastWrittenRef.current.set(activeTabPath, { content: jsonContent, hash: saved.hash });
                        await mirrorLocalPath(activeTabPath);
                        setTabs(prev => prev.map(t => t.path === activeTabPath
                          ? { ...t, content: jsonContent, isDirty: false, diskHash: saved.hash || t.diskHash }
                          : t));

                        // Automatically save the .svg file next to it for embedding in Typst!
                        const svgPath = activeTabPath.replace(/\.excalidraw$/, '.svg');
                        const svgResponse = await fetch(`${API}/workspace/upload?path=${encodeURIComponent(svgPath)}`, { method: 'POST', body: svgBlob, headers: { 'Content-Type': 'application/octet-stream' } });
                        if (!svgResponse.ok) throw new Error(`Could not save ${svgPath}`);
                        await mirrorLocalPath(svgPath);
                        fetchTree(); // Refresh tree so the SVG appears
                        // The document embeds that SVG, so it has to be built
                        // again for the drawing to appear in the preview. This
                        // used to happen by accident, because saving a whiteboard
                        // also ran the ordinary save path and that ends with a
                        // compile. It doesn't any more — one file, one writer —
                        // so ask for it here, where we actually know the new SVG
                        // is on disk.
                        compileTypst(currentMain);
                        webdavAutoSync();
                      }}
                    /></Suspense>
                    </Boundary>
                  );
                }
                // The buffer is seeded here and written by nothing else. This was
                // already true in a shared session, where the merged document owns
                // the text and React's copy is a beat behind whatever just arrived
                // over the network. It turns out to be true of one person typing
                // quickly as well: React commits a render after the keystroke that
                // caused it, so the text React holds is regularly a character or two
                // behind the buffer, and handing that back would take those
                // characters away and reinsert them a moment later — which is what
                // "the text rearranges itself" looks like from the outside.
                return (
                  <Editor
                    height="100%"
                    language={activeTab.path.endsWith('.typ') ? 'typst' : 'plaintext'}
                    theme={theme}
                    path={activeTab.path}
                    defaultValue={activeTab.content}
                    // No `value` prop. The wrapper reconciles a changed value by
                    // replacing the whole document, and during fast typing the value
                    // it is handed is a keystroke behind the buffer — so it would
                    // take the newest characters away and put them back a moment
                    // later, out of order. The effect above is the only writer, and
                    // it can tell a stale echo from text that genuinely arrived.
                    onChange={handleEditorChange}
                    beforeMount={(monacoInstance) => setupTypstLanguage(monacoInstance)}
                    onMount={(e, monacoInstance) => {
                      (window as any).logTiming('Monaco ready');
                      editorRef.current = e;
                      // editorRef is a ref, so nothing re-runs when it fills in.
                      // Effects that need the editor itself wait on this.
                      setEditorReady(n => n + 1);
                      e.onDidDispose(() => {
                        if (editorRef.current === e) editorRef.current = null;
                      });
                      // Issue #55: folded sections are remembered per file and project.
                      const foldMemory = attachFoldMemory(e, {
                        pathOf: (model) => (model ? String(model.uri.path || '').replace(/^\/+/, '') : null),
                        load: (path) => foldsFor(projectViews(), viewKey(), path),
                        store: (path, regions) => setFolds(projectViews(), viewKey(), path, regions),
                        changed: scheduleSaveSession,
                      });
                      e.onDidDispose(() => foldMemory.dispose());
                      // Hand-flipped line directions, likewise.
                      {
                        let flipTimer: ReturnType<typeof setTimeout> | null = null;
                        const restore = () => {
                          if (flipTimer) { clearTimeout(flipTimer); flipTimer = null; }
                          flipMemoryRef.current.restoreFlips();
                        };
                        e.onDidChangeModel(restore);
                        e.onDidChangeModelContent(() => {
                          if (!flipRtlRef.current?.length && !flipLtrRef.current?.length) return;
                          const model = e.getModel();
                          if (flipTimer) clearTimeout(flipTimer);
                          flipTimer = setTimeout(() => { flipTimer = null; if (e.getModel() === model) flipMemoryRef.current.saveFlips(); }, 300);
                        });
                        e.onDidDispose(() => { if (flipTimer) clearTimeout(flipTimer); });
                        restore();
                      }
                      e.onDidChangeModel(() => setModelTick(n => n + 1));
                      // Issue #56: colour // TODO: and the other tags.
                      const tagged = attachTaggedCommentDecorations(e, monacoInstance);
                      taggedDecorationsRef.current = tagged;
                      e.onDidDispose(() => { tagged.dispose(); if (taggedDecorationsRef.current === tagged) taggedDecorationsRef.current = null; });
                      // Tell anything holding the old editor that this one replaced it.
                      setEditorEpoch(n => n + 1);
                      // Remember cursor position for session restore (debounced write)
                      // and, per file, so a recreated editor lands back where it was.
                      // livePos tracks the caret through our own listener. Monaco
                      // delivers the model-content event BEFORE this cursor listener
                      // runs for that same edit, so inside the replace guard below
                      // livePos still holds the caret from before the replacement —
                      // exactly the position to put back.
                      let livePos = e.getPosition();
                      e.onDidChangeCursorPosition(() => {
                        const p = e.getPosition();
                        if (!p) return;
                        livePos = p;
                        const uri = e.getModel()?.uri.toString();
                        if (uri) cursorMemoryRef.current[uri] = { lineNumber: p.lineNumber, column: p.column };
                        sessionRef.current.cursor = { line: p.lineNumber, column: p.column };
                        sessionRef.current.scrollTop = e.getScrollTop?.();
                        scheduleSaveSession();
                      });
                      // The editor's text is a controlled prop, so whenever the app
                      // changes a tab's content behind the editor's back the wrapper
                      // re-applies it as a single edit spanning the whole document —
                      // and that leaves the caret at the very end of the file. From
                      // the outside it looks like the editor throwing you to the
                      // bottom for no reason. Spot a whole-document replacement and
                      // put the caret back where it was.
                      let docLength = e.getModel()?.getValueLength() ?? 0;
                      e.onDidChangeModelContent((ev: any) => {
                        const model = e.getModel();
                        if (!model) return;
                        const wasLength = docLength;
                        docLength = model.getValueLength();
                        const caret = livePos;
                        const replacedAll = wasLength > 0 && !ev.isUndoing && !ev.isRedoing
                          && ev.changes.length === 1
                          && ev.changes[0].rangeOffset === 0
                          && ev.changes[0].rangeLength >= wasLength;
                        if (!replacedAll || !caret) return;
                        // Every caret move of this edit, the wrapper's and the
                        // one just below, is dispatched before this task ends.
                        replacingRef.current = true;
                        queueMicrotask(() => { replacingRef.current = false; });
                        const line = Math.min(caret.lineNumber, model.getLineCount());
                        e.setPosition({ lineNumber: line, column: Math.min(caret.column, model.getLineMaxColumn(line)) });
                      });
                      // Switching tabs swaps the model under the same editor, which
                      // resets the caret to the top; put it back too. The replace
                      // guard's remembered position belongs to the old tab, so drop
                      // it — otherwise a whole-document replacement arriving just
                      // after a switch would restore coordinates from another file.
                      e.onDidChangeModel(() => {
                        livePos = e.getPosition();
                        docLength = e.getModel()?.getValueLength() ?? 0;
                        const model = e.getModel();
                        const saved = model && cursorMemoryRef.current[model.uri.toString()];
                        if (saved) { e.setPosition(saved); e.revealLineInCenter(saved.lineNumber); }
                      });
                      (e as any).onDidType(() => {
                        const pos = e.getPosition(); const model = e.getModel();
                        if (!pos || !model) return;
                        const before = model.getLineContent(pos.lineNumber).slice(0, pos.column - 1);
                        if (/\bimage\(\s*"[^"]*$/.test(before)) e.trigger('image-path', 'editor.action.triggerSuggest', {});
                      });
                      // Double-clicking a word selects it and shows it in the
                      // PDF, the way the same gesture works the other way round
                      // already. Only for a click that landed on the text, so
                      // double-clicking the gutter or a scrollbar does nothing,
                      // and only while the preview is on screen.
                      // The browser's own double-click, rather than Monaco's
                      // mouse events: it reports the click count reliably, and
                      // the editor has no double-click of its own to listen to.
                      e.getDomNode()?.addEventListener('dblclick', (native: MouseEvent) => {
                        const target = native.target;
                        if (!(target instanceof Element) || !target.closest('.view-lines')) return;
                        if (!pdfRef.current) return;
                        forwardSyncRef.current();
                      });
                      monacoInstance.editor.setTheme(theme);
                      e.updateOptions({ hover: { enabled: 'on', delay: 300 } });
                      e.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.KeyY, () => e.trigger('keyboard', 'redo', null));
                      // Monaco swaps plain ← and → on a right-to-left line, so the
                      // caret moves the way the arrow points, but not the word-wise
                      // moves (⌥ on a Mac, Ctrl elsewhere) or the Mac's ⌘← and ⌘→,
                      // which on a Hebrew line went the opposite way to the arrow.
                      // On such a line each is sent to its mirror image; Home and End
                      // mean the start and end of the line, and are left alone.
                      {
                        const rtlHere = () => {
                          const at = e.getPosition();
                          const model = e.getModel();
                          if (!at || !model) return false;
                          return model.getLineDecorations(at.lineNumber)
                            .some((d: any) => d.options?.textDirection === monacoInstance.editor.TextDirection.RTL);
                        };
                        const { KeyMod, KeyCode } = monacoInstance;
                        const word = IS_MAC ? KeyMod.Alt : KeyMod.CtrlCmd;
                        const moves: [number, string, string][] = [
                          [word | KeyCode.LeftArrow, 'cursorWordLeft', 'cursorWordEndRight'],
                          [word | KeyCode.RightArrow, 'cursorWordEndRight', 'cursorWordLeft'],
                          [word | KeyMod.Shift | KeyCode.LeftArrow, 'cursorWordLeftSelect', 'cursorWordEndRightSelect'],
                          [word | KeyMod.Shift | KeyCode.RightArrow, 'cursorWordEndRightSelect', 'cursorWordLeftSelect'],
                        ];
                        if (IS_MAC) moves.push(
                          [KeyMod.CtrlCmd | KeyCode.LeftArrow, 'cursorHome', 'cursorEnd'],
                          [KeyMod.CtrlCmd | KeyCode.RightArrow, 'cursorEnd', 'cursorHome'],
                          [KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.LeftArrow, 'cursorHomeSelect', 'cursorEndSelect'],
                          [KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.RightArrow, 'cursorEndSelect', 'cursorHomeSelect'],
                        );
                        for (const [keys, usual, mirrored] of moves) {
                          e.addCommand(keys, () => e.trigger('keyboard', rtlHere() ? mirrored : usual, null), '!suggestWidgetVisible');
                        }
                      }
                      // Forward sync: reveal the cursor's line in the PDF preview.
                      e.addAction({
                        id: 'hilbert.syncToPdf',
                        label: 'Sync: reveal cursor position in the PDF',
                        keybindings: [monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyMod.Alt | monacoInstance.KeyCode.KeyJ],
                        contextMenuGroupId: 'navigation',
                        contextMenuOrder: 1.5,
                        run: () => forwardSyncRef.current(),
                      });
                      // Same shortcut Katvan and Firefox use for this.
                      e.addAction({
                        id: 'hilbert.flipLineDirection',
                        label: 'Flip this line’s text direction',
                        keybindings: [monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyMod.Shift | monacoInstance.KeyCode.KeyX],
                        run: () => flipLineDirectionRef.current(),
                      });
                      // Issue #50: open the path under the caret from the command palette (F1). The
                      // right-click menu (EditorContextMenu) and Cmd/Ctrl+click do the same; these
                      // only show up while the caret is on such a path.
                      const onTypstFile = e.createContextKey<boolean>('hilbertOnTypstFile', false);
                      const onTypstPackage = e.createContextKey<boolean>('hilbertOnTypstPackage', false);
                      const pathUnderCaret = () => {
                        const model = e.getModel(); const position = e.getPosition();
                        if (!model || !position || model.getLanguageId() !== 'typst') return null;
                        return typstPathAt(model.getLineContent(position.lineNumber), position.column);
                      };
                      const updatePathKeys = () => {
                        const link = pathUnderCaret();
                        onTypstFile.set(link?.kind === 'file');
                        onTypstPackage.set(link?.kind === 'package');
                      };
                      e.onDidChangeCursorPosition(updatePathKeys);
                      e.onDidChangeModel(updatePathKeys);
                      const openUnderCaret = () => {
                        const link = pathUnderCaret();
                        const model = e.getModel();
                        if (link && model) openTypstPathRef.current(link, String(model.uri.path || '').replace(/^\/+/, ''));
                      };
                      e.addAction({
                        id: 'hilbert.openTypstPath',
                        label: 'Open File',
                        precondition: 'hilbertOnTypstFile',
                        run: openUnderCaret,
                      });
                      e.addAction({
                        id: 'hilbert.openTypstPackage',
                        label: 'Open Package Page on Typst Universe',
                        precondition: 'hilbertOnTypstPackage',
                        run: openUnderCaret,
                      });
                      // The editor exists from here on, so a cursor position held
                      // over from the last session can finally be applied. It
                      // wins: it's the most specific thing we know about where
                      // the user was.
                      const m = e.getModel();
                      if (m && !applyPendingCursor()) {
                        // Otherwise a file we've already been editing reopens
                        // where the caret was. Scroll back too: a fresh editor
                        // starts at the top, so restoring only the caret would
                        // still look like a jump.
                        //
                        // With nothing remembered, stay at the top. Only the
                        // starter template opens at the end, because that is the
                        // one document you want to type after rather than into —
                        // doing it for every unseen file is itself a jump to the
                        // bottom, and it used to get written back into the saved
                        // session, so the next launch started down there too.
                        const saved = cursorMemoryRef.current[m.uri.toString()];
                        if (saved) { e.setPosition(saved); e.revealLineInCenter(saved.lineNumber); }
                        else if (m.getValue() === DEFAULT_CODE) { const last = m.getLineCount(); e.setPosition({ lineNumber: last, column: m.getLineMaxColumn(last) }); }
                      }
                    }}
                    options={editorOptions}
                  />
                );
              })()
            ) : (
              <div className="empty-state">{booted ? 'No file selected' : ''}</div>
            )}
          </div>
        </div>
        {panels.editor && panels.preview && (
        <div className="resizer" style={{ order: mirrored ? 2 : 0 }} onPointerDown={(e) => {
          e.preventDefault();
          isResizingEditor.current = true;
          document.body.style.cursor = 'col-resize';
          document.body.classList.add('is-resizing');
        }} />
        )}
        <div className="preview-pane" style={{ flex: 1, minWidth: 0, overflow: 'hidden', display: panels.preview ? 'flex' : 'none', flexDirection: 'column', position: 'relative', order: mirrored ? 1 : 0 }}>
          <div style={{ flex: 1, minWidth: 0, position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            {/* PDF stays mounted whenever it exists, so its scroll/zoom survive
                switching to the Problems view and back. */}
            {pdfUrl && (
              <PdfPreview
                ref={pdfRef}
                url={pdfUrl}
                onReverseSync={reverseSync}
                onWordCount={handlePdfWordCount}
                downloadName={`${exportStem(pdfMain || currentMain) || 'document'}.pdf`}
                initialViewState={restoredPdfView}
                onViewStateChange={handlePdfViewState}
              />
            )}
            {!pdfUrl && !compileError && (
              <div className="empty-preview">{isCompiling ? 'Generating PDF…' : 'Nothing to preview yet — write some Typst and it renders here.'}</div>
            )}
            {compileError && (previewTab === 'problems' || !pdfUrl) && (() => {
              const liveErrs = problems.filter(p => p.severity === 'error');
              if (liveErrs.length) lastErrsRef.current = liveErrs;
              // While a recompile is in flight the fresh list may not have
              // arrived yet; hold the previous one so the card doesn't flap.
              const errs = liveErrs.length || !isCompiling ? liveErrs : lastErrsRef.current;
              // Errors coming from inside an installed package (a template's
              // dependency) usually mean the package isn't compatible with the
              // installed Typst version — reassure the user it isn't their file.
              const pkgRe = /@preview\/|\/preview\/|\b\d+\.\d+\.\d+\/src\//;
              const pkgIssue = pkgRe.test(compileError || '') || errs.some(p => pkgRe.test(p.file || ''));
              return (
                <div className="preview-error preview-problems-overlay">
                  <div className="preview-error-card">
                    <div className="preview-error-title">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
                      Problems
                    </div>
                    <div className="preview-error-sub">
                      {errs.length > 0
                        ? `${errs.length} error${errs.length > 1 ? 's' : ''} — click one to jump to it.`
                        : "Typst couldn't build this document."}
                    </div>
                    {pkgIssue && (
                      <div style={{ margin: '2px 0 4px', padding: '9px 12px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.35)', color: 'var(--text-color)', fontSize: '0.82rem', lineHeight: 1.45 }}>
                        This error is inside a Typst <b>package</b> (a template's dependency), not your document. It usually means that package isn't compatible with your installed Typst version — try a different template, or update the Typst CLI. Nothing is broken on your end.
                      </div>
                    )}
                    {errs.length > 0 ? (
                      <ul className="preview-error-list">
                        {errs.map((p, i) => (
                          <li key={i} className="preview-error-item" onClick={() => jumpToProblem(p)} title="Jump to this line">
                            {p.line != null && <span className="preview-error-loc">{(p.file || activeTabPath)}:{p.line}{p.col != null ? `:${p.col}` : ''}</span>}
                            <span className="preview-error-msg">{p.message}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <pre className="preview-error-raw">{compileError}</pre>
                    )}
                    {/* Static on purpose: swapping this line with "Recompiling…"
                        made the card flicker on every keystroke — the status
                        strip below and the header dot already show that state. */}
                    <div className="preview-error-foot">The preview updates automatically as soon as it compiles cleanly.</div>
                  </div>
                </div>
              );
            })()}
          </div>
          {/* Non-intrusive status strip on a failed compile. It floats over the
              bottom edge of the preview so the PDF above never shifts or flickers
              when errors come and go — the last good render stays put underneath. */}
          {compileError && (
            <div className="preview-status">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
              <span className="preview-status-msg">
                {(() => { const n = problems.filter(p => p.severity === 'error').length; return n > 0 ? `${n} error${n > 1 ? 's' : ''}` : 'Compilation failed'; })()}
                {pdfUrl ? ' · showing last successful preview' : ''}
                {isCompiling ? ' · recompiling…' : ''}
              </span>
              <button className="preview-status-btn" onClick={() => setPreviewTab(previewTab === 'problems' ? 'preview' : 'problems')}>
                {previewTab === 'problems' ? 'Back to preview' : (pdfUrl ? 'View errors' : 'Details')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Status bar: the problem count on the left the way an IDE puts it, then
          a switch per panel, each at the end of the bar nearest the panel it
          hides. The View menu still lists all five together. */}
      <div className="status-bar">
        <button
          className={`status-btn ${panels.problems ? 'on' : ''}`}
          onClick={() => togglePanel('problems')}
          title={panels.problems ? 'Hide the Problems panel' : 'Show the Problems panel'}
        >
          <span className={`status-dot ${problems.some(p => p.severity === 'error') ? 'error' : problems.length ? 'warn' : 'ok'}`} />
          {(() => {
            const errs = problems.filter(p => p.severity === 'error').length;
            const rest = problems.length - errs;
            if (!problems.length) return 'No problems';
            return `${errs} error${errs === 1 ? '' : 's'}${rest ? `, ${rest} other${rest === 1 ? '' : 's'}` : ''}`;
          })()}
        </button>
        <span className="status-sep" />
        {LEFT_PANEL_KEYS.map(renderPanelToggle)}
        <span style={{ flex: 1 }} />
        {RIGHT_PANEL_KEYS.map(renderPanelToggle)}
      </div>

      {showPackageInstaller && <Boundary name="Typst Packages" onClose={() => setShowPackageInstaller(false)}><Suspense fallback={null}><PackageInstaller onClose={() => setShowPackageInstaller(false)} onInsert={(pkg) => {
        if (!editorRef.current) return;
        editorRef.current.executeEdits('packages', [{ range: new monaco!.Range(1, 1, 1, 1), text: `#import "@preview/${pkg.name}:${pkg.version}": *\n`, forceMoveMarkers: true }]);
        setShowPackageInstaller(false);
      }} /></Suspense></Boundary>}
      {showTemplateInstaller && <Boundary name="Templates" onClose={() => setShowTemplateInstaller(false)}><Suspense fallback={null}><TemplateInstaller onClose={() => setShowTemplateInstaller(false)} onInsert={handleInitTemplate} onUseBuiltin={handleUseBuiltin} confirmAction={confirmDialog} /></Suspense></Boundary>}
      {showDiagramBuilder && <Suspense fallback={null}><DiagramBuilder onClose={() => setShowDiagramBuilder(false)} onInsert={(code, imports) => { if (imports) ensureRule(imports, imports); insertCode(code); setShowDiagramBuilder(false); }}
        onSaveFile={async (filename, content) => {
          if (!await placeNewFile(filename, content)) throw new Error(`${filename} was not saved.`);
          await mirrorLocalPath(filename, content, true);
          await fetchTree();
        }} /></Suspense>}
      {showSlideStudio && <Boundary name="Slide Studio" onClose={() => { slideCaptureRef.current = null; setShowSlideStudio(false); }}><Suspense fallback={null}><SlideStudio
        onClose={() => setShowSlideStudio(false)}
        existing={slideDeckToken}
        workspaceImages={workspaceImages}
        workspaceFonts={workspaceFonts}
        onInsert={(code) => { insertDeck(code); setShowSlideStudio(false); }}
        registerCapture={registerSlideCapture}
        onOpenTool={(key) => {
          if (key === 'equation') setShowEqGallery(true);
          else if (key === 'physics') setShowPhysics(true);
          else if (key === 'matrix') setShowMatrixStudio(true);
          else if (key === 'feynman') setShowFeynman(true);
          else if (key === 'cetz') setShowDiagramBuilder(true);
          else if (key === 'quiver') setShowQuiver(true);
          else if (key === 'plot') setShowPlotStudio(true);
          else if (key === 'flowchart') setShowFlowchart(true);
        }}
      /></Suspense></Boundary>}
      {showFeynman && <Suspense fallback={null}><FeynmanBuilder onClose={() => setShowFeynman(false)} onInsert={(code, imports) => { if (imports) ensureRule(imports, imports); insertCode(code); setShowFeynman(false); }} /></Suspense>}
      {showEqGallery && <Suspense fallback={null}><EquationGallery onClose={() => setShowEqGallery(false)} onInsert={insertEqTemplate} /></Suspense>}
      {showPhysics && <Suspense fallback={null}><PhysicsGallery onClose={() => setShowPhysics(false)} onInsert={insertPhysicsTemplate} /></Suspense>}
      {showHelp && <Suspense fallback={null}><HelpModal onClose={() => setShowHelp(false)} /></Suspense>}
      {showToolbarPreferences && <Suspense fallback={null}><ToolbarPreferencesModal
        hidden={hiddenToolbarTools}
        onChange={hidden => setHiddenToolbarTools(normalizeHiddenToolbarTools(hidden))}
        onClose={() => setShowToolbarPreferences(false)}
      /></Suspense>}
      {showRecoveryDrafts && recoveryConflicts.length > 0 && <Suspense fallback={null}><RecoveryDraftModal
        conflicts={recoveryConflicts}
        onRecover={recoverLocalDraft}
        onUseServer={useServerInsteadOfDraft}
        onClose={() => setShowRecoveryDrafts(false)}
      /></Suspense>}
      {showMatrixStudio && <Suspense fallback={null}><MatrixStudio onClose={() => setShowMatrixStudio(false)} onInsert={insertMatrixBody} /></Suspense>}
      {showImagePlacer && <Suspense fallback={null}><ImagePlacer onClose={() => setShowImagePlacer(false)} onEnsureImport={(imp) => { const m = editorRef.current?.getModel(); if (m && !m.getValue().includes(imp.trim())) insertAtTop(imp); }}
        onAddFile={addPictureToProject} onInsert={(code) => { if (typeof showImagePlacer === 'string') { const { editor, model, sel } = getSelectionCtx(''); if (sel && editor && model && !sel.isEmpty()) { editor.executeEdits('re-place', [{ range: sel, text: code, forceMoveMarkers: true }]); editor.focus(); } else insertCode(code); } else insertCode(code); fetchTree(); }} workspaceImages={workspaceImages} selectedCode={typeof showImagePlacer === 'string' ? showImagePlacer : undefined} /></Suspense>}
      {showFlowchart && <Suspense fallback={null}><FlowchartCoder onClose={() => setShowFlowchart(false)} onInsert={(code) => { if (code.includes('fc-result(')) ensureSetup('#let fc-result', '#let fc-result(v) = box(inset: (x: 9pt, y: 6pt), radius: 6pt, fill: rgb(238, 242, 255), stroke: 0.6pt + rgb(165, 180, 252))[*Result:* #v]'); insertCode(`\n${code}\n`); setShowFlowchart(false); }} onSaved={(path) => { void mirrorLocalPath(path); void fetchTree(); }} /></Suspense>}
      {showBrowserServe && <Suspense fallback={null}><BrowserServeModal onClose={() => setShowBrowserServe(false)} /></Suspense>}
      {showAbout && (
        <div className="modal-overlay" onClick={() => setShowAbout(false)}>
          <div className="modal-content about-modal" onClick={e => e.stopPropagation()}>
            <svg width="52" height="52" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="aboutGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a78bfa"/><stop offset="1" stopColor="#60a5fa"/></linearGradient></defs><path fillRule="evenodd" clipRule="evenodd" fill="url(#aboutGrad)" d="M9.29289 1.29289C9.48043 1.10536 9.73478 1 10 1H18C19.6569 1 21 2.34315 21 4V9C21 9.55228 20.5523 10 20 10C19.4477 10 19 9.55228 19 9V4C19 3.44772 18.5523 3 18 3H11V8C11 8.55228 10.5523 9 10 9H5V20C5 20.5523 5.44772 21 6 21H10C10.5523 21 11 21.4477 11 22C11 22.5523 10.5523 23 10 23H6C4.34315 23 3 21.6569 3 20V8C3 7.73478 3.10536 7.48043 3.29289 7.29289L9.29289 1.29289ZM6.41421 7H9V4.41421L6.41421 7ZM11.2929 10.2929C11.63 9.95583 12.1581 9.90353 12.5547 10.1679C12.7377 10.29 13.138 10.4206 13.8692 10.5557C14.2116 10.619 14.5873 10.6773 15.0006 10.7413L15.0159 10.7436C15.42 10.8062 15.8556 10.8736 16.3008 10.9531C18.0592 11.2671 20.2179 11.8037 21.7071 13.2929C22.907 14.4928 23.2701 15.7765 23.1846 16.8892C23.1413 17.4519 22.9841 17.9568 22.7829 18.3687L23 18.5858C23.781 19.3668 23.781 20.6332 23 21.4142L21.4142 23C20.6332 23.781 19.3668 23.781 18.5858 23L18.3687 22.7829C17.9568 22.9841 17.4519 23.1413 16.8892 23.1846C15.7765 23.2701 14.4928 22.907 13.2929 21.7071C11.8037 20.2179 11.2671 18.0592 10.9531 16.3008C10.8736 15.8556 10.8062 15.42 10.7436 15.0159L10.7413 15.0006C10.6773 14.5873 10.619 14.2116 10.5557 13.8692C10.4206 13.138 10.29 12.7377 10.1679 12.5547C9.90353 12.1581 9.95583 11.63 10.2929 11.2929L10.7926 10.7931L10.7929 10.7929L11.2929 10.2929ZM15.0677 16.482L12.6124 14.0266C12.6482 14.2458 12.683 14.47 12.7177 14.6947L12.7186 14.7006L12.7187 14.7007C12.7821 15.1107 12.8465 15.527 12.9219 15.9492C13.2329 17.6908 13.6963 19.2821 14.7071 20.2929C15.5072 21.093 16.2235 21.2299 16.7358 21.1904C17.3109 21.1462 17.7121 20.8737 17.7929 20.7929C18.1834 20.4024 18.8166 20.4024 19.2071 20.7929L20 21.5858L21.5858 20L20.7929 19.2071C20.6054 19.0196 20.5 18.7652 20.5 18.5C20.5 18.2348 20.6054 17.9804 20.7929 17.7929C20.8737 17.7121 21.1462 17.3109 21.1904 16.7358C21.2299 16.2235 21.093 15.5072 20.2929 14.7071C19.2821 13.6963 17.6908 13.2329 15.9492 12.9219C15.527 12.8465 15.1107 12.7821 14.7007 12.7187L14.7006 12.7186L14.6947 12.7177C14.47 12.683 14.2458 12.6482 14.0266 12.6124L16.482 15.0677C16.6472 15.0236 16.8208 15 17 15C18.1046 15 19 15.8954 19 17C19 18.1046 18.1046 19 17 19C15.8954 19 15 18.1046 15 17C15 16.8208 15.0236 16.6472 15.0677 16.482Z"/></svg>
            <h2 style={{ margin: '10px 0 2px' }}>Hilbert</h2>
            <div className="about-version">An offline editor for Typst · Unofficial</div>
            <div className="about-version">Version {__APP_VERSION__}</div>
            <div className="about-author">Created by <a href="https://rousan.netlify.app/" target="_blank" rel="noreferrer" style={{ color: 'inherit', fontWeight: 600, textDecoration: 'underline', textDecorationColor: 'var(--accent)' }}>Kazi Abu Rousan</a></div>
            <div className="about-other-app">
              Also by him: <a href="https://play.google.com/store/apps/details?id=in.rousan.spandita" target="_blank" rel="noreferrer">SpanNote</a>, handwritten notes on a tablet
              <span className="about-badge">Android only</span>
            </div>
            {/* Two routes, because one of them does not work from India: Indian
                cards are routinely refused by international card processors, so
                Sponsors fails for the people most likely to be reading this. */}
            <div className="about-donate-row">
              <a className="about-donate" href="https://github.com/sponsors/aburousan" target="_blank" rel="noreferrer" title="Support Hilbert's development through GitHub Sponsors">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"></path></svg>
              Donate
              </a>
              <a className="about-donate upi" href="https://rousan.netlify.app/hilbert/#support" target="_blank" rel="noreferrer" title="Donate over UPI — the QR code is on the Hilbert page">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><path d="M14 14h3v3h-3z"></path><path d="M20 14v3M17 20h4"></path></svg>
                UPI · India
              </a>
            </div>
            <div className="about-links">
              <a href="https://github.com/aburousan/hilbert-editor" target="_blank" rel="noreferrer">GitHub</a>
              <span>·</span>
              <a href="https://typst.app" target="_blank" rel="noreferrer">Typst</a>
              <span>·</span>
              <span>MIT License</span>
            </div>
            <button className="btn-primary" style={{ marginTop: '16px' }} onClick={() => setShowAbout(false)}>OK</button>
          </div>
        </div>
      )}
      {showFigureBuilder && <Suspense fallback={null}><FigureBuilder onClose={() => setShowFigureBuilder(false)} onInsert={(code) => { insertCode(code); setShowFigureBuilder(false); }} /></Suspense>}
      {showEditSettings && <Suspense fallback={null}><EditSettings onClose={() => setShowEditSettings(false)} editorRef={editorRef} monaco={monaco} /></Suspense>}
      {showDriveSync && <Suspense fallback={null}><DriveSyncModal
        onClose={() => setShowDriveSync(false)}
        projectName={projectName}
        liveSession={collab}
        onHostLive={hostCollab}
        onJoinLive={joinCollab}
        onCopyLiveInvite={() => {
          if (!collab) return;
          void writeClipboard(collab.ticket).then(ok => notify(
            ok ? 'Collaboration invitation copied.' : 'Could not copy the collaboration invitation.',
            ok ? 'success' : 'error',
          ));
        }}
        onRetryLive={retryCollab}
        onLeaveLive={stopCollab}
      /></Suspense>}
      {showAppSettings && <Suspense fallback={null}><AppSettingsModal onClose={() => { setShowAppSettings(false); setSettingsTab('general'); setSettingsSearch(''); }} initialTab={settingsTab} initialSearch={settingsSearch} onDictionaryChange={proof.revalidate}
        theme={theme} onTheme={setTheme}
        fontSize={editorFontSize} onFontSize={setEditorFontSize}
        textDirection={editorTextDir} onTextDirection={setEditorTextDir}
        compileDelay={compileDelay} onCompileDelay={setCompileDelay}
        historyInterval={historyInterval} onHistoryInterval={setHistoryInterval}
        hideTitleBar={hideTitleBar} onHideTitleBar={setHideTitleBar}
        gpuDrawing={gpuDrawing} onGpuDrawing={setGpuDrawing}
        tabCloseButton={tabCloseButton} onTabCloseButton={setTabCloseButton}
        typewriter={typewriter} onTypewriter={setTypewriter} /></Suspense>}
      {showLabelGraph && <Suspense fallback={null}><LabelGraph
        mainFile={currentMain}
        onClose={() => setShowLabelGraph(false)}
        onOpen={(file, line) => {
          setSelectedPaths([file]);
          setLastSelectedPath(file);
          void openFileRef.current(file).then(() => flashWhenFileReady(file, line));
        }}
      /></Suspense>}
      {showQuiver && <Suspense fallback={null}><QuiverDiagram onClose={() => setShowQuiver(false)} onInsert={insertQuiverDiagram} /></Suspense>}
      {inputModal && <InputModal {...inputModal} onClose={() => setInputModal(null)} />}
      {showDataImport && <Suspense fallback={null}><DataImportModal onClose={() => setShowDataImport(false)} onImport={handleDataImport} /></Suspense>}
      {confirmModal && (
        <div className="modal-overlay" onClick={() => { confirmModal.resolve(false); setConfirmModal(null); }}>
          <div className="modal-content" style={{ width: '420px' }} onClick={e => e.stopPropagation()}
            onKeyDown={e => {
              if (e.key === 'Escape') { confirmModal.resolve(false); setConfirmModal(null); }
              // Enter never confirms something that cannot be taken back in one step:
              // Delete then Enter in the file tree was two keystrokes from losing files.
              if (e.key === 'Enter' && !confirmModal.danger) { confirmModal.resolve(true); setConfirmModal(null); }
            }}>
            <div className="modal-header">
              <h2>Confirm</h2>
              <button className="close-btn" onClick={() => { confirmModal.resolve(false); setConfirmModal(null); }}>×</button>
            </div>
            <div className="modal-body" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{confirmModal.message}</div>
            <div className="modal-footer">
              <button className="btn-ghost" autoFocus={!!confirmModal.danger} onClick={() => { confirmModal.resolve(false); setConfirmModal(null); }}>Cancel</button>
              <button className={confirmModal.danger ? 'btn-danger' : 'btn-primary'} autoFocus={!confirmModal.danger}
                onClick={() => { confirmModal.resolve(true); setConfirmModal(null); }}>{confirmModal.confirmLabel || 'OK'}</button>
            </div>
          </div>
        </div>
      )}
      {codeRunner && <Boundary name="Code Runner" onClose={() => setCodeRunner(null)}><Suspense fallback={null}><CodeRunnerModal {...codeRunner} onClose={() => setCodeRunner(null)} onInsert={(code) => { insertCode(code); setCodeRunner(null); }} onInsertEquation={(latex, codeBlock) => { insertEquationFromLatex(latex, codeBlock); setCodeRunner(null); }} onChanged={async (paths) => { void fetchTree(); for (const path of paths || []) await mirrorLocalPath(path); }} /></Suspense></Boundary>}
      {showSaveAs && activeTab && <Suspense fallback={null}><SaveAsModal onClose={() => setShowSaveAs(false)} onBeforeExport={saveForExport} projectName={projectName} mainFile={currentMain} /></Suspense>}
      {showHtmlPreview && <Suspense fallback={null}><HtmlPreviewModal mainFile={currentMain} onClose={() => setShowHtmlPreview(false)} /></Suspense>}
      {showPlot3D && <Boundary name="3D Plot Studio" onClose={() => setShowPlot3D(false)}><Suspense fallback={null}><Plot3DStudio onClose={() => setShowPlot3D(false)} onInsert={(code) => { insertCode(code); setShowPlot3D(false); fetchTree(); }} onSaved={(path) => { void mirrorLocalPath(path); void fetchTree(); }} /></Suspense></Boundary>}
      {showPlotStudio && <Boundary name="Plot Studio" onClose={() => setShowPlotStudio(false)}><Suspense fallback={null}><PlotStudio onClose={() => setShowPlotStudio(false)} onInsert={(code) => insertCode(code)} onEnsureSetup={ensureSetup} onOpenInteractive={() => setShowPlot3D(true)} /></Suspense></Boundary>}
      {showCalloutBuilder && <Boundary name="Boxed Aside" onClose={() => setShowCalloutBuilder(false)}><Suspense fallback={null}><CalloutBuilder onClose={() => setShowCalloutBuilder(false)} onInsert={(code) => { insertCode(code); setShowCalloutBuilder(false); }} /></Suspense></Boundary>}
      {showHandwriting && <Boundary name="Write Maths by Hand" onClose={() => setShowHandwriting(false)}><Suspense fallback={null}><HandwritingModal onClose={() => setShowHandwriting(false)} onInsert={(value) => { insertHandwritten(value); setShowHandwriting(false); }} /></Suspense></Boundary>}
      {showRefManager && activeTab && <Suspense fallback={null}><RefManager content={activeTab.content} onClose={() => setShowRefManager(false)} onJump={jumpToLine} onInsertRef={(name) => insertCode(`@${name}`)} /></Suspense>}
      {showBibManager && <Suspense fallback={null}><BibManager onClose={() => setShowBibManager(false)} onCite={(key) => { insertCode(`@${key}`); ensureBibliography(); }} onEnsureBib={ensureBibliography} onChanged={(paths) => { void fetchTree(); for (const path of paths || []) void mirrorLocalPath(path); }} /></Suspense>}
      
      {showHistoryModal && <Suspense fallback={null}><HistoryPanel
        path={activeTabPath}
        versions={history.filter(h => h.path === activeTabPath)}
        current={liveText(activeTabPath) ?? activeTab?.content ?? ''}
        theme={theme}
        saveKeys={keys('⌘S')}
        onRestore={version => { restoreHistory(version); setShowHistoryModal(false); }}
        onClose={() => setShowHistoryModal(false)} /></Suspense>}

      {showSymbolPicker && <Suspense fallback={null}><SymbolPicker onClose={() => setShowSymbolPicker(false)} onInsert={(code) => { insertCode(code + ' '); setShowSymbolPicker(false); }} /></Suspense>}

      {editorMenu && editorRef.current && (
        <EditorContextMenu
          at={editorMenu}
          editor={editorRef.current}
          onClose={() => setEditorMenu(null)}
          openPath={editorMenu.path ? {
            label: editorMenu.path.link.kind === 'package' ? 'Open Package Page on Typst Universe'
              : editorMenu.path.exists === false ? (editorMenu.path.link.raw.toLowerCase().endsWith('.typ') ? 'Create File…' : 'File Not Found') : 'Open File',
            hint: editorMenu.path.link.kind === 'package' ? editorMenu.path.link.raw : (resolveTypstPath(editorMenu.path.fromFile, editorMenu.path.link.raw) ?? ''),
            run: () => { const p = editorMenu.path!; openTypstPathRef.current(p.link, p.fromFile); },
          } : undefined}
        />
      )}

      {tabMenu && (() => {
        const target = tabs.find(t => t.path === tabMenu.path);
        if (!target) return null;
        const index = tabs.indexOf(target);
        const others = tabs.filter(t => t.path !== target.path && !t.pinned);
        const right = tabs.slice(index + 1).filter(t => !t.pinned);
        const run = (fn: () => void) => () => { setTabMenu(null); fn(); };
        return (
          <div className="context-menu dropdown" style={{ position: 'fixed', top: Math.min(tabMenu.y, window.innerHeight - 190), left: Math.min(tabMenu.x, window.innerWidth - 230), zIndex: 9999, display: 'block' }} onClick={e => e.stopPropagation()} onContextMenu={e => { e.preventDefault(); e.stopPropagation(); }}>
            <div className="dropdown-item" onClick={run(() => togglePin(target.path))}>{target.pinned ? 'Unpin Tab' : 'Pin Tab'}</div>
            <div className="dropdown-divider"></div>
            <div className="dropdown-item" onClick={run(() => closeTab(null, target.path))}>Close</div>
            <div className={`dropdown-item ${others.length ? '' : 'disabled'}`} onClick={run(() => closeTabs(others.map(t => t.path), target.path))}>Close Others</div>
            <div className={`dropdown-item ${right.length ? '' : 'disabled'}`} onClick={run(() => closeTabs(right.map(t => t.path), right.some(t => t.path === activeTabPath) ? target.path : undefined))}>Close Tabs to the Right</div>
            <div className="dropdown-divider"></div>
            <div className="dropdown-item" onClick={run(() => { void copyToClipboard(target.path); })}>Copy Path</div>
          </div>
        );
      })()}
      {contextMenu && (
        <div ref={contextMenuRef} className="context-menu dropdown" style={{ position: 'fixed', top: contextMenu.y, left: contextMenu.x, zIndex: 9999, display: 'block', maxHeight: 'calc(100vh - 12px)', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
          {contextMenu.type === 'empty' ? (
            <>
              <div className="dropdown-item" onClick={() => { createNewFile(''); setContextMenu(null); }}>New File...</div>
              <div className="dropdown-item" onClick={() => { createNewFolder(''); setContextMenu(null); }}>New Folder...</div>
              <div className="dropdown-divider"></div>
              <div className="dropdown-item" onClick={async () => {
                if (!fileClipboard) return;
                await pasteFileClipboard('');
                setContextMenu(null);
              }}>Paste</div>
              <div className="dropdown-divider"></div>
              <div className="dropdown-item" onClick={() => { toggleFoldersFirst(); setContextMenu(null); }}>{foldersFirst ? '✓ ' : ''}Folders First</div>
              <div className="dropdown-item" onClick={() => { fetchTree(); setContextMenu(null); }}>Refresh</div>
              <div className="dropdown-item" onClick={() => { revealInFileManager(); setContextMenu(null); }}>Reveal Workspace</div>
            </>
          ) : (
            <>
              {selectedPaths.length === 1 && (() => {
                if (contextMenu.node!.type !== 'file') return null;
                const ext = (contextMenu.node!.path.split('.').pop() || '').toLowerCase();
                const isImg = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp'].includes(ext);
                if (isImg) {
                  return (
                    <div className="dropdown-item" onClick={() => { 
                      insertCode(`\n#figure(\n  image("${contextMenu.node!.path}", width: 80%),\n  caption: [],\n)\n`); 
                      setContextMenu(null); 
                    }}>Insert Image into Document</div>
                  );
                }
                return null;
              })()}
              {selectedPaths.length === 1 && <div className="dropdown-item" onClick={() => { if (contextMenu.node!.type === 'file') openFile(contextMenu.node!.path); setContextMenu(null); }}>Open</div>}
              {selectedPaths.length === 1 && contextMenu.node!.type === 'file' && contextMenu.node!.path.endsWith('.typ') && (
                <div className="dropdown-item" onClick={() => { setMainOverride(contextMenu.node!.path); compileTypst(contextMenu.node!.path); setContextMenu(null); }}>
                  {currentMain === contextMenu.node!.path ? '✓ Main file (compiled in preview)' : 'Set as main file'}
                </div>
              )}
              {selectedPaths.length === 1 && <div className="dropdown-divider"></div>}
              {selectedPaths.length === 1 && <div className="dropdown-item" onClick={() => { const dir = contextMenu.node!.type === 'directory' ? contextMenu.node!.path : (contextMenu.node!.path.includes('/') ? contextMenu.node!.path.substring(0, contextMenu.node!.path.lastIndexOf('/')) : ''); createNewFile(dir); setContextMenu(null); }}>New File...</div>}
              {selectedPaths.length === 1 && <div className="dropdown-item" onClick={() => { const dir = contextMenu.node!.type === 'directory' ? contextMenu.node!.path : (contextMenu.node!.path.includes('/') ? contextMenu.node!.path.substring(0, contextMenu.node!.path.lastIndexOf('/')) : ''); createNewFolder(dir); setContextMenu(null); }}>New Folder...</div>}
              {selectedPaths.length === 1 && <div className="dropdown-divider"></div>}
              <div className="dropdown-item" onClick={() => { handleRename(contextMenu.node!); setContextMenu(null); }}>Rename {selectedPaths.length > 1 ? `(${selectedPaths.length})` : ''}</div>
              <div className="dropdown-item" onClick={() => { handleDuplicate(contextMenu.node!); setContextMenu(null); }}>Duplicate {selectedPaths.length > 1 ? `(${selectedPaths.length})` : ''}</div>
              <div className="dropdown-divider"></div>
              <div className="dropdown-item" onClick={() => { stageFileClipboard('copy'); setContextMenu(null); }}>Copy {selectedPaths.length > 1 ? `(${selectedPaths.length})` : ''}</div>
              <div className="dropdown-item" onClick={() => { stageFileClipboard('cut'); setContextMenu(null); }}>Cut {selectedPaths.length > 1 ? `(${selectedPaths.length})` : ''}</div>
              <div className="dropdown-item" onClick={async () => {
                if (!fileClipboard) return;
                const dir = contextMenu.node!.type === 'directory' ? contextMenu.node!.path : (contextMenu.node!.path.includes('/') ? contextMenu.node!.path.substring(0, contextMenu.node!.path.lastIndexOf('/')) : '');
                await pasteFileClipboard(dir);
                setContextMenu(null);
              }}>Paste</div>
              <div className="dropdown-divider"></div>
              <div className="dropdown-item" onClick={() => {
                const paths = selectedPaths;
                setContextMenu(null);
                setInputModal({
                  title: `Compress ${paths.length} item${paths.length > 1 ? 's' : ''}`,
                  submitLabel: 'Compress',
                  fields: [{ key: 'name', label: 'Archive name', default: 'archive.zip', hint: 'Saved as a .zip in the project root' }],
                  onSubmit: async (v) => {
                    const name = (v.name || '').trim();
                    if (!name) return;
                    const response = await fetch(`${API}/workspace/compress`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paths, archiveName: name }) });
                    if (response.ok) await mirrorLocalPath(name);
                    else notify((await response.json().catch(() => ({}))).error || 'Could not make the archive.');
                    fetchTree();
                  },
                });
              }}>Compress {selectedPaths.length > 1 ? `(${selectedPaths.length})` : ''}</div>
              <div className="dropdown-divider"></div>
              <div className="dropdown-item" style={{ color: '#ef4444' }} onClick={async () => {
                const paths = selectedPaths;
                setContextMenu(null);
                await trashFromTree(paths);
              }}>Move to Trash {selectedPaths.length > 1 ? `(${selectedPaths.length})` : ''}</div>
              <div className="dropdown-divider"></div>
              <div className="dropdown-item" onClick={() => { revealInFileManager(contextMenu.node!.path); setContextMenu(null); }}>Reveal in File Manager</div>
              <div className="dropdown-item" onClick={() => { copyToClipboard(contextMenu.node!.path); setContextMenu(null); }}>Copy Relative Path</div>
              <div className="dropdown-item" onClick={() => { copyAbsolutePath(contextMenu.node!.path); setContextMenu(null); }}>Copy Absolute Path</div>
              {contextMenu.node!.type === 'directory' && (
                <>
                  <div className="dropdown-divider"></div>
                  <div className="dropdown-item" onClick={() => { collapseTree(); setContextMenu(null); }}>Collapse</div>
                  <div className="dropdown-item" onClick={() => { expandTree(); setContextMenu(null); }}>Expand All</div>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
