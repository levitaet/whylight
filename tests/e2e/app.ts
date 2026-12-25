import {
  _electron,
  expect,
  test as base,
  type ElectronApplication,
  type Page,
  type TestInfo
} from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

export interface RunningApp {
  app: ElectronApplication
  page: Page
  folder: string
}

type Launch = (folder?: string) => Promise<RunningApp>

/** `launch` starts the built app on a throwaway library. Pass a folder to reopen an earlier one. */
export const test = base.extend<{ launch: Launch }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright requires this form
  launch: async ({}, use, testInfo) => {
    const started: RunningApp[] = []
    const pageErrors: Error[] = []
    await use(async (folder) => {
      const running = await launchApp(folder)
      started.push(running)
      running.page.on('pageerror', (error) => pageErrors.push(error))
      return running
    })
    if (testInfo.status !== testInfo.expectedStatus) await savePages(started, testInfo)
    // Closes whatever a failed test left open. Closing twice is harmless.
    for (const { app } of started) await app.close().catch(() => {})
    expect(pageErrors).toEqual([])
  }
})

/** What the app showed when a test failed. CI keeps it with the run. */
async function savePages(started: readonly RunningApp[], testInfo: TestInfo): Promise<void> {
  for (const [index, { page }] of started.entries()) {
    if (page.isClosed()) continue
    await page.screenshot({ path: testInfo.outputPath(`app-${index + 1}.png`) }).catch(() => {})
    const content = await page.locator('body').ariaSnapshot().catch(String)
    await writeFile(testInfo.outputPath(`app-${index + 1}.yml`), content)
  }
}

async function launchApp(existing?: string): Promise<RunningApp> {
  const folder = existing ?? mkdtempSync(join(tmpdir(), 'whylight-e2e-'))
  const env = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)
  )
  // Set in some terminals, and it would start Electron as plain Node.
  delete env['ELECTRON_RUN_AS_NODE']
  // The packaged app, to test what users install. Without it, the build in `out` runs.
  const packaged = process.env['WHYLIGHT_EXECUTABLE']
  const app = await _electron.launch({
    ...(packaged && { executablePath: resolve(packaged) }),
    args: [
      ...(packaged ? [] : ['.']),
      `--user-data-dir=${join(folder, 'electron')}`,
      // Tests never reach the internet: every address fails to resolve.
      '--host-resolver-rules=MAP * ~NOTFOUND'
    ],
    env: {
      ...env,
      WHYLIGHT_DATA_DIR: join(folder, 'data'),
      WHYLIGHT_LIBRARY_DIR: join(folder, 'library')
    }
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(10_000)
  if (!existing) await page.getByRole('button', { name: 'Start reading' }).click()
  return { app, page, folder }
}

/** Answers requests to the metadata sources. The first key found in the URL decides; others fail. */
export async function answerRequests(
  app: ElectronApplication,
  answers: Record<string, string>
): Promise<void> {
  await app.evaluate(({ net }, bodies) => {
    net.fetch = async (url) => {
      const key = Object.keys(bodies).find((part) => String(url).includes(part))
      if (!key) throw new Error('No connection')
      return new Response(bodies[key])
    }
  }, answers)
}

/** Answers the next "open file" dialogs, which Playwright can't click. */
export async function chooseFiles(app: ElectronApplication, ...filePaths: string[]): Promise<void> {
  await app.evaluate(({ dialog }, paths) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths })
  }, filePaths)
}

/** Answers the next "save as" dialogs. */
export async function chooseTarget(app: ElectronApplication, filePath: string): Promise<void> {
  await app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
  }, filePath)
}

export async function importPapers(
  { app, page }: RunningApp,
  ...filePaths: string[]
): Promise<void> {
  await chooseFiles(app, ...filePaths)
  await page.getByRole('button', { name: 'Add papers' }).click()
}

const DRAG_ATTEMPTS = 3

/** Selects from the start of one text to the end of another, like dragging over them. */
export async function selectText(page: Page, from: string, to = from): Promise<void> {
  const start = await edgeOf(page, from, 'start')
  const end = await edgeOf(page, to, 'end')
  for (let attempt = 1; attempt <= DRAG_ATTEMPTS; attempt++) {
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2, { steps: 4 })
    await page.mouse.move(end.x, end.y, { steps: 4 })
    // On CI, Chromium sometimes stops extending the selection although every move arrives. The app
    // does nothing at that point, so the drag is repeated instead of failing the test.
    const isWhole = await page.evaluate((text) => String(getSelection()).endsWith(text), to)
    if (!isWhole) await page.evaluate(() => getSelection()?.removeAllRanges())
    await page.mouse.up()
    if (isWhole) return
  }
  throw new Error(`Could not select "${from}" to "${to}"`)
}

async function edgeOf(
  page: Page,
  text: string,
  edge: 'start' | 'end'
): Promise<{ x: number; y: number }> {
  const item = page.locator('.textLayer span', { hasText: text }).first()
  await item.waitFor()
  return item.evaluate(
    (element, { text, edge }) => {
      const letters = [
        ...(function* (): Generator<[Text, number]> {
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
          while (walker.nextNode()) {
            const node = walker.currentNode as Text
            for (let index = 0; index < node.length; index++) yield [node, index]
          }
        })()
      ]
      const first = element.textContent!.indexOf(text)
      const [node, index] = letters[edge === 'start' ? first : first + text.length - 1]
      const range = document.createRange()
      range.setStart(node, index)
      range.setEnd(node, index + 1)
      const box = range.getBoundingClientRect()
      return { x: edge === 'start' ? box.left + 0.5 : box.right - 0.5, y: box.top + box.height / 2 }
    },
    { text, edge }
  )
}

export const fixture = (name: string): string => resolve('tests/fixtures', name)

/** A highlight in the reader's side panel. */
export const highlightCard = (page: Page, text: string): ReturnType<Page['locator']> =>
  page.getByRole('complementary', { name: 'Highlights' }).locator('article', { hasText: text })

/** Selects text, up to the end of `to`, picks a kind with its key and writes the reason. */
export async function highlightWithReason(
  page: Page,
  text: string,
  key: string,
  reason: string,
  to = text
): Promise<void> {
  await selectText(page, text, to)
  await expect(page.getByRole('dialog', { name: 'New highlight' })).toBeVisible()
  await page.keyboard.press(key)
  const editor = page.getByRole('dialog', { name: 'Edit highlight' })
  await expect(editor.getByLabel('Reason')).toBeFocused()
  await page.keyboard.type(reason)
  await page.keyboard.press('Enter')
  await expect(editor).toBeHidden()
}
