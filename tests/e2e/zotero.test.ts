import { expect } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FakeZotero } from '../helpers/zotero'
import { chooseFiles, highlightCard, test } from './app'

const QUOTE = 'Readers mark far more than they later use.'

test('imports a Zotero library with its highlights, and undoes it in one step', async ({
  launch
}) => {
  const zotero = new FakeZotero(mkdtempSync(join(tmpdir(), 'whylight-zotero-')))
  const lanterns = zotero.item('journalArticle', { title: 'Lanterns in the Margin' })
  const pdf = zotero.pdf(lanterns, 'lanterns-v1.pdf')
  zotero.annotate(pdf, { text: QUOTE, comment: 'From Zotero', color: '#2ea8e5' })
  zotero.annotate(pdf, { type: 4 })
  zotero.item('journalArticle', { title: 'Only a reference' })
  zotero.collection('Thesis', null, lanterns)
  zotero.close()

  const { app, page } = await launch()
  await chooseFiles(app, zotero.folder)
  await page.getByRole('button', { name: 'Import from Zotero…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Import from Zotero' })
  await expect(dialog).toContainText('2 papers, 1 collection, 0 notes and 1 highlight.')
  await expect(dialog).toContainText('1 pen drawing will stay in Zotero')
  await dialog.getByLabel('Kind for #2ea8e5').selectOption('Result')
  await dialog.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText('Imported 2 papers from Zotero')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Thesis' })).toBeVisible()
  await expect(page.getByRole('row', { name: /Only a reference/ })).toContainText('PDF needed')

  await page.getByRole('cell', { name: 'Lanterns in the Margin' }).dblclick()
  await expect(highlightCard(page, QUOTE)).toContainText('Result')
  await expect(highlightCard(page, QUOTE).getByLabel('Reason')).toHaveValue('From Zotero')
  await expect(page.locator('.mark')).toHaveCount(1)

  // A reference without a PDF can still be opened, and asks for its PDF.
  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByRole('cell', { name: 'Only a reference' }).dblclick()
  await expect(page.getByRole('button', { name: /Choose|Add|Attach/ }).first()).toBeVisible()

  await page.keyboard.press('Control+z')
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByText('Drop PDFs here to start your library')).toBeVisible()
})
