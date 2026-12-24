<script lang="ts">
  import { toasts } from '../stores/toasts.svelte'
</script>

<div class="toasts" role="status" aria-live="polite">
  {#each toasts.items as toast (toast.id)}
    <div class="toast" class:error={toast.tone === 'error'}>
      <span>{toast.text}</span>
      {#if toast.action}
        <button
          class="link-button"
          onclick={() => {
            toast.action?.run()
            toasts.dismiss(toast.id)
          }}>{toast.action.label}</button
        >
      {/if}
    </div>
  {/each}
</div>

<style>
  .toasts {
    position: fixed;
    bottom: 20px;
    left: 50%;
    translate: -50% 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    z-index: 100;
  }
  .toast {
    display: flex;
    gap: 14px;
    max-width: 560px;
    padding: 9px 16px;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
  }
  .toast.error {
    border-color: var(--danger);
    color: var(--danger);
  }
</style>
