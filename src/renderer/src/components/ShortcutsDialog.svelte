<script lang="ts">
  import { kinds } from '../stores/kinds.svelte'
  import { shortcutGroups } from '../stores/shortcut-catalog'
  import Dialog from './Dialog.svelte'

  interface Props {
    onclose: () => void
  }
  const { onclose }: Props = $props()

  const groups = $derived([
    ...shortcutGroups.map(({ title, actions }) => ({
      title,
      items: Object.values(actions).map(({ label, keys: [keys] }) => ({ label, keys }))
    })),
    {
      title: 'Highlight the selection as',
      items: kinds.active.flatMap(({ name, shortcut }) =>
        shortcut ? [{ label: name, keys: shortcut }] : []
      )
    }
  ])
</script>

<Dialog title="Keyboard shortcuts" isWide {onclose}>
  <div class="scroll">
    <div class="groups">
      {#each groups as { title, items } (title)}
        <section>
          <h3>{title}</h3>
          <dl>
            {#each items as { label, keys } (label)}
              <dt>{label}</dt>
              <dd>
                {#each keys.split(/\+(?=.)/) as key (key)}<kbd>{key}</kbd>{/each}
              </dd>
            {/each}
          </dl>
        </section>
      {/each}
    </div>
  </div>
  {#snippet actions()}
    <button class="button primary" onclick={onclose}>Close</button>
  {/snippet}
</Dialog>

<style>
  .scroll {
    max-height: 62vh;
    overflow-y: auto;
  }
  .groups {
    columns: 2;
    column-gap: 32px;
  }
  section {
    margin-bottom: 18px;
    break-inside: avoid;
  }
  h3 {
    margin-bottom: 6px;
    font-weight: 600;
  }
  dl {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 5px 12px;
    margin: 0;
  }
  dd {
    margin: 0;
    text-align: right;
  }
  kbd {
    margin-left: 3px;
    padding: 1px 6px;
    background: var(--bg);
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    font: 12px/1.4 var(--font-ui, inherit);
  }
</style>
