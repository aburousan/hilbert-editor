import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],

  resolve: {
    alias: [
      // Monaco 0.56 stopped exporting its esm/vs/... files, but y-monaco still
      // imports esm/vs/editor/editor.api.js. Point that path at the file itself,
      // the same module monacoLocal.ts loads through monaco-editor/editor, so
      // there is still only one Monaco.
      { find: /^monaco-editor\/esm\/vs\/(.*)$/, replacement: fileURLToPath(new URL('./node_modules/monaco-editor/esm/vs/$1', import.meta.url)) },
    ],
  },

  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },

  // The dev-server dep optimizer mangles monaco's split entry points
  // (monaco-editor/editor + features); serve them as plain ESM instead. The
  // production build bundles them normally.
  optimizeDeps: {
    exclude: ['monaco-editor'],
  },

  build: {
    chunkSizeWarningLimit: 6000,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Monaco is bundled locally (see src/monacoLocal.ts) so the editor
            // works with no internet; keep it in its own chunk.
            { name: 'monaco', test: /node_modules[\\/]monaco-editor/ },
            { name: 'pdfjs', test: /node_modules[\\/]pdfjs-dist/ },
          ],
        },
      },
    },
  },

  server: {
    hmr: {
      overlay: false
    }
  }
})
