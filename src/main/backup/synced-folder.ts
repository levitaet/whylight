/** Folder names that sync apps create, also in Spanish. */
const SERVICES: [RegExp, string][] = [
  [/^onedrive( - .+)?$/i, 'OneDrive'],
  [/^(google drive|my drive|mi unidad)$/i, 'Google Drive'],
  [/^dropbox( \(.+\))?$/i, 'Dropbox'],
  [/^icloud ?drive$/i, 'iCloud Drive'],
  [/^nextcloud$/i, 'Nextcloud']
]

/** Which service syncs a folder, judged by its path. Null when none seems to. */
export function syncServiceOf(path: string): string | null {
  const parts = path.split(/[\\/]/)
  return SERVICES.find(([name]) => parts.some((part) => name.test(part)))?.[1] ?? null
}
