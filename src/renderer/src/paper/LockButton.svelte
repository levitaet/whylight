<script lang="ts">
  import Lock from '@lucide/svelte/icons/lock'
  import LockOpen from '@lucide/svelte/icons/lock-open'
  import type { FieldSource } from '../../../shared/entities'
  import { SOURCE_NAMES, type FieldOrigin, type LockableField } from '../../../shared/metadata'
  import { formatDate } from '../format'
  import { run } from '../stores/history.svelte'

  interface Props {
    paperId: string
    field: LockableField
    label: string
    origin: FieldSource | undefined
  }
  const { paperId, field, label, origin }: Props = $props()

  const isLocked = $derived(origin?.locked ?? false)
  const provenance = $derived(
    origin
      ? `From ${SOURCE_NAMES[origin.source as FieldOrigin] ?? origin.source}, ${formatDate(origin.fetchedAt)}. `
      : ''
  )
</script>

<button
  type="button"
  class:locked={isLocked}
  aria-pressed={isLocked}
  aria-label="Lock {label}"
  title="{provenance}{isLocked
    ? 'Locked: lookups never change it. Click to unlock.'
    : 'Lookups may change it. Click to lock.'}"
  onclick={() => void run('metadata.lock', { paperId, field, locked: !isLocked })}
>
  {#if isLocked}<Lock size={14} />{:else}<LockOpen size={14} />{/if}
</button>

<style>
  button {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    background: none;
    color: var(--text-faint);
    cursor: pointer;
  }
  .locked {
    color: var(--accent);
  }
</style>
