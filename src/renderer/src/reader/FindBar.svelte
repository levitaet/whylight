<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import ChevronUp from '@lucide/svelte/icons/chevron-up'
  import X from '@lucide/svelte/icons/x'
  import IconButton from '../components/IconButton.svelte'
  import type { FindResult } from './document-viewer'

  interface Props {
    result: FindResult | null
    onsearch: (query: string, options?: { again?: boolean; backwards?: boolean }) => void
    onclose: () => void
  }
  const { result, onsearch, onclose }: Props = $props()

  let query = $state('')

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') onsearch(query, { again: true, backwards: event.shiftKey })
    else if (event.key === 'Escape') onclose()
    else return
    event.preventDefault()
  }

  const focusNow = (element: HTMLInputElement): void => element.focus()
</script>

<div class="find" role="search">
  <input
    bind:value={query}
    use:focusNow
    aria-label="Find in this paper"
    placeholder="Find in this paper"
    oninput={() => onsearch(query)}
    {onkeydown}
  />
  <span class="muted count" role="status">
    {#if query && result}{result.total ? `${result.current} of ${result.total}` : 'No matches'}{/if}
  </span>
  <IconButton
    icon={ChevronUp}
    label="Previous match"
    keys="Shift+Enter"
    onclick={() => onsearch(query, { again: true, backwards: true })}
  />
  <IconButton
    icon={ChevronDown}
    label="Next match"
    keys="Enter"
    onclick={() => onsearch(query, { again: true })}
  />
  <IconButton icon={X} label="Close find" keys="Esc" onclick={onclose} />
</div>

<style>
  .find {
    position: absolute;
    top: 10px;
    right: 24px;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
  }
  .count {
    min-width: 76px;
    text-align: center;
    font-size: 12px;
  }
</style>
