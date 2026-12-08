'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { useStore } from './StoreProvider';
import { api, HttpError } from '@/lib/cloud';
import { hydrateAttempt, hydrateBook } from '@/lib/public-data';
import type { Attempt, Workbook } from '@/lib/domain';
import { Button } from './ui/button';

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
          : !!book);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (loaded) return;
    let active = true;
    const load = async () => {
      if (kind === 'profile') {
        const result = await api<{ books: Workbook[] }>('/api/books/mine');
        if (active)
          hydrate({
            books: [
              ...state.books.filter((b) => b.authorId !== id),
              ...result.books.map(hydrateBook),
            ],
            ownCatalogFor: id,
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
        if (!books.some((b) => b.id === loadedAttempt.workbookId)) {
          try {
            const result = await api<{ book: Workbook; authorNames: Record<string, string> }>(
              `/api/books/${encodeURIComponent(loadedAttempt.workbookId)}`,
            );
            books = [...books, hydrateBook(result.book)];
            authorNames = { ...authorNames, ...result.authorNames };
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
          });
      } else {
        const result = await api<{ book: Workbook; authorNames: Record<string, string> }>(
          `/api/books/${encodeURIComponent(id)}${kind === 'edit' ? '?view=edit' : ''}`,
        );
        if (active)
          hydrate({
            books: [...state.books.filter((b) => b.id !== id), hydrateBook(result.book)],
            authorNames: { ...state.authorNames, ...result.authorNames },
          });
      }
    };
    void load().catch((e: unknown) => {
      if (active) setError(e instanceof Error ? e.message : '불러오지 못했어요.');
    });
    return () => {
      active = false;
    };
  }, [id, kind, loaded, retry, hydrate, state.attempts, state.books, state.authorNames, attempt]);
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
