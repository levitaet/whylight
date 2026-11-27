<script lang="ts">
  // SPIKE-02: pdf.js text layer and selection prototype. Throwaway code.
  // pdf.js renders pages imperatively into a container Svelte never touches, so DOM calls are fine here.
  /* eslint-disable svelte/no-dom-manipulating */
  import {
    getDocument,
    GlobalWorkerOptions,
    TextLayer,
    type PDFDocumentLoadingTask,
    type PDFDocumentProxy
  } from 'pdfjs-dist'
  import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
  import 'pdfjs-dist/web/pdf_viewer.css'
  import {
    buildPageText,
    sameText,
    selectionToSelectors,
    type PageModel,
    type PageSelector
  } from './selection'

  GlobalWorkerOptions.workerSrc = workerUrl
  const asset = (dir: string): string => new URL(`pdfjs/${dir}/`, document.baseURI).href

  interface LogEntry {
    id: number
    browserText: string
    match: boolean
    selectors: PageSelector[]
  }

  let pagesEl: HTMLDivElement
  let pages: PageModel[] = []
  let loadingTask: PDFDocumentLoadingTask | null = null
  let doc: PDFDocumentProxy | null = null
  let fileName = $state('')
  let status = $state('Open a PDF to start.')
  let scale = $state(1.5)
  let log = $state<LogEntry[]>([])
  let nextId = 1

  async function openFile(file: File): Promise<void> {
    fileName = file.name
    status = 'Loading…'
    log = []
    await loadingTask?.destroy()
    const t0 = performance.now()
    loadingTask = getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      cMapUrl: asset('cmaps'),
      cMapPacked: true,
      standardFontDataUrl: asset('standard_fonts'),
      wasmUrl: asset('wasm'),
      iccUrl: asset('iccs')
    })
    doc = await loadingTask.promise
    await renderAll()
    status = `${doc.numPages} pages rendered in ${Math.round(performance.now() - t0)} ms.`
  }

  async function renderAll(): Promise<void> {
    if (!doc) return
    pagesEl.replaceChildren()
    pages = []
    const noText: number[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const viewport = page.getViewport({ scale })

      const el = document.createElement('div')
      el.className = 'page'
      el.dataset.page = String(n)
      el.style.width = `${viewport.width}px`
      el.style.height = `${viewport.height}px`
      el.style.setProperty('--total-scale-factor', String(scale))
      el.style.setProperty('--scale-factor', String(scale))
      el.style.setProperty('--user-unit', '1')

      const dpr = window.devicePixelRatio || 1
      const canvas = document.createElement('canvas')
      canvas.width = Math.floor(viewport.width * dpr)
      canvas.height = Math.floor(viewport.height * dpr)
      canvas.style.width = `${viewport.width}px`
      canvas.style.height = `${viewport.height}px`
      el.append(canvas)

      const textLayerEl = document.createElement('div')
      textLayerEl.className = 'textLayer'
      el.append(textLayerEl)
      pagesEl.append(el)

      await page.render({
        canvas,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined
      }).promise

      const textContent = await page.getTextContent()
      const items = textContent.items
        .filter((i) => 'str' in i)
        .map((i) => ({ str: i.str, hasEOL: i.hasEOL }))
      const textLayer = new TextLayer({
        textContentSource: textContent,
        container: textLayerEl,
        viewport
      })
      await textLayer.render()
      if (items.length === 0) noText.push(n)

      const { text, itemStart } = buildPageText(items)
      pages.push({
        pageNumber: n,
        el,
        textLayerEl,
        viewport,
        textDivs: textLayer.textDivs,
        items,
        itemStart,
        text
      })
    }
    if (noText.length) console.warn('[spike] pages without a text layer (scanned?):', noText)
  }

  function onMouseUp(): void {
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed) return
    const selectors = selectionToSelectors(sel, pages)
    if (selectors.length === 0) return
    const browserText = sel.toString()
    const entry: LogEntry = {
      id: nextId++,
      browserText,
      match: sameText(selectors.map((s) => s.exact).join(''), browserText),
      selectors
    }
    console.log('[spike] selection', JSON.stringify(entry, null, 2))
    log = [entry, ...log]
    paint(entry)
    sel.removeAllRanges()
  }

  /** Repaint a highlight from its stored PDF-space rects only (tests the geometry round trip). */
  function paint(entry: LogEntry): void {
    for (const s of entry.selectors) {
      const page = pages.find((p) => p.pageNumber === s.page)
      if (!page) continue
      for (const [x0, y0, x1, y1] of s.rects) {
        const [a, b] = page.viewport.convertToViewportPoint(x0, y0)
        const [c, d] = page.viewport.convertToViewportPoint(x1, y1)
        const box = document.createElement('div')
        box.className = 'hl'
        box.dataset.id = String(entry.id)
        box.style.left = `${Math.min(a, c)}px`
        box.style.top = `${Math.min(b, d)}px`
        box.style.width = `${Math.abs(c - a)}px`
        box.style.height = `${Math.abs(d - b)}px`
        page.el.append(box)
      }
    }
  }

  async function rerender(): Promise<void> {
    if (!doc) return
    await renderAll()
    for (const entry of [...log].reverse()) paint(entry)
    status = `Re-rendered at ${scale}×. Highlights repainted from stored PDF coordinates.`
  }

  function copyLog(): void {
    const report = {
      file: fileName,
      scale,
      pages: pages.length,
      pagesWithoutText: pages.filter((p) => p.items.length === 0).map((p) => p.pageNumber),
      selections: log
    }
    navigator.clipboard.writeText(JSON.stringify(report, null, 2))
    status = 'Log copied to clipboard.'
  }

  // SPIKE-03: ask the main process to open a DB in AppData and run an FTS5 query.
  async function checkSqlite(): Promise<void> {
    const r = await window.electron.ipcRenderer.invoke('spike:sqlite')
    status = r.ok
      ? `SQLite ${r.sqliteVersion} OK · FTS5 hits: ${r.fts5Hits.length} · ${r.dbPath}`
      : `SQLite FAILED: ${r.error ?? 'unexpected hits'} · ${r.dbPath}`
  }

  function onDrop(e: DragEvent): void {
    e.preventDefault()
    const file = e.dataTransfer?.files[0]
    if (file) openFile(file)
  }

  // Dev only: ?pdf=<url> loads a PDF without the file picker (used for automated checks).
  const pdfParam = new URLSearchParams(location.search).get('pdf')
  if (import.meta.env.DEV && pdfParam) {
    fetch(pdfParam)
      .then((r) => r.blob())
      .then((b) => openFile(new File([b], pdfParam.split('/').pop() ?? 'test.pdf')))
  }

  // Dev only: expose state for automated checks from DevTools.
  if (import.meta.env.DEV) {
    Object.assign(window, { __spike: { pages: () => pages, log: () => log } })
  }
