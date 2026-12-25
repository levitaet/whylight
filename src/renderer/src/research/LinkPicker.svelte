<script lang="ts">
  import type { LinkEnd } from '../../../shared/research'
  import ItemPicker from '../components/ItemPicker.svelte'
  import { run } from '../stores/history.svelte'
  import { liveLinkTypes } from './queries'

  interface Props {
    from: LinkEnd
    onclose: () => void
  }
  const { from, onclose }: Props = $props()

  const types = liveLinkTypes()
  /** Both ways to read each type, so a link can start from either end. */
  const relations = $derived(
    types.value.flatMap(({ id, name, inverseName }) => [
      { typeId: id, label: name, isInverse: false },
      ...(inverseName === name ? [] : [{ typeId: id, label: inverseName, isInverse: true }])
    ])
  )
  let chosen = $state(0)

  function link(to: LinkEnd): void {
    const relation = relations[chosen]
    if (!relation) return
    const { typeId, isInverse } = relation
    onclose()
    void run('link.create', { typeId, ...(isInverse ? { from: to, to: from } : { from, to }) })
  }
</script>

<ItemPicker title="Link to" excludeId={from.id} onpick={link} {onclose}>
  <label>
    <span>This {from.type}</span>
    <select aria-label="Type of link" bind:value={chosen}>
      {#each relations as { label }, index (index)}<option value={index}>{label}</option>{/each}
    </select>
  </label>
</ItemPicker>

<style>
  label {
    display: flex;
    align-items: center;
    gap: 8px;
  }
</style>
