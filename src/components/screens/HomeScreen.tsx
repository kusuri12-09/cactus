'use client';

import { catalogState, type PublicCatalog } from '@/lib/catalog';
import { api } from '@/lib/cloud';
import { latest, searchBooks, type Workbook } from '@/lib/domain';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BookCard } from '../BookCard';
import { EmptyState } from '../Common';
import { useStore } from '../StoreProvider';
import { Button } from '../ui/button';

export function HomeScreen() {
  const { state, cloud, hydrate } = useStore();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('recommended');
  const [page, setPage] = useState(1);
  const requestKey = JSON.stringify([page, query, sort]);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const loadError = failure?.key === requestKey ? failure.message : '';
  const loading =
    cloud &&
    !(state.catalog?.page === page && state.catalog.query === query && state.catalog.sort === sort);
  useEffect(() => {
    if (
      !cloud ||
      (state.catalog?.page === page && state.catalog.query === query && state.catalog.sort === sort)
    )
      return;
    let active = true;
    void api<PublicCatalog>(
      `/api/books?${new URLSearchParams({ page: String(page), query, sort })}`,
    )
      .then((result) => {
        if (!active) return;
        const ids = result.books.map((b) => b.id);
        hydrate({
          books: [...state.books.filter((b) => !ids.includes(b.id)), ...catalogState(result).books],
          authorNames: { ...state.authorNames, ...result.authorNames },
          authorAvatars: { ...state.authorAvatars, ...result.authorAvatars },
          voteCounts: { ...state.voteCounts, ...result.voteCounts },
          catalog: { ids, total: result.total, page, query, sort },
        });
      })
      .catch((e: unknown) => {
        if (active) {
          setFailure({
            key: requestKey,
            message: e instanceof Error ? e.message : '목록을 불러오지 못했어요.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, [
    cloud,
    state.catalog,
    state.books,
    state.authorNames,
    state.authorAvatars,
    state.voteCounts,
    page,
    query,
    sort,
    hydrate,
    requestKey,
  ]);
  const books = searchBooks(state.books, query);
  const voteScore = (book: Workbook) =>
    Object.values(state.votes[book.id] ?? {}).reduce<number>((sum, value) => sum + value, 0);
  const sorted = [...books].sort((a, b) =>
    sort === 'recent'
      ? latest(b).createdAt.localeCompare(latest(a).createdAt)
      : Number(b.certified) - Number(a.certified) ||
        voteScore(b) - voteScore(a) ||
        latest(b).createdAt.localeCompare(latest(a).createdAt),
  );
  const visible = cloud
    ? (state.catalog?.ids ?? []).flatMap((id) => state.books.find((b) => b.id === id) ?? [])
    : sorted;
  const total = cloud ? (state.catalog?.total ?? 0) : sorted.length;
  const pages = Math.max(1, Math.ceil(total / 12));
  const currentPage = Math.min(page, pages);
  return (
    <section className="library-section" aria-labelledby="library-title">
      <div className="section-heading">
        <h1 id="library-title">
          문제집 <span>{total}</span>
        </h1>
        <label className="sort-control">
          <span className="sr-only">문제집 정렬</span>
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
          >
            <option value="recommended">추천순</option>
            <option value="recent">최신순</option>
          </select>
        </label>
      </div>
      <form
        className="search-field"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(input.trim());
          setPage(1);
        }}
      >
        <Search size={19} />
        <input
          id="workbook-search"
          aria-label="문제집 검색"
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
      </form>
      {loading && !loadError ? (
        <p role="status">문제집을 불러오고 있어요.</p>
      ) : loadError ? (
        <p role="alert">{loadError}</p>
      ) : !visible.length ? (
        <EmptyState title="일치하는 문제집이 없어요" description="다른 검색어로 다시 찾아보세요." />
      ) : (
        <div className="book-grid">
          {(cloud ? visible : visible.slice((currentPage - 1) * 12, currentPage * 12)).map(
            (book) => (
              <BookCard key={book.id} book={book} />
            ),
          )}
        </div>
      )}
      {pages > 1 && (
        <nav className="pagination" aria-label="문제집 페이지">
          <Button
            variant="ghost"
            size="sm"
            disabled={currentPage === 1}
            onClick={() => setPage(currentPage - 1)}
          >
            이전
          </Button>
          {Array.from({ length: pages }, (_, index) => (
            <button
              key={index}
              aria-label={`${index + 1}페이지`}
              aria-current={currentPage === index + 1 ? 'page' : undefined}
              onClick={() => setPage(index + 1)}
            >
              {index + 1}
            </button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            disabled={currentPage === pages}
            onClick={() => setPage(currentPage + 1)}
          >
            다음
          </Button>
        </nav>
      )}
    </section>
  );
}
