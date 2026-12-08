import { expect, it } from 'vitest';
import { changesBetween, mergeCloudState, preserveCachedAttempts } from './cloud';
import type { AppState, Attempt } from './domain';
import seed from './seed.json';

const remote: AppState = {
  books: [],
  attempts: [],
  user: { id: 'student', nickname: '학생', email: '', avatar: '', isAdmin: false },
  profile: null,
  votes: {},
};
const attempt: Attempt = {
  id: 'same-id',
  ownerId: null,
  workbookId: 'bigdata',
  revision: seed[0].revisions[0] as Attempt['revision'],
  questionIds: ['q1'],
  answers: {},
  checked: [],
  mode: 'batch',
  current: 0,
  completed: false,
  startedAt: '2026-12-05T00:00:00Z',
  updatedAt: '2026-12-05T00:00:00Z',
};

it('preserves both guest and account attempts and never imports another account automatically', () => {
  const account = { ...remote, attempts: [{ ...attempt, ownerId: 'student' }] };
  const local = {
    ...remote,
    attempts: [attempt, { ...attempt, id: 'other', ownerId: 'other-account' }],
  };
  const merged = mergeCloudState(local, account, () => 'new-id');
  expect(merged.attempts.map((item) => [item.id, item.ownerId])).toEqual([
    ['new-id', null],
    ['same-id', 'student'],
  ]);
});

it('keeps failed local saves as a separate guest copy for confirmed migration', () => {
  const old = { ...attempt, ownerId: 'student' };
  const local = {
    ...remote,
    attempts: [
      { ...old, updatedAt: '2026-12-05T01:00:00Z', answers: { q1: { selection: ['O'] } } },
    ],
  };
  const merged = mergeCloudState(local, { ...remote, attempts: [old] }, () => 'recovered-id');
  expect(merged.attempts).toHaveLength(2);
  expect(merged.attempts[0]).toMatchObject({
    id: 'recovered-id',
    ownerId: null,
    answers: local.attempts[0].answers,
  });
});

it('sends account-owned records only and preserves distinct attempts for the same book', () => {
  const after = {
    ...remote,
    attempts: [
      attempt,
      { ...attempt, id: 'one', ownerId: 'student' },
      { ...attempt, id: 'two', ownerId: 'student' },
      { ...attempt, id: 'private', ownerId: 'other' },
    ],
  };
  expect(changesBetween(remote, after).attempts.map((change) => change.attempt.id)).toEqual([
    'one',
    'two',
  ]);
  const payload = changesBetween(remote, after).attempts[0].attempt;
  expect(payload).toHaveProperty('revisionId', attempt.revision.id);
  expect(payload).not.toHaveProperty('revision');
});

it('retains private cached drafts across expired sessions without undoing guest deletion', () => {
  const local = {
    ...remote,
    attempts: [attempt, { ...attempt, id: 'unsaved', ownerId: 'student' }],
  };
  const signedOut = { ...remote, user: null, attempts: [] };
  const cached = preserveCachedAttempts(local, signedOut);
  expect(cached.attempts.map((item) => item.id)).toEqual(['unsaved']);
  expect(mergeCloudState(cached, signedOut).attempts).toEqual([]);
  expect(mergeCloudState(cached, remote).attempts[0]).toMatchObject({
    id: 'unsaved',
    ownerId: null,
  });
});
