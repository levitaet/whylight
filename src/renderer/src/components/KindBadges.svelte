<script lang="ts">
  import { kinds } from '../stores/kinds.svelte'
  import KindIcon from './KindIcon.svelte'

  interface Props {
    counts: Record<string, number>
    openQuestions: number
  }
  const { counts, openQuestions }: Props = $props()

  const shown = $derived(kinds.all.filter(({ id, showBadge }) => showBadge && counts[id] > 0))
</script>

<span class="badges">
  {#each shown as kind (kind.id)}
    {@const answered = kind.isQuestion && openQuestions === 0}
    <span
      class="badge"
      style:--color={kind.color}
      title="{kind.name}: {counts[kind.id]}{answered ? ', all answered' : ''}"
    >
      <KindIcon icon={kind.icon} size={12} />{counts[kind.id]}{answered ? ' ✓' : ''}
    </span>
  {/each}
</span>

<style>
  .badges {
    display: flex;
    gap: 4px;
    overflow: hidden;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 0 6px;
    border-radius: 9px;
    background: color-mix(in srgb, var(--color) 35%, var(--surface));
    font-size: 11px;
    line-height: 18px;
  }
</style>
