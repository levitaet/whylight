import { expect, type Page } from '@playwright/test'
import { answerRequests, fixture, importPapers, test } from './app'

const TITLE = 'Lanterns in the Margin: Why Readers Forget Their Own Annotations'

const work = (title: string, rest: object = {}): object => ({
  DOI: '10.5555/lanterns.2026.1',
  type: 'journal-article',
  title: [title],
  author: [
    { given: 'Ada', family: 'Moreno', ORCID: 'https://orcid.org/0000-0001' },
    { given: 'Ravi', family: 'Okafor' }
  ],
  'container-title': ['Journal of Reading'],
  issued: { 'date-parts': [[2026, 1]] },
  ...rest
})
const found = (item: object): string => JSON.stringify({ message: item })
const searched = (...items: object[]): string => JSON.stringify({ message: { items } })

const heading = (page: Page, name: string): ReturnType<Page['getByRole']> =>
  page.getByRole('heading', { name, level: 1 })

async function openDetails(page: Page, title: string): Promise<void> {
  await page.getByRole('cell', { name: title }).click()
  await page.keyboard.press('i')
  await expect(heading(page, title)).toBeVisible()
}

test('fills in metadata, keeps manual edits locked, and links to authors', async ({ launch }) => {
  const running = await launch()
  const { app, page } = running
  await answerRequests(app, { 'api.crossref.org/works/': found(work(TITLE)) })
  await importPapers(running, fixture('lanterns-v1.pdf'))
  await openDetails(page, TITLE)
  await expect(page.getByRole('button', { name: 'Journal of Reading' })).toBeVisible()

  await page.getByRole('button', { name: 'Edit metadata' }).click()
  await page.getByLabel('Year', { exact: true }).fill('1999')
  await page.getByRole('button', { name: 'Move down' }).first().click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('1999')).toBeVisible()
  await expect(page.locator('.authors')).toHaveText('Ravi Okafor, Ada Moreno')

  await page.getByRole('button', { name: 'Edit metadata' }).click()
  await expect(page.getByRole('button', { name: 'Lock Year' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await expect(page.getByRole('button', { name: 'Lock Title' })).toHaveAttribute(
    'title',
    /^From Crossref/
  )
  // What Crossref said is still on offer.
  await expect(page.getByRole('button', { name: 'Crossref: 2026' })).toBeVisible()
  await page.keyboard.press('Escape')

  await page.keyboard.press('Control+z')
  await expect(page.locator('.authors')).toHaveText('Ada Moreno, Ravi Okafor')

  await page.getByRole('button', { name: 'Ada Moreno' }).click()
  await expect(heading(page, 'Ada Moreno')).toBeVisible()
  await expect(page.getByText('author 1 of 2')).toBeVisible()
  await page.getByRole('button', { name: TITLE }).click()
  await expect(heading(page, TITLE)).toBeVisible()
})

test('asks when a match is not certain, and remembers the choice', async ({ launch }) => {
  const running = await launch()
  const { app, page } = running
  await answerRequests(app, {
    'api.crossref.org/works?': searched(work('Counting Tides With Borrowed Clocks')),
    'api.crossref.org/works/': found(work('Counting Tides With Borrowed Clocks')),
    'export.arxiv.org': '<feed></feed>',
    'api.openalex.org': '{"results":[]}',
    'api.semanticscholar.org': '{"data":[]}'
  })
  await importPapers(running, fixture('tides.pdf'))
  await expect(page.getByLabel('Needs metadata (1)')).toBeVisible()
  await openDetails(page, 'tides')

  await page.getByRole('button', { name: 'See matches' }).click()
  await expect(page.getByText('No answer from DBLP.')).toBeVisible()
  await page.getByRole('button', { name: 'Use this' }).click()
  await expect(heading(page, 'Counting Tides With Borrowed Clocks')).toBeVisible()

  await page.keyboard.press('Control+z')
  await expect(heading(page, 'tides')).toBeVisible()
  await page.getByRole('button', { name: 'Keep empty' }).click()
  await expect(page.getByRole('button', { name: 'See matches' })).toBeHidden()
})

test('waits for a connection and shows it in the queue', async ({ launch }) => {
  const running = await launch()
  const { app, page } = running
  await importPapers(running, fixture('lanterns-v1.pdf'))
  await page.getByRole('button', { name: '1 task waiting' }).click()
  await expect(page.getByText('could not be reached')).toBeVisible()

  await answerRequests(app, { 'api.crossref.org/works/': found(work(TITLE)) })
  await page.getByRole('button', { name: 'Try now' }).click()
  await expect(page.getByText('Everything is done.')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('cell', { name: TITLE })).toBeVisible()
})

test('connects to GROBID, which is off until it has an address', async ({ launch }) => {
  const { app, page } = await launch()
  await page.getByRole('button', { name: 'Settings' }).click()
  const address = page.getByLabel('GROBID address')
  await expect(address).toHaveValue('')
  await address.fill('http://localhost:8070')
  await page.keyboard.press('Tab')
  await page.getByRole('button', { name: 'Test connection' }).click()
  await expect(page.getByText('No answer.')).toBeVisible()
  await answerRequests(app, { 'localhost:8070/api/isalive': 'true' })
  await page.getByRole('button', { name: 'Test connection' }).click()
  await expect(page.getByText('GROBID answers.')).toBeVisible()
})
