import { BrowserWindow } from 'electron'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const FOOTER = `<div style="width:100%;font-size:8px;text-align:center;color:#888">
  <span class="pageNumber"></span></div>`

/** Prints a web page to PDF in a hidden window without scripts. */
export async function printPage(html: string): Promise<Uint8Array> {
  const folder = await mkdtemp(join(tmpdir(), 'whylight-report-'))
  const window = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, javascript: false }
  })
  try {
    const path = join(folder, 'report.html')
    await writeFile(path, html)
    await window.loadFile(path)
    return await window.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: FOOTER
    })
  } finally {
    window.destroy()
    await rm(folder, { recursive: true, force: true })
  }
}
