<script lang="ts">
  import type { MetadataState } from '../../../shared/entities'
  import { run, undoAction } from '../stores/history.svelte'
  import { toasts } from '../stores/toasts.svelte'

  interface Props {
    paperId: string
    state: MetadataState
    onsearch: () => void
    onedit: () => void
  }
  const { paperId, state, onsearch, onedit }: Props = $props()

  const MESSAGES: Record<Exclude<MetadataState, 'found' | 'kept_empty'>, string> = {
    pending: 'Looking up title, authors and venue…',
    needs_review: 'There are possible matches. Choose the right one.',
    not_found: 'Metadata not found.',
    unavailable: 'The metadata sources could not be reached.'
  }

  async function keepEmpty(): Promise<void> {
    await run('metadata.keepEmpty', { paperId })
    toasts.show('Fields stay empty. You can look again at any time.', undoAction)
  }
</script>

{#if state !== 'found' && state !== 'kept_empty'}
  <div class="status" role="status">
    <span class="message">{MESSAGES[state]}</span>
    {#if state !== 'pending'}
      <button class="button primary" onclick={onsearch}>
        {state === 'needs_review' ? 'See matches' : 'Search again'}
      </button>
      <button class="button" onclick={onedit}>Add manually</button>
      <button class="button" onclick={() => void keepEmpty()}>Keep empty</button>
    {/if}
  </div>
{/if}

<style>
  .status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 10px 14px;
    background: var(--accent-soft);
    border-radius: var(--radius);
  }
  .message {
    flex: 1;
    min-width: 220px;
  }
</style>
