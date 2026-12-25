// The app's moments to test from (app-owned: list your screens and sheets here). Each scene is built in the page from
// the app's own modules (window.T) and real state, then shown. Waits that the app makes on its own are held still
// (T.pace.scale), so what a tap changes is the tap's own doing. Used by taps.js, motion.js and mobile.js: a new
// screen, sheet or state worth tapping through gets a scene, or the crawlers never see it.

/** Runs in the page: builds and shows scene `name`. Returns a short description. */
export function showScene(name) {
  const {pace, navigator, board, addIdeaTitled, toggleIdeaFavorite, openAddIdea, openSettings, sheets} = T;
  // app waits about 30 minutes long: nothing happens by itself while a scene is open
  pace.scale = 500;
  sheets.open.length = 0;
  board.value = {ideas: []};
  const withIdeas = () => {
    const first = addIdeaTitled('A pocket synth');
    addIdeaTitled('Board game night planner');
    toggleIdeaFavorite(first.id);
    return first;
  };
  switch (name) {
    case 'homeEmpty':
      navigator.resetTo({screen: 'home'});
      break;
    case 'home':
      withIdeas();
      navigator.resetTo({screen: 'home'});
      break;
    case 'idea':
      navigator.resetTo({screen: 'home'}, {screen: 'idea', ideaId: withIdeas().id});
      break;
    case 'playground':
      navigator.resetTo({screen: 'home'}, {screen: 'playground'});
      break;
    case 'addIdea':
      navigator.resetTo({screen: 'home'});
      void openAddIdea();
      break;
    case 'settings':
      withIdeas();
      navigator.resetTo({screen: 'home'});
      void openSettings();
      break;
    default:
      throw new Error('unknown scene ' + name);
  }
  return name;
}

/** every scene the crawlers and the fit test visit */
export const SCENES = ['homeEmpty', 'home', 'idea', 'playground', 'addIdea', 'settings'];
/** a scene one screen deep: going back from it lands on the home screen (mobile.js, motion.js) */
export const PUSHED_SCENE = 'playground';
/** taps from the home screen to a pushed one, as a visitor would (the published build has no T: build.js); returns its
    selector */
export async function openPushedScreen(page) {
  await page.click('#openPlayground');
  await page.waitForSelector('[data-screen=playground] canvas[data-ready]', {timeout: 15000});
  return '[data-screen=playground]';
}
