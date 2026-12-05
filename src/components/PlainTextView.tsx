// Issue #57: a plain text view of the open file that Grammarly (and other
// writing tools) can read and correct.
//
// The code editor draws its text itself and keeps only a few lines in its hidden
// input box, so a tool that reads text fields — Grammarly Desktop through the
// system's accessibility interface, the Grammarly browser extension when Hilbert
// runs in a browser — sees almost nothing. This puts an ordinary <textarea> over
// the editor, holding the whole file.
//
// The code editor stays underneath, and stays the one place the file changes:
// every edit here is applied to its document as the smallest replacement, so
// saving, compiling, history, undo and a shared session all work as before, and
// an edit arriving from anywhere else (a collaborator, a reload, a toolbar
// button) is copied back here without moving the caret. The caret is mirrored
// into the code editor, so toolbar buttons insert where you are typing.
import { useEffect, useRef } from 'react';

interface Props {
  editor: any;              // the Monaco editor under this view
  model: any;               // the document of the open file
  fontSize: number;
  dir: 'ltr' | 'rtl' | 'auto';
  onClose(): void;
}

// The changed middle of two strings, never splitting a surrogate pair.
function changedSpan(a: string, b: string) {
  const limit = Math.min(a.length, b.length);
  let head = 0;
  while (head < limit && a.charCodeAt(head) === b.charCodeAt(head)) head++;
  if (head > 0 && head < limit && a.charCodeAt(head - 1) >= 0xd800 && a.charCodeAt(head - 1) <= 0xdbff) head--;
  let tail = 0;
  while (tail < limit - head && a.charCodeAt(a.length - 1 - tail) === b.charCodeAt(b.length - 1 - tail)) tail++;
  if (tail > 0 && a.charCodeAt(a.length - tail) >= 0xdc00 && a.charCodeAt(a.length - tail) <= 0xdfff) tail--;
  return { start: head, oldEnd: a.length - tail, newEnd: b.length - tail };
}

// Where an offset lands after [start, oldEnd) became [start, newEnd).
function carry(offset: number, s: { start: number; oldEnd: number; newEnd: number }) {
  if (offset <= s.start) return offset;
  if (offset >= s.oldEnd) return offset + (s.newEnd - s.oldEnd);
  return s.newEnd;
}

// Where the caret at `offset` sits, in pixels from the top of the box: the text
// before it laid out in a copy with the box's own width and font.
function caretTop(box: HTMLTextAreaElement, offset: number): number {
  const style = getComputedStyle(box);
  const copy = document.createElement('div');
  for (const key of ['fontFamily', 'fontSize', 'lineHeight', 'letterSpacing', 'padding', 'tabSize', 'whiteSpace', 'overflowWrap', 'wordBreak', 'boxSizing', 'direction'] as const) {
    (copy.style as any)[key] = (style as any)[key];
  }
  copy.style.position = 'absolute';
  copy.style.visibility = 'hidden';
  copy.style.width = `${box.clientWidth}px`;
  copy.textContent = box.value.slice(0, offset);
  const mark = document.createElement('span');
  mark.textContent = '\u200b';
  copy.appendChild(mark);
  box.parentElement!.appendChild(copy);
  const top = mark.offsetTop;
  copy.remove();
  return top;
}

