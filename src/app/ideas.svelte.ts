/* The starter app's state: the idea board, saved on the device (and the account, when signed in), and the changes a
   tap makes to it. Rules come from model/ideas.ts; components call these and render `board`. */
import {haptic} from '../kit/haptics.ts';
import {persisted} from '../kit/persisted.svelte.ts';
import {toast} from '../kit/toasts.svelte.ts';
import {
  addIdea,
  findIdea,
  ideasForDisplay,
  makeIdeaId,
  newIdea,
  normalizeBoard,
  removeIdea,
  restoreIdea,
  setNote,
  toggleFavorite,
  type Idea,
} from '../model/ideas.ts';
import {navigator} from './navigation.ts';

export const board = persisted('ideas', 1, normalizeBoard);

export const shownIdeas = (): Idea[] => ideasForDisplay(board.value);
export const ideaById = (id: string): Idea | undefined => findIdea(board.value, id);

/** adds an idea titled `title` (the sheet only offers a valid one) and returns it */
export function addIdeaTitled(title: string): Idea {
  const idea = newIdea(title, Date.now(), makeIdeaId(Date.now(), Math.random()));
  board.value = addIdea(board.value, idea);
  return idea;
}

export function toggleIdeaFavorite(id: string) {
  board.value = toggleFavorite(board.value, id);
  haptic();
}

export function saveIdeaNote(id: string, note: string) {
  board.value = setNote(board.value, id, note);
}

/** deletes the idea, goes back if its screen is showing, and offers Undo */
export function deleteIdea(id: string) {
  const {board: without, removed, index} = removeIdea(board.value, id);
  const current = navigator.current;
  const remove = () => (board.value = without);
  // from its own screen: back to the list, the idea gone from it as the list slides in
  if (current.screen === 'idea' && current.ideaId === id) navigator.pop(remove);
  else remove();
  haptic();
  toast(`Deleted “${removed.title}”`, {
    actionLabel: 'Undo',
    onAction: () => (board.value = restoreIdea(board.value, removed, index)),
  });
}
