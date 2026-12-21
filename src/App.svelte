<!-- The app shell: the screen on top of the navigator's stack, the open sheets and the toast. -->
<script lang="ts">
  import {navigator} from './app/navigation.ts';
  import SheetHost from './kit/ui/SheetHost.svelte';
  import ToastHost from './kit/ui/ToastHost.svelte';
  import Home from './ui/screens/Home.svelte';
  import IdeaScreen from './ui/screens/IdeaScreen.svelte';
  import Playground from './ui/screens/Playground.svelte';

  const route = $derived(navigator.current);
</script>

{#if route.screen === 'home'}
  <Home />
{:else if route.screen === 'idea'}
  <IdeaScreen ideaId={route.ideaId} />
{:else if route.screen === 'playground'}
  <Playground />
{/if}

<SheetHost />
<ToastHost />
