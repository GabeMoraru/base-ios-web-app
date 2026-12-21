<!-- A new idea: one title field (the keyboard comes up at once) and Add. Return adds too. -->
<script lang="ts">
  import type {SheetProps} from '../../kit/sheets.svelte.ts';
  import {addIdeaTitled} from '../../app/ideas.svelte.ts';
  import {IDEA_TITLE_MAX_LENGTH} from '../../model/ideas.ts';

  let {close}: SheetProps = $props();
  let title = $state('');
  const canAdd = $derived(title.trim().length > 0);

  function add(event: SubmitEvent) {
    event.preventDefault();
    if (!canAdd) return;
    addIdeaTitled(title);
    close();
  }
  // focus once the sheet has risen: focusing during its entrance makes iOS scroll the page to the field
  const focusSoon = (field: HTMLInputElement) => {
    const timer = setTimeout(() => field.focus({preventScroll: true}), 350);
    return () => clearTimeout(timer);
  };
</script>

<form class="addIdea" onsubmit={add}>
  <input
    class="field"
    id="ideaTitle"
    bind:value={title}
    {@attach focusSoon}
    maxlength={IDEA_TITLE_MAX_LENGTH}
    placeholder="What if…"
    autocomplete="off"
    enterkeyhint="done"
    aria-label="Idea title"
  />
  <button class="button primary" id="addIdea" type="submit" disabled={!canAdd}>Add idea</button>
</form>

<style>
  .addIdea {
    display: grid;
    gap: var(--space-3);
  }
</style>
