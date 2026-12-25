<script lang="ts">
  import type { PaperPatch } from '../../../shared/commands'
  import type { Paper } from '../../../shared/entities'
  import EditableField from '../components/EditableField.svelte'
  import { run } from '../stores/history.svelte'

  const { paper }: { paper: Paper } = $props()

  type ContextField = 'foundVia' | 'recommendedBy' | 'whyNow' | 'historicalContext'
  const FIELDS: { field: ContextField; label: string; hint: string; isLong?: boolean }[] = [
    { field: 'foundVia', label: 'Found via', hint: 'A citation, a talk, a search…' },
    { field: 'recommendedBy', label: 'Recommended by', hint: 'Who told you about it' },
    { field: 'whyNow', label: 'Why now', hint: 'What you hope to get from it' },
    {
      field: 'historicalContext',
      label: 'Background',
      hint: 'What it built on and what followed',
      isLong: true
    }
  ]

  let isOpen = $state(false)
  const isEmpty = $derived(FIELDS.every(({ field }) => !paper[field]))

  const save = (patch: PaperPatch): void => void run('paper.update', { ids: [paper.id], patch })
</script>

{#if isEmpty && !isOpen}
  <button class="link-button" onclick={() => (isOpen = true)}>Add why you're reading this</button>
{:else}
  <section>
    <h2>Context</h2>
    {#each FIELDS as { field, label, hint, isLong } (field)}
      <EditableField
        {label}
        {isLong}
        placeholder={hint}
        value={paper[field]}
        onsave={(value) => save({ [field]: value })}
      />
    {/each}
  </section>
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .link-button {
    align-self: start;
  }
</style>
