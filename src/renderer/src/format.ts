const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const DATE_TIME = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export const formatDate = (iso: string): string => DATE.format(new Date(iso))
export const formatDateTime = (iso: string): string => DATE_TIME.format(new Date(iso))

export function formatAuthors(authors: readonly string[]): string {
  if (authors.length <= 2) return authors.join(' and ')
  return `${authors[0]} and ${authors.length - 1} others`
}
