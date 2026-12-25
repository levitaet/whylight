<script lang="ts">
  import { plural } from '../../../shared/text'
  import type { PaperFile } from '../../../shared/views'
  import { formatBytes, formatDate } from '../format'
  import { importer } from '../stores/importer.svelte'

  interface Props {
    paperId: string
    files: PaperFile[]
  }
  const { paperId, files }: Props = $props()

  const describe = ({ pageCount, sizeBytes, createdAt }: PaperFile): string =>
    [plural(pageCount, 'page'), formatBytes(sizeBytes), `added ${formatDate(createdAt)}`].join(
      ' · '
    )
</script>

<section>
  <h2>PDF{files.length > 1 ? ' versions' : ''}</h2>
  <ul>
    {#each files as file (file.id)}
      <li>
        <div>
          <span>{file.originalName}</span>
          {#if file.isMissing}<span class="flag">PDF needed</span>{/if}
          {#if file.isPrimary && files.length > 1}<span class="flag">In use</span>{/if}
          <br /><span class="muted">{describe(file)}</span>
        </div>
        {#if !file.isPrimary && !file.isMissing}
          <button class="button" onclick={() => void importer.switchTo(file.id)}
            >Use this one</button
          >
        {/if}
        {#if !file.isMissing}
          <button class="button" onclick={() => void window.whylight.library.showInFolder(file.id)}
            >Show in folder</button
          >
        {/if}
      </li>
    {/each}
  </ul>
  <button class="link-button" onclick={() => void importer.attachChosen(paperId)}>
    Add another version
  </button>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: 8px;
  }
  ul {
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 0;
  }
  li div {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
