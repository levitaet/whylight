<script lang="ts">
  import AutoTextarea from './AutoTextarea.svelte'

  interface Props {
    label: string
    value: string | null
    placeholder?: string
    /** Long texts keep Enter for new lines. */
    isLong?: boolean
    onsave: (value: string | null) => void
  }
  const { label, value, placeholder = '', isLong = false, onsave }: Props = $props()
</script>

<div class="field">
  <span class="muted" aria-hidden="true">{label}</span>
  <AutoTextarea
    {label}
    {placeholder}
    value={value ?? ''}
    enterSaves={!isLong}
    onsave={(text) => onsave(text.trim() || null)}
  />
</div>

<style>
  .field {
    display: grid;
    grid-template-columns: 130px 1fr;
    align-items: baseline;
    gap: 12px;
  }
</style>
