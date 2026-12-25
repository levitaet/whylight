import { expect } from '@playwright/test'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import {
  chooseFiles,
  fixture,
  highlightCard as card,
  highlightWithReason,
  importPapers,
  test,
  type RunningApp
} from './app'

const QUOTE = 'Readers mark far more than they later use.'

test('import, highlight with a reason, undo, and find it all again after a restart', async ({
  launch
}) => {
  const first = await launch()
  const { page } = first
  await importPapers(first, fixture('lanterns-v1.pdf'))
  await page.getByRole('cell', { name: 'lanterns-v1' }).dblclick()

  await highlightWithReason(page, QUOTE, '1', 'Opening claim')
  await expect(card(page, QUOTE)).toContainText('Key claim')
  await expect(card(page, QUOTE).getByLabel('Reason')).toHaveValue('Opening claim')
  await expect(page.locator('.mark')).toHaveCount(1)

  // The drawn mark covers the selected words.
  const mark = (await page.locator('.mark').boundingBox())!
  const words = (await page.locator('.textLayer span', { hasText: QUOTE }).boundingBox())!
  expect(Math.abs(mark.x - words.x)).toBeLessThan(4)
  expect(Math.abs(mark.y - words.y)).toBeLessThan(6)

  // Undo takes back the reason, then the highlight. Redo brings both back.
  await page.keyboard.press('Control+z')
  await expect(card(page, QUOTE).getByLabel('Reason')).toHaveValue('')
  await page.keyboard.press('Control+z')
  await expect(page.locator('.mark')).toHaveCount(0)
  await page.keyboard.press('Control+y')
  await page.keyboard.press('Control+y')
  await expect(card(page, QUOTE).getByLabel('Reason')).toHaveValue('Opening claim')
  await first.app.close()

  // Closing made an automatic backup.
  const backups = readdirSync(join(first.folder, 'library', 'Backups'))
  expect(backups.filter((name) => name.endsWith('.whylight'))).toHaveLength(1)

  const second = await launch(first.folder)
  await second.page.getByRole('cell', { name: 'lanterns-v1' }).dblclick()
  await expect(card(second.page, QUOTE)).toBeVisible()
  await second.page.keyboard.press('Control+z')
  await expect(card(second.page, QUOTE).getByLabel('Reason')).toHaveValue('')
  await second.app.close()
})

test('selects the letters that are printed under the pointer', async ({ launch }) => {
  const running = await launch()
  const { page } = running
  await importPapers(running, fixture('lanterns-v1.pdf'))
  await page.getByRole('cell', { name: 'lanterns-v1' }).dblclick()
  const line = page.locator('.textLayer span', { hasText: QUOTE })
  await expect(line.locator('text-piece').first()).toBeAttached()

  // Where the words are printed, from the metrics of the font the fixture uses.
  const font = await (await PDFDocument.create()).embedFont(StandardFonts.TimesRoman)
  const text = (await line.textContent())!
  const box = (await line.boundingBox())!
  // Letter by letter, because pdf-lib measures kerning but doesn't print it.
  const widthOf = (letters: string): number =>
    letters.split('').reduce((sum, letter) => sum + font.widthOfTextAtSize(letter, 10), 0)
  const printedAt = (offset: number): number =>
    box.x + (box.width * widthOf(text.slice(0, offset))) / widthOf(text)
  const words = 'far more than they later use'
  const start = text.indexOf(words)
  const y = box.y + box.height / 2

  // The drag also takes the space before the words, which is left out.
  await page.mouse.move(printedAt(start - 1) + 0.5, y)
  await page.mouse.down()
  await page.mouse.move(printedAt(start + words.length) + 0.5, y, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByRole('dialog', { name: 'New highlight' })).toBeVisible()
  await page.keyboard.press('1')
  await expect(card(page, words).locator('.text')).toHaveText(words)
})

test('clicking a highlight opens its reason, and deleted highlights come back from the trash', async ({
  launch
}) => {
  const running = await launch()
  const { app, page } = running
  await importPapers(running, fixture('lanterns-v1.pdf'))
  await page.getByRole('cell', { name: 'lanterns-v1' }).dblclick()
  await highlightWithReason(page, QUOTE, '6', 'Is that still true?')

  const mark = (await page.locator('.mark').boundingBox())!
  await page.mouse.click(mark.x + mark.width / 2, mark.y + mark.height / 2)
  const editor = page.getByRole('dialog', { name: 'Edit highlight' })
  await expect(editor.getByLabel('Reason')).toHaveValue('Is that still true?')
  await editor.getByRole('button', { name: 'Delete highlight' }).click()
  await expect(page.locator('.mark')).toHaveCount(0)

  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByRole('button', { name: 'Trash' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: QUOTE })).toBeVisible()
  await page.getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByText('The trash is empty')).toBeVisible()
  await app.close()
})

