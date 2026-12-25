<script lang="ts">
  import type { MergeChoices, MergeConflict, MergeSummary, Side } from '../../../shared/backup'
  import { plural } from '../../../shared/text'
  import Dialog from '../components/Dialog.svelte'
  import { formatDateTime } from '../format'

  interface Props {
    summary: MergeSummary
    onclose: () => void
    onmerge: (choices: MergeChoices) => void
  }
  const { summary, onclose, onmerge }: Props = $props()

  let choices = $state<MergeChoices>({})
  const chosen = ({ id, suggested }: MergeConflict): Side => choices[id] ?? suggested

  const news = $derived(
    [
      summary.added.papers && plural(summary.added.papers, 'new paper'),
      summary.added.highlights && plural(summary.added.highlights, 'new highlight'),
      summary.added.notes && plural(summary.added.notes, 'new note'),
      summary.changed && plural(summary.changed, 'other change')
    ].filter(Boolean)
  )

  function chooseAll(side: Side): void {
    choices = Object.fromEntries(summary.conflicts.map(({ id }) => [id, side]))
  }
</script>

{#snippet option(conflict: MergeConflict, side: Side, origin: string, text: string, at: string)}
  <label class:chosen={chosen(conflict) === side}>
    <input
      type="radio"
      name={conflict.id}
      checked={chosen(conflict) === side}
      onchange={() => (choices[conflict.id] = side)}
    />
    <span>
      <span class="text">{text}</span>
      <small class="muted">{origin}, {formatDateTime(at)}</small>
    </span>
  </label>
{/snippet}

<Dialog title="Merge this backup into your library" isWide {onclose}>
  {#if news.length > 0}
    <p>Brings in {news.join(', ')}.</p>
  {:else if summary.conflicts.length === 0}
    <p>Your library already has everything in this backup.</p>
  {/if}
  {#if summary.conflicts.length > 0}
    <div class="heading">
      <p>
        {plural(summary.conflicts.length, 'thing')} changed on both sides. Pick what to keep.
      </p>
      <button class="link-button" onclick={() => chooseAll('mine')}>Keep all mine</button>
      <button class="link-button" onclick={() => chooseAll('theirs')}
        >Use all from the backup</button
      >
    </div>
    <ul>
      {#each summary.conflicts as conflict (conflict.id)}
        <li>
          <fieldset>
            <legend><b>{conflict.field}</b> <span class="item">{conflict.item}</span></legend>
            <div class="sides">
              {@render option(conflict, 'mine', 'This library', conflict.mine, conflict.mineAt)}
              {@render option(conflict, 'theirs', 'Backup', conflict.theirs, conflict.theirsAt)}
            </div>
          </fieldset>
        </li>
      {/each}
    </ul>
  {/if}
  {#snippet actions()}
    <button class="button" onclick={onclose}>Cancel</button>
    <button class="button primary" onclick={() => onmerge($state.snapshot(choices))}>Merge</button>
  {/snippet}
</Dialog>

<style>
  .heading {
    display: flex;
    align-items: baseline;
    gap: 16px;
  }
  .heading p {
    flex: 1;
  }
  ul {
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-height: 50vh;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }
  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    display: flex;
    gap: 8px;
    max-width: 100%;
    margin-bottom: 6px;
    padding: 0;
  }
  .item {
    overflow: hidden;
    color: var(--text-muted);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sides {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  label {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  label.chosen {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .text {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 5;
    line-clamp: 5;
    overflow: hidden;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
</style>
