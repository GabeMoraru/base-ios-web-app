<!-- A bottom sheet: rises over the dimmed screen, drops away when closed (its close button, a tap on the dim, Escape,
     or a flick down on its grabber; a short drag springs back). Rendered only by SheetHost.svelte for an entry of
     kit/sheets.svelte.ts; `close` plays the exit, then `onclosed` removes it. Sits above the keyboard. -->
<script lang="ts">
  import type {Snippet} from 'svelte';
  import {draggable} from '../gesture.ts';
  import {animate, arrive, DURATION, EASE, reducedMotion, REDUCED_FADE_MS} from '../motion.ts';
  import {spring} from '../spring.ts';
  import {slideOnResize} from '../transitions.ts';

  let {
    title,
    depth,
    onclosed,
    registerClose,
    children,
  }: {
    title: string;
    /** 0 for the first sheet; each sheet over another sits a little lower */
    depth: number;
    onclosed: () => void;
    /** hands the host this sheet's animated close */
    registerClose: (close: () => void) => void;
    children: Snippet;
  } = $props();

  let panel: HTMLElement;
  let dim: HTMLElement;
  let closing = false;

  const enter = (node: HTMLElement) =>
    void arrive(node, [{transform: 'translateY(100%)'}, {transform: 'none'}], {
      duration: DURATION.slow,
      easing: EASE.sheet,
    });
  const dimIn = (node: HTMLElement) => void arrive(node, [{opacity: 0}, {opacity: 1}], DURATION.base);

  function close() {
    if (closing) return;
    closing = true;
    const duration = reducedMotion.matches ? REDUCED_FADE_MS : DURATION.base;
    const frames = reducedMotion.matches
      ? [{opacity: 1}, {opacity: 0}]
      : [{transform: getComputedStyle(panel).transform}, {transform: 'translateY(105%)'}];
    dim.animate([{opacity: 1}, {opacity: 0}], {duration, fill: 'forwards'});
    panel.animate(frames, {duration, easing: EASE.in, fill: 'forwards'}).onfinish = onclosed;
  }
  $effect(() => registerClose(close));

  // pull the grabber down to close (far, or flicked); a short pull springs back, carrying the release speed
  const CLOSE_PULL_PX = 120,
    CLOSE_FLICK_PX_PER_MS = 0.6;
  const pullDown = draggable({
    axis: 'y',
    onMove({deltaY}) {
      const pulledDown = Math.max(0, deltaY);
      panel.dataset.dragging = 'true';
      panel.style.transform = `translateY(${pulledDown}px)`;
      dim.style.opacity = String(1 - Math.min(1, pulledDown / panel.offsetHeight));
    },
    onEnd({deltaY, velocityY}) {
      const pulledDown = Math.max(0, deltaY);
      delete panel.dataset.dragging;
      if (pulledDown > CLOSE_PULL_PX || (pulledDown > 30 && velocityY > CLOSE_FLICK_PX_PER_MS)) return close();
      springBack(pulledDown, velocityY);
    },
    onCancel: () => springBack(Math.max(0, parseFloat(panel.style.transform.slice(11)) || 0), 0),
  });
  function springBack(pulledDown: number, velocityY: number) {
    delete panel.dataset.dragging;
    panel.style.transform = '';
    dim.style.opacity = '';
    if (pulledDown < 1) return;
    // progress per second toward rest: the finger's speed back up, over the distance left
    const towardRest = (-velocityY * 1000) / pulledDown;
    animate(panel, [{transform: `translateY(${pulledDown}px)`}, {transform: 'none'}], spring({velocity: towardRest}));
  }
</script>

<div class="dim" bind:this={dim} {@attach dimIn} onclick={close} aria-hidden="true"></div>
<div
  class="sheet"
  bind:this={panel}
  {@attach enter}
  {@attach slideOnResize}
  style:--depth={depth}
  role="dialog"
  aria-modal="true"
  aria-label={title}
  data-sheet={title}
>
  <div class="grabber" {@attach pullDown} aria-hidden="true">
    <i></i>
  </div>
  <header class="head">
    <h2>{title}</h2>
    <button class="barButton" id="closeSheet" aria-label="Close" onclick={close}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
    </button>
  </header>
  <div class="body">{@render children()}</div>
</div>

<style>
  .dim {
    position: fixed;
    inset: 0;
    z-index: calc(100 + var(--depth, 0) * 2);
    background: var(--color-scrim);
  }
  .sheet {
    position: fixed;
    left: max(var(--safe-left), var(--app-inline-inset));
    right: max(var(--safe-right), var(--app-inline-inset));
    bottom: var(--keyboard-inset, 0px);
    z-index: calc(101 + var(--depth) * 2);
    /* each sheet over another leaves a little more of the one beneath showing */
    max-height: calc(var(--screen) - var(--top-clear) - var(--keyboard-inset, 0px) - var(--depth) * 12px);
    display: flex;
    flex-direction: column;
    border-radius: var(--radius-sheet) var(--radius-sheet) 0 0;
    background: var(--color-surface);
    box-shadow:
      inset 0 0.5px 0 rgb(255 255 255 / 0.12),
      0 -18px 50px rgb(0 0 0 / 0.55);
    padding-bottom: var(--bottom-clear);
  }
  .grabber {
    display: grid;
    place-items: center;
    height: 24px;
    touch-action: none;
  }
  .grabber i {
    width: 40px;
    height: 5px;
    border-radius: 3px;
    background: var(--color-text-faint);
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: 0 var(--space-4) var(--space-2) var(--page-gutter);
  }
  h2 {
    margin: 0;
    font: var(--font-title);
  }
  .body {
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: var(--space-2) var(--page-gutter) var(--space-5);
  }
</style>
