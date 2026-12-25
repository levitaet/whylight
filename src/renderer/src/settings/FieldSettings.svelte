<script lang="ts">
  import type { CustomFieldType } from '../../../shared/entities'
  import { liveFields } from '../organize/queries'
  import { run, undoAction } from '../stores/history.svelte'
  import { toasts } from '../stores/toasts.svelte'

  const TYPES: Record<CustomFieldType, string> = {
    text: 'Text',
    number: 'Number',
    date: 'Date',
    select: 'One choice',
    multi_select: 'Several choices'
  }

  const fields = liveFields()
  let name = $state('')
  let type = $state<CustomFieldType>('text')
  let options = $state('')

  const hasOptions = (fieldType: CustomFieldType): boolean =>
    fieldType === 'select' || fieldType === 'multi_select'
  const parseOptions = (text: string): string[] => [
    ...new Set(
      text
        .split(',')
        .map((option) => option.trim())
        .filter(Boolean)
    )
  ]

  async function create(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    if (!name.trim()) return
    await run('field.create', {
      name,
      type,
      options: hasOptions(type) ? parseOptions(options) : []
    })
    name = ''
    options = ''
  }

  async function remove(id: string): Promise<void> {
    await run('field.remove', { id })
    toasts.show('Field deleted', undoAction)
  }
</script>

<section>
  <h2>My fields</h2>
  <p class="muted">Facts you want to note on every paper, such as sample size or dataset.</p>
  {#each fields.value as field (field.id)}
    <div class="field">
      <input
        type="text"
        aria-label="Name"
        value={field.name}
        onchange={({ currentTarget }) => {
          const next = currentTarget.value.trim()
          if (next) void run('field.update', { id: field.id, patch: { name: next } })
          else currentTarget.value = field.name
        }}
      />
      <span class="muted">{TYPES[field.type]}</span>
      {#if hasOptions(field.type)}
        <input
          type="text"
          aria-label="Choices of {field.name}"
          value={field.options.join(', ')}
          onchange={({ currentTarget }) =>
            void run('field.update', {
              id: field.id,
              patch: { options: parseOptions(currentTarget.value) }
            })}
        />
      {:else}<span></span>{/if}
      <button class="link-button danger" onclick={() => void remove(field.id)}>Delete</button>
    </div>
  {/each}
  <form class="field" onsubmit={(event) => void create(event)}>
    <input type="text" aria-label="New field" placeholder="New field" bind:value={name} />
    <select aria-label="Type" bind:value={type}>
      {#each Object.entries(TYPES) as [value, label] (value)}<option {value}>{label}</option>{/each}
    </select>
    {#if hasOptions(type)}
      <input
        type="text"
        aria-label="Choices"
        placeholder="Choices, separated by commas"
        bind:value={options}
      />
    {:else}<span></span>{/if}
    <button class="button" disabled={!name.trim()}>Add</button>
  </form>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .field {
    display: grid;
    grid-template-columns: 190px 140px 1fr 70px;
    align-items: center;
    gap: 8px;
  }
  input {
    min-width: 0;
  }
  .danger {
    color: var(--danger);
  }
</style>
