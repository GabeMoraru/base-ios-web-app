/* The starter app's rules: a board of ideas. Pure (no state, DOM or UI): every function takes a board and returns a
   new one, and Node imports this file directly (test/model.js). Replace it with your app's own model. */

export interface Idea {
  id: string;
  title: string;
  note: string;
  favorite: boolean;
  /** milliseconds since 1970 */
  createdAt: number;
}
/** what is saved (kit/persisted.svelte.ts key `ideas`, version 1) */
export interface IdeaBoard {
  ideas: Idea[];
}

export const IDEA_TITLE_MAX_LENGTH = 80;
export const IDEA_NOTE_MAX_LENGTH = 2000;
export const EMPTY_BOARD: IdeaBoard = {ideas: []};

/** a short, unique enough id from the time and a random number (0-1) */
export const makeIdeaId = (now: number, random: number) => now.toString(36) + Math.floor(random * 36 ** 4).toString(36);

/** A new idea; throws on an empty or over-long title (the screen never offers one). */
export function newIdea(title: string, now: number, id: string): Idea {
  const trimmedTitle = title.trim();
  if (!trimmedTitle) throw new Error('An idea needs a title');
  if (trimmedTitle.length > IDEA_TITLE_MAX_LENGTH)
    throw new Error(`An idea's title is ${IDEA_TITLE_MAX_LENGTH} characters at most`);
  return {id, title: trimmedTitle, note: '', favorite: false, createdAt: now};
}

export const addIdea = (board: IdeaBoard, idea: Idea): IdeaBoard => ({ideas: [idea, ...board.ideas]});

export const findIdea = (board: IdeaBoard, id: string): Idea | undefined => board.ideas.find((idea) => idea.id === id);

function updateIdea(board: IdeaBoard, id: string, change: (idea: Idea) => Idea): IdeaBoard {
  if (!findIdea(board, id)) throw new Error('No idea ' + id);
  return {ideas: board.ideas.map((idea) => (idea.id === id ? change(idea) : idea))};
}

export const toggleFavorite = (board: IdeaBoard, id: string) =>
  updateIdea(board, id, (idea) => ({...idea, favorite: !idea.favorite}));

export const setNote = (board: IdeaBoard, id: string, note: string) =>
  updateIdea(board, id, (idea) => ({...idea, note: note.slice(0, IDEA_NOTE_MAX_LENGTH)}));

/** the board without the idea, and where it was (to put it back: restoreIdea) */
export function removeIdea(board: IdeaBoard, id: string): {board: IdeaBoard; removed: Idea; index: number} {
  const index = board.ideas.findIndex((idea) => idea.id === id);
  if (index < 0) throw new Error('No idea ' + id);
  return {board: {ideas: board.ideas.filter((idea) => idea.id !== id)}, removed: board.ideas[index], index};
}

export function restoreIdea(board: IdeaBoard, idea: Idea, index: number): IdeaBoard {
  if (findIdea(board, idea.id)) return board;
  const ideas = [...board.ideas];
  ideas.splice(Math.min(index, ideas.length), 0, idea);
  return {ideas};
}

/** favorites first, then newest first */
export const ideasForDisplay = (board: IdeaBoard): Idea[] =>
  [...board.ideas].sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.createdAt - a.createdAt);

/** A saved board as it may come back (an older app, another device, a hand-edited save): anything that is not a
    valid idea is dropped, never thrown on, so one bad record can't lock the user out of the rest. */
export function normalizeBoard(saved: unknown): IdeaBoard {
  const ideas = (saved as {ideas?: unknown} | null)?.ideas;
  if (!Array.isArray(ideas)) return EMPTY_BOARD;
  return {
    ideas: ideas.flatMap((raw: Partial<Idea>) =>
      raw && typeof raw.id === 'string' && typeof raw.title === 'string' && raw.title.trim()
        ? [
            {
              id: raw.id,
              title: raw.title.slice(0, IDEA_TITLE_MAX_LENGTH),
              note: typeof raw.note === 'string' ? raw.note : '',
              favorite: raw.favorite === true,
              createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : 0,
            },
          ]
        : [],
    ),
  };
}
