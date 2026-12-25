import { expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createPdfReader } from '../helpers/pdf'
import {
  chooseFiles,
  chooseTarget,
  fixture,
  highlightCard,
  highlightWithReason,
  importPapers,
  test,
  type RunningApp
} from './app'

const QUOTE = 'Readers mark far more than they later use.'
const REASON = 'The gap my thesis starts from'

interface Session extends RunningApp {
  go(name: string): Promise<void>
}

/** Two papers, one of them open in the reader with a highlight. */
async function readLanterns(launch: () => Promise<RunningApp>): Promise<Session> {
  const running = await launch()
  await importPapers(running, fixture('lanterns-v1.pdf'), fixture('tides.pdf'))
  const { page } = running
  await page.getByRole('cell', { name: 'lanterns-v1' }).dblclick()
  await highlightWithReason(page, QUOTE, '1', REASON)
  const navigation = page.getByRole('navigation', { name: 'Main' })
  return {
    ...running,
    go: (name) => navigation.getByRole('button', { name, exact: true }).click()
  }
}

const showDetails = (page: Page): Promise<void> =>
  page.getByRole('button', { name: 'lanterns-v1', exact: true }).click()

test('links a highlight to a paper and shows the link on both ends and in the project', async ({
  launch
}) => {
  const { page, go } = await readLanterns(launch)
  const card = highlightCard(page, QUOTE)
  await card.getByLabel('More actions').click()
  await card.getByRole('button', { name: 'Link to…' }).click()
  const picker = page.getByRole('dialog', { name: 'Link to' })
  await picker.getByLabel('Type of link').selectOption({ label: 'extends' })
  await picker.getByRole('button', { name: /tides/ }).click()
  await expect(card.getByRole('button', { name: 'tides' })).toBeVisible()

  await card.getByRole('button', { name: 'tides' }).click()
  await expect(page.getByRole('heading', { name: 'tides' })).toBeVisible()
  await expect(page.getByRole('button', { name: REASON })).toBeVisible()

  await go('Projects')
  await page.getByLabel('New project').fill('Thesis')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Add papers' }).click()
  for (const box of await page.getByRole('dialog').getByRole('checkbox').all()) await box.check()
  await page.getByRole('button', { name: 'Add 2 papers' }).click()
  const graph = page.getByRole('group', { name: 'How the papers are linked' })
  await expect(graph.getByText('extends')).toBeVisible()
  await graph.getByRole('link', { name: 'tides' }).click()
  await expect(page.getByRole('heading', { name: 'tides' })).toBeVisible()
})

test('compares papers, cites a highlight in a cell and exports CSV', async ({ launch }) => {
  const { app, page, folder, go } = await readLanterns(launch)
  await page.getByRole('button', { name: 'Back' }).click()
  await go('Settings')
  await page.getByLabel('New field').fill('Sample size')
  await page.getByLabel('Type', { exact: true }).selectOption('number')
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: 'Add', exact: true }).first().click()

  await go('Compare')
  await page.getByLabel('New comparison').fill('Methods')
  await page.keyboard.press('Enter')
  const row = page.getByRole('row', { name: /lanterns-v1/ })
  await row.getByLabel('Sample size').first().fill('40')
  await page.keyboard.press('Tab')
  await row.getByRole('button', { name: /^Cite a highlight/ }).click()
  await page
    .getByRole('dialog', { name: 'Which highlight shows this?' })
    .getByRole('button', { name: new RegExp(REASON) })
    .click()
  await expect(row.getByRole('button', { name: 'p. 1' })).toBeVisible()

  await page.getByRole('button', { name: 'Hide Takeaway' }).click()
  await expect(page.getByRole('columnheader', { name: 'Takeaway' })).toBeHidden()
  const target = join(folder, 'methods.csv')
  await chooseTarget(app, target)
  await page.getByRole('button', { name: 'Export CSV' }).click()
  await expect(page.getByText('Saved to')).toBeVisible()
  expect(await readFile(target, 'utf8')).toBe(
    '\ufeffPaper,Year,Sample size\r\nlanterns-v1,,40\r\ntides,,\r\n'
  )

  await row.getByRole('button', { name: 'p. 1' }).click()
  await expect(highlightCard(page, QUOTE)).toHaveClass(/selected/)
})

