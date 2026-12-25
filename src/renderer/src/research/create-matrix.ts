import type { MatrixColumn, MatrixSource } from '../../../shared/entities'
import { run } from '../stores/history.svelte'
import { navigation } from '../stores/navigation.svelte'

/** Starts a comparison with what is most often compared, and opens it. */
export async function createMatrix(name: string, paperSource: MatrixSource): Promise<void> {
  const fields = await window.whylight.organize.fields()
  const columns: MatrixColumn[] = [
    { type: 'paper', field: 'year' },
    { type: 'paper', field: 'takeaway' },
    ...fields.map(({ id }) => ({ type: 'custom' as const, fieldId: id }))
  ]
  const matrix = await run('matrix.create', { name, paperSource, columns })
  if (matrix) navigation.go({ name: 'comparison', matrixId: matrix.id })
}
