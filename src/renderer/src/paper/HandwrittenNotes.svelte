<script lang="ts">
  import type { PaperFile } from '../../../shared/views'
  import { plural } from '../../../shared/text'
  import { run, undoAction } from '../stores/history.svelte'
  import { navigation } from '../stores/navigation.svelte'
  import { toasts } from '../stores/toasts.svelte'

  interface Props {
    paperId: string
    files: PaperFile[]
  }
  const { paperId, files }: Props = $props()

  let isAttaching = $state(false)

  async function attach(): Promise<void> {
    isAttaching = true
    try {
      const file = await window.whylight.library.attachNotes(paperId)
      if (file) {
        toasts.show(
          file.hasText
            ? 'Notes attached. Search can find the recognized words.'
            : 'Notes attached. Their handwriting was not recognized, so search cannot read it.',
          undoAction
        )
      }
    } catch (error) {
      toasts.error(error)
    } finally {
      isAttaching = false
    }
  }

  async function remove(id: string): Promise<void> {
    await run('notesFile.remove', { id })
    toasts.show('Notes moved to the trash', undoAction)
  }
</script>

<section>
  <h2>Handwritten notes</h2>
  {#if files.length > 0}
    <ul>
      {#each files as { id, originalName, pageCount, hasText, isMissing } (id)}
        <li>
          <div>
            <span>{originalName}</span>
            {#if isMissing}<span class="flag">PDF needed</span>{/if}
            <br />
            <span class="muted">
              {plural(pageCount, 'page')} · {hasText
                ? 'handwriting recognized'
                : 'handwriting not recognized, search can’t read it'}
            </span>
          </div>
          {#if !isMissing}
            <button class="button" onclick={() => navigation.go({ name: 'notes', fileId: id })}>
              Open
            </button>
          {/if}
          <button class="button" onclick={() => void remove(id)}>Remove</button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="muted">
      Export your notes as a PDF, for example from Goodnotes, and keep them with the paper.
    </p>
  {/if}
  <button class="link-button" disabled={isAttaching} onclick={() => void attach()}>
    {isAttaching ? 'Attaching…' : 'Attach a PDF of notes'}
  </button>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: 8px;
  }
  ul {
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 0;
  }
  li div {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
