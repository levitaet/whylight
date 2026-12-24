<script lang="ts">
  import Trash from '@lucide/svelte/icons/trash-2'
  import type { Highlight } from '../../../shared/entities'
  import AutoTextarea from '../components/AutoTextarea.svelte'
  import IconButton from '../components/IconButton.svelte'
  import KindPicker from '../components/KindPicker.svelte'
  import { run } from '../stores/history.svelte'
  import { kinds } from '../stores/kinds.svelte'

  interface Props {
    highlight: Highlight
    onclose: () => void
    ondelete: () => void
  }
  const { highlight, onclose, ondelete }: Props = $props()
</script>

<div class="editor">
  <AutoTextarea
    label="Reason"
    value={highlight.reason}
    placeholder={kinds.byId(highlight.kindId).hint}
    autofocus
    enterSaves
    onsave={(reason) => void run('highlight.update', { id: highlight.id, patch: { reason } })}
    {onclose}
  />
  <div class="row">
    <KindPicker
      selected={highlight.kindId}
      onpick={(kindId) => void run('highlight.update', { id: highlight.id, patch: { kindId } })}
    />
    <IconButton icon={Trash} label="Delete highlight" onclick={ondelete} />
  </div>
</div>

<style>
  .editor {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 376px;
    padding: 10px;
  }
  .row {
    display: flex;
    justify-content: space-between;
  }
</style>
