<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/chevron-left'
  import ArrowRight from '@lucide/svelte/icons/chevron-right'
  import X from '@lucide/svelte/icons/x'
  import type { Matrix } from '../../../shared/entities'
  import type { MatrixCell, MatrixView } from '../../../shared/research'
  import { plural } from '../../../shared/text'
  import AutoTextarea from '../components/AutoTextarea.svelte'
  import EmptyState from '../components/EmptyState.svelte'
  import HighlightPicker from '../components/HighlightPicker.svelte'
  import FieldInput from '../organize/FieldInput.svelte'
  import ColumnDialog from '../research/ColumnDialog.svelte'
  import SourceSelect from '../research/SourceSelect.svelte'
  import { run, undoAction } from '../stores/history.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { toasts } from '../stores/toasts.svelte'

  const { matrixId }: { matrixId: string } = $props()

  const query = new LiveQuery<MatrixView | null>(
    () => window.whylight.research.matrix(matrixId),
    [
      'matrices',
      'papers',
      'files',
      'paper_authors',
      'venues',
      'highlights',
      'read_throughs',
      'custom_fields',
      'custom_values',
      'project_papers',
      'collection_papers',
      'collections',
      'saved_searches'
    ],
    null
  )
  let isChoosingColumns = $state(false)
  /** The cell that a highlight is being chosen for. */
  let citing = $state.raw<{ paperId: string; fieldId: string; value: MatrixCell['value'] } | null>(
    null
  )

  const update = (patch: Partial<Pick<Matrix, 'name' | 'paperSource' | 'columns'>>): void =>
    void run('matrix.update', { id: matrixId, patch })

  /** Columns whose field is in the trash keep their place in the matrix, but aren't shown. */
  function indexOf(key: string): number {
    return query.value!.matrix.columns.findIndex(
      (column) => key === (column.type === 'custom' ? column.fieldId : column.field)
    )
  }

  function moveColumn(key: string, neighbour: string): void {
    const columns = [...query.value!.matrix.columns]
    const [from, to] = [indexOf(key), indexOf(neighbour)]
    ;[columns[from], columns[to]] = [columns[to], columns[from]]
    update({ columns })
  }

  const cite = (
    paperId: string,
    fieldId: string,
    value: MatrixCell['value'],
    highlightId: string | null
  ): void => void run('field.setValue', { fieldId, paperIds: [paperId], value, highlightId })

  async function save(): Promise<void> {
    try {
      const path = await window.whylight.exports.saveMatrix(matrixId)
      if (path) toasts.show(`Saved to ${path}`)
    } catch (error) {
      toasts.error(error)
    }
  }

  async function remove(): Promise<void> {
    await run('matrix.remove', { id: matrixId })
    toasts.show('Comparison deleted. Your fields and values stay.', undoAction)
    navigation.go({ name: 'comparisons' })
  }

  const format = (value: MatrixCell['value']): string =>
    Array.isArray(value) ? value.join(', ') : String(value ?? '')
</script>

