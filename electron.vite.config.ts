import { defineConfig } from 'electron-vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { viteStaticCopy } from 'vite-plugin-static-copy'

// pdf.js loads these at runtime: character maps, standard fonts, wasm decoders
// (JPEG 2000 / JBIG2, common in scanned papers) and ICC colour profiles.
const pdfjsAssets = ['cmaps', 'standard_fonts', 'wasm', 'iccs'].map((dir) => ({
  // Relative to the renderer root (src/renderer).
  src: `../../node_modules/pdfjs-dist/${dir}/*`,
  dest: `pdfjs/${dir}`,
  rename: { stripBase: true as const }
}))

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    plugins: [svelte(), viteStaticCopy({ targets: pdfjsAssets })]
  }
})
