<!-- One idea: its note, favorite, a sketch pad (a 2D scene) and delete. -->
<script lang="ts">
  import {deleteIdea, ideaById, saveIdeaNote, toggleIdeaFavorite} from '../../app/ideas.svelte.ts';
  import {navigator} from '../../app/navigation.ts';
  import Stage from '../../kit/stage/Stage.svelte';
  import {pulse} from '../../kit/transitions.ts';
  import Screen from '../../kit/ui/Screen.svelte';
  import {IDEA_NOTE_MAX_LENGTH} from '../../model/ideas.ts';
  import Icon from '../parts/Icon.svelte';
  import {ideaTitleTransitionName} from '../parts/transitionNames.ts';

  let {ideaId}: {ideaId: string} = $props();
  const idea = $derived(ideaById(ideaId));
  const createdOn = $derived(
    idea ? new Date(idea.createdAt).toLocaleDateString(undefined, {month: 'long', day: 'numeric'}) : '',
  );
</script>

<Screen
  id="idea"
  title={idea?.title ?? 'Idea'}
  largeTitle
  titleTransitionName={ideaTitleTransitionName(ideaId)}
  onback={() => navigator.pop()}
>
  {#if idea}
    <p class="meta">Added {createdOn}</p>
    <textarea
      class="field note"
      id="ideaNote"
      value={idea.note}
      maxlength={IDEA_NOTE_MAX_LENGTH}
      placeholder="Notes"
      rows="4"
      onchange={(event) => saveIdeaNote(idea.id, event.currentTarget.value)}></textarea>

    <div class="actions">
      <button
        class={['button', idea.favorite && 'favorite']}
        id="toggleFavorite"
        aria-pressed={idea.favorite}
        onclick={() => toggleIdeaFavorite(idea.id)}
      >
        <span {@attach pulse(idea.favorite)}><Icon name="star" filled={idea.favorite} /></span>
        {idea.favorite ? 'Favorite' : 'Mark favorite'}
      </button>
      <button class="button danger" id="deleteIdea" onclick={() => deleteIdea(idea.id)}>
        <Icon name="trash" />Delete
      </button>
    </div>

    <h2 class="sectionTitle">Sketch</h2>
    <div class="sketch">
      <Stage scene={() => import('../scenes/sparks.ts')} label="A sketch pad: drag a finger to leave sparks" />
      <p class="hint" aria-hidden="true">Drag a finger here</p>
    </div>
  {:else}
    <p class="meta">This idea was deleted.</p>
  {/if}
</Screen>

<style>
  .meta {
    margin: calc(var(--space-2) * -1) 0 var(--space-4);
    color: var(--color-text-muted);
    font: var(--font-callout);
  }
  .note {
    display: block;
    resize: none;
    margin-bottom: var(--space-4);
    line-height: 1.4;
  }
  .actions {
    display: grid;
    /* fixed halves: a label that changes length never reflows its neighbor */
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-2);
    margin-bottom: var(--space-6);
  }
  .favorite {
    color: var(--color-warm);
  }
  .sectionTitle {
    margin: 0 0 var(--space-3);
    font: var(--font-title);
  }
  .sketch {
    position: relative;
    height: 240px;
    border-radius: var(--radius-large);
    background: var(--color-surface);
    box-shadow: var(--shadow-raised);
    overflow: hidden;
  }
  .hint {
    position: absolute;
    inset: auto 0 var(--space-3);
    margin: 0;
    text-align: center;
    font: var(--font-caption);
    color: var(--color-text-faint);
    pointer-events: none;
  }
</style>
