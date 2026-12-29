import { memo, forwardRef, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { TextLayer } from 'pdfjs-dist';
import { bestMatch, tokenizeRenderedText, wordAtOffset, type SyncPayload } from '../syncMatch';
import { MAX_PDF_PAGE_WORD_INDEXES } from '../performanceLimits';
import { keys } from '../keys';
import { createPdfTextCache } from '../pdfTextCache';
import { findAll, foldQuery, hasMarks } from '../findText';

export type PdfHandle = {
  revealSource(p: SyncPayload): Promise<boolean>;
  revealPosition(position: NonNullable<SyncPayload['documentPosition']>): Promise<boolean>;
};
export type PdfViewState = {
  page: number;
  fraction: number;
  horizontal: number;
  zoom: number;
  dark: boolean;
};

// Where the time went for each new preview: waiting for a pause in the typing,
// pdf.js reading the PDF, and drawing the pages on screen. Kept in the page's
// performance timeline and in a short list the tests read, so a change to the
// preview is judged by numbers rather than by feel.
type PreviewTiming = { wait: number; load: number; draw: number; at: number };
function notePreviewTiming(timing: PreviewTiming) {
  const list: PreviewTiming[] = ((window as any).__hilbertPreviewTimings ||= []);
  list.push(timing);
  if (list.length > 50) list.shift();
  try {
    performance.measure('hilbert:preview-wait', { start: timing.at - timing.draw - timing.load - timing.wait, duration: timing.wait });
    performance.measure('hilbert:preview-load', { start: timing.at - timing.draw - timing.load, duration: timing.load });
    performance.measure('hilbert:preview-draw', { start: timing.at - timing.draw, duration: timing.draw });
  } catch { /* an older engine without measure options */ }
}

type Slot = {
  div: HTMLDivElement;
  textDiv: HTMLDivElement;
  rendered: boolean;
  textRendered: boolean;
  visible: boolean;
  /** In the viewport itself, not just within the margin drawn ahead. */
  onScreen: boolean;
  aspect: number;
  renderRevision: number;
  renderTask: pdfjsLib.RenderTask | null;
  textTask: TextLayer | null;
  textBuild: Promise<void> | null;
};
type WordIndex = { words: string[]; spans: HTMLElement[] };

// Numbers every double-click made in this window, so a slow answer cannot
// overtake a newer click. Kept outside the component: the preview is remounted
// when the project changes, and a counter that started again would make the
// editor throw away the first clicks in the new one.
let clicks = 0;

// Walk a text-layer subtree (a page, or the whole document) into a flat list of
// normalized words in reading order, each paired with the span that holds it.
function collectSpanWords(root: ParentNode): { words: string[]; spans: HTMLElement[] } {
  const words: string[] = [];
  const spans: HTMLElement[] = [];
  root.querySelectorAll('.textLayer span').forEach((el) => {
    const txt = el.textContent || '';
    for (const word of tokenizeRenderedText(txt)) {
      words.push(word);
      spans.push(el as HTMLElement);
    }
  });
  return { words, spans };
}

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;

// One pdf.js worker for every revision. Left to itself pdf.js starts a fresh
// worker for each document and stops it again on destroy, and the preview loads
// a new document on every compile, so each edit paid for a worker starting up.
// Destroying a document still frees its data in the worker; the worker stays.
let sharedWorker: pdfjsLib.PDFWorker | null = null;
const previewWorker = () => {
  if (!sharedWorker || sharedWorker.destroyed) sharedWorker = new pdfjsLib.PDFWorker();
  return sharedWorker;
};
// While developing, a hot reload of this file would otherwise leave the old one running.
import.meta.hot?.dispose(() => { sharedWorker?.destroy(); sharedWorker = null; });

const DPR = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
const PRESETS = [50, 75, 90, 100, 110, 125, 150, 200, 300];
const MAX_CACHED_SYNC_WORDS = 120_000;

// Named paper sizes, in PDF points (1pt = 1/72"). Typst's built-in papers plus
// the common US ones, matched orientation-independently so a landscape page
// still resolves to its name.
const PAPERS: Array<[string, number, number]> = [
  ['A6', 297.64, 419.53],
  ['A5', 419.53, 595.28],
  ['A4', 595.28, 841.89],
  ['A3', 841.89, 1190.55],
  ['B5', 498.9, 708.66],
  ['B4', 708.66, 1000.63],
  ['US Letter', 612, 792],
  ['US Legal', 612, 1008],
  ['US Tabloid', 792, 1224],
  ['Presentation 16:9', 841.89, 473.56],
  ['Presentation 4:3', 841.89, 631.42],
];

// Resolve a page's point dimensions to a human paper-size label. Falls back to
// millimetres when the size isn't a standard one (e.g. a custom `#set page`).
// Which of a span's words the pointer is over.
//
// pdf.js lays a whole phrase into one transparent span, so a click has to be
// resolved inside it. The browser knows exactly which character sits under the
// pointer, and asking it is both exact and free of any right-to-left special
// case; only when it cannot answer do we read the pointer's place across the
// box as a place in the text. Either way the character decides, never an equal
// share per word — "rearrangement of the terms" is not four equal shares, and
// treating it as four sent a click on the first word to the third.
function wordUnderPointer(
  span: HTMLElement,
  spanIndexes: number[],
  words: string[],
  clientX: number,
  clientY: number,
): number {
  if (!spanIndexes.length) return -1;
  const text = span.textContent || '';

  let offset = -1;
  const doc = span.ownerDocument as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  const range = doc.caretRangeFromPoint?.(clientX, clientY);
  if (range && span.contains(range.startContainer)) {
    offset = range.startOffset;
  } else {
    const position = doc.caretPositionFromPoint?.(clientX, clientY);
    if (position && span.contains(position.offsetNode)) offset = position.offset;
  }

  if (offset < 0) {
    const rect = span.getBoundingClientRect();
    let ratio = rect.width > 0 ? Math.max(0, Math.min(0.999, (clientX - rect.left) / rect.width)) : 0;
    // On a right-to-left line the leftmost pixel is the last character, not the
    // first, so the fraction has to be read from the other end.
    if (getComputedStyle(span).direction === 'rtl') ratio = 0.999 - ratio;
    offset = Math.floor(ratio * text.length);
  }

  const at = wordAtOffset(text, spanIndexes.map(index => words[index]), offset);
  return at >= 0 ? spanIndexes[at] : spanIndexes[0];
}

function paperLabel(w: number, h: number): string {
  const lo = Math.min(w, h), hi = Math.max(w, h);
  const landscape = w > h;
  for (const [name, pw, ph] of PAPERS) {
    if (Math.abs(lo - pw) <= 3 && Math.abs(hi - ph) <= 3) {
      const isSquareish = name.startsWith('Presentation');
      return landscape && !isSquareish ? `${name} · landscape` : name;
    }
  }
  const mm = (pt: number) => Math.round((pt * 25.4) / 72);
  return `${mm(w)} × ${mm(h)} mm`;
}

// memo: the app re-renders on every keystroke; the preview only cares about `url`
// (and onWordClick is a stable useCallback), so skip those renders entirely.
function PdfPreview(
  { url, onReverseSync, onWordCount, downloadName, initialViewState, onViewStateChange }: {
    url: string,
    onReverseSync: (p: SyncPayload) => void,
    onWordCount?: (n: number) => void,
    downloadName?: string,
    initialViewState?: PdfViewState,
    onViewStateChange?: (state: PdfViewState) => void,
  },
  ref: Ref<PdfHandle>,
) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pagesRef = useRef<HTMLDivElement | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const renderTokenRef = useRef(0);
  // How long drawing a fresh document onto the visible pages takes on this
  // machine, and when a key was last pressed anywhere in the window. A new
  // document waits for a gap in the typing at least as long as it takes to draw,
  // so on a slow machine the preview catches up in the pauses rather than
  // landing on top of the keystrokes. On a fast one the gap between two keys is
  // already long enough, and nothing waits.
  const drawCostRef = useRef(0);
  const lastKeyRef = useRef(0);
  // When the oldest document still waiting to be drawn arrived. A newer one
  // replacing it keeps the time, so a steady stream of compiles cannot push
  // the ceiling back for ever while someone types.
  const waitingSinceRef = useRef(0);
  useEffect(() => {
    const pressed = () => { lastKeyRef.current = performance.now(); };
    window.addEventListener('keydown', pressed, true);
    return () => window.removeEventListener('keydown', pressed, true);
  }, []);
  const docCache = useRef<{ url: string | null; doc: any; naturalW: number }>({ url: null, doc: null, naturalW: 595 });
  const liveWRef = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ioRef = useRef<IntersectionObserver | null>(null);
  const viewIoRef = useRef<IntersectionObserver | null>(null);
  const slotsRef = useRef<Slot[]>([]);
  const scaleRef = useRef({ dScale: 1, renderScale: DPR });
  const reportViewStateRef = useRef<() => void>(() => {});
  const setZoomRef = useRef<(zoom: number) => void>(() => {});
  const documentWordIndexRef = useRef<{ pass: number; root: ParentNode; index: WordIndex } | null>(null);
  // A small LRU. Page indexes are rebuilt from the text layer on demand, so
  // retaining every page of a book only wastes memory.
  const pageWordIndexesRef = useRef(new Map<ParentNode, { pass: number; index: WordIndex }>());

  // zoomFactor is relative to fit-width: 1 = fit, 1.2 = 120% of fit. Mirrored in a
  // ref so the (once-created) ResizeObserver reads the live value, not the zoom
  // captured when the effect first ran.
  const initialZoom = Number.isFinite(initialViewState?.zoom) && initialViewState!.zoom >= 0.25 && initialViewState!.zoom <= 8
    ? initialViewState!.zoom
    : 1;
  const [zoomFactor, setZoomFactor] = useState(initialZoom);
  const zoomFactorRef = useRef(initialZoom);
  const [rasterTick, setRasterTick] = useState(0);
  const [dark, setDark] = useState(!!initialViewState?.dark);
  const darkRef = useRef(!!initialViewState?.dark);
  const initialViewRef = useRef(initialViewState);
  const initialViewRestoredRef = useRef(false);
  const [pageInfo, setPageInfo] = useState<{ w: number; h: number } | null>(null);
  const pageInfoRef = useRef<{ w: number; h: number } | null>(null);

  const displayScale = (w: number, z: number) => Math.max(0.15, Math.min(((w - 28) / docCache.current.naturalW) * z, 8));

  // Instantly resize the already-rendered pages via CSS width (layout stays
  // correct, the crisp bitmap just scales) — no re-rasterisation, so it's snappy.
  const applyWidths = (w: number, z: number) => {
    const pages = pagesRef.current;
    if (!pages || !docCache.current.naturalW) return;
    const displayW = docCache.current.naturalW * displayScale(w, z);
    for (const el of Array.from(pages.children) as HTMLElement[]) el.style.width = `${displayW}px`;
    // A drawn page takes its height from the bitmap and follows the width on its
    // own; one still waiting has an explicit placeholder height that doesn't.
    // Leaving those behind means the document only partly changes size now and
    // lurches a second time when the re-raster settles — and on a long document
    // almost every page is a placeholder, so that second jump is the big one.
    for (const slot of slotsRef.current) {
      if (!slot.rendered) slot.div.style.height = `${displayW * slot.aspect}px`;
    }
  };

  // Where the top of the pane sits in the document, as a page and how far into
  // it. A pixel offset can't survive a width change: the gaps between pages are
  // a fixed size, so the document's height doesn't scale with its width, and
  // scaling the offset to match leaves the reader drifting further the further
  // down they were. A page and a fraction of it means nothing to get wrong.
  const captureAnchor = () => {
    const scroll = scrollRef.current, slots = slotsRef.current;
    if (!scroll || !slots.length) return null;
    const top = scroll.scrollTop;
    let index = 0;
    for (let i = 0; i < slots.length; i++) if (slots[i].div.offsetTop <= top + 1) index = i;
    const div = slots[index].div;
    return { index, frac: div.offsetHeight ? (top - div.offsetTop) / div.offsetHeight : 0 };
  };

  // False when the anchored page is gone, which only a rebuild can do — the
  // caller then still has its old offset to fall back on.
  const restoreAnchor = (anchor: { index: number; frac: number } | null) => {
    const scroll = scrollRef.current;
    const div = anchor && slotsRef.current[anchor.index]?.div;
    if (!scroll || !div) return false;
    scroll.scrollTop = div.offsetTop + anchor.frac * div.offsetHeight;
    return true;
  };

  const captureViewState = (): PdfViewState | null => {
    const scroll = scrollRef.current;
    const anchor = captureAnchor();
    if (!scroll || !anchor) return null;
    const maxHorizontal = Math.max(0, scroll.scrollWidth - scroll.clientWidth);
    return {
      page: anchor.index,
      fraction: Math.max(0, Math.min(1, anchor.frac)),
      horizontal: maxHorizontal ? Math.max(0, Math.min(1, scroll.scrollLeft / maxHorizontal)) : 0,
      zoom: zoomFactorRef.current,
      dark: darkRef.current,
    };
  };

  const reportViewState = () => {
    if (!initialViewRestoredRef.current) return;
    const state = captureViewState();
    if (state) onViewStateChange?.(state);
  };
  reportViewStateRef.current = reportViewState;

  // Apply the saved page-relative position once, after the first PDF has page
  // boxes. A raw scrollTop is not durable: changing pane width changes every
  // page height above it. Page + fraction survives window and monitor changes.
  const restoreInitialView = () => {
    if (initialViewRestoredRef.current) return false;
    initialViewRestoredRef.current = true;
    const saved = initialViewRef.current;
    const scroll = scrollRef.current;
    if (!saved || !scroll || !Number.isFinite(saved.page) || !Number.isFinite(saved.fraction)) return false;
    const restored = restoreAnchor({
      index: Math.max(0, Math.floor(saved.page)),
      frac: Math.max(0, Math.min(1, saved.fraction)),
    });
    if (restored && Number.isFinite(saved.horizontal)) {
      const maxHorizontal = Math.max(0, scroll.scrollWidth - scroll.clientWidth);
      scroll.scrollLeft = Math.max(0, Math.min(1, saved.horizontal)) * maxHorizontal;
    }
    return restored;
  };

  // Scroll events are frequent; collapse them into one small session update
  // after the gesture settles rather than making React render or writing on
  // every trackpad tick.
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(() => reportViewStateRef.current(), 140);
    };
    scroll.addEventListener('scroll', changed, { passive: true });
    return () => {
      clearTimeout(timer);
      scroll.removeEventListener('scroll', changed);
    };
  }, []);

  const scheduleRaster = () => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setRasterTick(t => t + 1), 160);
  };

  const releaseBitmap = (slot: Slot) => {
    slot.renderRevision++;
    slot.renderTask?.cancel();
    slot.renderTask = null;
    slot.rendered = false;
    // A page that was never drawn already has its placeholder height. Asking
    // the layout for its width anyway, page after page, made every new document
    // a run of forced layouts.
    const drawn = slot.div.querySelectorAll('canvas');
    if (!drawn.length) return;
    slot.div.style.height = `${(parseFloat(slot.div.style.width) || slot.div.clientWidth) * slot.aspect}px`;
    for (const canvas of drawn) {
      canvas.remove();
      canvas.width = canvas.height = 0;
    }
  };

  // While the document is being edited, each compile redoes only what is on
  // screen. The pages just beyond it (drawn ahead so scrolling finds them ready)
  // and the transparent text used for selecting and double-clicking wait until
  // the preview has been quiet for a moment, or until the pointer comes over
  // it. With a short compile delay that was most of the preview's work while
  // typing — on a slow machine enough to hold the keystrokes up.
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settleRef = useRef<{ token: number; pages: Set<number>; texts: Set<number> } | null>(null);
  const settleNow = () => {
    clearTimeout(settleTimerRef.current);
    const pending = settleRef.current;
    settleRef.current = null;
    if (!pending || pending.token !== renderTokenRef.current) return;
    for (const i of pending.pages) void drawPage(i, pending.token, true);
    for (const i of pending.texts) void ensureTextLayer(i, pending.token);
  };
  const dropSettle = () => {
    clearTimeout(settleTimerRef.current);
    settleRef.current = null;
  };

  // Draw (or redraw) one page's bitmap. The new canvas is rendered off-screen and
  // only swapped in once it's ready, so a resize/zoom re-raster never blanks the
  // page — this is what removes the flicker. `force` re-rasterises a page that's
  // already drawn so it stays crisp at the new scale.
  const drawPage = async (i: number, token: number, force = false) => {
    const slot = slotsRef.current[i - 1];
    const doc = docCache.current.doc;
    if (!slot || !slot.visible || !doc || token !== renderTokenRef.current) return;
    if (slot.rendered && !force) return;
    const revision = ++slot.renderRevision;
    slot.renderTask?.cancel();
    slot.renderTask = null;
    slot.rendered = true;
    const current = () => token === renderTokenRef.current && revision === slot.renderRevision && slot.visible;
    let canvas: HTMLCanvasElement | null = null;
    try {
      const page = await doc.getPage(i);
      if (!current()) return;
      const rvp = page.getViewport({ scale: scaleRef.current.renderScale });
      canvas = document.createElement('canvas');
      canvas.width = rvp.width; canvas.height = rvp.height;
      canvas.style.width = '100%'; canvas.style.height = 'auto';
      const task = page.render({ canvasContext: canvas.getContext('2d')!, viewport: rvp });
      slot.renderTask = task;
      await task.promise;
      if (!current()) return;
      const old = slot.div.querySelector('canvas');
      slot.div.insertBefore(canvas, slot.div.firstChild);
      if (old) { old.remove(); old.width = old.height = 0; }
      slot.aspect = canvas.height / canvas.width;
      slot.div.style.height = '';
    } catch {
      if (current()) slot.rendered = !!slot.div.querySelector('canvas');
    } finally {
      if (canvas && !canvas.isConnected) canvas.width = canvas.height = 0;
      if (revision === slot.renderRevision) slot.renderTask = null;
    }
  };

  // Each zoom step starts a fresh pass while the previous one may still be
  // walking the pages, so passes are numbered and a superseded one stops: without
  // that, an older pass finishing last leaves layers built for the old scale, and
  // then double-click-to-source lands on the wrong word.
  const textPassRef = useRef(0);
  const textCacheRef = useRef(createPdfTextCache());
  // Search in the preview. A new document or a new zoom throws the text layers
  // away and the highlights with them, so the search runs again on its own.
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findInfo, setFindInfo] = useState({ count: 0, index: -1, busy: false });
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const findRef = useRef({
    query: '', open: false, run: 0, index: -1,
    hits: [] as { page: number; marks: HTMLElement[] }[],
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  });
  const findAgainRef = useRef<() => void>(() => {});

  // Build one page's transparent text layer at the current scale. This is what
  // cursor↔PDF sync reads, and what lets a word be selected off the page.
  //
  // It used to run for every page of the document on every recompile, to keep
  // sync working on pages whose bitmap hadn't been drawn. On a 228-page document
  // that measured eight and a half seconds of main-thread work per compile —
  // typed while the compile itself took one and a half — so the editor spent most
  // of its time rebuilding text for pages nobody was looking at. Now a page gets
  // its layer when it comes into view, alongside its bitmap, and the two places
  // that need text from a page that isn't on screen ask for it directly.
  const buildTextLayer = (i: number, token: number, pass: number): Promise<void> => {
    const doc = docCache.current.doc;
    const slot = slotsRef.current[i - 1];
    if (!doc || !slot || slot.textRendered) return Promise.resolve();
    if (slot.textBuild) return slot.textBuild;
    const build = async () => {
      let page;
      try { page = await doc.getPage(i); } catch { return; }
      if (token !== renderTokenRef.current || pass !== textPassRef.current) return;
      let content;
      try { content = await textCacheRef.current.read(doc, i); } catch { return; }
      if (token !== renderTokenRef.current || pass !== textPassRef.current) return;
      const td = slot.textDiv;
      pageWordIndexesRef.current.delete(td);
      documentWordIndexRef.current = null;
      td.replaceChildren();
      td.style.setProperty('--scale-factor', String(scaleRef.current.dScale));
      const tl = new TextLayer({
        textContentSource: content,
        container: td,
        viewport: page.getViewport({ scale: scaleRef.current.dScale }),
      });
      slot.textTask = tl;
      try { await tl.render(); }
      catch { return; }
      finally { if (slot.textTask === tl) slot.textTask = null; }
      if (token !== renderTokenRef.current || pass !== textPassRef.current) return;
      // Drop PDF.js's fixed dimensions so the layer follows its page.
      td.style.width = '';
      td.style.height = '';
      slot.textRendered = true;
    };
    const pending = build().finally(() => { if (slot.textBuild === pending) slot.textBuild = null; });
    slot.textBuild = pending;
    return pending;
  };

  const ensureTextLayer = async (i: number, token: number) => {
    const slot = slotsRef.current[i - 1];
    if (!slot || slot.textRendered) return;
    await buildTextLayer(i, token, textPassRef.current);
  };

  // Every page's text, for the one caller that has to search the whole document:
  // forward sync, which is looking for a phrase that may be anywhere. Only the
  // pages still missing a layer are built, so after the first search it costs
  // nothing until the next compile or zoom.
  const ensureAllTextLayers = async (token: number) => {
    const pass = textPassRef.current;
    for (let i = 1; i <= slotsRef.current.length; i++) {
      if (token !== renderTokenRef.current || pass !== textPassRef.current) return;
      if (slotsRef.current[i - 1]?.textRendered) continue;
      await buildTextLayer(i, token, pass);
    }
  };

  // A new document or a new scale invalidates every layer. Empty them all —
  // stale spans left on an off-screen page would give sync the wrong answer —
  // and let the observer put back the ones actually in view.
  const invalidateTextLayers = () => {
    textPassRef.current++;
    findAgainRef.current();
    documentWordIndexRef.current = null;
    pageWordIndexesRef.current.clear();
    for (const slot of slotsRef.current) {
      slot.textTask?.cancel();
      slot.textTask = null;
      slot.textBuild = null;
      slot.textRendered = false;
      slot.textDiv.replaceChildren();
    }
  };

  // Redraw the layers that exist, at the scale that now applies. Pages without
  // one stay without one until they scroll into view.
  const refreshTextLayers = async (token: number) => {
    const built: number[] = [];
    slotsRef.current.forEach((slot, i) => { if (slot.textRendered) built.push(i + 1); });
    invalidateTextLayers();
    const pass = textPassRef.current;
    for (const i of built) {
      if (token !== renderTokenRef.current || pass !== textPassRef.current) return;
      await buildTextLayer(i, token, pass);
    }
  };

  // Tokenizing every transparent PDF span on every navigation is unnecessary
  // work on long documents. The text pass is the revision: zoom/recompile starts
  // a new pass and therefore invalidates both whole-document and page indexes.
  const wordIndexFor = (root: ParentNode): WordIndex => {
    const pass = textPassRef.current;
    if (root === pagesRef.current) {
      const cached = documentWordIndexRef.current;
      if (cached && cached.pass === pass && cached.root === root) return cached.index;
      const index = collectSpanWords(root);
      // Typical papers benefit from instant repeated navigation. Avoid pinning
      // another large pair of arrays for book-sized/generated PDFs; those still
      // work, but their uncommon navigation calls rebuild a transient index.
      if (index.words.length <= MAX_CACHED_SYNC_WORDS) documentWordIndexRef.current = { pass, root, index };
      return index;
    }
    const cached = pageWordIndexesRef.current.get(root);
    if (cached?.pass === pass) {
      pageWordIndexesRef.current.delete(root);
      pageWordIndexesRef.current.set(root, cached);
      return cached.index;
    }
    const index = collectSpanWords(root);
    pageWordIndexesRef.current.delete(root);
    pageWordIndexesRef.current.set(root, { pass, index });
    while (pageWordIndexesRef.current.size > MAX_PDF_PAGE_WORD_INDEXES) {
      const oldest = pageWordIndexesRef.current.keys().next().value;
      if (!oldest) break;
      pageWordIndexesRef.current.delete(oldest);
    }
    return index;
  };

  // Track pane width: apply instant CSS width, debounce the crisp re-render.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      const w = entries[0].contentRect.width;
      if (Math.abs(w - liveWRef.current) < 1) return;
      liveWRef.current = w;
      // Pages are laid out at a width taken from the pane, so a narrower pane
      // shortens every page above the viewport too and the old scrollTop points
      // somewhere else entirely — half a document away on a long one, which is
      // what threw the reader's place away every time the window was dragged.
      const anchor = captureAnchor();
      applyWidths(w, zoomFactorRef.current);
      restoreAnchor(anchor);
      scheduleRaster();
    });
    ro.observe(el);
    liveWRef.current = el.clientWidth;
    return () => { clearTimeout(debounceRef.current); ro.disconnect(); };
  }, []);

  // Zooming from the toolbar keeps the top of the pane where it was. The wheel
  // handler below wants the point under the pointer instead, and sets its own
  // offsets straight after this returns.
  const setZoom = (z: number) => {
    setZoomFactor(z);
    zoomFactorRef.current = z;
    const anchor = captureAnchor();
    applyWidths(liveWRef.current, z);
    restoreAnchor(anchor);
    scheduleRaster();
    requestAnimationFrame(() => reportViewStateRef.current());
  };
  setZoomRef.current = setZoom;

  // Ctrl/⌘ + wheel zooms instead of scrolling, the way every PDF viewer does —
  // and a trackpad pinch reaches the page as exactly that event, so both
  // gestures land here. The listener must be non-passive: preventDefault is what
  // stops the browser zooming the whole app instead.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (ev: WheelEvent) => {
      if (!ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      // deltaMode 1 counts lines rather than pixels. Scaling exponentially keeps
      // a pinch smooth while one wheel notch still moves about as much as the
      // toolbar's +/- buttons.
      const perUnit = ev.deltaMode === 1 ? 30 : 1;
      const prev = zoomFactorRef.current;
      const next = Math.min(Math.max(prev * Math.exp(-ev.deltaY * perUnit * 0.0015), 0.25), 8);
      if (Math.abs(next - prev) < 0.0005) return;
      // Keep whatever is under the pointer under the pointer: pages grow from
      // the top-left, so both scroll offsets scale by the same ratio.
      const rect = el.getBoundingClientRect();
      const ox = ev.clientX - rect.left, oy = ev.clientY - rect.top;
      const x = el.scrollLeft + ox, y = el.scrollTop + oy;
      setZoomRef.current(next);
      const ratio = next / prev;
      el.scrollLeft = x * ratio - ox;
      el.scrollTop = y * ratio - oy;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Only pages within ~one screen of the viewport hold a bitmap; the rest stay as
  // placeholders. This observer draws them as they scroll near. Reused across both
  // the in-place refresh and the full rebuild, keyed on the current render token.
  const attachObserver = (tok: number, scrollEl: HTMLDivElement) => {
    ioRef.current?.disconnect();
    const io = new IntersectionObserver((entries) => {
      if (tok !== renderTokenRef.current) return;
      for (const e of entries) {
        const idx = slotsRef.current.findIndex(s => s.div === e.target);
        if (idx < 0) continue;
        const slot = slotsRef.current[idx];
        slot.visible = e.isIntersecting;
        if (e.isIntersecting) {
          void drawPage(idx + 1, tok);
          const pending = settleRef.current;
          if (pending && pending.token === tok) pending.texts.add(idx + 1);
          else void ensureTextLayer(idx + 1, tok);
        } else releaseBitmap(slot);
      }
    }, { root: scrollEl, rootMargin: '800px 0px' });
    ioRef.current = io;
    for (const s of slotsRef.current) io.observe(s.div);
    viewIoRef.current?.disconnect();
    const view = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const slot = slotsRef.current.find(s => s.div === e.target);
        if (slot) slot.onScreen = e.isIntersecting;
      }
    }, { root: scrollEl });
    viewIoRef.current = view;
    for (const s of slotsRef.current) view.observe(s.div);
  };

  // Load a compiled document into the preview. While you type, each recompile
  // hands us a new blob url — but almost always with the SAME page count. In that
  // case we keep the existing page divs and just swap each page's bitmap in place
  // as the fresh one finishes painting (drawPage removes the old canvas only after
  // the new one is ready), so nothing ever blanks: the preview updates without the
  // flash you'd get from rebuilding the DOM. A full teardown (replaceChildren)
  // happens only when the structure really changes — first load, a different page
  // count, or a new page size. Resize/zoom never comes through here at all.
  useEffect(() => {
    const pagesEl = pagesRef.current, scrollEl = scrollRef.current;
    if (!url || !pagesEl || !scrollEl) return;
    const token = ++renderTokenRef.current;
    let prevScroll = scrollEl.scrollTop;
    let prevAnchor = captureAnchor();

    (async () => {
      const arrived = performance.now();
      // Never longer than three seconds, so a long stretch of typing still
      // sees the preview move; and not at all before the first draw has been
      // measured, or for the first document.
      if (!waitingSinceRef.current) waitingSinceRef.current = performance.now();
      const quiet = Math.min(600, drawCostRef.current);
      while (quiet && slotsRef.current.length) {
        const since = performance.now() - lastKeyRef.current;
        if (since >= quiet || performance.now() - waitingSinceRef.current > 3000) break;
        await new Promise(resolve => setTimeout(resolve, Math.max(16, quiet - since)));
        if (token !== renderTokenRef.current) return;
      }
      waitingSinceRef.current = 0;
      if (quiet) { prevScroll = scrollEl.scrollTop; prevAnchor = captureAnchor(); }
      const drawStarted = performance.now();
      let loadedAt = drawStarted;
      const prevSlots = slotsRef.current;
      const prevNaturalW = docCache.current.naturalW;

      let cache = docCache.current;
      if (cache.url !== url || !cache.doc) {
        let loaded;
        try { loaded = await pdfjsLib.getDocument({ url, worker: previewWorker() }).promise; } catch { return; }
        loadedAt = performance.now();
        if (token !== renderTokenRef.current) { try { loaded.destroy(); } catch {} return; }
        let pg;
        try { pg = await loaded.getPage(1); }
        catch { await loaded.destroy().catch(() => {}); return; }
        if (token !== renderTokenRef.current) { await loaded.destroy().catch(() => {}); return; }
        const prevDoc = docCache.current.doc;
        const vp1 = pg.getViewport({ scale: 1 });
        docCache.current = { url, doc: loaded, naturalW: vp1.width };
        pageInfoRef.current = { w: vp1.width, h: vp1.height };
        setPageInfo(pageInfoRef.current);
        // Free the previously-loaded PDF (parsed data + its worker transport) —
        // the document recompiles on every edit, so without this each compile
        // orphans a whole pdf.js document and the memory climbs steadily.
        if (prevDoc && prevDoc !== loaded) { try { prevDoc.destroy(); } catch {} }
        cache = docCache.current;
      }
      const doc = cache.doc;
      const w = liveWRef.current || scrollEl.clientWidth || cache.naturalW;
      const dScale = displayScale(w, zoomFactorRef.current);
      scaleRef.current = { dScale, renderScale: Math.min(dScale * DPR, 5) };
      const displayW = cache.naturalW * dScale;

      // Page-1 aspect sizes the placeholders (Typst pages are usually uniform; a
      // page's true height replaces the estimate once it actually rasterises).
      const aspVp = (await doc.getPage(1)).getViewport({ scale: 1 });
      if (token !== renderTokenRef.current) return;
      const aspect = aspVp.height / aspVp.width;

      // Refresh in place when the shape is unchanged (same page count and page
      // width) — the common case as you type. The old bitmaps stay on screen while
      // each new one rasterises, so there's no blank frame and scroll doesn't move.
      const reusable =
        prevSlots.length === doc.numPages &&
        pagesEl.children.length === doc.numPages &&
        Math.abs(prevNaturalW - cache.naturalW) < 1;

      if (reusable) {
        for (const slot of prevSlots) {
          slot.div.style.width = `${displayW}px`;
          if (!slot.rendered) slot.div.style.height = `${displayW * slot.aspect}px`;
        }
        // The text on these pages belongs to the document we just replaced, so
        // it goes before the observer is attached; attaching one fires it for
        // everything already on screen, which puts the visible layers straight
        // back.
        invalidateTextLayers();
        // Pages left waiting by the compile before this one are still waiting.
        const pending = { token, pages: new Set(settleRef.current?.pages ?? []), texts: new Set<number>() };
        settleRef.current = pending;
        attachObserver(token, scrollEl);
        // Redraw the pages that already hold a bitmap: the ones on screen now,
        // the rest once the preview settles. Pages without one refresh lazily
        // through the observer as they scroll into view.
        // Which pages are on screen comes from an observer rather than from
        // measuring them here: measuring straight after the widths above were
        // set made the browser lay the page out on the spot, inside this task,
        // and on a slow machine that was a stall on every compile.
        const drawing: Promise<void>[] = [];
        for (let i = 0; i < prevSlots.length; i++) {
          if (!prevSlots[i].rendered) continue;
          if (prevSlots[i].onScreen) {
            pending.pages.delete(i + 1);
            drawing.push(drawPage(i + 1, token, true));
          } else pending.pages.add(i + 1);
        }
        // Measured from the document arriving to the visible pages being on
        // screen, and smoothed, so one slow draw does not set the pace.
        void Promise.all(drawing).then(() => {
          if (token !== renderTokenRef.current || !drawing.length) return;
          const now = performance.now();
          const took = now - drawStarted;
          drawCostRef.current = drawCostRef.current ? drawCostRef.current * 0.7 + took * 0.3 : took;
          notePreviewTiming({ wait: drawStarted - arrived, load: loadedAt - drawStarted, draw: now - loadedAt, at: now });
        });
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = setTimeout(settleNow, 700);
        if (restoreInitialView()) requestAnimationFrame(() => reportViewStateRef.current());
        return;
      }

      // Structural change: rebuild the page column, preserving scroll position.
      const slots: Slot[] = [];
      const frag = document.createDocumentFragment();
      for (let i = 1; i <= doc.numPages; i++) {
        const pageDiv = document.createElement('div');
        pageDiv.className = 'pdf-page';
        pageDiv.style.width = `${displayW}px`;
        pageDiv.style.height = `${displayW * aspect}px`;   // placeholder until drawn
        const textDiv = document.createElement('div');
        textDiv.className = 'textLayer';
        textDiv.style.setProperty('--scale-factor', String(dScale));
        pageDiv.appendChild(textDiv);
        frag.appendChild(pageDiv);
        slots.push({ div: pageDiv, textDiv, rendered: false, textRendered: false, visible: false, onScreen: false, aspect, renderRevision: 0, renderTask: null, textTask: null, textBuild: null });
      }
      dropSettle();
      for (const slot of prevSlots) releaseBitmap(slot);
      pagesEl.replaceChildren(frag);
      slotsRef.current = slots;
      // A rebuild also happens when the page size changes, and then every page
      // is a different height and the old offset means nothing — the same
      // problem a resize has. Prefer the anchor; the offset is what's left when
      // the document got shorter than the page we were on.
      if (!restoreInitialView() && !restoreAnchor(prevAnchor)) scrollEl.scrollTop = prevScroll;

      invalidateTextLayers();
      attachObserver(token, scrollEl);
    })();

    return () => {
      renderTokenRef.current++;
      ioRef.current?.disconnect();
      viewIoRef.current?.disconnect();
      for (const slot of slotsRef.current) {
        slot.textTask?.cancel();
        slot.textTask = null;
        slot.textBuild = null;
        slot.renderRevision++;
        slot.renderTask?.cancel();
        slot.renderTask = null;
        slot.rendered = !!slot.div.querySelector('canvas');
      }
    };
  }, [url]);

  // Re-rasterise in place on resize-settle / zoom: no teardown. Update every
  // page's width and text-layer scale, then redraw the already-drawn bitmaps
  // crisply — each new canvas swaps in only when ready, so nothing blanks.
  useEffect(() => {
    const slots = slotsRef.current, w = liveWRef.current;
    // Everything drawn is redrawn at the new size below, waiting pages included.
    // Text still waiting to be laid is laid at the new size instead.
    const waitingText = [...(settleRef.current?.texts ?? [])];
    dropSettle();
    if (!slots.length || !docCache.current.doc || !w) return;
    const token = renderTokenRef.current;
    const dScale = displayScale(w, zoomFactorRef.current);
    scaleRef.current = { dScale, renderScale: Math.min(dScale * DPR, 5) };
    const displayW = docCache.current.naturalW * dScale;
    // This rewrites every page's box, so hold the reading position across it for
    // the same reason the resize itself does.
    const anchor = captureAnchor();
    for (const slot of slots) {
      slot.div.style.width = `${displayW}px`;
      if (!slot.rendered) slot.div.style.height = `${displayW * slot.aspect}px`;
    }
    restoreAnchor(anchor);
    for (let i = 0; i < slots.length; i++) if (slots[i].rendered) drawPage(i + 1, token, true);
    void refreshTextLayers(token).then(() => { for (const i of waitingText) void ensureTextLayer(i, token); });
  }, [rasterTick, zoomFactor]);

  // Word count from the RENDERED document (the PDF's text), not the Typst source —
  // so `#set`, `#import`, function names and markup syntax don't inflate it.
  //
  // Reading every page's text is the most expensive thing this component does —
  // eight and a half seconds on a 228-page document — and it produces one number
  // in a corner of the toolbar. Running it on each compile meant every keystroke
  // paid for it. So it waits for a pause in the typing, and then for a moment
  // when the browser has nothing better to do; a count that arrives a second
  // late is worth nobody's editing being slow. Each new compile cancels the
  // one waiting, so a long stretch of typing does the work once, at the end.
  useEffect(() => {
    if (!url || !onWordCount) return;
    let cancelled = false;
    let running = false;
    let finished = false;
    let idle = 0;
    let timer: ReturnType<typeof setTimeout>;
    let page = 1;
    let words = 0;
    const ric = window.requestIdleCallback?.bind(window);
    const schedule = (delay: number) => {
      clearTimeout(timer);
      if (idle) window.cancelIdleCallback?.(idle);
      timer = setTimeout(() => {
        if (cancelled || document.hidden || finished || running) return;
        if (ric) idle = ric(() => { idle = 0; void countPage(); }, { timeout: 1500 });
        else void countPage();
      }, delay);
    };
    const countPage = async () => {
      if (cancelled || document.hidden || running || finished) return;
      // Never parse a second PDF just to obtain the toolbar's word count.
      const { doc, url: cachedUrl } = docCache.current;
      if (!doc || cachedUrl !== url) { schedule(200); return; }
      running = true;
      try {
        words += await textCacheRef.current.count(doc, page++);
        if (cancelled || docCache.current.doc !== doc) return;
        if (page > doc.numPages) {
          finished = true;
          onWordCount(words);
        }
      } catch { finished = true; /* retain the last complete count */ }
      finally {
        running = false;
        if (!cancelled && !finished) schedule(30);
      }
    };
    const visible = () => { if (!document.hidden) schedule(0); };
    document.addEventListener('visibilitychange', visible);
    schedule(1200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (idle) window.cancelIdleCallback?.(idle);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [url, onWordCount]);

  // Building a page's text costs about as much as drawing it, so none of it
  // happens while you type. But forward sync has to search the whole document,
  // and making it build all of that on the spot turned a jump that used to be
  // instant into a four-second wait on this machine and nearly ten on a slower
  // one. So the pages nobody has looked at are filled in quietly instead: after
  // the typing stops, one page per idle slice, abandoned the moment the next
  // compile arrives. Bound speculative work: a long paper must not build every
  // text layer in the background, especially on software-rendered WebKit.
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    let idle = 0;
    const ric = (window as unknown as { requestIdleCallback?: (cb: (d: { timeRemaining(): number }) => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const cancelIdle = (window as unknown as { cancelIdleCallback?: (h: number) => void }).cancelIdleCallback;
    const fill = async () => {
      if (cancelled || document.hidden) return;
      const token = renderTokenRef.current;
      const pass = textPassRef.current;
      let warmed = 0;
      for (let i = 1; i <= slotsRef.current.length; i++) {
        if (cancelled || document.hidden || warmed >= 8 || token !== renderTokenRef.current || pass !== textPassRef.current) return;
        if (slotsRef.current[i - 1]?.textRendered) continue;
        await buildTextLayer(i, token, pass);
        warmed++;
        // Back to the queue between pages: a keystroke, a scroll or the next
        // compile all get to go first.
        await new Promise<void>(resolve => {
          if (ric) ric(() => resolve(), { timeout: 500 });
          else setTimeout(resolve, 100);
        });
      }
    };
    const timer = setTimeout(() => {
      if (ric) idle = ric(() => { void fill(); }, { timeout: 5000 });
      else void fill();
    }, 2500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (idle && cancelIdle) cancelIdle(idle);
    };
  }, [url]);

  // Destroy the last-held PDF document when the preview unmounts (workspace
  // switch, app close) so it doesn't linger with its worker transport.
  useEffect(() => () => {
    clearTimeout(flashTimer.current);
    dropSettle();
    for (const slot of slotsRef.current) releaseBitmap(slot);
    const d = docCache.current.doc;
    docCache.current = { url: null, doc: null, naturalW: docCache.current.naturalW };
    documentWordIndexRef.current = null;
    pageWordIndexesRef.current.clear();
    if (d) { try { d.destroy(); } catch {} }
  }, []);

  // One page's text as the text layer holds it, with where each character is.
  // pdf.js lays a page's text out as many spans; between two of them a space
  // goes in when a line ends (pdf.js puts a <br> there) or when there is a
  // visible gap, so words on either side of a span boundary are not run together.
  //
  // A letter carrying vowel marks can arrive as a span of its own, out of
  // order: Typst draws the shin of שָׁלוֹם with its two points as one cluster,
  // and pdf.js lists it after the rest of the line, marks first. Such a span —
  // one letter and its marks — is put back where it sits on the page, next to
  // the character it touches, so the word reads whole again. Only such spans:
  // the test is cheap and leaves every other page untouched.
  type Piece = { node: Text; start: number; from: number; length: number };
  const pageText = (textDiv: HTMLElement) => {
    type Item = { node: Text; box: DOMRect; broke: boolean; inserts: { at: number; item: Item }[]; attached: boolean };
    const items: Item[] = [];
    const walker = document.createTreeWalker(textDiv, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let broke = false;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeType === Node.ELEMENT_NODE) { if ((n as Element).tagName === 'BR') broke = true; continue; }
      const node = n as Text;
      if (!node.data) continue;
      const box = node.parentElement?.getBoundingClientRect();
      if (!box) continue;
      items.push({ node, box, broke, inserts: [], attached: false });
      broke = false;
    }
    const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
    const charBoxes = new Map<Item, DOMRect[]>();
    const boxesOf = (item: Item) => {
      let list = charBoxes.get(item);
      if (!list) {
        list = [];
        const r = document.createRange();
        for (let i = 0; i < item.node.data.length; i++) {
          r.setStart(item.node, i); r.setEnd(item.node, i + 1);
          list.push(r.getBoundingClientRect());
        }
        charBoxes.set(item, list);
      }
      return list;
    };
    for (const item of items) {
      // Only a letter that carries marks. A bare one-letter span is usually a
      // maths variable — Typst draws the x of `where $x$ is` on its own — and
      // moving that into the next word would make the text read `wherex`.
      const letters = foldQuery(item.node.data);
      if ([...letters].length !== 1 || item.node.data.length > 8 || !hasMarks(item.node.data)) continue;
      const rtl = RTL.test(item.node.data);
      const h = Math.max(1, item.box.height);
      let best: { host: Item; at: number; d: number } | null = null;
      for (const host of items) {
        if (host === item || host.attached || [...foldQuery(host.node.data)].length < 2) continue;
        const overlap = Math.min(host.box.bottom, item.box.bottom) - Math.max(host.box.top, item.box.top);
        if (overlap < 0.5 * Math.min(h, host.box.height)) continue;
        const boxes = boxesOf(host);
        for (let k = 0; k <= boxes.length; k++) {
          // The letter goes before character k: in right-to-left text that
          // character is just to the letter's left, in left-to-right text just
          // to its right. k at the end means after the last character.
          const ref = boxes[Math.min(k, boxes.length - 1)];
          if (!ref || !ref.width) continue;
          const d = k < boxes.length
            ? (rtl ? Math.abs(ref.right - item.box.left) : Math.abs(ref.left - item.box.right))
            : (rtl ? Math.abs(item.box.right - ref.left) : Math.abs(item.box.left - ref.right));
          // pdf.js stretches each span to its width on the page, so the edges
          // of neighbours drift apart by a few pixels; 0.6 of the line height
          // (8 px at 13 px) covers that without reaching the next word.
          if (d < 0.6 * h && (!best || d < best.d)) best = { host, at: k, d };
        }
      }
      if (best) { best.host.inserts.push({ at: best.at, item }); item.attached = true; }
    }
    let text = '';
    const pieces: Piece[] = [];
    let last: DOMRect | null = null;
    const emit = (node: Text, from: number, length: number) => {
      if (length <= 0) return;
      pieces.push({ node, start: text.length, from, length });
      text += node.data.slice(from, from + length);
    };
    for (const item of items) {
      if (item.attached) continue;
      const box = item.box;
      if (text && !/\s$/.test(text) && !/^\s/.test(item.node.data)) {
        let gap = item.broke;
        if (!gap && last) {
          const h = Math.max(1, Math.min(last.height, box.height));
          const apart = Math.max(box.left - last.right, last.left - box.right);
          gap = Math.abs(box.top - last.top) > h * 0.5 || apart > h * 0.15;
        }
        if (gap) text += ' ';
      }
      let at = 0;
      for (const ins of [...item.inserts].sort((a, b) => a.at - b.at)) {
        emit(item.node, at, ins.at - at);
        emit(ins.item.node, 0, ins.item.node.data.length);
        at = ins.at;
      }
      emit(item.node, at, item.node.data.length - at);
      last = box;
    }
    return { text, pieces };
  };
  // The page rectangles of characters [start, end) of pageText(). Measured
  // piece by piece: a letter put back into its word lives in another span, and
  // one DOM range across the two would run the wrong way.
  const rectsFor = (pieces: Piece[], start: number, end: number) => {
    const out: DOMRect[] = [];
    const r = document.createRange();
    for (const p of pieces) {
      const a = Math.max(start, p.start), b = Math.min(end, p.start + p.length);
      if (a >= b) continue;
      r.setStart(p.node, p.from + (a - p.start));
      r.setEnd(p.node, p.from + (b - p.start));
      for (const box of r.getClientRects()) out.push(box);
    }
    return out;
  };

  const clearFindMarks = () => {
    for (const hit of findRef.current.hits) for (const m of hit.marks) m.remove();
    findRef.current.hits = [];
    findRef.current.index = -1;
  };

  const showHit = (index: number, scroll: boolean) => {
    const f = findRef.current;
    if (!f.hits.length) return;
    const i = ((index % f.hits.length) + f.hits.length) % f.hits.length;
    f.hits[f.index]?.marks.forEach(m => m.classList.remove('current'));
    f.index = i;
    const hit = f.hits[i];
    hit.marks.forEach(m => m.classList.add('current'));
    setFindInfo({ count: f.hits.length, index: i, busy: false });
    const scrollEl = scrollRef.current;
    const mark = hit.marks[0];
    if (!scroll || !scrollEl || !mark) return;
    const box = mark.getBoundingClientRect();
    const view = scrollEl.getBoundingClientRect();
    if (box.top < view.top + 40 || box.bottom > view.bottom - 40) {
      scrollEl.scrollTop += box.top - view.top - view.height / 3;
    }
    if (box.left < view.left || box.right > view.right) {
      scrollEl.scrollLeft += box.left - view.left - view.width / 3;
    }
  };

  const runFind = async (query: string, keep: boolean) => {
    const f = findRef.current;
    const run = ++f.run;
    const was = f.index;
    clearFindMarks();
    if (!foldQuery(query)) { setFindInfo({ count: 0, index: -1, busy: false }); return; }
    setFindInfo(info => ({ ...info, busy: true }));
    const token = renderTokenRef.current;
    await ensureAllTextLayers(token);
    if (run !== f.run || token !== renderTokenRef.current) return;
    const hits: { page: number; marks: HTMLElement[] }[] = [];
    slotsRef.current.forEach((slot, p) => {
      if (!slot.textRendered || hits.length >= 5000) return;
      const { text, pieces } = pageText(slot.textDiv);
      if (!pieces.length) return;
      const found = findAll(text, query, 5000 - hits.length);
      if (!found.length) return;
      let layer = slot.div.querySelector<HTMLDivElement>(':scope > .pdf-find-layer');
      if (!layer) {
        layer = document.createElement('div');
        layer.className = 'pdf-find-layer';
        slot.div.appendChild(layer);
      }
      const origin = slot.div.getBoundingClientRect();
      for (const [start, end] of found) {
        const marks: HTMLElement[] = [];
        for (const r of rectsFor(pieces, start, end)) {
          if (r.width < 0.5 || r.height < 0.5) continue;
          const m = document.createElement('div');
          m.className = 'pdf-find-hit';
          m.style.left = `${r.left - origin.left}px`;
          m.style.top = `${r.top - origin.top}px`;
          m.style.width = `${r.width}px`;
          m.style.height = `${r.height}px`;
          layer.appendChild(m);
          marks.push(m);
        }
        if (marks.length) hits.push({ page: p, marks });
      }
    });
    f.hits = hits;
    if (!hits.length) { setFindInfo({ count: 0, index: -1, busy: false }); return; }
    // A fresh search starts at the first match on or after the page in view;
    // the same search run again after a compile stays on the match it was on.
    let first = 0;
    if (keep && was >= 0) first = Math.min(was, hits.length - 1);
    else {
      const view = scrollRef.current?.getBoundingClientRect();
      const below = view ? hits.findIndex(h => h.marks[0].getBoundingClientRect().bottom >= view.top) : 0;
      first = below < 0 ? 0 : below;
    }
    showHit(first, !keep);
  };
  findAgainRef.current = () => {
    const f = findRef.current;
    clearTimeout(f.timer);
    if (!f.open || !foldQuery(f.query)) return;
    f.timer = setTimeout(() => { void runFind(f.query, true); }, 250);
  };

  const openFind = () => {
    findRef.current.open = true;
    setFindOpen(true);
    requestAnimationFrame(() => { findInputRef.current?.focus(); findInputRef.current?.select(); });
  };
  const closeFind = () => {
    const f = findRef.current;
    f.open = false;
    f.run++;
    clearTimeout(f.timer);
    clearFindMarks();
    setFindOpen(false);
    setFindInfo({ count: 0, index: -1, busy: false });
  };
  const onFindInput = (value: string) => {
    setFindQuery(value);
    const f = findRef.current;
    f.query = value;
    clearTimeout(f.timer);
    f.timer = setTimeout(() => { void runFind(value, false); }, 150);
  };
  const onPreviewKey = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      e.stopPropagation();
      openFind();
    } else if (e.key === 'Escape' && findRef.current.open) {
      e.preventDefault();
      closeFind();
    }
  };

  // Highlight a span for ~1.4s (forward-sync landing flash).
  const flashSpan = (span: HTMLElement) => {
    document.querySelectorAll('.sync-flash-pdf').forEach((e) => e.classList.remove('sync-flash-pdf'));
    span.classList.add('sync-flash-pdf');
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => span.classList.remove('sync-flash-pdf'), 1400);
  };

  // Where, 0..1 down the whole rendered document, does this span sit? Used as a
  // positional prior when the same word appears many times in the source.
  const docFractionOf = (span: HTMLElement): number => {
    const pages = pagesRef.current;
    if (!pages || !pages.offsetHeight) return 0;
    const sr = span.getBoundingClientRect();
    const pr = pages.getBoundingClientRect();
    const y = sr.top - pr.top + sr.height / 2;
    return Math.max(0, Math.min(1, y / pages.offsetHeight));
  };

  // Forward sync (source → PDF): find the cursor-line phrase in the rendered
  // text, scroll it into view and flash it. Returns false if it couldn't be
  // located (so the caller can stay quiet rather than jump somewhere wrong).
  useImperativeHandle(ref, (): PdfHandle => ({
    async revealSource(p: SyncPayload): Promise<boolean> {
      const pages = pagesRef.current;
      if (!pages) return false;
      // The phrase can be on any page, including one that has never been on
      // screen, so this is the caller that pays for the whole document's text —
      // once per compile, and only if sync is actually used.
      await ensureAllTextLayers(renderTokenRef.current);
      if (!pagesRef.current) return false;
      const { words, spans } = wordIndexFor(pages);
      if (!words.length) return false;
      const prior = Math.round(p.docFraction * words.length);
      const res = bestMatch(words, p.words, p.focus, prior, p.repeat);
      if (!res) return false;
      const span = spans[res.index];
      if (!span) return false;
      span.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
      flashSpan(span);
      return true;
    },
    async revealPosition(position): Promise<boolean> {
      const slot = slotsRef.current[position.page - 1];
      const dimensions = pageInfoRef.current;
      if (!slot || !dimensions) return false;
      // One known page — build just that one if it hasn't been on screen.
      await ensureTextLayer(position.page, renderTokenRef.current);
      const pageRect = slot.div.getBoundingClientRect();
      let nearest: { span: HTMLElement; score: number; vertical: number } | null = null;
      for (const span of Array.from(slot.textDiv.querySelectorAll<HTMLElement>('span'))) {
        const rect = span.getBoundingClientRect();
        if (!rect.width && !rect.height) continue;
        const x = (rect.left - pageRect.left + rect.width / 2) / pageRect.width * dimensions.w;
        const y = (rect.top - pageRect.top + rect.height / 2) / pageRect.height * dimensions.h;
        const vertical = Math.abs(y - position.y);
        // Block equation locations use the containing block's left edge rather
        // than the centred glyph x, so vertical distance is authoritative.
        const score = vertical + Math.abs(x - position.x) * 0.04;
        if (!nearest || score < nearest.score) nearest = { span, score, vertical };
      }
      if (nearest && nearest.vertical <= 56) {
        nearest.span.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
        flashSpan(nearest.span);
      } else {
        slot.div.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
      }
      return true;
    },
  }), []);

  // Reverse sync (PDF → source): a double-click selects a word; gather a window
  // of neighbouring words (in reading order) plus a positional prior, and let
  // the editor resolve the exact source location.
  // Which occurrence of the clicked word this is, counted through the whole
  // rendered PDF, and how many there are. When the source holds that word the
  // same number of times, the nth here is the nth there and no amount of
  // identical surrounding text can confuse it. Returns null when the document
  // index is unavailable (not every page is rendered), and the matcher then
  // falls back to context and position as before.
  const repeatOfClickedWord = (
    clickedSpan: HTMLElement,
    spanIndexes: number[],
    focus: number,
  ): { index: number; count: number } | null => {
    const pages = pagesRef.current;
    if (!pages) return null;
    const offsetInSpan = spanIndexes.indexOf(focus);
    if (offsetInSpan < 0) return null;
    const doc = wordIndexFor(pages);
    const inSpan: number[] = [];
    for (let i = 0; i < doc.spans.length; i++) if (doc.spans[i] === clickedSpan) inSpan.push(i);
    const global = inSpan[offsetInSpan];
    if (global === undefined) return null;
    const word = doc.words[global];
    let index = 0;
    let count = 0;
    for (let i = 0; i < doc.words.length; i++) {
      if (doc.words[i] !== word) continue;
      if (i < global) index++;
      count++;
    }
    return { index, count };
  };

  const handleDblClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const sel = window.getSelection();
    const selectedWords = tokenizeRenderedText((sel?.toString() ?? '').trim());
    // The event target is more dependable than selection.anchorNode for a math
    // glyph. WebKit and Chromium can anchor a double-click selection on the text
    // layer container even though the pointer was over a child span.
    const target = event.target instanceof Element ? event.target : null;
    const node = sel?.anchorNode;
    const selectionElement = node && (node.nodeType === 3 ? node.parentElement : node as HTMLElement);
    // pdf.js positions many transparent text runs independently. Browser word
    // selection can bridge two of those runs (especially diagram labels), which
    // paints what looks like a blue page-sized rectangle. We have already read
    // the selected word and anchor; discard the native selection on the next
    // frame while retaining Hilbert's short source-location flash.
    requestAnimationFrame(() => {
      const current = window.getSelection();
      if (current?.anchorNode && pagesRef.current?.contains(current.anchorNode)) current.removeAllRanges();
    });
    const clickedSpan = (target?.closest('.textLayer span') || selectionElement?.closest?.('.textLayer span')) as HTMLElement | null;
    const clickedText = clickedSpan?.textContent || '';
    const mathHint = /[=+−*/^_<>∞∫∬∭∑∏√∂∇α-ωΑ-Ω\u{1D400}-\u{1D7FF}]/u.test(clickedText);
    const layer = (clickedSpan?.closest('.textLayer') || target?.closest('.textLayer')) as HTMLElement | null;
    const pageElement = (clickedSpan?.closest('.pdf-page') || target?.closest('.pdf-page')) as HTMLElement | null;
    const pageIndex = pageElement ? slotsRef.current.findIndex(slot => slot.div === pageElement) : -1;
    const pageRect = pageElement?.getBoundingClientRect();
    const documentPosition = pageInfo && pageRect && pageRect.width > 0 && pageRect.height > 0 && pageIndex >= 0
      ? {
          page: pageIndex + 1,
          x: Math.max(0, Math.min(pageInfo.w, (event.clientX - pageRect.left) / pageRect.width * pageInfo.w)),
          y: Math.max(0, Math.min(pageInfo.h, (event.clientY - pageRect.top) / pageRect.height * pageInfo.h)),
        }
      : undefined;
    // `pageInfo` is the first page's size. Most documents keep one size
    // throughout, but a landscape table or a poster page does not, and a point
    // measured against the wrong size lands somewhere else on the page. So the
    // clicked page is asked for its own size before the click is reported.
    const across = pageRect && pageRect.width > 0 ? Math.max(0, Math.min(1, (event.clientX - pageRect.left) / pageRect.width)) : 0;
    const down = pageRect && pageRect.height > 0 ? Math.max(0, Math.min(1, (event.clientY - pageRect.top) / pageRect.height)) : 0;
    const shownDoc = docCache.current.doc;
    const clickId = ++clicks;
    // The characters the preview draws here: the one the caret falls after and
    // the one it falls before, since the pointer sits between two of them. The
    // backend checks the glyph it resolves against these before trusting that
    // this preview is the one it just laid out.
    // The whole run of text the pointer is over, as pdf.js reads it. The backend
    // compares it with the run it laid out there, which is what tells a current
    // preview from one an edit has already moved on from. A couple of letters
    // would not: swap two paragraphs and the letter under the pointer can still
    // be the same one.
    const shows = (clickedSpan?.textContent || '').slice(0, 400);
    const report = (payload: SyncPayload) => {
      payload = { ...payload, clickId };
      if (!documentPosition || !shownDoc) { onReverseSync(payload); return; }
      const number = documentPosition.page;
      shownDoc.getPage(number)
        .then((page: { getViewport(o: { scale: number }): { width: number; height: number } }) => {
          // A recompile can replace the document while this was being read. The
          // click was on the old one, and its position means nothing on the new.
          if (docCache.current.doc !== shownDoc || clickId !== clicks) return;
          const { width, height } = page.getViewport({ scale: 1 });
          onReverseSync({ ...payload, documentPosition: {
            page: number, x: across * width, y: down * height, width, height, pages: shownDoc.numPages, shows,
          } });
        })
        .catch(() => { if (docCache.current.doc === shownDoc && clickId === clicks) onReverseSync(payload); });
    };
    // The number Typst prints beside a block equation, out at the right margin.
    //
    // Found by looking for the nearest one rather than by asking what sits on
    // the same line as the click, because a formula is taller than a line of
    // prose: a fraction with a superscript in it spans two, and the glyph you
    // click may be well above or below the line the number is on. The distance
    // allowed is measured in the number's own height, which is ordinary text —
    // the clicked glyph's height is not, a superscript being half of one.
    //
    // It has to be the last thing on its own row, or a digit inside the formula
    // would do just as well, and `8` out of `58.8` would send the jump to
    // whichever equation happened to be eighth.
    const equationNumber = (() => {
      if (!clickedSpan || !layer) return null;
      const rect = clickedSpan.getBoundingClientRect();
      const centre = rect.top + rect.height / 2;
      const spans = Array.from(layer.querySelectorAll<HTMLElement>('span'))
        .map(span => ({ span, box: span.getBoundingClientRect(), text: span.textContent?.trim() || '' }))
        .filter(entry => entry.box.width > 0 && entry.text);
      const middle = (box: DOMRect) => box.top + box.height / 2;

      let best: { value: number; distance: number } | null = null;
      for (const entry of spans) {
        const digits = /^\(?(\d{1,4})\)?$/.exec(entry.text);
        if (!digits || entry.box.left < rect.right - 1) continue;
        const rowCentre = middle(entry.box);
        const lastOnItsRow = !spans.some(other =>
          other !== entry
          && other.box.left > entry.box.left
          && Math.abs(middle(other.box) - rowCentre) <= entry.box.height * 0.6);
        if (!lastOnItsRow) continue;
        const distance = Math.abs(rowCentre - centre);
        if (distance > entry.box.height * 1.5) continue;
        if (!best || distance < best.distance) best = { value: Number(digits[1]), distance };
      }
      return best ? best.value : null;
    })();

    const pagesRect = pagesRef.current?.getBoundingClientRect();
    const clickedFraction = pagesRect?.height
      ? Math.max(0, Math.min(1, (event.clientY - pagesRect.top) / pagesRect.height))
      : 0;
    if (!clickedSpan || !layer) {
      if (documentPosition) report({ words: [], focus: 0, docFraction: clickedFraction, documentPosition, mathHint, equationNumber });
      return;
    }

    const { words, spans } = wordIndexFor(layer);
    const spanIndexes = spans.map((span, index) => span === clickedSpan ? index : -1).filter(index => index >= 0);
    // Operators and fraction/radical geometry may have no word token at all.
    // The compiled equation-location resolver can still map their coordinates.
    if (!spanIndexes.length) {
      if (documentPosition) report({ words: [], focus: 0, docFraction: docFractionOf(clickedSpan), documentPosition, mathHint, equationNumber });
      return;
    }
    const selectedWord = selectedWords.find(word => spanIndexes.some(index => words[index] === word)) || selectedWords[0];
    let focus = selectedWord ? spanIndexes.find(index => words[index] === selectedWord) ?? -1 : -1;
    // One pdf.js span can hold a whole phrase, or several formula atoms. If the
    // selection did not name one (notably for operators, and for any click a
    // script rather than a person made), work out which word the pointer is
    // actually over.
    if (focus < 0) focus = wordUnderPointer(clickedSpan, spanIndexes, words, event.clientX, event.clientY);
    if (focus < 0) {
      if (documentPosition) report({ words: [], focus: 0, docFraction: docFractionOf(clickedSpan), documentPosition, mathHint, equationNumber });
      return;
    }
    const from = Math.max(0, focus - 8);
    const to = Math.min(words.length, focus + 9);
    // A double-click can isolate `𝑥` from a span whose full PDF text is `d𝑥`.
    // Preserve the surrounding span tokens but make the selected atom the focus
    // so it aligns with `x` rather than the synthetic combined token `dx`. This
    // edits the outgoing copy: `words` is the retained index for this revision,
    // and writing through it would leave every later click matching against a
    // word this one click happened to select.
    const context = words.slice(from, to);
    if (selectedWord) context[focus - from] = selectedWord;
    report({
      words: context,
      focus: focus - from,
      docFraction: docFractionOf(clickedSpan),
      documentPosition,
      mathHint,
      equationNumber,
      repeat: repeatOfClickedWord(clickedSpan, spanIndexes, focus),
    });
  };

  // Save the currently shown PDF to disk. Works for both the compile preview
  // (a blob: URL) and an opened workspace PDF (an http: URL).
  const downloadPdf = async () => {
    try {
      const a = document.createElement('a');
      a.download = downloadName || 'document.pdf';
      if (url.startsWith('blob:')) {
        // Compile preview: already an in-memory object URL — download it as-is
        // rather than fetching it back into a second blob.
        a.href = url;
        document.body.appendChild(a); a.click(); a.remove();
      } else {
        // Opened workspace PDF (http): copy into a blob first — WKWebView won't
        // honour the download attribute on a plain same-origin link.
        const blob = await (await fetch(url)).blob();
        const objUrl = URL.createObjectURL(blob);
        a.href = objUrl;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
      }
    } catch { /* ignore — nothing to download if the compile hasn't produced a PDF */ }
  };

  const isFit = Math.abs(zoomFactor - 1) < 0.001;
  const curPct = Math.round(zoomFactor * 100);
  const selValue = isFit ? 'fit' : String(curPct);

  return (
    <div className={`pdf-wrap ${dark ? 'pdf-dark' : ''}`} onKeyDown={onPreviewKey}>
      <div className="pdf-toolbar">
        {pageInfo && (
          <span className="pdf-pagesize" title={`Page size of the rendered PDF · ${Math.round(pageInfo.w)} × ${Math.round(pageInfo.h)} pt`}>
            {paperLabel(pageInfo.w, pageInfo.h)}
          </span>
        )}
        <button className={`pdf-btn ${dark ? 'active' : ''}`} onClick={() => setDark(d => {
          const next = !d;
          darkRef.current = next;
          requestAnimationFrame(() => reportViewStateRef.current());
          return next;
        })} title="Toggle dark PDF" style={{ marginRight: 'auto' }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
        </button>
        <button className={`pdf-btn pdf-btn-icon ${findOpen ? 'active' : ''}`} onClick={() => (findOpen ? closeFind() : openFind())}
          title={`Search the PDF (${keys('⌘F')} while the preview has focus)`} aria-label="Search the PDF">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
        </button>
        <button className="pdf-btn" onClick={() => setZoom(Math.max(zoomFactor / 1.15, 0.25))} title="Zoom out">−</button>
        <select className="pdf-zoom-select" value={selValue} title={`Zoom (100% = fit width) — Ctrl/${keys('⌘')} + scroll over the page also zooms`}
          onChange={e => setZoom(e.target.value === 'fit' ? 1 : Number(e.target.value) / 100)}>
          <option value="fit">Fit</option>
          {!PRESETS.includes(curPct) && !isFit && <option value={String(curPct)}>{curPct}%</option>}
          {PRESETS.map(p => <option key={p} value={String(p)}>{p}%</option>)}
        </select>
        <button className="pdf-btn" onClick={() => setZoom(Math.min(zoomFactor * 1.15, 8))} title="Zoom in">+</button>
        <button className={`pdf-btn pdf-btn-icon ${isFit ? 'active' : ''}`} onClick={() => setZoom(1)} title="Fit to page width">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9V5a1 1 0 0 1 1-1h4"></path><path d="M20 9V5a1 1 0 0 0-1-1h-4"></path><path d="M4 15v4a1 1 0 0 0 1 1h4"></path><path d="M20 15v4a1 1 0 0 1-1 1h-4"></path></svg>
        </button>
        <button className="pdf-btn pdf-btn-icon" onClick={downloadPdf} title="Download PDF">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
        </button>
      </div>
      {findOpen && (
        <div className="pdf-find-bar">
          <input ref={findInputRef} dir="auto" value={findQuery} placeholder="Search the PDF" spellCheck={false}
            aria-label="Search the PDF"
            onChange={e => onFindInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); showHit(findRef.current.index + (e.shiftKey ? -1 : 1), true); }
              else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFind(); }
            }} />
          <span className="pdf-find-count" aria-live="polite">
            {findInfo.busy ? '…' : !foldQuery(findQuery) ? '' : findInfo.count ? `${findInfo.index + 1} of ${findInfo.count}` : 'No matches'}
          </span>
          <button className="pdf-btn" disabled={!findInfo.count} onClick={() => showHit(findRef.current.index - 1, true)} title="Previous match (⇧Enter)" aria-label="Previous match">↑</button>
          <button className="pdf-btn" disabled={!findInfo.count} onClick={() => showHit(findRef.current.index + 1, true)} title="Next match (Enter)" aria-label="Next match">↓</button>
          <button className="pdf-btn" onClick={closeFind} title="Close (Esc)" aria-label="Close search">×</button>
        </div>
      )}
      <div className="pdf-scroll" ref={scrollRef} onDoubleClick={handleDblClick} tabIndex={-1}
        onPointerMove={() => { if (settleRef.current) settleNow(); }} onPointerDown={settleNow} title={`Double-click a word to jump to it in the source · Ctrl/${keys('⌘')} + scroll to zoom`}>
        <div className="pdf-pages" ref={pagesRef} />
      </div>
    </div>
  );
}

export default memo(forwardRef(PdfPreview));
