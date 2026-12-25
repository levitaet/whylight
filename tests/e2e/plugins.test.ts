import { expect } from '@playwright/test'
import { cpSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { answerRequests, chooseTarget, fixture, importPapers, test } from './app'

test('turns on plug-ins that look up and export papers', async ({ launch }) => {
  const running = await launch()
  const { app, page, folder } = running
  await page.getByRole('button', { name: 'Settings' }).click()
  for (const id of ['ris', 'inspire-hep']) {
    cpSync(resolve('examples/plugins', id), join(folder, 'data', 'Plug-ins', id), {
      recursive: true
    })
  }
  // Coming back from the file explorer reads the folder again.
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))

  const exporter = page.getByRole('checkbox', { name: /RIS export/ })
  await exporter.click()
  const dialog = page.getByRole('dialog', { name: 'Turn on RIS export?' })
  await expect(dialog).toContainText("can't send them anywhere")
  await dialog.getByRole('button', { name: 'Turn on' }).click()
  await expect(exporter).toBeChecked()

  await page.getByRole('checkbox', { name: /INSPIRE HEP/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Looks up papers at inspirehep.net')
  await page.getByRole('button', { name: 'Turn on' }).click()

  await answerRequests(app, {
    'inspirehep.net/api/doi': JSON.stringify({
      id: '1',
      metadata: {
        titles: [{ title: 'Lanterns in the Margin: Why Readers Forget Their Own Annotations' }],
        authors: [{ full_name: 'Moreno, Ada' }],
        publication_info: [{ year: 2026, journal_title: 'Reading Letters' }]
      }
    })
  })
  await page.getByRole('button', { name: 'Library' }).click()
  await importPapers(running, fixture('lanterns-v1.pdf'))
  const row = page.getByRole('row', { name: /Lanterns in the Margin/ })
  await expect(row).toContainText('Moreno')

  await row.click()
  const target = join(folder, 'references.ris')
  await chooseTarget(app, target)
  await page.getByRole('combobox', { name: 'Export' }).selectOption('RIS')
  await expect(page.getByText(`Saved to ${target}`)).toBeVisible()
  expect(await readFile(target, 'utf8')).toContain('AU  - Ada Moreno')
})
