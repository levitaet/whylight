<script lang="ts">
  import X from '@lucide/svelte/icons/x'
  import type { CommandInput } from '../../../shared/commands'
  import type { Highlight, QuestionStatus } from '../../../shared/entities'
  import { QUESTION_STATUS_LABELS } from '../../../shared/reading'
  import type { ItemReference } from '../../../shared/views'
  import AutoTextarea from '../components/AutoTextarea.svelte'
  import ItemPicker from '../components/ItemPicker.svelte'
  import { run } from '../stores/history.svelte'
  import { navigation } from '../stores/navigation.svelte'

  interface Props {
    highlight: Highlight
    answeredBy: ItemReference | null
  }
  const { highlight, answeredBy }: Props = $props()

  let isPicking = $state(false)
  const status = $derived(highlight.questionStatus ?? 'open')

  const save = (change: Omit<CommandInput<'question.answer'>, 'highlightId'>): void =>
    void run('question.answer', { highlightId: highlight.id, ...change })

  /** Writing an answer answers the question, and clearing the last one opens it again. */
  function saveText(answer: string): void {
    const isAnswered = answer.trim() !== '' || answeredBy !== null
    save({ answer, status: isAnswered ? 'answered' : 'open' })
  }

  function open({ type, id, paperId }: ItemReference): void {
    if (type === 'paper') navigation.go({ name: 'paper', paperId })
    else navigation.go({ name: 'reader', paperId, highlightId: id })
  }
</script>

<div class="question">
  <select
    aria-label="Question status"
    value={status}
    onchange={({ currentTarget }) => save({ status: currentTarget.value as QuestionStatus })}
  >
    {#each Object.entries(QUESTION_STATUS_LABELS) as [value, label] (value)}
      <option {value}>{label}</option>
    {/each}
  </select>
  {#if answeredBy}
    <span class="link">
      <button class="link-button" onclick={() => open(answeredBy)}>{answeredBy.label}</button>
      <button
        class="remove"
        aria-label="Remove the linked answer"
        onclick={() => save({ answeredBy: null, status: highlight.answer ? status : 'open' })}
        ><X size={12} /></button
      >
    </span>
  {:else}
    <button class="link-button" onclick={() => (isPicking = true)}>Link the answer</button>
  {/if}
</div>
<AutoTextarea
  label="Answer"
  value={highlight.answer ?? ''}
  placeholder="Answer"
  enterSaves
  onsave={saveText}
/>

{#if isPicking}
  <ItemPicker
    title="What answers this?"
    excludeId={highlight.id}
    onpick={(item) => {
      isPicking = false
      save({ answeredBy: item, status: 'answered' })
    }}
    onclose={() => (isPicking = false)}
  />
{/if}

<style>
  .question {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 12px;
  }
  select {
    padding: 1px 4px;
  }
  .link {
    display: flex;
    gap: 4px;
    min-width: 0;
  }
  .link .link-button {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .remove {
    display: grid;
    place-items: center;
    padding: 0 2px;
    border: 0;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
</style>
