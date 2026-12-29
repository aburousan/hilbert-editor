// Serve Monaco from our own bundle instead of the jsdelivr CDN that
// @monaco-editor/react falls back to. Without this the editor pane needs an
// internet connection the first time it loads — unacceptable for an offline
// desktop app. Importing this module once (from main.tsx) is enough.
// The editor and every editor feature (find, suggest, context menu, ...) but
// none of the TS/CSS/HTML/JSON language services or basic-languages packs —
// Typst is our own registered language, so those would be megabytes of dead
// weight (and dead worker bundles) in the app. Since Monaco 0.56 these are two
// entry points; before, the single edcore.main.js.
import * as monaco from 'monaco-editor/editor';
import 'monaco-editor/features/register.all';
import editorWorker from 'monaco-editor/editor/editor.worker?worker';
import { loader } from '@monaco-editor/react';

// Typst is a custom language, so the plain editor worker covers everything we
// use (no TS/CSS/HTML/JSON language services needed).
self.MonacoEnvironment = { getWorker: () => new editorWorker() };

loader.config({ monaco });
