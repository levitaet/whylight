import { expect, test } from '@playwright/test'
import { launchApp } from './app'

test('starts and moves between views', async () => {
  const { app, page } = await launchApp()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()

  await page.getByLabel('Theme').selectOption('dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page.getByRole('button', { name: 'Library' })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await app.close()
})
