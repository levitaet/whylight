<script lang="ts">
  import type { Component } from 'svelte'

  interface Props {
    icon: Component<{ size?: number }>
    label: string
    /** Shown in the tooltip. */
    keys?: string
    pressed?: boolean
    disabled?: boolean
    onclick: () => void
  }
  const { icon: Icon, label, keys, pressed, disabled = false, onclick }: Props = $props()
</script>

<button
  aria-label={label}
  title={keys ? `${label} (${keys})` : label}
  aria-pressed={pressed}
  {disabled}
  {onclick}
>
  <Icon size={17} />
</button>

<style>
  button {
    display: grid;
    place-items: center;
    flex: none;
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: var(--radius-small);
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    background: var(--surface-hover);
    color: var(--text);
  }
  button[aria-pressed='true'] {
    background: var(--accent-soft);
    color: var(--accent);
  }
  button:disabled {
    opacity: 0.4;
    cursor: default;
  }
</style>
