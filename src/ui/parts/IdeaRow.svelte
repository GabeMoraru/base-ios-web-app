<!-- One idea in the list: the row opens it; the star marks it a favorite (favorites sort first). -->
<script lang="ts">
  import {toggleIdeaFavorite} from '../../app/ideas.svelte.ts';
  import {navigator} from '../../app/navigation.ts';
  import {pulse} from '../../kit/transitions.ts';
  import type {Idea} from '../../model/ideas.ts';
  import {ideaTitleTransitionName} from './transitionNames.ts';
  import Icon from './Icon.svelte';

  let {idea}: {idea: Idea} = $props();
</script>

<div class="ideaRow" data-idea={idea.id}>
  <button class="open" onclick={() => navigator.push({screen: 'idea', ideaId: idea.id})}>
    <span class="title" style:view-transition-name={ideaTitleTransitionName(idea.id)}>{idea.title}</span>
    {#if idea.note}<span class="note">{idea.note}</span>{/if}
  </button>
  <button
    class={['star', idea.favorite && 'on']}
    aria-label={idea.favorite ? 'Unmark favorite' : 'Mark favorite'}
    aria-pressed={idea.favorite}
    onclick={() => toggleIdeaFavorite(idea.id)}
  >
    <span class="starIcon" {@attach pulse(idea.favorite)}><Icon name="star" filled={idea.favorite} /></span>
  </button>
</div>

<style>
  .ideaRow {
    display: flex;
    align-items: stretch;
    border-radius: var(--radius-medium);
    background: var(--color-surface);
    box-shadow: var(--shadow-raised);
  }
  .open {
    flex: 1;
    min-width: 0;
    min-height: 60px;
    display: grid;
    align-content: center;
    gap: 2px;
    padding: var(--space-3) var(--space-4);
    border: 0;
    border-radius: var(--radius-medium) 0 0 var(--radius-medium);
    background: transparent;
    text-align: left;
    transition: background-color var(--duration-fast) var(--ease-out);
  }
  .open:active {
    background: var(--color-surface-pressed);
  }
  .title {
    justify-self: start;
    font: var(--font-headline);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .note {
    font: var(--font-callout);
    color: var(--color-text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .star {
    width: 56px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 0 var(--radius-medium) var(--radius-medium) 0;
    background: transparent;
    color: var(--color-text-faint);
    transition:
      color var(--duration-fast) var(--ease-out),
      background-color var(--duration-fast) var(--ease-out);
  }
  .star:active {
    background: var(--color-surface-pressed);
  }
  .star.on {
    color: var(--color-warm);
  }
</style>
