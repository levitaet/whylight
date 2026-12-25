<script lang="ts">
  import { foldText } from '../paper-filter'

  interface Option {
    id: string
    label: string
    depth?: number
  }
  interface Props {
    title: string
    options: Option[]
    /** How many of the papers are in each option. */
    counts: Record<string, number>
    /** How many papers are being organized. */
    total: number
    ontoggle: (option: Option, isMember: boolean) => void
    oncreate: (name: string) => void
  }
  const { title, options, counts, total, ontoggle, oncreate }: Props = $props()

  let text = $state('')
  const name = $derived(text.trim())
  const shown = $derived(options.filter(({ label }) => foldText(label).includes(foldText(name))))
  const exists = $derived(options.some(({ label }) => foldText(label) === foldText(name)))

  function submit(event: SubmitEvent): void {
    event.preventDefault()
    if (!name) return
    const match = options.find(({ label }) => foldText(label) === foldText(name))
    if (match) ontoggle(match, true)
    else oncreate(name)
    text = ''
  }
</script>

<section>
  <h3>{title}</h3>
  <form onsubmit={submit}>
    <input
      type="text"
      aria-label="{title}: find or create"
      placeholder="Find or create"
      bind:value={text}
    />
  </form>
  <div class="options">
    {#each shown as option (option.id)}
      {@const count = counts[option.id] ?? 0}
      <label style:padding-left="{(option.depth ?? 0) * 14}px">
        <input
          type="checkbox"
          checked={count === total}
          indeterminate={count > 0 && count < total}
          onchange={(event) => ontoggle(option, event.currentTarget.checked)}
        />
        <span>{option.label}</span>
      </label>
    {/each}
    {#if name && !exists}
      <button class="link-button" onclick={() => (oncreate(name), (text = ''))}>
        Create “{name}”
      </button>
    {/if}
  </div>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  h3 {
    font-size: 13px;
  }
  form input {
    width: 100%;
  }
  .options {
    display: flex;
    flex-direction: column;
    gap: 3px;
    height: 240px;
    overflow-y: auto;
  }
  label {
    display: flex;
    gap: 7px;
  }
  label span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