test('previews a report and saves it as a PDF with the highlighted paper', async ({ launch }) => {
  const { app, page, folder } = await readLanterns(launch)
  await showDetails(page)
  await page.getByRole('button', { name: 'Report' }).click()
  await expect(page.frameLocator('iframe').getByText(REASON)).toBeVisible()
  await page.getByLabel('Add the paper with its highlights').check()
  const target = join(folder, 'report.pdf')
  await chooseTarget(app, target)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved to')).toBeVisible()
  const { pages } = await createPdfReader().analyze(target)
  expect(pages[0]).toContain(REASON)
  expect(pages.slice(1).join('\n')).toContain(QUOTE.slice(0, 20))
})

test('copies BibTeX with a key that can be changed', async ({ launch }) => {
  const { app, page } = await readLanterns(launch)
  await showDetails(page)
  await page.getByRole('button', { name: 'Cite' }).click()
  const dialog = page.getByRole('dialog', { name: 'Cite this paper' })
  await expect(dialog.getByText(/^@misc\{/)).toBeVisible()
  await dialog.getByLabel('Citation key').fill('moreno2026lanterns')
  await page.keyboard.press('Enter')
  await expect(dialog.getByText('@misc{moreno2026lanterns,')).toBeVisible()
  await dialog.getByRole('button', { name: 'Copy BibTeX' }).click()
  await expect(page.getByText('BibTeX copied')).toBeVisible()
  const copied = await app.evaluate(({ clipboard }) => clipboard.readText())
  expect(copied).toContain('@misc{moreno2026lanterns,')
})

test('files a piece of handwriting on a highlight and suggests notes when search finds little', async ({
  launch
}) => {
  const { app, page, go } = await readLanterns(launch)
  await showDetails(page)
  await chooseFiles(app, fixture('handwritten-notes.pdf'))
  await page.getByRole('button', { name: 'Attach a PDF of notes' }).click()
  await expect(page.getByText('handwriting recognized')).toBeVisible()
  await page.getByRole('button', { name: 'Open', exact: true }).click()

  const sheet = page.locator('.page').first()
  await expect(sheet.locator('.textLayer')).toBeAttached()
  await page.getByRole('button', { name: 'Cut out a piece' }).click()
  const { x, y, width, height } = (await sheet.boundingBox())!
  await page.mouse.move(x + width * 0.08, y + height * 0.105)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.98, y + height * 0.155, { steps: 4 })
  await page.mouse.up()
  const piece = page.getByRole('dialog', { name: 'New piece' })
  await expect(piece.getByText('lantern problem')).toBeVisible()
  await piece.getByRole('button', { name: 'Attach to a highlight' }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(REASON) })
    .click()
  await expect(page.getByText('On 1 highlight')).toBeVisible()

  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByRole('button', { name: 'Read', exact: true }).click()
  const clip = highlightCard(page, QUOTE).locator('canvas')
  await expect(clip).toBeVisible()
  // The image has ink in it.
  await expect
    .poll(() =>
      clip.evaluate((canvas: HTMLCanvasElement) => {
        const { data } = canvas
          .getContext('2d')!
          .getImageData(0, 0, canvas.width, Math.max(1, canvas.height))
        return data.some((value, index) => index % 4 === 0 && value < 120)
      })
    )
    .toBe(true)

  await page.getByRole('button', { name: 'Back' }).click()
  await go('Search')
  await page.keyboard.type('huge')
  const hint = page.getByRole('complementary', { name: 'Handwritten notes to check' })
  await hint.getByRole('button', { name: 'handwritten-notes' }).click()
  await expect(page.getByText('Notes on lanterns-v1')).toBeVisible()
})
