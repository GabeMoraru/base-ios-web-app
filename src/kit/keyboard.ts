/* The on-screen keyboard. iOS lays it over the page without resizing the layout viewport, so a bottom sheet
   (position: fixed; bottom: 0) would sit under it. This keeps --keyboard-inset (px) on <html> at the keyboard's height,
   0 when it is down; bottom-anchored parts add it to their bottom (kit/ui/Sheet.svelte).
   Those parts rise over the keyboard by themselves, but iOS also pushes the whole page up to show a focused field, and
   the top of the screen (a sheet's title and close button too) goes out of sight. So they rise the moment a field takes
   the focus, and iOS is kept from pushing; a push that still comes is undone.
   Installed once by main.ts. */

/** iOS 27 reports odd sizes through its last viewport event, then corrects them with no event: measure this much longer */
const SETTLES_WITHIN_MS = 1000;
/** under this it is the toolbar of Safari coming and going, not a keyboard */
const KEYBOARD_MIN_PX = 80;
/** the keyboard's share of the screen until one has been measured (iPhone 11) */
const EXPECTED_SHARE = 0.46;
const TYPED_INTO = 'textarea, input:not([type=file], [type=checkbox], [type=radio], [type=range], [type=button])';

export function trackKeyboardInset() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const root = document.documentElement;
  const onlyTouch = window.matchMedia('(hover: none)');
  let measureUntil = 0,
    frame = 0,
    inset = -1,
    lastKeyboard = 0,
    expecting = false;
  const show = (height: number) => {
    if (height === inset) return;
    inset = height;
    root.style.setProperty('--keyboard-inset', `${height}px`);
  };
  const measure = () => {
    const settled = performance.now() >= measureUntil;
    // the page's own height: innerHeight shrinks while iOS has the page pushed up. Pages never scroll (screens do).
    const hidden = Math.round(root.offsetHeight - viewport.height);
    // zoomed in, the visible part is small and moved by the user's own fingers
    const isUp = hidden > KEYBOARD_MIN_PX && viewport.scale < 1.01;
    if (isUp) {
      expecting = false;
      if (viewport.pageTop > 0) window.scrollTo(0, 0);
      const isNew = hidden !== inset;
      lastKeyboard = hidden;
      show(hidden);
      // what holds the field just moved or shrank: the field stays in view inside it
      if (isNew) document.activeElement?.scrollIntoView({block: 'nearest'});
    } else if (!expecting || settled) {
      expecting = false;
      show(0);
    }
    frame = settled ? 0 : requestAnimationFrame(measure);
  };
  const measureUntilSettled = () => {
    measureUntil = performance.now() + SETTLES_WITHIN_MS;
    frame ||= requestAnimationFrame(measure);
  };
  viewport.addEventListener('resize', measureUntilSettled);
  viewport.addEventListener('scroll', measureUntilSettled);
  document.addEventListener('focusin', (event) => {
    const field = event.target as HTMLElement;
    if (!onlyTouch.matches || !field.matches(TYPED_INTO)) return;
    // iOS pushes the page until the field is in the middle of what is visible, unless the field is far above it: there
    // for the one frame in which iOS looks (focus({preventScroll}) does not stop it)
    field.style.transform = 'translateY(-2000px)';
    requestAnimationFrame(() => (field.style.transform = ''));
    if (inset > 0) return;
    expecting = true;
    show(lastKeyboard || Math.round(root.offsetHeight * EXPECTED_SHARE));
    // none comes (a keyboard is attached): back down once settled
    measureUntilSettled();
  });
  document.addEventListener('focusout', () => (expecting = false));
  measure();
}
