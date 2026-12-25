import { expect } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chooseFiles, test } from './app'

test('starts and moves between views', async ({ launch }) => {
  const { app, page } = await launch()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()

  await page.getByRole('combobox', { name: 'Theme' }).selectOption('dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page.getByRole('button', { name: 'Library' })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await app.close()
})

test('asks for folders and an email the first time only', async ({ launch }) => {
  // An existing but empty folder, so the welcome screen is left open.
  const folder = mkdtempSync(join(tmpdir(), 'whylight-e2e-'))
  const backups = mkdtempSync(join(tmpdir(), 'whylight-backups-'))
  const first = await launch(folder)
  const welcome = first.page.getByRole('dialog', { name: 'Welcome to Whylight' })
  await chooseFiles(first.app, backups)
  await welcome.getByRole('button', { name: 'Change backups' }).click()
  await expect(welcome).toContainText(backups)
  await welcome.getByLabel('Contact email').fill('reader@example.org')
  await welcome.getByRole('button', { name: 'Start reading' }).click()
  await expect(welcome).toBeHidden()
  await first.app.close()

  const { page } = await launch(folder)
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByLabel('Contact email')).toHaveValue('reader@example.org')
  await expect(page.getByText(backups)).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('lists the keyboard shortcuts, with the ones of each highlight kind', async ({ launch }) => {
  const { page } = await launch()
  await page.keyboard.press('?')
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await expect(dialog).toContainText('Focus mode')
  await expect(dialog).toContainText('Key claim')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})
