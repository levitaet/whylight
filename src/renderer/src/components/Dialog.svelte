<script lang="ts">
  import type { Snippet } from 'svelte'

  interface Props {
    title: string
    isWide?: boolean
    onclose: () => void
    children: Snippet
    actions?: Snippet
  }
  const { title, isWide = false, onclose, children, actions }: Props = $props()

  const openNow = (element: HTMLDialogElement): void => element.showModal()
</script>

<dialog
  class:wide={isWide}
  use:openNow
  {onclose}
  aria-label={title}
  onkeydown={(event) => event.stopPropagation()}
>
  <h2>{title}</h2>
  <div class="content">{@render children()}</div>
  {#if actions}<footer>{@render actions()}</footer>{/if}
</dialog>

<style>
  dialog {
    width: min(520px, 90vw);
    padding: 22px 24px;
    background: var(--surface);
    color: var(--text);
    /* Views that open it may center their own text. */
    text-align: start;
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    box-shadow: var(--shadow);
  }
  dialog.wide {
    width: min(760px, 92vw);
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.35);
  }
  h2 {
    margin-bottom: 10px;
    font: 600 18px/1.3 var(--font-reading);
  }
  .content {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 20px;
  }
</style>
