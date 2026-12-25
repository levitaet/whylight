<script lang="ts">
  import X from '@lucide/svelte/icons/x'
  import { run } from '../stores/history.svelte'
  import { tagNames } from '../stores/tag-names.svelte'

  interface Props {
    target: 'paper' | 'highlight'
    /** The paper or highlight. */
    id: string
    tags: string[]
  }
  const { target, id, tags }: Props = $props()

  const listId = $props.id()
  let text = $state<string | null>(null)

  const set = (name: string, isTagged: boolean): void =>
    void run('tag.set', { name, target, ids: [id], isTagged })

  function submit(event: SubmitEvent): void {
    event.preventDefault()
    if (text?.trim()) set(text, true)
    text = ''
  }

  const focus = (element: HTMLElement): void => element.focus()
</script>

<div class="tags">
  {#each tags as name (name)}
    <span class="tag">
      {name}
      <button aria-label="Remove tag {name}" onclick={() => set(name, false)}
        ><X size={11} /></button
      >
    </span>
  {/each}
  {#if text !== null}
    <form onsubmit={submit}>
      <input
        type="text"
        aria-label="New tag"
        placeholder="Tag, then Enter"
        list={listId}
        bind:value={text}
        use:focus
        onblur={() => (text = null)}
        onkeydown={(event) => {
          if (event.key === 'Escape') text = null
        }}
      />
      <datalist id={listId}>
        {#each tagNames.all as name (name)}<option value={name}></option>{/each}
      </datalist>
    </form>
  {:else}
    <button class="link-button" onclick={() => (text = '')}>Add tag</button>
  {/if}
</div>

<style>
  .tags {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 6px;
    font-size: 12px;
  }
  .tag {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1px 4px 1px 8px;
    border-radius: 10px;
    background: var(--surface-hover);
  }
  .tag button {
    display: grid;
    place-items: center;
    padding: 2px;
    border: 0;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  input {
    width: 130px;
    padding: 1px 6px;
    font-size: 12px;
  }
</style>