</script>

<div class="spike" role="application" ondragover={(e) => e.preventDefault()} ondrop={onDrop}>
  <header>
    <strong>SPIKE-02 · pdf.js selection</strong>
    <input
      type="file"
      accept="application/pdf"
      onchange={(e) => {
        const f = e.currentTarget.files?.[0]
        if (f) openFile(f)
      }}
    />
    <label>
      Zoom
      <select bind:value={scale} onchange={rerender}>
        <option value={1}>100%</option>
        <option value={1.5}>150%</option>
        <option value={2}>200%</option>
      </select>
    </label>
    <button onclick={copyLog} disabled={log.length === 0}>Copy log</button>
    <button onclick={checkSqlite} disabled={!window.electron}>SQLite check</button>
    <span class="status">{status}</span>
  </header>

  <main>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="pages" bind:this={pagesEl} onmouseup={onMouseUp}></div>

    <aside>
      <p class="hint">
        Select text. Each selection is logged and repainted in yellow from its stored PDF rects.
      </p>
      {#each log as entry (entry.id)}
        <article class:bad={!entry.match}>
          <div class="head">
            #{entry.id}
            {entry.match ? '✓ offsets match selection' : '✗ offsets differ from selection'}
          </div>
          {#each entry.selectors as s (s.page)}
            <div class="sel">
              <div>p.{s.page} · chars {s.start}–{s.end} · {s.rects.length} rects</div>
              <q
                ><span class="ctx">{s.prefix}</span><mark>{s.exact}</mark><span class="ctx"
                  >{s.suffix}</span
                ></q
              >
            </div>
          {/each}
          {#if !entry.match}
            <div class="sel">Browser: <q>{entry.browserText}</q></div>
          {/if}
        </article>
      {/each}
    </aside>
  </main>
</div>

<style>
  .spike {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    background: #2b2b2b;
    color: #eee;
    font:
      13px/1.4 system-ui,
      sans-serif;
    text-align: left;
  }
  header {
    display: flex;
    gap: 12px;
    align-items: center;
    padding: 8px 12px;
    background: #1e1e1e;
    border-bottom: 1px solid #444;
  }
  .status {
    color: #aaa;
  }
  main {
    flex: 1;
    display: flex;
    min-height: 0;
  }
  .pages {
    flex: 1;
    overflow: auto;
    padding: 16px;
  }
  .pages :global(.page) {
    position: relative;
    margin: 0 auto 16px;
    background: white;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.5);
  }
  .pages :global(.page canvas) {
    display: block;
  }
  .pages :global(.hl) {
    position: absolute;
    background: rgb(255 220 0 / 0.4);
    mix-blend-mode: multiply;
    pointer-events: none;
    z-index: 2;
  }
  aside {
    width: 360px;
    overflow: auto;
    padding: 12px;
    border-left: 1px solid #444;
    background: #222;
  }
  .hint {
    color: #999;
    margin-top: 0;
  }
  article {
    border: 1px solid #3a6;
    border-radius: 4px;
    padding: 8px;
    margin-bottom: 8px;
  }
  article.bad {
    border-color: #c44;
  }
  .head {
    font-weight: 600;
    margin-bottom: 4px;
  }
  .sel {
    margin-top: 4px;
    word-break: break-word;
  }
  .ctx {
    color: #888;
  }
  mark {
    background: #665c00;
    color: #fff;
  }
</style>
