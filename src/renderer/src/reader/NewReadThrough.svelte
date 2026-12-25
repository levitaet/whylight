<script lang="ts">
  import { run } from '../stores/history.svelte'

  const { paperId }: { paperId: string } = $props()

  let purpose = $state<string | null>(null)

  async function start(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    await run('readThrough.start', { paperId, purpose })
    purpose = null
  }

  const focus = (element: HTMLElement): void => element.focus()
</script>

{#if purpose === null}
  <button class="link-button" onclick={() => (purpose = '')}>Start a new read-through</button>
{:else}
  <form onsubmit={(event) => void start(event)}>
    <input
      type="text"
      aria-label="What for this time?"
      placeholder="What for this time? (optional)"
      bind:value={purpose}
      use:focus
      onkeydown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        purpose = null
      }}
    />
    <button class="button">Start</button>
  </form>
{/if}

<style>
  form {
    display: flex;
    gap: 6px;
    width: 100%;
  }
  input {
    flex: 1;
    min-width: 0;
  }
</style>