{#if query.value}
  {@const { matrix, columns, rows } = query.value}
  <div class="page">
    <header>
      <div class="name">
        <AutoTextarea
          label="Name of the comparison"
          value={matrix.name}
          enterSaves
          onsave={(name) => update({ name })}
        />
      </div>
      <SourceSelect
        source={matrix.paperSource}
        onchange={(paperSource) => update({ paperSource })}
      />
      <button class="button" onclick={() => (isChoosingColumns = true)}>Columns</button>
      <button class="button" onclick={() => void save()}>Export CSV</button>
      <button class="button danger" onclick={() => void remove()}>Delete</button>
    </header>
    {#if rows.length === 0}
      <EmptyState title="No papers here yet">
        <p>Choose other papers above, or add some to this project, collection or search.</p>
      </EmptyState>
    {:else}
      <div class="scroller">
        <table>
          <thead>
            <tr>
              <th scope="col">{plural(rows.length, 'paper')}</th>
              {#each columns as { key, label }, index (key)}
                <th scope="col">
                  <span class="heading">
                    {label}
                    <span class="tools">
                      {#if index > 0}
                        <button
                          aria-label="Move {label} left"
                          onclick={() => moveColumn(key, columns[index - 1].key)}
                          ><ArrowLeft size={14} /></button
                        >
                      {/if}
                      {#if index < columns.length - 1}
                        <button
                          aria-label="Move {label} right"
                          onclick={() => moveColumn(key, columns[index + 1].key)}
                          ><ArrowRight size={14} /></button
                        >
                      {/if}
                      <button
                        aria-label="Hide {label}"
                        onclick={() =>
                          update({ columns: matrix.columns.toSpliced(indexOf(key), 1) })}
                        ><X size={14} /></button
                      >
                    </span>
                  </span>
                </th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each rows as { paperId, title, cells } (paperId)}
              <tr>
                <th scope="row">
                  <button onclick={() => navigation.go({ name: 'paper', paperId })}>{title}</button>
                </th>
                {#each columns as { key, label, field }, index (key)}
                  {@const cell = cells[index]}
                  <td class:editable={field !== null}>
                    {#if field}
                      <FieldInput
                        {field}
                        value={cell.value}
                        onsave={(value) =>
                          void run('field.setValue', { fieldId: key, paperIds: [paperId], value })}
                      />
                      {#if cell.highlight}
                        {@const { id, page } = cell.highlight}
                        <span class="citation">
                          <button
                            class="link-button"
                            title="Show the highlight this comes from"
                            onclick={() =>
                              navigation.go({ name: 'reader', paperId, highlightId: id })}
                            >p. {page}</button
                          >
                          <button
                            aria-label="Remove the source of {label}"
                            onclick={() => cite(paperId, key, cell.value, null)}
                            ><X size={12} /></button
                          >
                        </span>
                      {:else if cell.value !== null}
                        <button
                          class="link-button cite"
                          aria-label="Cite a highlight for {label} of {title}"
                          onclick={() => (citing = { paperId, fieldId: key, value: cell.value })}
                          >Cite</button
                        >
                      {/if}
                    {:else}
                      <span class="fact">{format(cell.value)}</span>
                    {/if}
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>

  {#if isChoosingColumns}
    <ColumnDialog
      columns={matrix.columns}
      onchange={(next) => update({ columns: next })}
      onclose={() => (isChoosingColumns = false)}
    />
  {/if}
  {#if citing}
    {@const { paperId, fieldId, value } = citing}
    <HighlightPicker
      title="Which highlight shows this?"
      {paperId}
      onpick={(id) => {
        cite(paperId, fieldId, value, id)
        citing = null
      }}
      onclose={() => (citing = null)}
    />
  {/if}
{/if}

<style>
  .page {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 20px 24px 16px;
  }
  .name {
    flex: 1;
    min-width: 120px;
  }
  .name :global(textarea) {
    margin-left: -8px;
    border-color: transparent;
    background: none;
    font: 600 24px/1.25 var(--font-reading);
  }
  .name :global(textarea:hover),
  .name :global(textarea:focus) {
    border-color: var(--border-strong);
  }
  header > :global(select) {
    max-width: 220px;
  }
  .scroller {
    flex: 1;
    overflow: auto;
    border-top: 1px solid var(--border);
  }
  /* Separate borders, because collapsed ones don't move with sticky cells. */
  table {
    border-collapse: separate;
    border-spacing: 0;
  }
  th,
  td {
    min-width: 130px;
    max-width: 320px;
    padding: 8px 12px;
    border-right: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
    text-align: left;
    vertical-align: top;
  }
  thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--surface-sunken);
    font-weight: 600;
    white-space: nowrap;
  }
  th:first-child {
    position: sticky;
    left: 0;
    width: 260px;
    min-width: 220px;
    background: var(--bg);
  }
  thead th:first-child {
    z-index: 2;
    background: var(--surface-sunken);
  }
  th button,
  .citation button {
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  tbody th button {
    font: 500 14px/1.4 var(--font-reading);
  }
  tbody th button:hover {
    color: var(--accent);
  }
  .heading {
    display: flex;
    justify-content: space-between;
    gap: 10px;
  }
  .tools {
    display: flex;
    color: var(--text-muted);
    opacity: 0;
  }
  th:hover .tools,
  .tools:focus-within {
    opacity: 1;
  }
  .fact {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 6;
    line-clamp: 6;
    overflow: hidden;
    white-space: pre-line;
  }
  td {
    background: var(--surface);
  }
  .editable {
    min-width: 170px;
    padding: 4px;
  }
  .editable :global(textarea),
  .editable :global(input:not([type='checkbox'])),
  .editable :global(select) {
    width: 100%;
    border-color: transparent;
  }
  .editable :global(textarea:hover),
  .editable :global(input:hover),
  .editable :global(select:hover) {
    border-color: var(--border-strong);
  }
  .editable :global(.options) {
    padding: 5px 8px;
  }
  .citation,
  .cite {
    padding: 0 9px 4px;
    font-size: 12px;
  }
  .cite {
    opacity: 0;
  }
  td:hover .cite,
  .cite:focus-visible {
    opacity: 1;
  }
</style>
