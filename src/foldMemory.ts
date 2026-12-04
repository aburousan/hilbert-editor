// Issue #55: folded sections come back when a file is reopened, after a restart,
// and after switching projects and back.
//
// Monaco already keeps folds while a file stays open in one editor. They were lost
// whenever the file's model went away: closing the tab, switching projects (all
// models are dropped so undo history does not leak between projects), or quitting.
// This saves the folding controller's own memento for each file and hands it back
// whenever that file is shown again. Monaco checks each section against a checksum
// of its first and last lines, so a file edited outside Hilbert does not get the
// wrong lines folded.
import type { FoldRegion } from './projectViews';

type FoldingController = {
  saveViewState(): { collapsedRegions?: FoldRegion[] } | undefined;
  restoreViewState(state: { collapsedRegions?: FoldRegion[] }): void;
};

export interface FoldMemoryHost {
  pathOf(model: any): string | null;
  load(path: string): FoldRegion[] | undefined;
  // Returns false when nothing changed, so the session file is not rewritten.
  store(path: string, regions: FoldRegion[] | undefined): boolean;
  changed(): void;
}

export function attachFoldMemory(editor: any, host: FoldMemoryHost): { dispose(): void } {
  const folding = (): FoldingController | null => editor.getContribution?.('editor.contrib.folding') ?? null;
  // The model whose saved folds have been put back. Until then, events about the
  // new model describe the empty fold state it starts with, and saving that would
  // wipe what was remembered for it.
  let ready: any = null;
  let restoring = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const save = () => {
    const model = editor.getModel();
    if (!model || model !== ready || restoring) return;
    const path = host.pathOf(model);
    if (!path) return;
    const state = folding()?.saveViewState();
    // undefined: the controller has no folding model (disposed, or folding off);
    // a state without collapsedRegions: nothing is folded.
    if (state === undefined) return;
    if (host.store(path, state.collapsedRegions)) host.changed();
  };

  const restore = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    const model = editor.getModel();
    ready = model;
    if (!model) return;
    const path = host.pathOf(model);
    const regions = path ? host.load(path) : undefined;
    if (!regions?.length) return;
    restoring = true;
    try { folding()?.restoreViewState({ collapsedRegions: regions }); } catch { /* folding off or file too large */ }
    finally { restoring = false; }
  };

  const later = () => {
    if (timer) clearTimeout(timer);
    const model = editor.getModel();
    timer = setTimeout(() => { timer = null; if (editor.getModel() === model) save(); }, 300);
  };

  const subs = [
    editor.onDidChangeModel(restore),
    // Folding or unfolding: save straight away, it is one small array.
    editor.onDidChangeHiddenAreas(save),
    // Typing above a fold moves it without changing what is hidden.
    editor.onDidChangeModelContent(later),
  ];
  restore();
  return {
    dispose() {
      if (timer) clearTimeout(timer);
      subs.forEach(s => { try { s.dispose(); } catch { /* editor already gone */ } });
    },
  };
}
