<script lang="ts">
  import type { CustomField, CustomFieldValue } from '../../../shared/entities'
  import AutoTextarea from '../components/AutoTextarea.svelte'

  interface Props {
    field: CustomField
    value: CustomFieldValue | null
    onsave: (value: CustomFieldValue | null) => void
  }
  const { field, value, onsave }: Props = $props()

  const chosen = $derived(Array.isArray(value) ? value : [])

  function toggle(option: string): void {
    onsave(
      chosen.includes(option) ? chosen.filter((other) => other !== option) : [...chosen, option]
    )
  }
</script>

{#if field.type === 'text'}
  <AutoTextarea
    label={field.name}
    placeholder=""
    value={String(value ?? '')}
    onsave={(text) => onsave(text.trim() || null)}
  />
{:else if field.type === 'number'}
  <input
    type="number"
    step="any"
    aria-label={field.name}
    value={value ?? ''}
    onchange={({ currentTarget: { value: text } }) => onsave(text === '' ? null : Number(text))}
  />
{:else if field.type === 'date'}
  <input
    type="date"
    aria-label={field.name}
    value={value ?? ''}
    onchange={({ currentTarget }) => onsave(currentTarget.value || null)}
  />
{:else if field.type === 'select'}
  <select
    aria-label={field.name}
    value={value ?? ''}
    onchange={({ currentTarget }) => onsave(currentTarget.value || null)}
  >
    <option value=""></option>
    {#each field.options as option (option)}<option value={option}>{option}</option>{/each}
  </select>
{:else}
  <div class="options" role="group" aria-label={field.name}>
    {#each field.options as option (option)}
      <label>
        <input
          type="checkbox"
          checked={chosen.includes(option)}
          onchange={() => toggle(option)}
        />{option}
      </label>
    {/each}
  </div>
{/if}

<style>
  .options {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 14px;
  }
  label {
    display: flex;
    gap: 5px;
  }
</style>
