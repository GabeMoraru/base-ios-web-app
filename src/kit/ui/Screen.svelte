<!-- One full screen: it scrolls its own content under a TopBar (kit/ui/TopBar.svelte) and keeps clear of the status
     bar and the home indicator. With `largeTitle`, the title sits big at the top of the content and moves into the bar
     as it scrolls away, iOS style. `onback` shows the back button and lets a swipe from the left edge (or Escape, on a
     keyboard, with no sheet open) go back.
     `immersive`: no bar and no padding (a full-bleed 3D or game screen); a scrim keeps the status bar readable.
     A light page: a theme that sets --color-page (with --color-on-background, the text on the dark background) gets
     the bar and the large title as a band of --color-background, which keeps the status bar's white text readable, and
     the content on --color-page below it.
     Both edges: nothing readable or tappable under the status bar's blur (--top-clear) or the home indicator
     (--bottom-clear); content scrolls under a frosted top bar and fades out at the foot. test/mobile.js checks. -->
<script lang="ts">
  import type {Snippet} from 'svelte';
  import {draggable} from '../gesture.ts';
  import {anySheetOpen} from '../sheets.svelte.ts';
  import TopBar from './TopBar.svelte';

  let {
    id,
    title,
    largeTitle = false,
    onback,
    backLabel,
    immersive = false,
    titleTransitionName,
    actions,
    children,
  }: {
    /** the screen's id: tests and View Transitions name it */
    id: string;
    title: string;
    largeTitle?: boolean;
    onback?: () => void;
    /** where back goes, in words beside the arrow (the arrow alone without it) */
    backLabel?: string;
    immersive?: boolean;
    /** a view-transition-name for the large title: the element that opened this screen, given the same name, morphs
        into it on push and back on pop (e.g. a list row's title) */
    titleTransitionName?: string;
    actions?: Snippet;
    children: Snippet;
  } = $props();

  // the bar's frost and title follow the scroll; written as a style property, no state change per frame
  let titleShown = $state(false);
  const LARGE_TITLE_SCROLL_PX = 44;
  function followScroll(scroller: HTMLElement) {
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = scroller.scrollTop;
      scroller.parentElement!.style.setProperty('--scrolled', String(Math.min(1, Math.max(0, top / 24))));
      titleShown = !largeTitle || top > LARGE_TITLE_SCROLL_PX;
    };
    const onScroll = () => (frame ||= requestAnimationFrame(update));
    scroller.addEventListener('scroll', onScroll, {passive: true});
    update();
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }

  // a swipe that starts at the left edge and travels right goes back (Home Screen apps have no browser back gesture)
  const EDGE_PX = 24,
    SWIPE_PX = 70,
    FLING_PX_PER_MS = 0.5;
  const edgeSwipeBack = draggable({
    axis: 'x',
    startsAt: (event) => !!onback && event.clientX <= EDGE_PX,
    onEnd({deltaX, velocityX}) {
      if (deltaX > SWIPE_PX || (deltaX > 20 && velocityX > FLING_PX_PER_MS)) onback?.();
    },
  });
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape' && onback && !anySheetOpen() && !event.defaultPrevented) onback();
  }}
/>

<section
  class={['screen', immersive && 'immersive']}
  id="screen-{id}"
  data-screen={id}
  aria-label={title}
  {@attach edgeSwipeBack}
>
  {#if immersive}
    <div class="statusScrim" aria-hidden="true"></div>
    <div class="immersiveContent">{@render children()}</div>
  {:else}
    <TopBar {title} {titleShown} {onback} {backLabel} {actions} />
    <div class="scroller" {@attach followScroll}>
      <div class="titleBand">
        {#if largeTitle}<h1 class="largeTitle" style:view-transition-name={titleTransitionName}>{title}</h1>{/if}
      </div>
      <div class="page">{@render children()}</div>
    </div>
    <div class="homeIndicatorFade" aria-hidden="true"></div>
  {/if}
</section>

<style>
  .screen {
    position: relative;
    height: var(--screen);
    overflow: clip;
    isolation: isolate;
  }
  .scroller {
    height: 100%;
    overflow-y: auto;
    overscroll-behavior-y: contain;
    display: flex;
    flex-direction: column;
    /* what a pull past either end shows: the band above, the page below */
    background: linear-gradient(var(--color-background) 50%, var(--color-page, var(--color-background)) 50%);
    -webkit-overflow-scrolling: touch;
  }
  .titleBand,
  .page {
    padding-inline: calc(var(--page-gutter) + var(--safe-left)) calc(var(--page-gutter) + var(--safe-right));
  }
  .titleBand {
    flex: none;
    padding-top: calc(var(--top-clear) + 52px);
    background: var(--color-background);
    color: var(--color-on-background, var(--color-text));
  }
  .page {
    flex: 1 0 auto;
    padding-bottom: calc(var(--bottom-clear) + var(--space-6));
    background: var(--color-page, var(--color-background));
  }
  .largeTitle {
    margin: 0;
    padding-bottom: var(--space-4);
    font: var(--font-large-title);
    letter-spacing: -0.01em;
    text-wrap: balance;
    overflow-wrap: break-word;
  }
  /* the foot's scroll edge: content scrolling past the home indicator fades out instead of running under it */
  .homeIndicatorFade {
    position: absolute;
    inset: auto 0 0;
    height: calc(var(--bottom-clear) + var(--space-4));
    z-index: 10;
    pointer-events: none;
    background: linear-gradient(transparent, var(--color-page, var(--color-background)) 85%);
  }
  .immersiveContent {
    position: absolute;
    inset: 0;
  }
  /* under the status bar of an immersive screen: the background fades in so the clock and battery stay readable */
  .statusScrim {
    position: absolute;
    inset: 0 0 auto;
    height: calc(var(--top-clear) + 12px);
    z-index: 10;
    pointer-events: none;
    background: linear-gradient(color-mix(in srgb, var(--color-background) 75%, transparent), transparent);
  }
</style>
