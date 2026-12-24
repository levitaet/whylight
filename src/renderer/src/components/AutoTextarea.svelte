<script lang="ts">
  import { untrack } from 'svelte'

  interface Props {
    value: string
    label: string
    placeholder?: string
    autofocus?: boolean
    /** Enter saves and Shift+Enter starts a new line. Otherwise only leaving the field saves. */
    enterSaves?: boolean
    onsave: (value: string) => void
    onclose?: () => void
  }
  const {
    value,
    label,
    placeholder = '',
    autofocus = false,
    enterSaves = false,
    onsave,
    onclose
  }: Props = $props()

  let draft = $state(untrack(() => value))
  let isEditing = false

  // Follows undo and other outside changes, but never replaces what is being typed.
  $effect(() => {
    if (!isEditing) draft = value
  })

  function save(): void {
    isEditing = false
    if (draft !== value) onsave(draft)
  }

  function onkeydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }): void {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      draft = value
      isEditing = false
      event.currentTarget.blur()
      onclose?.()
    } else if (enterSaves && event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault()
      save()
      event.currentTarget.blur()
      onclose?.()
    }
  }

  function focusNow(element: HTMLTextAreaElement): void {
    if (autofocus) element.focus()
  }
</script>

<textarea
  bind:value={draft}
  use:focusNow
  aria-label={label}
  {placeholder}
  rows="1"
  oninput={() => (isEditing = true)}
  onblur={save}
  {onkeydown}></textarea>

<style>
  textarea {
    display: block;
    width: 100%;
    min-height: 34px;
    max-height: 40vh;
    field-sizing: content;
    resize: none;
    line-height: 1.5;
  }
</style>
