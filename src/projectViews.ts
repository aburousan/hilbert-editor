// What Hilbert remembers about each project beyond its open tabs: which tabs are
// pinned (issue #54) and which sections of each file are folded (issue #55).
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

export type ProjectView = {
  pinned?: string[];
  folds?: Record<string, FoldRegion[]>;
  used?: number;
};

export type ProjectViews = Record<string, ProjectView>;

const MAX_PROJECTS = 40;
const MAX_FOLDED_FILES = 300;
const MAX_REGIONS = 2000;

const goodRegion = (r: any): r is FoldRegion =>
  !!r && Number.isInteger(r.startLineNumber) && Number.isInteger(r.endLineNumber)
  && r.startLineNumber >= 1 && r.endLineNumber > r.startLineNumber;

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
    if (Number.isFinite(value.used)) view.used = value.used;
    if (view.pinned || view.folds) out[key] = view;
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
  if (!view.pinned && !view.folds) delete views[key];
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
}
