// Draws build/icon.svg as the PNGs that Windows and the installer use.
// Usage: npx electron scripts/make-icon.mjs
import { app, BrowserWindow } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'

const SIZES = { 'build/icon.png': 1024, 'resources/icon.png': 256 }

async function draw() {
  const window = new BrowserWindow({ show: false })
  await window.loadURL('data:text/html,<title>Icon</title>')
  const svg = readFileSync('build/icon.svg').toString('base64')
  for (const [path, size] of Object.entries(SIZES)) {
    const png = await window.webContents.executeJavaScript(`
      (async () => {
        const image = new Image(${size}, ${size})
        image.src = 'data:image/svg+xml;base64,${svg}'
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = ${size}
        canvas.getContext('2d').drawImage(image, 0, 0, ${size}, ${size})
        return canvas.toDataURL('image/png').split(',')[1]
      })()`)
    writeFileSync(path, Buffer.from(png, 'base64'))
  }
}

// Not awaited: Electron is only ready after this module has loaded.
app
  .whenReady()
  .then(draw)
  .catch((error) => console.error(error))
  .finally(() => app.quit())
