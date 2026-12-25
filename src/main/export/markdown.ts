import { marked } from 'marked'

/** Text the user or a paper wrote, so its symbols show instead of formatting the document. */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/[\\`*_[\]<>#|~&]/g, '\\$&')
    .replace(/^(\s*)([-+])/gm, '$1\\$2')
    .replace(/^(\s*\d+)([.)])/gm, '$1\\$2')
}

const STYLE = `
  body { margin: 0; padding: 24px 28px; color: #26241f; background: #fff;
    font: 11pt/1.55 Charter, 'Sitka Text', Georgia, serif; }
  h1 { margin: 0 0 6pt; font-size: 20pt; line-height: 1.25; }
  h2 { margin: 20pt 0 6pt; padding-bottom: 3pt; border-bottom: 1px solid #d8d2c4; font-size: 13pt; }
  h1, h2, h3 { break-after: avoid; }
  li { margin-bottom: 8pt; break-inside: avoid; }
  blockquote { margin: 3pt 0 0; padding-left: 10pt; border-left: 3px solid #d8b981; color: #5c574b; }
  p { margin: 0 0 6pt; }
  a { color: #96590b; }
  @page { margin: 20mm 18mm; }
  @media print { body { padding: 0; } }`

/** The page may run nothing and load nothing, so no text in it can do harm. */
const POLICY = `default-src 'none'; style-src 'unsafe-inline'`

export function markdownToPage(markdown: string): string {
  const body = marked.parse(markdown, { async: false, gfm: true, breaks: true })
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<style>${STYLE}</style></head><body>${body}</body></html>`
}
