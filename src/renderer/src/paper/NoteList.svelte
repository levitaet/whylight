<script lang="ts">
  import Trash from '@lucide/svelte/icons/trash-2'
  import type { Note } from '../../../shared/entities'
  import type { ClipView } from '../../../shared/research'
  import AutoTextarea from '../components/AutoTextarea.svelte'
  import IconButton from '../components/IconButton.svelte'
  import ClipCard from '../research/ClipCard.svelte'
  import { run, undoAction } from '../stores/history.svelte'
  import { toasts } from '../stores/toasts.svelte'

  interface Props {
    paperId: string
    notes: Note[]
    /** Handwriting filed here. */
    clips: ClipView[]
  }
  const { paperId, notes, clips }: Props = $props()

  let isAdding = $state(false)

  async function add(body: string): Promise<void> {
    isAdding = false
    if (body.trim()) await run('note.create', { paperId, body })
  }

  async function remove(id: string): Promise<void> {
    await run('note.remove', { id })
    toasts.show('Note deleted', undoAction)
  }
</script>

<section>
  {#if notes.length > 0 || clips.length > 0 || isAdding}<h2>Extra notes</h2>{/if}
  {#each notes as { id, body } (id)}
    <div class="note">
      <AutoTextarea
        label="Note"
        value={body}
        onsave={(text) => void run('note.update', { id, patch: { body: text } })}
      />
      <IconButton icon={Trash} label="Delete note" onclick={() => void remove(id)} />
    </div>
  {/each}
  {#each clips as clip (clip.id)}<ClipCard {clip} />{/each}
  {#if isAdding}
    <AutoTextarea
      label="New note"
      placeholder="Saved when you leave this field"
      value=""
      autofocus
      onsave={(body) => void add(body)}
      onclose={() => (isAdding = false)}
    />
  {:else}
    <button class="link-button" onclick={() => (isAdding = true)}>Add a note</button>
  {/if}
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: 8px;
  }
  .note {
    display: flex;
    gap: 4px;
    width: 100%;
  }
</style>