export default function PlainTextView({ editor, model, fontSize, dir, onClose }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // The text both sides agreed on last. Anything in the box that differs from it
  // is an edit made here; anything in the document that differs is an edit made
  // elsewhere.
  const synced = useRef('');
  const applying = useRef(false);

  useEffect(() => {
    const box = area.current;
    const pane = scroller.current;
    if (!box || !pane || !model) return;
    // The box is as tall as its text and the pane around it scrolls, the way a
    // note or a mail is laid out. Grammarly puts its button at the bottom right
    // of the text field, so it sits just under the writing instead of at the
    // bottom of the window.
    const fit = () => {
      const keep = pane.scrollTop;
      box.style.height = 'auto';
      box.style.height = `${box.scrollHeight}px`;
      pane.scrollTop = keep;
    };
    const eol = () => model.getEOL?.() ?? '\n';
    // A textarea only ever holds \n. A file with Windows line endings is shown
    // with \n here and converted back on the way into the document.
    const docText = () => { const t = model.getValue(); return eol() === '\n' ? t : t.split(eol()).join('\n'); };
    synced.current = docText();
    box.value = synced.current;
    fit();
    const pos = editor?.getPosition?.();
    let at = 0;
    if (pos) {
      at = Math.min(box.value.length, model.getOffsetAt(pos) - (eol() === '\n' ? 0 : (pos.lineNumber - 1) * (eol().length - 1)));
      box.setSelectionRange(at, at);
    }
    box.focus({ preventScroll: true });
    // Open at the line the code editor was on.
    pane.scrollTop = Math.max(0, box.offsetTop + caretTop(box, at) - pane.clientHeight / 3);
    // A narrower or wider pane rewraps the text, and changes its height.
    const resize = new ResizeObserver(fit);
    resize.observe(pane);

    // Edits made in the box go into the document.
    const push = () => {
      const now = box.value;
      if (now === synced.current || model.isDisposed?.()) return;
      const before = synced.current;
      const span = changedSpan(before, now);
      // Offsets in the box count \n as one character; the document may use \r\n.
      const toDoc = (offset: number) => {
        if (eol() === '\n') return offset;
        let lines = 0;
        for (let i = before.indexOf('\n'); i >= 0 && i < offset; i = before.indexOf('\n', i + 1)) lines++;
        return offset + lines * (eol().length - 1);
      };
      const from = model.getPositionAt(toDoc(span.start));
      const to = model.getPositionAt(toDoc(span.oldEnd));
      const text = now.slice(span.start, span.newEnd).split('\n').join(eol());
      applying.current = true;
      try {
        if (editor && editor.getModel() === model) {
          editor.executeEdits('plain-text-view', [{
            range: { startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: to.lineNumber, endColumn: to.column },
            text,
            forceMoveMarkers: true,
          }]);
        } else {
          model.pushEditOperations([], [{
            range: { startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: to.lineNumber, endColumn: to.column },
            text,
          }], () => null);
        }
      } finally {
        applying.current = false;
      }
      synced.current = now;
    };

    // Edits made elsewhere come into the box, carrying the caret along.
    const pull = () => {
      if (applying.current) return;
      const next = docText();
      if (next === synced.current) return;
      // An edit here that never announced itself (see the poll below) and an
      // edit from elsewhere at the same moment: the document wins, since its
      // positions are the ones the other edit was made against.
      const span = changedSpan(box.value, next);
      const a = carry(box.selectionStart, span);
      const b = carry(box.selectionEnd, span);
      const scroll = pane.scrollTop;
      box.value = next;
      synced.current = next;
      box.setSelectionRange(a, b);
      fit();
      pane.scrollTop = scroll;
    };

    // The caret, mirrored into the code editor (for toolbar buttons and the
    // preview's "Find in PDF").
    const mirrorCaret = () => {
      if (!editor || editor.getModel() !== model) return;
      const toPos = (offset: number) => {
        const before = box.value.slice(0, offset);
        const line = (before.match(/\n/g)?.length ?? 0) + 1;
        const column = offset - (before.lastIndexOf('\n') + 1) + 1;
        return { lineNumber: line, column };
      };
      const s = toPos(box.selectionStart);
      const e = toPos(box.selectionEnd);
      try { editor.setSelection({ startLineNumber: s.lineNumber, startColumn: s.column, endLineNumber: e.lineNumber, endColumn: e.column }); } catch { /* model changed */ }
    };
    let caretTimer: ReturnType<typeof setTimeout> | null = null;
    const caretLater = () => { if (caretTimer) clearTimeout(caretTimer); caretTimer = setTimeout(mirrorCaret, 120); };

    const onInput = () => { push(); fit(); caretLater(); };
    box.addEventListener('input', onInput);
    box.addEventListener('change', push);
    box.addEventListener('blur', push);
    box.addEventListener('select', caretLater);
    box.addEventListener('keyup', caretLater);
    box.addEventListener('mouseup', caretLater);
    const sub = model.onDidChangeContent(pull);
    // Some writing tools set a text field's value through the accessibility
    // interface without the page seeing an input event. A cheap comparison now
    // and then catches those corrections.
    const poll = setInterval(() => { if (box.value !== synced.current) { push(); fit(); } }, 700);
    // A click on the empty part of the pane, below the text, goes to the end.
    const toEnd = (e: MouseEvent) => {
      if (e.target !== pane) return;
      e.preventDefault();
      box.focus();
      box.setSelectionRange(box.value.length, box.value.length);
    };
    pane.addEventListener('mousedown', toEnd);
    return () => {
      push();
      resize.disconnect();
      pane.removeEventListener('mousedown', toEnd);
      clearInterval(poll);
      if (caretTimer) clearTimeout(caretTimer);
      sub.dispose();
      box.removeEventListener('input', onInput);
      box.removeEventListener('change', push);
      box.removeEventListener('blur', push);
      box.removeEventListener('select', caretLater);
      box.removeEventListener('keyup', caretLater);
      box.removeEventListener('mouseup', caretLater);
    };
  }, [editor, model]);

  return (
    <div className="plain-text-view">
      <div className="plain-text-bar">
        <span>Plain text view: Grammarly and other writing tools can read and correct this.</span>
        <button onClick={onClose} title="View → Plain Text View">Back to the code editor</button>
      </div>
      <div className="plain-text-scroll" ref={scroller}>
        <textarea
          ref={area}
          rows={1}
          aria-label="Document text"
          dir={dir}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          style={{ fontSize }}
        />
      </div>
    </div>
  );
}
