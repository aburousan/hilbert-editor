// What Hilbert remembers about each project beyond its open tabs: which tabs are
// pinned (issue #54), which sections of each file are folded (issue #55), and
// which lines were flipped to the other text direction by hand.
//
// It lives in the session file next to the open tabs, under `views`, keyed by the
// same project key the recovery drafts use. The session file only describes the
// last project, so without a per-project map switching projects would forget
// both. Paths are relative to the project folder.

// One folded section, in the form Monaco's folding controller saves and restores.
// The checksum is of the first and last lines inside the section; Monaco refuses
// a section whose lines no longer match, so a file edited elsewhere does not get
// the wrong lines folded.
export type FoldRegion = {
  startLineNumber: number;
  endLineNumber: number;
  isCollapsed?: boolean;
  source?: number;
  checksum?: number;
};

// One line forced to a direction with Flip This Line. The line's text is kept
// with its number so the flip can find its line again if the file was edited
// somewhere else in between.
export type LineFlip = { line: number; side: 'rtl' | 'ltr'; text: string };

export type ProjectView = {
  pinned?: string[];
  folds?: Record<string, FoldRegion[]>;
  flips?: Record<string, LineFlip[]>;
  used?: number;
};

export type ProjectViews = Record<string, ProjectView>;

const MAX_PROJECTS = 40;
const MAX_FOLDED_FILES = 300;
const MAX_REGIONS = 2000;
const MAX_FLIPS = 2000;
const MAX_FLIP_TEXT = 2000;

const goodRegion = (r: any): r is FoldRegion =>
  !!r && Number.isInteger(r.startLineNumber) && Number.isInteger(r.endLineNumber)
  && r.startLineNumber >= 1 && r.endLineNumber > r.startLineNumber;

const goodFlip = (f: any): f is LineFlip =>
  !!f && Number.isInteger(f.line) && f.line >= 1 && (f.side === 'rtl' || f.side === 'ltr')
  && typeof f.text === 'string';

// The session file can be old, hand-edited or written by a newer Hilbert; take
// only what has the expected shape.
export function sanitizeViews(raw: unknown): ProjectViews {
  const out: ProjectViews = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw as Record<string, any>)) {
    if (!value || typeof value !== 'object') continue;
    const view: ProjectView = {};
    if (Array.isArray(value.pinned)) {
      const pinned = value.pinned.filter((p: unknown) => typeof p === 'string' && p);
      if (pinned.length) view.pinned = [...new Set<string>(pinned)];
    }
    if (value.folds && typeof value.folds === 'object') {
      const folds: Record<string, FoldRegion[]> = {};
      for (const [path, regions] of Object.entries(value.folds as Record<string, unknown>)) {
        if (!Array.isArray(regions)) continue;
        const good = regions.filter(goodRegion).slice(0, MAX_REGIONS).map(r => ({
          startLineNumber: r.startLineNumber,
          endLineNumber: r.endLineNumber,
          ...(typeof r.isCollapsed === 'boolean' ? { isCollapsed: r.isCollapsed } : {}),
          ...(Number.isInteger(r.source) ? { source: r.source } : {}),
          ...(Number.isInteger(r.checksum) ? { checksum: r.checksum } : {}),
        }));
        if (good.length) folds[path] = good;
      }
      if (Object.keys(folds).length) view.folds = folds;
    }
    if (value.flips && typeof value.flips === 'object') {
      const flips: Record<string, LineFlip[]> = {};
      for (const [path, list] of Object.entries(value.flips as Record<string, unknown>)) {
        if (!Array.isArray(list)) continue;
        const good = list.filter(goodFlip).slice(0, MAX_FLIPS)
          .map(f => ({ line: f.line, side: f.side, text: f.text.slice(0, MAX_FLIP_TEXT) }));
        if (good.length) flips[path] = good;
      }
      if (Object.keys(flips).length) view.flips = flips;
    }
    if (Number.isFinite(value.used)) view.used = value.used;
    if (view.pinned || view.folds || view.flips) out[key] = view;
  }
  return out;
}

function touch(views: ProjectViews, key: string): ProjectView {
  const view = views[key] ?? (views[key] = {});
  view.used = Date.now();
  const keys = Object.keys(views);
  if (keys.length > MAX_PROJECTS) {
    keys.sort((a, b) => (views[a].used ?? 0) - (views[b].used ?? 0));
    for (const old of keys.slice(0, keys.length - MAX_PROJECTS)) if (old !== key) delete views[old];
  }
  return view;
}

