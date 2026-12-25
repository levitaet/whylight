<script lang="ts">
  import type { Job, JobState } from '../../../shared/jobs'
  import { formatTime } from '../format'
  import { jobs } from '../stores/jobs.svelte'
  import Dialog from './Dialog.svelte'

  const { onclose }: { onclose: () => void } = $props()

  const STATE_LABELS: Record<JobState, string> = {
    running: 'Running',
    pending: 'Next',
    waiting: 'Waiting',
    failed: 'Failed'
  }
  const describe = ({ state, error, runAfter }: Job): string =>
    [
      STATE_LABELS[state],
      state === 'waiting' && `tries again at ${formatTime(runAfter)}`,
      (state === 'waiting' || state === 'failed') && error
    ]
      .filter(Boolean)
      .join(' · ')
</script>

<Dialog title="Background work" {onclose}>
  {#if jobs.all.length === 0}
    <p class="muted">Everything is done.</p>
  {/if}
  <ul>
    {#each jobs.all as job (job.id)}
      <li>
        <div class="text">
          <span class="label">{job.label}</span>
          <span class={job.state === 'failed' ? 'danger' : 'muted'}>{describe(job)}</span>
        </div>
        {#if job.state === 'failed' || job.state === 'waiting'}
          <button class="button" onclick={() => void jobs.retry(job.id)}>Try now</button>
          <button class="button" onclick={() => void jobs.dismiss(job.id)}>Dismiss</button>
        {/if}
      </li>
    {/each}
  </ul>
  {#snippet actions()}<button class="button" onclick={onclose}>Close</button>{/snippet}
</Dialog>

<style>
  ul {
    max-height: 50vh;
    margin: 0;
    padding: 0;
    overflow: auto;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .text {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    font-size: 12px;
  }
  .label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14px;
  }
  .danger {
    color: var(--danger);
  }
</style>
