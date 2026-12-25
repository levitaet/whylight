<script lang="ts">
  import type { ClipView } from '../../../shared/research'
  import AutoTextarea from '../components/AutoTextarea.svelte'
  import { run, undoAction } from '../stores/history.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { toasts } from '../stores/toasts.svelte'
  import ClipImage from './ClipImage.svelte'

  interface Props {
    clip: ClipView
    maxWidth?: number
    /** Given when the clip can be taken off the highlight it is shown on. */
    ondetach?: () => void
  }
  const { clip, maxWidth, ondetach }: Props = $props()

  async function remove(): Promise<void> {
    await run('clip.remove', { id: clip.id })
    toasts.show('Handwriting deleted. Your notes PDF is unchanged.', undoAction)
  }
</script>

<div class="clip">
  <button
    class="image"
    title="Show in the notes"
    onclick={() => navigation.go({ name: 'notes', fileId: clip.fileId, clipId: clip.id })}
  >
    <ClipImage {clip} {maxWidth} />
  </button>
  <AutoTextarea
    label="What it says"
    placeholder="Type what it says, so search can find it"
    value={clip.transcription}
    enterSaves
    onsave={(transcription) => void run('clip.update', { id: clip.id, transcription })}
  />
  <p class="actions">
    {#if ondetach}<button class="link-button" onclick={ondetach}>Detach</button>{/if}
    <button class="link-button" onclick={() => void remove()}>Delete</button>
  </p>
</div>

<style>
  .clip {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
  }
  .image {
    align-self: start;
    max-width: 100%;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-small);
    background: none;
    cursor: pointer;
  }
  .image:hover {
    border-color: var(--accent);
  }
  .actions {
    display: flex;
    gap: 14px;
    font-size: 12px;
  }
</style>
