<script lang="ts">
  import X from '@lucide/svelte/icons/x'
  import type { LinkView } from '../../../shared/research'
  import AutoTextarea from '../components/AutoTextarea.svelte'
  import { run, undoAction } from '../stores/history.svelte'
  import { navigation, routeTo } from '../stores/navigation.svelte'
  import { toasts } from '../stores/toasts.svelte'

  interface Props {
    links: LinkView[]
    /** Says which highlight each link starts from, for lists that mix them. */
    showsOrigin?: boolean
  }
  const { links, showsOrigin = false }: Props = $props()

  async function remove(id: string): Promise<void> {
    await run('link.remove', { id })
    toasts.show('Link deleted', undoAction)
  }
</script>

<ul>
  <!-- A link inside one paper is listed once from each end. -->
  {#each links as { id, label, note, here, there } (id + here.id)}
    <li>
      <p>
        {#if showsOrigin && here.type === 'highlight'}
          <button class="link-button" onclick={() => navigation.go(routeTo(here))}
            >{here.label}</button
          >
        {/if}
        <span class="type">{label}</span>
        <button class="link-button" onclick={() => navigation.go(routeTo(there))}
          >{there.label}</button
        >
        <button class="remove" aria-label="Delete link" onclick={() => void remove(id)}
          ><X size={13} /></button
        >
      </p>
      <AutoTextarea
        label="Note on the link"
        placeholder="Why are these linked?"
        value={note ?? ''}
        enterSaves
        onsave={(text) => void run('link.update', { id, note: text })}
      />
    </li>
  {/each}
</ul>

<style>
  ul {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .type {
    margin-right: 4px;
    font-size: 12px;
    font-weight: 600;
  }
  .link-button {
    display: inline;
    margin-right: 4px;
  }
  .remove {
    padding: 0 2px;
    border: 0;
    background: none;
    color: var(--text-muted);
    vertical-align: -2px;
    cursor: pointer;
  }
  li :global(textarea) {
    min-height: 0;
    margin-inline: -6px;
    width: calc(100% + 12px);
    padding: 1px 6px;
    border-color: transparent;
    background: none;
    color: var(--text-muted);
    font-size: 13px;
  }
  li :global(textarea:hover),
  li :global(textarea:focus) {
    border-color: var(--border-strong);
  }
</style>
