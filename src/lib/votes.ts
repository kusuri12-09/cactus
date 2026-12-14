import type { AppState } from './domain';

export function voteTotals(state: Pick<AppState, 'votes' | 'voteCounts'>, bookId: string) {
  if (state.voteCounts?.[bookId]) return state.voteCounts[bookId];
  const values = Object.values(state.votes[bookId] ?? {});
  return {
    likes: values.filter((value) => value === 1).length,
    dislikes: values.filter((value) => value === -1).length,
    score: values.reduce<number>((sum, value) => sum + value, 0),
  };
}

export function withVote(
  state: AppState,
  bookId: string,
  userId: string,
  next: 1 | -1 | undefined,
): AppState {
  const previous = state.votes[bookId]?.[userId];
  const totals = voteTotals(state, bookId);
  const otherVotes = Object.fromEntries(
    Object.entries(state.votes[bookId] ?? {}).filter(([id]) => id !== userId),
  );
  return {
    ...state,
    votes: { ...state.votes, [bookId]: next ? { ...otherVotes, [userId]: next } : otherVotes },
    voteCounts: {
      ...state.voteCounts,
      [bookId]: {
        likes: totals.likes - Number(previous === 1) + Number(next === 1),
        dislikes: totals.dislikes - Number(previous === -1) + Number(next === -1),
        score: totals.score - (previous ?? 0) + (next ?? 0),
      },
    },
  };
}
