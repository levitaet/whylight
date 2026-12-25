import { expect, type Page } from '@playwright/test'
import {
  fixture,
  highlightCard,
  highlightWithReason,
  importPapers,
  test,
  type RunningApp
} from './app'

const QUOTE = 'Readers mark far more than they later use.'

async function openWithPapers(
  launch: () => Promise<RunningApp>
): Promise<{ page: Page; go: (name: string) => Promise<void> }> {
  const running = await launch()
  await importPapers(running, fixture('lanterns-v1.pdf'), fixture('tides.pdf'))
  const { page } = running
  await expect(page.getByRole('cell', { name: 'tides' })).toBeVisible()
  const navigation = page.getByRole('navigation', { name: 'Main' })
  return {
    page,
    go: (name) => navigation.getByRole('button', { name, exact: true }).click()
  }
}

async function highlightLanterns(page: Page, key: string, reason: string): Promise<void> {
  await page.getByRole('cell', { name: 'lanterns-v1' }).dblclick()
  await highlightWithReason(page, QUOTE, key, reason)
}

test('finds text despite a typo and opens the exact spot', async ({ launch }) => {
  const { page } = await openWithPapers(launch)
  await page.keyboard.press('Control+k')
  await expect(page.getByLabel('Search', { exact: true })).toBeFocused()
  await page.keyboard.type('borowed')
  await expect(page.getByText('Showing borrowed instead')).toBeVisible()
  await page.locator('article', { hasText: 'tides' }).getByText('Page 1').first().click()

  const mark = page.locator('.mark.passage').first()
  await expect(mark).toBeVisible()
  const markBox = (await mark.boundingBox())!
  const word = page.locator('.textLayer span', { hasText: /borrowed/i }).first()
  const wordBox = (await word.boundingBox())!
  expect(Math.abs(markBox.y - wordBox.y)).toBeLessThan(8)

  // Going back finds the search as it was.
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page.getByLabel('Search', { exact: true })).toHaveValue('borowed')
})

test('filters, saves a search and opens a random highlight', async ({ launch }) => {
  const { page, go } = await openWithPapers(launch)
  await highlightLanterns(page, '8', 'Build on this')
  await page.getByRole('button', { name: 'Back' }).click()
  await go('Search')
  const count = page.getByText(/^\d+ papers?, \d+ highlights?$/)
  await expect(count).toHaveText('2 papers, 1 highlight')
  await page.getByRole('group', { name: 'Kind' }).getByLabel('Idea').check()
  await expect(count).toHaveText('1 paper, 1 highlight')

  await page.getByRole('button', { name: 'Save this search' }).click()
  await page.keyboard.type('My ideas')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(count).toHaveText('2 papers, 1 highlight')
  await page.getByRole('button', { name: 'My ideas', exact: true }).click()
  await expect(count).toHaveText('1 paper, 1 highlight')

  await page.getByRole('button', { name: 'Random highlight' }).click()
  await expect(highlightCard(page, QUOTE).getByLabel('Reason')).toHaveValue('Build on this')
})

test('organizes papers together and gathers open questions in a project', async ({ launch }) => {
  const { page, go } = await openWithPapers(launch)
  await highlightLanterns(page, '6', 'Is this true for experts?')
  await page.getByRole('button', { name: 'Back' }).click()

  await page.getByRole('cell', { name: 'lanterns-v1' }).click()
  await page.getByRole('cell', { name: 'tides' }).click({ modifiers: ['Control'] })
  await page.keyboard.press('g')
  const dialog = page.getByRole('dialog', { name: 'Organize 2 papers' })
  for (const [list, name] of [
    ['Projects', 'Thesis'],
    ['Collections', 'Methods'],
    ['Tags', 'reading']
  ]) {
    await dialog.getByLabel(`${list}: find or create`).fill(name)
    await page.keyboard.press('Enter')
    await expect(dialog.getByRole('checkbox', { name })).toBeChecked()
  }
  await dialog.getByRole('button', { name: 'Done' }).click()

  // One undo step takes the tag off both papers.
  await page.keyboard.press('Control+z')
  await expect(page.getByText('Undone: Tag with "reading"')).toBeVisible()

  await page.getByRole('button', { name: 'Methods 2' }).click()
  await expect(page.getByRole('heading', { name: 'Methods' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'tides' })).toBeVisible()

  await go('Projects')
  await page.getByRole('button', { name: /Thesis/ }).click()
  await expect(page.getByRole('heading', { name: 'Papers (2)' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Open questions (1)' })).toBeVisible()
  await page
    .getByRole('button', { name: /Is this true for experts/ })
    .first()
    .click()

  const card = highlightCard(page, QUOTE)
  await card.getByRole('button', { name: 'Link the answer' }).click()
  const picker = page.getByRole('dialog', { name: 'What answers this?' })
  await picker.getByLabel('Find a paper or highlight').fill('tides')
  await picker.getByRole('button', { name: /tides/ }).click()
  await expect(card.getByLabel('Question status')).toHaveValue('answered')
  await expect(card.getByRole('button', { name: 'tides' })).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('heading', { name: 'Papers (2)' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Open questions/ })).toBeHidden()
})

test('keeps each read-through as its own layer', async ({ launch }) => {
  const { page } = await openWithPapers(launch)
  await highlightLanterns(page, '1', 'First impression')
  await page.getByRole('button', { name: 'Start a new read-through' }).click()
  await page.keyboard.type('Check the method')
  await page.keyboard.press('Enter')
  await expect(page.locator('.mark.faded')).toHaveCount(1)

  await highlightWithReason(page, 'forty readers', '3', 'Small sample')
  await expect(page.locator('.mark:not(.faded)')).toHaveCount(1)
  await page.getByLabel('Read-through 1').uncheck()
  await expect(page.locator('.mark')).toHaveCount(1)
  await expect(highlightCard(page, QUOTE)).toBeHidden()

  await page.getByRole('button', { name: 'lanterns-v1' }).click()
  await page.getByRole('button', { name: 'Compare read-throughs' }).click()
  const comparison = page.getByRole('dialog', { name: 'Compare read-throughs' })
  await expect(comparison.getByText('First impression')).toBeVisible()
  await expect(comparison.getByText('Small sample')).toBeVisible()
})
