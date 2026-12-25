<script lang="ts">
  import type { CustomFieldValue, CustomValue } from '../../../shared/entities'
  import FieldInput from '../organize/FieldInput.svelte'
  import { liveFields } from '../organize/queries'
  import { run } from '../stores/history.svelte'

  interface Props {
    paperId: string
    values: CustomValue[]
  }
  const { paperId, values }: Props = $props()

  const fields = liveFields()
  const valueOf = (fieldId: string): CustomFieldValue | null =>
    values.find((value) => value.fieldId === fieldId)?.value ?? null
</script>

{#if fields.value.length > 0}
  <section>
    <h2>My fields</h2>
    {#each fields.value as field (field.id)}
      <div class="field">
        <span class="muted" aria-hidden="true">{field.name}</span>
        <FieldInput
          {field}
          value={valueOf(field.id)}
          onsave={(value) =>
            void run('field.setValue', { fieldId: field.id, paperIds: [paperId], value })}
        />
      </div>
    {/each}
  </section>
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .field {
    display: grid;
    grid-template-columns: 130px 1fr;
    align-items: baseline;
    justify-items: start;
    gap: 12px;
  }
</style>