function tidy(views: ProjectViews, key: string) {
  const view = views[key];
  if (!view) return;
  if (view.pinned && !view.pinned.length) delete view.pinned;
  if (view.folds && !Object.keys(view.folds).length) delete view.folds;
  if (view.flips && !Object.keys(view.flips).length) delete view.flips;
  if (!view.pinned && !view.folds && !view.flips) delete views[key];
}

export const pinnedPaths = (views: ProjectViews, key: string): string[] => views[key]?.pinned ?? [];

export function setPinnedPaths(views: ProjectViews, key: string, paths: string[]) {
  touch(views, key).pinned = [...new Set(paths)];
  tidy(views, key);
}

export const foldsFor = (views: ProjectViews, key: string, path: string): FoldRegion[] | undefined =>
  views[key]?.folds?.[path];

export function setFolds(views: ProjectViews, key: string, path: string, regions: FoldRegion[] | undefined) {
  const good = (regions ?? []).filter(goodRegion).slice(0, MAX_REGIONS);
  const had = !!views[key]?.folds?.[path];
  if (!good.length && !had) return false;
  const view = touch(views, key);
  const folds = view.folds ?? (view.folds = {});
  if (good.length) {
    delete folds[path];
    folds[path] = good;   // re-inserted so the newest stays last
    const files = Object.keys(folds);
    for (const old of files.slice(0, Math.max(0, files.length - MAX_FOLDED_FILES))) delete folds[old];
  } else {
    delete folds[path];
  }
  tidy(views, key);
  return true;
}

export const flipsFor = (views: ProjectViews, key: string, path: string): LineFlip[] | undefined =>
  views[key]?.flips?.[path];

// Returns false when nothing changed, so the session file is not rewritten.
export function setFlips(views: ProjectViews, key: string, path: string, list: LineFlip[]) {
  const good = list.filter(goodFlip).slice(0, MAX_FLIPS)
    .map(f => ({ line: f.line, side: f.side, text: f.text.slice(0, MAX_FLIP_TEXT) }));
  const had = views[key]?.flips?.[path];
  if (JSON.stringify(had ?? []) === JSON.stringify(good)) return false;
  const view = touch(views, key);
  const flips = view.flips ?? (view.flips = {});
  if (good.length) {
    delete flips[path];
    flips[path] = good;
    const files = Object.keys(flips);
    for (const old of files.slice(0, Math.max(0, files.length - MAX_FOLDED_FILES))) delete flips[old];
  } else {
    delete flips[path];
  }
  tidy(views, key);
  return true;
}

// Where each remembered flip belongs in the file as it is now. A line whose
// text is unchanged keeps its number. One that moved — lines added or removed
// above it while the file was closed — goes to the nearest line with exactly
// its text. A flip whose text is gone from the file is dropped: flipping some
// other line instead would be worse than forgetting it.
export function placeFlips(saved: LineFlip[], lineCount: number, lineAt: (n: number) => string): { line: number; side: 'rtl' | 'ltr' }[] {
  const out: { line: number; side: 'rtl' | 'ltr' }[] = [];
  const taken = new Set<number>();
  let byText: Map<string, number[]> | null = null;
  for (const flip of saved) {
    let line = flip.line <= lineCount && !taken.has(flip.line) && lineAt(flip.line) === flip.text ? flip.line : 0;
    if (!line) {
      if (!byText) {
        byText = new Map();
        for (let n = 1; n <= lineCount; n++) {
          const text = lineAt(n);
          const list = byText.get(text);
          if (list) list.push(n); else byText.set(text, [n]);
        }
      }
      let best = 0;
      for (const n of byText.get(flip.text) ?? []) {
        if (taken.has(n)) continue;
        if (!best || Math.abs(n - flip.line) < Math.abs(best - flip.line)) best = n;
      }
      line = best;
    }
    if (!line) continue;
    taken.add(line);
    out.push({ line, side: flip.side });
  }
  return out;
}

// A file or folder was renamed inside the project: carry its pin and folds along.
export function renameInViews(views: ProjectViews, key: string, from: string, to: string) {
  const view = views[key];
  if (!view || from === to) return;
  const move = (p: string) => (p === from ? to : p.startsWith(from + '/') ? to + p.slice(from.length) : p);
  if (view.pinned) view.pinned = [...new Set(view.pinned.map(move))];
  if (view.folds) {
    const next: Record<string, FoldRegion[]> = {};
    for (const [path, regions] of Object.entries(view.folds)) next[move(path)] = regions;
    view.folds = next;
  }
  if (view.flips) {
    const next: Record<string, LineFlip[]> = {};
    for (const [path, list] of Object.entries(view.flips)) next[move(path)] = list;
    view.flips = next;
  }
}
