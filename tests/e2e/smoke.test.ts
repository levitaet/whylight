import { expect } from '@playwright/test'
import { test } from './app'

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
