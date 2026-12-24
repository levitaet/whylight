<script lang="ts">
  import { kinds } from '../stores/kinds.svelte'
  import KindIcon from './KindIcon.svelte'

  interface Props {
    selected?: string
    onpick: (kindId: string) => void
  }
  const { selected, onpick }: Props = $props()
</script>

<div class="kinds" role="group" aria-label="Highlight kind">
  {#each kinds.active as kind (kind.id)}
    <button
      aria-label={kind.name}
      aria-pressed={kind.id === selected}
      title={kind.shortcut ? `${kind.name} (${kind.shortcut})` : kind.name}
      style:--color={kind.color}
      onpointerdown={(event) => event.preventDefault()}
      onclick={() => onpick(kind.id)}
    >
      <KindIcon icon={kind.icon} size={16} />
    </button>
  {/each}
</div>

<style>
  .kinds {
    display: flex;
    gap: 4px;
  }
  button {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border: 2px solid transparent;
    border-radius: 50%;
    background: color-mix(in srgb, var(--color) 45%, var(--surface));
    color: var(--text);
    cursor: pointer;
  }
  button:hover {
    background: var(--color);
    color: #26241f;
  }
  button[aria-pressed='true'] {
    border-color: var(--text);
  }
</style>
