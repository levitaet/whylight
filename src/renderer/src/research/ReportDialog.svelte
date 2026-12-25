<script lang="ts">
  import type { ReportFormat } from '../../../shared/research'
  import AutoTextarea from '../components/AutoTextarea.svelte'
  import Dialog from '../components/Dialog.svelte'
  import { run, undoAction } from '../stores/history.svelte'
  import { kinds } from '../stores/kinds.svelte'
  import { LiveQuery } from '../stores/live-query.svelte'
  import { toasts } from '../stores/toasts.svelte'
  import { liveTemplates } from './queries'

  interface Props {
    paperId: string
    onclose: () => void
  }
  const { paperId, onclose }: Props = $props()

  const PLACEHOLDERS = [
    'title',
    'reference',
    'abstract',
    'summary',
    'highlights',
    'kind:Name',
    'notes'
  ]

  const templates = liveTemplates()
  let chosenId = $state<string | null>(null)
  const template = $derived(
    templates.value.find(({ id }) => id === chosenId) ?? templates.value.at(0) ?? null
  )
  const templateId = $derived(template?.id ?? null)
  let isEditing = $state(false)
  let format = $state<ReportFormat>('pdf')
  let includePaper = $state(false)
  let isSaving = $state(false)

  const preview = new LiveQuery<string>(
    async () => (templateId ? window.whylight.exports.previewReport(paperId, templateId) : ''),
    ['report_templates', 'papers', 'highlights', 'notes', 'read_throughs', 'clips'],
    ''
  )

  async function save(): Promise<void> {
    if (!templateId) return
    isSaving = true
    try {
      const path = await window.whylight.exports.saveReport({
        paperId,
        templateId,
        format,
        includePaper: format === 'pdf' && includePaper
      })
      if (path) {
        toasts.show(`Saved to ${path}`)
        onclose()
      }
    } catch (error) {
      toasts.error(error)
    } finally {
      isSaving = false
    }
  }

  async function duplicate(): Promise<void> {
    if (!template) return
    const { name, body } = template
    const copy = await run('template.create', { name: `${name} (copy)`, body })
    if (copy) chosenId = copy.id
  }

  async function remove(): Promise<void> {
    if (!templateId || (await run('template.remove', { id: templateId })) !== null) return
    chosenId = null
    toasts.show('Template deleted', undoAction)
  }
</script>

<Dialog title="Report" isWide {onclose}>
  {#if template}
    <div class="bar">
      <select
        aria-label="Template"
        value={template.id}
        onchange={({ currentTarget }) => (chosenId = currentTarget.value)}
      >
        {#each templates.value as { id, name } (id)}<option value={id}>{name}</option>{/each}
      </select>
      <button class="link-button" onclick={() => (isEditing = !isEditing)}>
        {isEditing ? 'Back to the report' : 'Edit template'}
      </button>
      {#if isEditing}
        <button class="link-button" onclick={() => void duplicate()}>Duplicate</button>
        <button class="link-button danger" onclick={() => void remove()}>Delete</button>
      {/if}
    </div>

    {#if isEditing}
      {#key template.id}
        <div class="editor">
          <AutoTextarea
            label="Template name"
            value={template.name}
            enterSaves
            onsave={(name) => void run('template.update', { id: template.id, patch: { name } })}
          />
          <AutoTextarea
            label="Template"
            value={template.body}
            onsave={(body) => void run('template.update', { id: template.id, patch: { body } })}
          />
          <p class="muted">
            Markdown with placeholders:
            {#each PLACEHOLDERS as name (name)}<code>{`{{${name}}}`}</code>{/each}
            <br />Kinds: {kinds.active.map(({ name }) => name).join(', ')}. A section with nothing
            to show is left out.
          </p>
        </div>
      {/key}
    {:else}
      <!-- Without allow-scripts nothing in the page can run. With an empty sandbox, Electron gives
           the frame its own process and leaves it blank. -->
      <iframe title="Report preview" sandbox="allow-same-origin" srcdoc={preview.value}></iframe>
    {/if}
  {/if}

  {#snippet actions()}
    <div class="options">
      <label><input type="radio" value="pdf" bind:group={format} />PDF</label>
      <label><input type="radio" value="markdown" bind:group={format} />Markdown</label>
      <label class:off={format !== 'pdf'}>
        <input type="checkbox" disabled={format !== 'pdf'} bind:checked={includePaper} />
        Add the paper with its highlights
      </label>
    </div>
    <button class="button" onclick={onclose}>Cancel</button>
    <button class="button primary" disabled={!template || isSaving} onclick={() => void save()}
      >{isSaving ? 'Saving…' : 'Save'}</button
    >
  {/snippet}
</Dialog>

<style>
  .bar,
  .options {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .options {
    flex: 1;
  }
  label {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .off {
    color: var(--text-faint);
  }
  iframe {
    width: 100%;
    height: 54vh;
    border: 1px solid var(--border);
    border-radius: var(--radius-small);
    background: #fff;
  }
  .editor {
    display: flex;
    flex-direction: column;
    gap: 8px;
    height: 54vh;
    overflow-y: auto;
  }
  .editor :global(textarea) {
    max-height: none;
    font:
      13px/1.5 Consolas,
      monospace;
  }
  code {
    margin-right: 6px;
    font:
      12px Consolas,
      monospace;
  }
  .danger {
    color: var(--danger);
  }
</style>