test('restores a backup on an empty library and reattaches a new version', async ({ launch }) => {
  const source = await launch()
  await importPapers(source, fixture('lanterns-v1.pdf'))
  await source.page.getByRole('cell', { name: 'lanterns-v1' }).dblclick()
  await highlightWithReason(source.page, QUOTE, '1', 'Opening claim')
  await source.app.close()
  const folder = join(source.folder, 'library', 'Backups')
  const [backup] = readdirSync(folder).filter((name) => name.endsWith('.whylight'))

  const target = await launch()
  const { app, page } = target
  await page.getByRole('button', { name: 'Settings' }).click()
  await chooseFiles(app, join(folder, backup))
  await page.getByRole('button', { name: 'Restore a backup…' }).click()
  await expect(page.getByRole('dialog')).toContainText('PDF needed')
  await page.getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.getByText('Library restored.')).toBeVisible()
  expect(existsSync(join(target.folder, 'data', 'Safety backups'))).toBe(true)

  await page.getByRole('button', { name: 'Library', exact: true }).click()
  await expect(page.getByText('PDF needed')).toBeVisible()
  await importPapers(target, fixture('lanterns-v2.pdf'))
  await expect(page.getByText('1 of 1 highlight placed')).toBeVisible()
  await page.getByRole('cell', { name: 'lanterns-v2' }).dblclick()
  await expect(card(page, 'Readers mark far more')).toContainText('Found in a new place')
  await expect(page.locator('.mark')).not.toHaveCount(0)
  await app.close()
})

test('merges a backup from another computer and asks about what both changed', async ({
  launch
}) => {
  const desktop = await launch()
  await importPapers(desktop, fixture('lanterns-v1.pdf'))
  await desktop.page.getByRole('cell', { name: 'lanterns-v1' }).dblclick()
  await highlightWithReason(desktop.page, QUOTE, '1', 'Opening claim')
  await desktop.app.close()
  const backupOf = (folder: string): string => {
    const backups = join(folder, 'library', 'Backups')
    const names = readdirSync(backups).filter((name) => name.endsWith('.whylight'))
    return join(backups, names.sort().at(-1)!)
  }
  const choose = async (running: RunningApp, path: string): Promise<void> => {
    await running.page.getByRole('button', { name: 'Settings' }).click()
    await chooseFiles(running.app, path)
    await running.page.getByRole('button', { name: 'Restore a backup…' }).click()
  }
  const rewrite = async ({ page }: RunningApp, reason: string): Promise<void> => {
    await page.getByRole('button', { name: 'Library', exact: true }).click()
    await page.getByRole('cell', { name: 'lanterns-v1' }).dblclick()
    await card(page, QUOTE).getByLabel('Reason').fill(reason)
    await page.keyboard.press('Tab')
  }

  const laptop = await launch()
  await choose(laptop, backupOf(desktop.folder))
  await laptop.page.getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(laptop.page.getByText('Library restored.')).toBeVisible()
  await rewrite(laptop, 'Changed on the laptop')
  await laptop.app.close()

  const again = await launch(desktop.folder)
  await rewrite(again, 'Changed on the desktop')
  await again.page.getByRole('button', { name: 'Back' }).click()
  await choose(again, backupOf(laptop.folder))
  await again.page.getByRole('button', { name: 'Merge…' }).click()
  const dialog = again.page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'Changed on the laptop' }).check()
  await dialog.getByRole('button', { name: 'Merge', exact: true }).click()
  await expect(again.page.getByText('Backup merged.')).toBeVisible()

  await again.page.getByRole('button', { name: 'Library', exact: true }).click()
  await again.page.getByRole('cell', { name: 'lanterns-v1' }).dblclick()
  const reason = card(again.page, QUOTE).getByLabel('Reason')
  await expect(reason).toHaveValue('Changed on the laptop')
  await again.page.keyboard.press('Control+z')
  await expect(reason).toHaveValue('Changed on the desktop')
})
