import type { Page } from '@playwright/test'
import type { CommandInput, CommandName, CommandResult } from '../../src/shared/commands'
import type { WhylightApi } from '../../src/shared/api'
import type { PaperSummary } from '../../src/shared/views'
import { fixture, highlightWithReason, importPapers, test } from '../e2e/app'

declare global {
  interface Window {
    whylight: WhylightApi
  }
}

const LANTERNS = 'Lanterns in the Margin'
const TIDES = 'Counting Tides With Borrowed Clocks'

const run = <N extends CommandName>(
  page: Page,
  name: N,
  input: CommandInput<N>
): Promise<CommandResult<N>> =>
  page.evaluate(([name, input]) => window.whylight.run(name, input), [
    name,
    input
  ] as const) as Promise<CommandResult<N>>

const listPapers = (page: Page): Promise<PaperSummary[]> =>
  page.evaluate(() => window.whylight.library.list())

test('pictures for the README', async ({ launch }) => {
  const running = await launch()
  const { app, page } = running
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setContentSize(1280, 800)
  )
  await page.evaluate(() => window.whylight.settings.update({ lookUpAutomatically: false }))
  const picture = async (name: string): Promise<void> => {
    await page.mouse.move(0, 0)
    // Toasts and transitions are over by then.
    await page.waitForTimeout(7000)
    await page.screenshot({ path: `docs/images/${name}.png` })
  }
  const go = (name: string): Promise<void> =>
    page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('button', { name, exact: true })
      .click()

  await importPapers(running, fixture('lanterns-v1.pdf'), fixture('tides.pdf'))
  await page.getByRole('cell', { name: 'tides' }).waitFor()
  const idOf = async (title: string): Promise<string> =>
    (await listPapers(page)).find((paper) => paper.title.startsWith(title))!.id
  const lanterns = await idOf('lanterns')
  const tides = await idOf('tides')
  const describe = (paperId: string, title: string, year: number, authors: string[]): unknown =>
    run(page, 'metadata.edit', {
      paperId,
      values: { title, year },
      authors: authors.map((name) => ({
        personId: null,
        name,
        affiliation: null,
        isCorresponding: false,
        isEqualContribution: false
      }))
    })
  await describe(lanterns, LANTERNS, 2026, ['Ada Moreno', 'Ravi Okafor', 'Lin Petersen'])
  await describe(tides, TIDES, 2024, ['Noor Hall'])

  await page.getByRole('cell', { name: LANTERNS }).dblclick()
  await highlightWithReason(
    page,
    'Readers mark far more than they later use.',
    '1',
    'The gap my thesis starts from'
  )
  await highlightWithReason(page, 'follow forty readers', '4', 'The number to beat', 'one year')
  await highlightWithReason(
    page,
    'We call this the lantern',
    '6',
    'Would students in a course behave the same?',
    'nobody remembers'
  )
  await picture('reader')

  const highlights = await page.evaluate((id) => window.whylight.highlights.list(id), lanterns)
  const number = highlights.find(({ reason }) => reason === 'The number to beat')!
  const field = await run(page, 'field.create', { name: 'Sample', type: 'text', options: [] })
  const setSample = (paperId: string, value: string, highlightId?: string): unknown =>
    run(page, 'field.setValue', { fieldId: field.id, paperIds: [paperId], value, highlightId })
  await setSample(lanterns, '40 readers, one year', number.id)
  await setSample(tides, 'Nine harbours, 1904 to 1931')
  const project = await run(page, 'project.create', { name: 'Thesis: why notes get lost' })
  await run(page, 'project.setPapers', {
    projectId: project.id,
    paperIds: [lanterns, tides],
    isMember: true
  })
  await run(page, 'link.create', {
    typeId: 'link-uses-method',
    from: { type: 'highlight', id: number.id },
    to: { type: 'paper', id: tides },
    note: 'Same way of scoring agreement'
  })

  await page.getByRole('button', { name: 'Back' }).click()
  await go('Projects')
  await page
    .getByRole('button', { name: /Thesis/ })
    .first()
    .click()
  await picture('project')

  await go('Search')
  await page.getByRole('searchbox').first().fill('reders forget')
  await picture('search')
})
