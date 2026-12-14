import { expect, it } from 'vitest';
import type { AppState } from './domain';
import { changesBetween } from './cloud';
import { voteTotals, withVote } from './votes';

const state: AppState = {
  books: [],
  attempts: [],
  profile: null,
  user: { id: 'me', nickname: '학생', email: '', avatar: '', isAdmin: false },
  votes: {},
  voteCounts: { book: { likes: 12, dislikes: 3, score: 9 } },
};

it('updates shared totals without downloading or submitting other voters', () => {
  const liked = withVote(state, 'book', 'me', 1);
  expect(voteTotals(liked, 'book')).toEqual({ likes: 13, dislikes: 3, score: 10 });
  expect(changesBetween(state, liked).votes).toEqual([{ bookId: 'book', value: 1 }]);
  const cancelled = withVote(liked, 'book', 'me', undefined);
  expect(voteTotals(cancelled, 'book')).toEqual(state.voteCounts?.book);
  expect(changesBetween(liked, cancelled).votes).toEqual([{ bookId: 'book', value: null }]);
  expect(state.votes).toEqual({});
});

it('keeps preview vote counts correct when aggregate data is unavailable', () => {
  const preview = { ...state, voteCounts: undefined, votes: { book: { other: 1 as const } } };
  const disliked = withVote(preview, 'book', 'me', -1);
  expect(voteTotals(disliked, 'book')).toEqual({ likes: 1, dislikes: 1, score: 0 });
  expect(disliked.votes.book).toEqual({ other: 1, me: -1 });
});
