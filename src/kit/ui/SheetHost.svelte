<!-- Renders the open sheets of kit/sheets.svelte.ts, the newest on top. A sheet given as a loader shows once its code
     has loaded (a failed load drops it and says so). Mounted once, in App.svelte. -->
<script lang="ts">
  import {removeSheet, sheets, type OpenSheet} from '../sheets.svelte.ts';
  import {toast} from '../toasts.svelte.ts';
  import {reloadForNewBuildHasStarted} from '../update.ts';
  import Sheet from './Sheet.svelte';

  // bookkeeping of loads started, never rendered
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const loading = new Set<number>();
  function loadComponent(entry: OpenSheet) {
    if (!entry.load || loading.has(entry.id)) return;
    loading.add(entry.id);
    entry
      .load()
      .then((loaded) => (entry.component = loaded.default))
      .catch((error: unknown) => {
        removeSheet(entry.id);
        // a deploy removed this build's chunk: kit/update.ts is already reloading onto the new one
        if (reloadForNewBuildHasStarted()) return;
        console.error('A sheet failed to load', error);
        toast(navigator.onLine ? 'That didn’t open. Try again.' : 'That needs a connection the first time.');
      });
  }
  $effect(() => {
    for (const entry of sheets.open) if (!entry.component) loadComponent(entry);
  });
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape') sheets.open.at(-1)?.close();
  }}
/>

{#each sheets.open as entry, depth (entry.id)}
  {#if entry.component}
    <Sheet
      title={entry.title}
      {depth}
      onclosed={() => removeSheet(entry.id)}
      registerClose={(close) => (entry.close = close)}
    >
      <entry.component {...entry.props} close={() => entry.close()} />
    </Sheet>
  {/if}
{/each}
