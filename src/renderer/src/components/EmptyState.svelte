<script lang="ts">
  import type { Snippet } from 'svelte'

  interface Props {
    title: string
    children?: Snippet
  }
  const { title, children }: Props = $props()
</script>

<div class="empty">
  <p class="title">{title}</p>
  {@render children?.()}
</div>

<style>
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 72px 24px;
    color: var(--text-muted);
    text-align: center;
  }
  .title {
    color: var(--text);
    font: 600 18px/1.4 var(--font-reading);
  }
</style>
