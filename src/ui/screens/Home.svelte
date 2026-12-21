<!-- The home screen: a 3D hero (drag to spin; tap to open the playground), and the list of ideas. -->
<script lang="ts">
  import {shownIdeas} from '../../app/ideas.svelte.ts';
  import {navigator} from '../../app/navigation.ts';
  import Stage from '../../kit/stage/Stage.svelte';
  import {fold, pulse, reorder, reveal} from '../../kit/transitions.ts';
  import Screen from '../../kit/ui/Screen.svelte';
  import Icon from '../parts/Icon.svelte';
  import IdeaRow from '../parts/IdeaRow.svelte';
  import {openAddIdea, openSettings} from '../sheets/index.ts';

  const ideas = $derived(shownIdeas());
</script>

<Screen id="home" title="Ideas" largeTitle>
  {#snippet actions()}
    <button class="barButton" id="openSettings" aria-label="Settings" onclick={openSettings}>
      <Icon name="settings" />
    </button>
    <button class="barButton" id="openAddIdea" aria-label="New idea" onclick={openAddIdea}>
      <Icon name="plus" />
    </button>
  {/snippet}

  <section class="hero">
    <div class="heroStage">
      <Stage scene={() => import('../scenes/orb.ts')} label="A glass orb that spins when dragged">
        {#snippet fallback()}<div class="stageFallback"></div>{/snippet}
      </Stage>
    </div>
    <button class="heroCaption" id="openPlayground" onclick={() => navigator.push({screen: 'playground'})}>
      <span><b>Playground</b>Drag to spin · tap to go full screen</span>
      <Icon name="chevron" />
    </button>
  </section>

  <h2 class="sectionTitle">
    Your ideas <span class="count" {@attach pulse(ideas.length)}>{ideas.length}</span>
  </h2>
  {#if ideas.length}
    <ul class="ideas" {@attach reveal}>
      {#each ideas as idea (idea.id)}
        <li animate:reorder transition:fold>
          <IdeaRow {idea} />
        </li>
      {/each}
    </ul>
  {:else}
    <div class="empty" transition:fold>
      <p>Nothing yet. Every app starts as one.</p>
      <button class="button primary" id="addFirstIdea" onclick={openAddIdea}><Icon name="plus" />New idea</button>
    </div>
  {/if}
</Screen>

<style>
  .hero {
    position: relative;
    margin-bottom: var(--space-6);
    border-radius: var(--radius-large);
    background:
      radial-gradient(80% 70% at 50% 40%, color-mix(in srgb, var(--color-accent) 22%, transparent), transparent 70%),
      var(--color-surface);
    box-shadow: var(--shadow-raised);
    overflow: hidden;
  }
  .heroStage {
    height: 230px;
    view-transition-name: orb-stage;
  }
  .stageFallback {
    height: 100%;
    background: radial-gradient(circle at 50% 45%, var(--color-accent), transparent 45%);
    opacity: 0.6;
  }
  .heroCaption {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: 56px;
    padding: var(--space-3) var(--space-4);
    border: 0;
    border-top: 0.5px solid var(--color-line);
    background: transparent;
    text-align: left;
    font: var(--font-callout);
    color: var(--color-text-muted);
    transition: background-color var(--duration-fast) var(--ease-out);
  }
  .heroCaption:active {
    background: var(--color-surface-pressed);
  }
  .heroCaption b {
    display: block;
    font: var(--font-headline);
    color: var(--color-text);
  }
  .sectionTitle {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0 0 var(--space-3);
    font: var(--font-title);
  }
  .count {
    display: inline-grid;
    place-items: center;
    min-width: 26px;
    height: 26px;
    padding: 0 var(--space-2);
    border-radius: var(--radius-pill);
    background: var(--color-surface-raised);
    font: var(--font-caption);
    color: var(--color-text-muted);
  }
  .ideas {
    display: grid;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .empty {
    display: grid;
    justify-items: center;
    gap: var(--space-4);
    padding: var(--space-8) var(--space-4);
    text-align: center;
    color: var(--color-text-muted);
  }
  .empty p {
    margin: 0;
  }
</style>
