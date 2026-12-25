<script lang="ts">
  import ArrowDown from '@lucide/svelte/icons/arrow-down'
  import ArrowUp from '@lucide/svelte/icons/arrow-up'
  import Grip from '@lucide/svelte/icons/grip-vertical'
  import X from '@lucide/svelte/icons/x'
  import type { AuthorEntry } from '../../../shared/commands'
  import IconButton from '../components/IconButton.svelte'

  let { authors = $bindable() }: { authors: AuthorEntry[] } = $props()

  let dragged = $state<number | null>(null)

  function move(from: number, to: number): void {
    if (to < 0 || to >= authors.length || from === to) return
    const [moved] = authors.splice(from, 1)
    authors.splice(to, 0, moved)
  }

  function add(): void {
    authors.push({
      personId: null,
      name: '',
      affiliation: null,
      isCorresponding: false,
      isEqualContribution: false
    })
  }

  /** Reorders while dragging, so the list always shows the result. */
  function dragOver(event: DragEvent, index: number): void {
    if (dragged === null) return
    event.preventDefault()
    move(dragged, index)
    dragged = index
  }
</script>

<ol>
  {#each authors as author, index (author)}
    <li
      class:dragged={dragged === index}
      ondragover={(event) => dragOver(event, index)}
      ondrop={(event) => event.preventDefault()}
    >
      <span
        class="grip"
        role="presentation"
        draggable="true"
        ondragstart={() => (dragged = index)}
        ondragend={() => (dragged = null)}><Grip size={14} /></span
      >
      <input
        type="text"
        aria-label="Author {index + 1}"
        bind:value={
          () => author.name,
          (name) => {
            author.name = name
            // Another name is another person.
            author.personId = null
          }
        }
      />
      <label title="Shares first authorship or contributed equally">
        <input type="checkbox" bind:checked={author.isEqualContribution} /> Equal
      </label>
      <label title="Corresponding author">
        <input type="checkbox" bind:checked={author.isCorresponding} /> Contact
      </label>
      <IconButton
        icon={ArrowUp}
        label="Move up"
        disabled={index === 0}
        onclick={() => move(index, index - 1)}
      />
      <IconButton
        icon={ArrowDown}
        label="Move down"
        disabled={index === authors.length - 1}
        onclick={() => move(index, index + 1)}
      />
      <IconButton icon={X} label="Remove author" onclick={() => authors.splice(index, 1)} />
    </li>
  {/each}
</ol>
<button type="button" class="link-button" onclick={add}>Add author</button>

<style>
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 0;
  }
  li.dragged {
    opacity: 0.5;
  }
  .grip {
    display: grid;
    color: var(--text-faint);
    cursor: grab;
  }
  input[type='text'] {
    flex: 1;
    min-width: 0;
  }
  label {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
  }
</style>
