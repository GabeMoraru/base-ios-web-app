<!-- The Add to Home Screen guide (kit/ui/HomeScreenGuide.svelte) with this app's home screen in miniature: change the
     preview below when the home screen changes. -->
<script lang="ts">
  import type {SheetProps} from '../../kit/sheets.svelte.ts';
  import HomeScreenGuide from '../../kit/ui/HomeScreenGuide.svelte';

  let {close}: SheetProps = $props();
</script>

<HomeScreenGuide ondone={close}>
  {#snippet preview()}
    <div class="miniHome">
      <b class="miniTitle">Ideas</b>
      <div class="miniHero"><i class="miniOrb"></i></div>
      <i class="miniRow"></i>
      <i class="miniRow"></i>
    </div>
  {/snippet}
</HomeScreenGuide>

<style>
  .miniHome {
    height: 100%;
    padding: 34px 12px 0;
    display: flex;
    flex-direction: column;
    gap: 7px;
    background: var(--color-background);
  }
  .miniTitle {
    font: 800 17px/1 var(--font-family-display);
    color: var(--color-text);
  }
  .miniHero {
    display: grid;
    place-items: center;
    height: 96px;
    border-radius: 12px;
    background:
      radial-gradient(60% 70% at 50% 45%, color-mix(in srgb, var(--color-accent) 28%, transparent), transparent),
      var(--color-surface);
  }
  .miniOrb {
    width: 46px;
    height: 46px;
    border-radius: 50%;
    background: radial-gradient(
      circle at 38% 32%,
      var(--color-text),
      var(--color-accent) 45%,
      var(--color-accent-strong)
    );
    box-shadow:
      0 0 18px color-mix(in srgb, var(--color-accent) 70%, transparent),
      inset -3px -4px 0 color-mix(in srgb, var(--color-warm) 45%, transparent);
  }
  .miniRow {
    height: 26px;
    border-radius: 8px;
    background: var(--color-surface);
  }
</style>
