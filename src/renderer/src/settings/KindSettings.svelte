<script lang="ts">
  import type { KindPatch } from '../../../shared/commands'
  import type { HighlightKind } from '../../../shared/entities'
  import KindIcon from '../components/KindIcon.svelte'
  import { KIND_ICONS } from '../components/kind-icons'
  import { run } from '../stores/history.svelte'
  import { kinds } from '../stores/kinds.svelte'

  const save = (id: string, patch: KindPatch): void => void run('kind.update', { id, patch })

  function saveName(kind: HighlightKind, input: HTMLInputElement): void {
    const name = input.value.trim()
    if (name) save(kind.id, { name })
    else input.value = kind.name
  }

  const add = (): unknown =>
    run('kind.create', { name: 'New kind', icon: 'star', color: '#d9b38c', hint: '' })
</script>

<section>
  <h2>Highlight kinds</h2>
  <p class="muted">
    The hint appears in the empty reason field. Retired kinds stay on old highlights but aren't
    offered for new ones.
  </p>
  <div class="kinds">
    {#each kinds.all as kind (kind.id)}
      <div class="kind" class:retired={kind.isRetired}>
        <input
          type="color"
          aria-label="Color of {kind.name}"
          value={kind.color}
          onchange={({ currentTarget }) => save(kind.id, { color: currentTarget.value })}
        />
        <span class="icon"><KindIcon icon={kind.icon} size={16} /></span>
        <select
          aria-label="Icon of {kind.name}"
          value={kind.icon}
          onchange={({ currentTarget }) => save(kind.id, { icon: currentTarget.value })}
        >
          {#each Object.keys(KIND_ICONS) as icon (icon)}<option>{icon}</option>{/each}
        </select>
        <input
          type="text"
          aria-label="Name"
          value={kind.name}
          onchange={({ currentTarget }) => saveName(kind, currentTarget)}
        />
        <input
          type="text"
          aria-label="Hint of {kind.name}"
          placeholder="Hint"
          value={kind.hint}
          onchange={({ currentTarget }) => save(kind.id, { hint: currentTarget.value.trim() })}
        />
        <select
          aria-label="Key of {kind.name}"
          title="Keyboard shortcut"
          value={kind.shortcut ?? ''}
          onchange={({ currentTarget }) => save(kind.id, { shortcut: currentTarget.value || null })}
        >
          <option value="">No key</option>
          {#each '123456789' as key (key)}<option>{key}</option>{/each}
        </select>
        <button class="link-button" onclick={() => save(kind.id, { isRetired: !kind.isRetired })}
          >{kind.isRetired ? 'Bring back' : 'Retire'}</button
        >
      </div>
    {/each}
  </div>
  <button class="link-button" onclick={() => void add()}>Add a kind</button>
</section>

<style>
  section,
  .kinds {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .kind {
    display: grid;
    grid-template-columns: 34px 18px 96px 130px 1fr 78px 70px;
    align-items: center;
    gap: 8px;
  }
  .kind.retired input,
  .kind.retired .icon {
    opacity: 0.5;
  }
  .icon {
    display: grid;
  }
  input[type='color'] {
    width: 34px;
    height: 30px;
    padding: 2px;
  }
  input[type='text'] {
    min-width: 0;
  }
</style>
