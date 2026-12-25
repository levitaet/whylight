<script lang="ts">
  import type { MatrixColumn } from '../../../shared/entities'
  import { PAPER_COLUMNS, type PaperColumnId } from '../../../shared/research'
  import Dialog from '../components/Dialog.svelte'
  import { liveFields } from '../organize/queries'
  import { navigation } from '../stores/navigation.svelte'

  interface Props {
    columns: MatrixColumn[]
    onchange: (columns: MatrixColumn[]) => void
    onclose: () => void
  }
  const { columns, onchange, onclose }: Props = $props()

  const fields = liveFields()
  const groups = $derived([
    {
      label: 'My fields',
      options: fields.value.map(({ id, name }) => ({
        label: name,
        column: { type: 'custom', fieldId: id } as MatrixColumn
      }))
    },
    {
      label: 'About the paper',
      options: Object.entries(PAPER_COLUMNS).map(([field, label]) => ({
        label,
        column: { type: 'paper', field: field as PaperColumnId } as MatrixColumn
      }))
    }
  ])

  const keyOf = (column: MatrixColumn): string =>
    column.type === 'custom' ? column.fieldId : column.field
  const isShown = (column: MatrixColumn): boolean =>
    columns.some((other) => keyOf(other) === keyOf(column))

  const toggle = (column: MatrixColumn): void =>
    onchange(
      isShown(column)
        ? columns.filter((other) => keyOf(other) !== keyOf(column))
        : [...columns, column]
    )
</script>

<Dialog title="Columns" {onclose}>
  <div class="groups">
    {#each groups as { label, options } (label)}
      <fieldset>
        <legend>{label}</legend>
        {#each options as { label: name, column } (keyOf(column))}
          <label>
            <input type="checkbox" checked={isShown(column)} onchange={() => toggle(column)} />
            {name}
          </label>
        {:else}
          <p class="muted">Fields are facts you note on papers, such as sample size.</p>
          <button class="link-button" onclick={() => navigation.go({ name: 'settings' })}>
            Create one in Settings
          </button>
        {/each}
      </fieldset>
    {/each}
  </div>
  {#snippet actions()}<button class="button primary" onclick={onclose}>Done</button>{/snippet}
</Dialog>

<style>
  .groups {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
  }
  fieldset {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: 6px;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 6px;
    font-weight: 600;
  }
  label {
    display: flex;
    gap: 8px;
  }
</style>
