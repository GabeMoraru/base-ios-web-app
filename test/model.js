// Run in Node: the model is pure (eslint.config.js keeps it so), so its rules are tested without a browser.
import assert from 'node:assert/strict';
import {
  addIdea,
  EMPTY_BOARD,
  ideasForDisplay,
  newIdea,
  normalizeBoard,
  removeIdea,
  restoreIdea,
  toggleFavorite,
} from '../src/model/ideas.ts';

const first = newIdea('  First  ', 1, 'a'),
  second = newIdea('Second', 2, 'b');
assert.equal(first.title, 'First', 'titles are trimmed');
assert.throws(() => newIdea('   ', 1, 'x'), /needs a title/);
assert.throws(() => newIdea('x'.repeat(81), 1, 'x'), /characters at most/);

let board = addIdea(addIdea(EMPTY_BOARD, first), second);
assert.deepEqual(
  ideasForDisplay(board).map((idea) => idea.id),
  ['b', 'a'],
  'newest first',
);
board = toggleFavorite(board, 'a');
assert.deepEqual(
  ideasForDisplay(board).map((idea) => idea.id),
  ['a', 'b'],
  'favorites first',
);

const {board: without, removed, index} = removeIdea(board, 'a');
assert.equal(without.ideas.length, 1);
assert.deepEqual(restoreIdea(without, removed, index), board, 'undo puts it back where it was');
assert.throws(() => removeIdea(without, 'a'), /No idea/);

assert.deepEqual(normalizeBoard(null), EMPTY_BOARD, 'nothing saved: an empty board');
assert.deepEqual(
  normalizeBoard({ideas: [{id: 'k', title: 'Kept'}, {title: 'no id'}, null, {id: 'e', title: ' '}]}).ideas.map(
    (idea) => idea.id,
  ),
  ['k'],
  'bad records are dropped, good ones kept',
);
console.log('Passed model');
