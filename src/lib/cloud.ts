import type { AppState } from './domain';
import type { CloudChanges } from './cloud-schema';
import { publicAttempt, hydrateAttempt } from './public-data';

export class HttpError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: 'no-store', credentials: 'same-origin' });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new HttpError(body?.error ?? '서버에 연결하지 못했어요.', response.status);
  }
  return response.json() as Promise<T>;
}

export function changesBetween(before: AppState, after: AppState): CloudChanges {
  const changed = (first: unknown, second: unknown) =>
    JSON.stringify(first) !== JSON.stringify(second);
  const userId = after.user?.id;
  return {
    books: after.books
      .filter((book) => !book.content || book.content === 'editor')
      .filter((book) =>
        changed(
          before.books.find((item) => item.id === book.id),
          book,
        ),
      )
      .map((book) => ({
        book,
        expectedRevision:
          before.books.find((item) => item.id === book.id)?.revisions.at(-1)?.id ?? null,
      })),
    attempts: after.attempts
      .filter(
        (attempt) =>
          attempt.ownerId === userId &&
          !attempt.summary &&
          changed(
            before.attempts.find((item) => item.id === attempt.id),
            attempt,
          ),
      )
      .map((attempt) => ({
        attempt: {
          id: attempt.id,
          ownerId: attempt.ownerId,
          workbookId: attempt.workbookId,
          revisionId: attempt.revision.id,
          questionIds: attempt.questionIds,
          answers: attempt.answers,
          checked: attempt.checked,
          mode: attempt.mode,
          current: attempt.current,
          completed: attempt.completed,
          startedAt: attempt.startedAt,
          updatedAt: attempt.updatedAt,
        },
        expectedUpdatedAt:
          before.attempts.find((item) => item.id === attempt.id && item.ownerId === userId)
            ?.updatedAt ?? null,
      })),
    votes: Object.keys(after.votes)
      .filter(
        (bookId) => userId && before.votes[bookId]?.[userId] !== after.votes[bookId]?.[userId],
      )
      .map((bookId) => ({ bookId, value: after.votes[bookId]?.[userId!] ?? null })),
    ...(after.user &&
    changed(before.user && { nickname: before.user.nickname, avatar: before.user.avatar }, {
      nickname: after.user.nickname,
      avatar: after.user.avatar,
    })
      ? { profile: { nickname: after.user.nickname, avatar: after.user.avatar } }
      : {}),
  };
}

export async function saveCloudState(before: AppState, after: AppState) {
  const changes = changesBetween(before, after);
  if (
    !changes.books.length &&
    !changes.attempts.length &&
    !changes.votes.length &&
    !changes.profile
  )
    return;
  await api('/api/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(changes),
  });
}

export type CloudState = { mode: 'cloud' | 'preview'; state: AppState };

export function preserveCachedAttempts(previous: AppState | undefined, next: AppState): AppState {
  const ids = new Set(next.attempts.map((attempt) => attempt.id));
  return {
    ...next,
    attempts: [
      ...next.attempts,
      ...(previous?.attempts.filter(
        (attempt) => attempt.ownerId !== null && !ids.has(attempt.id),
      ) ?? []),
    ],
  };
}

export function mergeCloudState(
  local: AppState | undefined,
  remote: AppState,
  newId = () => crypto.randomUUID(),
): AppState {
  const used = new Set(remote.attempts.map((attempt) => attempt.id));
  const drafts = (local?.attempts ?? [])
    .filter((attempt) => {
      if (attempt.summary) return false;
      if (attempt.ownerId === null || attempt.ownerId === 'demo-student') return true;
      if (attempt.ownerId !== remote.user?.id) return false;
      const saved = remote.attempts.find((item) => item.id === attempt.id);
      return (
        !saved ||
        (attempt.updatedAt > saved.updatedAt &&
          JSON.stringify([attempt.answers, attempt.checked, attempt.current, attempt.completed]) !==
            JSON.stringify([saved.answers, saved.checked, saved.current, saved.completed]))
      );
    })
    .map((attempt) => {
      const id = used.has(attempt.id) ? newId() : attempt.id;
      used.add(id);
      return { ...attempt, id, ownerId: null };
    });
  return {
    ...remote,
    appearance: local?.appearance,
    attempts: [...drafts.map((a) => hydrateAttempt(publicAttempt(a))), ...remote.attempts],
  };
}
