<script lang="ts">
  import type { Facet, FacetId } from '../../../shared/search'

  interface Props {
    facets: Facet[]
    ontoggle: (facet: FacetId, value: string) => void
  }
  const { facets, ontoggle }: Props = $props()

  const SHORT_LIST = 7
  let expanded = $state<FacetId[]>([])

  const shown = $derived(facets.filter(({ values }) => values.length > 0))
</script>

{#each shown as { id, label, values } (id)}
  {@const isExpanded = expanded.includes(id)}
  <fieldset>
    <legend>{label}</legend>
    {#each values as { value, label: name, count, isSelected }, index (value)}
      {#if isExpanded || index < SHORT_LIST || isSelected}
        <label class:none={count === 0}>
          <input type="checkbox" checked={isSelected} onchange={() => ontoggle(id, value)} />
          <span class="name" title={name}>{name}</span>
          <span class="muted">{count}</span>
        </label>
      {/if}
    {/each}
    {#if values.length > SHORT_LIST}
      <button
        class="link-button"
        onclick={() =>
          (expanded = isExpanded ? expanded.filter((other) => other !== id) : [...expanded, id])}
      >
        {isExpanded ? 'Show fewer' : `Show all ${values.length}`}
      </button>
    {/if}
  </fieldset>
{/each}

<style>
  fieldset {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    margin: 0 0 18px;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 4px;
    padding: 0;
    font-size: 12px;
    font-weight: 600;
  }
  label {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 13px;
    cursor: pointer;
  }
  label.none .name {
    color: var(--text-faint);
  }
  .name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .muted {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .link-button {
    font-size: 12px;
  }
</style>
