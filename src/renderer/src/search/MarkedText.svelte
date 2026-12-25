<script lang="ts">
  import type { TextPart } from '../../../shared/search'

  const { parts }: { parts: TextPart[] } = $props()
</script>

{#each parts as { text, isMatch }, index (index)}{#if isMatch}<mark>{text}</mark
    >{:else}{text}{/if}{/each}

<style>
  mark {
    border-radius: 2px;
    background: var(--accent-soft);
    color: inherit;
    font-weight: 600;
  }
</style>
