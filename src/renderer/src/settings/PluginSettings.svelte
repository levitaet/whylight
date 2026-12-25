<script lang="ts">
  import type { PluginManifest, PluginView } from '../../../shared/plugins'
  import { plural } from '../../../shared/text'
  import Dialog from '../components/Dialog.svelte'
  import { toasts } from '../stores/toasts.svelte'

  let plugins = $state.raw<PluginView[]>([])
  let asking = $state.raw<PluginManifest | null>(null)

  async function attempt(action: () => Promise<unknown>): Promise<void> {
    try {
      await action()
      plugins = await window.whylight.plugins.list()
    } catch (error) {
      toasts.error(error)
    }
  }
  const reload = (): unknown => attempt(async () => {})
  reload()

  function turnOn({ id, permissions }: PluginManifest): void {
    asking = null
    void attempt(() => window.whylight.plugins.turnOn(id, permissions))
  }

  /** In plain words, what turning it on means. */
  function effectsOf(plugin: PluginManifest): string[] {
    const { permissions, hasMetadataSource, exporters, highlightKinds, reportTemplates } = plugin
    const names = (items: { name: string }[]): string => items.map(({ name }) => name).join(', ')
    return [
      hasMetadataSource &&
        `Looks up papers at ${permissions.hosts.join(', ')}. It gets a paper's title and ids, not your notes or the PDF.`,
      exporters.length > 0 &&
        `Exports to ${names(exporters)}. It gets the papers you export, with highlights and notes, and can't send them anywhere.`,
      highlightKinds.length > 0 &&
        `Adds ${plural(highlightKinds.length, 'highlight kind')}: ${names(highlightKinds)}.`,
      reportTemplates.length > 0 &&
        `Adds ${plural(reportTemplates.length, 'report template')}: ${names(reportTemplates)}.`
    ].filter((effect) => typeof effect === 'string')
  }
</script>

<svelte:window onfocus={reload} />

<section>
  <h2>Plug-ins</h2>
  <p class="muted">
    Put a plug-in in its folder, and it shows up here. It does nothing until you turn it on.
  </p>
  {#if plugins.length > 0}
    <ul>
      {#each plugins as plugin (plugin.folder)}
        <li>
          {#if plugin.manifest}
            {@const { manifest, isOn, wantsMore } = plugin}
            <label>
              <input
                type="checkbox"
                checked={isOn}
                onclick={(event) => {
                  // It stays as it is until the change went through.
                  event.preventDefault()
                  if (isOn) void attempt(() => window.whylight.plugins.turnOff(manifest.id))
                  else asking = manifest
                }}
              />
              {manifest.name} <span class="muted">{manifest.version}</span>
            </label>
            <p class="muted">
              {manifest.description}
              {#if wantsMore}
                <strong>Off, because this version asks for more. Turn it on to see what.</strong>
              {/if}
            </p>
          {:else}
            <span>{plugin.folder}</span>
            <p class="problem">{plugin.problem}</p>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  <div>
    <button class="button" onclick={() => void attempt(() => window.whylight.plugins.openFolder())}>
      Open plug-ins folder
    </button>
  </div>
</section>

{#if asking}
  {@const plugin = asking}
  <Dialog title="Turn on {plugin.name}?" onclose={() => (asking = null)}>
    <ul class="effects">
      {#each effectsOf(plugin) as effect (effect)}<li>{effect}</li>{/each}
    </ul>
    {#snippet actions()}
      <button class="button" onclick={() => (asking = null)}>Cancel</button>
      <button class="button primary" onclick={() => turnOn(plugin)}>Turn on</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  ul {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .effects {
    padding-left: 18px;
    list-style: disc;
  }
  li p {
    margin: 2px 0 0 24px;
  }
  .problem {
    color: var(--danger);
  }
</style>
