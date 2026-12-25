import { plainText } from '../metadata/normalize'

/** Turns the HTML of a Zotero note into the plain paragraphs and lists of a Whylight note. */
export function noteText(html: string): string {
  return html
    .replace(/(<\/p>\s*)?<\/li>\s*/gi, '')
    .replace(/<li[^>]*>\s*(<p[^>]*>)?/gi, '\n- ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|h[1-6]|blockquote|ul|ol|pre|div)>/gi, '\n\n')
    .split('\n')
    .map((line) => plainText(line) ?? '')
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
