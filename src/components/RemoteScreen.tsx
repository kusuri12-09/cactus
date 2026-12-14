'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { useStore } from './StoreProvider';
import { api, HttpError } from '@/lib/cloud';
import { hydrateAttempt, hydrateBook } from '@/lib/public-data';
import type { Attempt, Workbook } from '@/lib/domain';
import type { PublicCatalog } from '@/lib/catalog';
import { Button } from './ui/button';

type Presentation = Pick<PublicCatalog, 'authorNames' | 'authorAvatars' | 'voteCounts'>;

export function RemoteScreen({
  id,
  kind,
  children,
}: {
  id: string;
  kind: 'metadata' | 'edit' | 'attempt' | 'profile';
  children: ReactNode;
}) {
  const { state, cloud, hydrate } = useStore();
  const book = state.books.find((b) => b.id === id);
  const attempt = state.attempts.find((a) => a.id === id);
  const [unavailable, setUnavailable] = useState(false);
  const loaded =
    !cloud ||
    (kind === 'profile'
      ? state.ownCatalogFor === id
      : kind === 'attempt'
        ? !!attempt &&
          !attempt.summary &&
          (state.books.some((b) => b.id === attempt.workbookId) || unavailable)
        : kind === 'edit'
          ? !!state.user && book?.content === 'editor'
          : !!book && !!state.bookDetailsLoaded?.includes(id));
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (loaded) return;
    let active = true;
    const load = async () => {
      if (kind === 'profile') {
        const result = await api<{ books: Workbook[] } & Partial<Presentation>>('/api/books/mine');
        if (active)
          hydrate({
            books: [
              ...state.books.filter((b) => b.authorId !== id),
              ...result.books.map(hydrateBook),
            ],
            ownCatalogFor: id,
            authorNames: { ...state.authorNames, ...result.authorNames },
            authorAvatars: { ...state.authorAvatars, ...result.authorAvatars },
            voteCounts: { ...state.voteCounts, ...result.voteCounts },
          });
      } else if (kind === 'attempt') {
        const loadedAttempt =
          attempt && !attempt.summary
            ? attempt
            : hydrateAttempt(
                (await api<{ attempt: Attempt }>(`/api/attempts/${encodeURIComponent(id)}`))
                  .attempt,
              );
        let books = state.books;
        let authorNames = state.authorNames;
        let authorAvatars = state.authorAvatars;
        let voteCounts = state.voteCounts;
        if (!books.some((b) => b.id === loadedAttempt.workbookId)) {
          try {
            const result = await api<{ book: Workbook } & Partial<Presentation>>(
              `/api/books/${encodeURIComponent(loadedAttempt.workbookId)}`,
            );
            books = [...books, hydrateBook(result.book)];
            authorNames = { ...authorNames, ...result.authorNames };
            authorAvatars = { ...authorAvatars, ...result.authorAvatars };
            voteCounts = { ...voteCounts, ...result.voteCounts };
          } catch (error) {
            if (!(error instanceof HttpError) || error.status !== 404) throw error;
            if (active) setUnavailable(true);
          }
        }
        if (active)
          hydrate({
            attempts: [...state.attempts.filter((a) => a.id !== id), loadedAttempt],
            books,
            authorNames,
            authorAvatars,
            voteCounts,
          });
      } else {
        const result = await api<{ book: Workbook } & Partial<Presentation>>(
          `/api/books/${encodeURIComponent(id)}${kind === 'edit' ? '?view=edit' : ''}`,
        );
        if (active)
          hydrate({
            books: [...state.books.filter((b) => b.id !== id), hydrateBook(result.book)],
            bookDetailsLoaded: [...new Set([...(state.bookDetailsLoaded ?? []), id])],
            authorNames: { ...state.authorNames, ...result.authorNames },
            authorAvatars: { ...state.authorAvatars, ...result.authorAvatars },
            voteCounts: { ...state.voteCounts, ...result.voteCounts },
          });
      }
    };
    void load().catch((e: unknown) => {
      if (active) setError(e instanceof Error ? e.message : '불러오지 못했어요.');
    });
    return () => {
      active = false;
    };
  }, [
    id,
    kind,
    loaded,
    retry,
    hydrate,
    state.attempts,
    state.books,
    state.authorNames,
    state.authorAvatars,
    state.voteCounts,
    state.bookDetailsLoaded,
    attempt,
  ]);
  if (loaded) return children;
  return (
    <div className="loading-state">
      {error ? (
        <>
          <p role="alert">{error}</p>
          <Button
            onClick={() => {
              setError('');
              setRetry((n) => n + 1);
            }}
          >
            다시 불러오기
          </Button>
        </>
      ) : (
        <p>필요한 데이터를 불러오고 있어요.</p>
      )}
    </div>
  );
}
