'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Search,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Plus,
  ThumbsUp,
  ThumbsDown,
  Clock3,
  Pencil,
  History,
  Trash2,
  ShieldCheck,
  RotateCcw,
  GitCompareArrows,
  LogOut,
  MoreVertical,
} from 'lucide-react';
import { useStore } from '../StoreProvider';
import { Button } from '../ui/button';
import { Modal } from '../ui/dialog';
import {
  Cover,
  Verified,
  Avatar,
  EmptyState,
  BackLink,
  PageHeading,
  ReferenceList,
} from '../Common';
import {
  latest,
  workbookAuthor,
  questionCount,
  questionTypeCount,
  type QuestionType,
  searchBooks,
  QUESTION_TYPES,
  getScore,
  getAttemptQuestions,
  changeVote,
  type Workbook,
  type Revision,
} from '@/lib/domain';
import { formatDate } from '@/lib/utils';
import { readImage } from '@/lib/storage';
import { requestLogin } from '../PlatformApp';
import { StartModal } from './PracticeScreens';
import { api } from '@/lib/cloud';
import { hydrateBook } from '@/lib/public-data';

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
    void api<{ books: Workbook[]; total: number; authorNames: Record<string, string> }>(
      `/api/books?${new URLSearchParams({ page: String(page), query, sort })}`,
    )
      .then((result) => {
        if (!active) return;
        const ids = result.books.map((b) => b.id);
        hydrate({
          books: [
            ...state.books.filter((b) => !ids.includes(b.id)),
            ...result.books.map(hydrateBook),
          ],
          authorNames: { ...state.authorNames, ...result.authorNames },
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

function BookCard({ book }: { book: Workbook }) {
  const { state } = useStore();
  const revision = latest(book);
  const likes = Object.values(state.votes[book.id] ?? {}).filter((value) => value === 1).length;
  return (
    <article className="book-card">
      <Cover revision={revision} />
      <div className="book-card-body">
        <div className="book-card-eyebrow">
          {book.certified && <Verified />}
          <span className="card-subject">
            <BookOpen size={14} />
            {questionCount(revision)}문항
          </span>
        </div>
        <h3 className="workbook-heading">
          <Link className="book-card-link" href={`/books/${book.id}`}>
            {revision.title}
          </Link>
        </h3>
        <div className="tags">
          {revision.tags.map((tag) => (
            <span key={tag}>#{tag}</span>
          ))}
        </div>
        <div className="book-card-footer">
          <span>
            <Avatar
              name={workbookAuthor(book, state)}
              image={
                state.user?.id === book.authorId
                  ? state.user.avatar
                  : state.authorAvatars?.[book.authorId]
              }
            />
            {workbookAuthor(book, state)}
          </span>
          <span>
            <ThumbsUp size={14} />
            {likes}
          </span>
        </div>
      </div>
    </article>
  );
}

export function DetailScreen({ id }: { id: string }) {
  const { state, commit, notify } = useStore();
  const router = useRouter();
  const deleteVersion = useSearchParams().get('confirmDelete');
  const [requestedDeleteVersion, setRequestedDeleteVersion] = useState(deleteVersion);
  const [startOpen, setStartOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(deleteVersion !== null);
  const [tab, setTab] = useState('소개');
  const book = state.books.find((item) => item.id === id && !item.deleted);
  if (!book) return <MissingBook />;
  const revision = latest(book);
  const votes = state.votes[id] ?? {};
  const mine = state.user ? votes[state.user.id] : undefined;
  const ongoing = state.attempts
    .filter(
      (attempt) =>
        attempt.workbookId === id &&
        !attempt.completed &&
        attempt.ownerId === (state.user?.id ?? null),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  async function vote(value: 1 | -1) {
    if (!state.user) {
      requestLogin();
      return;
    }
    try {
      const next = changeVote(mine, value);
      const userId = state.user.id;
      await commit((current) => {
        const nextVotes = { ...current.votes[id] };
        delete nextVotes[userId];
        return {
          ...current,
          votes: { ...current.votes, [id]: next ? { ...nextVotes, [userId]: next } : nextVotes },
        };
      });
    } catch (error) {
      notify((error as Error).message);
    }
  }
  return (
    <>
      <BackLink />
      <div className="detail-grid">
        <div className="detail-cover">
          <Cover revision={revision} />
          <div className="detail-cover-meta">
            <span>
              <BookOpen size={15} />
              {questionCount(revision)}문항
            </span>
            <span>
              <Clock3 size={15} />약 {Math.max(5, Math.ceil(questionCount(revision) * 1.4))}분
            </span>
          </div>
        </div>
        <div className="detail-intro">
          <div className="detail-title-row">
            <h1>
              {revision.title}
              {book.certified && <Verified />}
            </h1>
            <details className="workbook-menu">
              <summary aria-label="문제집 메뉴">
                <MoreVertical size={22} />
              </summary>
              <div>
                {state.user ? (
                  <Link href={`/books/${id}/edit`}>
                    <Pencil size={16} />
                    수정하기
                  </Link>
                ) : (
                  <button onClick={requestLogin}>
                    <Pencil size={16} />
                    수정하기
                  </button>
                )}
                <Link href={`/books/${id}/history`}>
                  <History size={17} />
                  역사
                </Link>
                {state.user?.id === book.authorId && (
                  <button
                    className="danger-text"
                    onClick={() => {
                      setRequestedDeleteVersion(null);
                      setDeleteOpen(true);
                    }}
                  >
                    <Trash2 size={16} />
                    문제집 삭제
                  </button>
                )}
              </div>
            </details>
          </div>
          <p className="detail-description">
            {revision.description || '소개가 아직 없는 문제집이에요.'}
          </p>
          <div className="tags">
            {revision.tags.map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </div>
          <div className="author-line">
            <Avatar
              name={workbookAuthor(book, state)}
              image={
                state.user?.id === book.authorId
                  ? state.user.avatar
                  : state.authorAvatars?.[book.authorId]
              }
            />
            <span>{workbookAuthor(book, state)}</span>
            <span className="muted">{formatDate(revision.createdAt)}</span>
          </div>
          <div className={ongoing ? 'detail-actions detail-actions-resume' : 'detail-actions'}>
            {ongoing && (
              <Button asChild variant="outline">
                <Link href={`/practice/${ongoing.id}`}>이어하기</Link>
              </Button>
            )}
            <Button onClick={() => setStartOpen(true)}>
              문제풀기
              <ArrowRight size={17} />
            </Button>
          </div>
          <div className="vote-row">
            <span>이 문제집이 도움이 되었나요?</span>
            <button
              aria-pressed={mine === 1}
              aria-label="문제집 추천"
              className={mine === 1 ? 'voted' : ''}
              onClick={() => vote(1)}
            >
              <ThumbsUp size={17} />
              {Object.values(votes).filter((value) => value === 1).length}
            </button>
            <button
              aria-pressed={mine === -1}
              aria-label="문제집 비추천"
              className={mine === -1 ? 'voted' : ''}
              onClick={() => vote(-1)}
            >
              <ThumbsDown size={17} />
              {Object.values(votes).filter((value) => value === -1).length}
            </button>
          </div>
          {state.user?.isAdmin && !book.certified && (
            <button
              className="text-button"
              onClick={async () => {
                try {
                  await commit((current) => ({
                    ...current,
                    books: current.books.map((item) =>
                      item.id === id ? { ...item, certified: true } : item,
                    ),
                  }));
                  notify('문제집에 인증 마크를 부여했어요.');
                } catch (error) {
                  notify((error as Error).message);
                }
              }}
            >
              <ShieldCheck size={17} />
              인증 마크 부여하기
            </button>
          )}
        </div>
      </div>
      <div className="underline-tabs" role="tablist">
        {['소개', `참고자료 (${revision.references.length})`].map((value) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
          >
            {value}
          </button>
        ))}
      </div>
      <section className="detail-body">
        {tab === '소개' ? (
          <>
            <div className="type-breakdown">
              {Object.entries(QUESTION_TYPES).map(([type, label]) => {
                const count = questionTypeCount(revision, type as QuestionType);
                return count ? (
                  <div key={type}>
                    <span>{label}</span>
                    <strong>
                      {count}
                      <small>문항</small>
                    </strong>
                  </div>
                ) : null;
              })}
            </div>
          </>
        ) : revision.references.length ? (
          <ReferenceList references={revision.references} />
        ) : (
          <EmptyState
            title="등록된 참고자료가 없어요"
            description="편집 화면에서 링크나 문서를 추가할 수 있어요."
          />
        )}
      </section>
      <StartModal open={startOpen} onOpenChange={setStartOpen} book={book} />
      <Modal
        open={
          deleteOpen &&
          state.user?.id === book.authorId &&
          (requestedDeleteVersion === null || requestedDeleteVersion === revision.id)
        }
        onOpenChange={setDeleteOpen}
        title="이 문제집을 삭제할까요?"
        description={`‘${revision.title}’은 검색과 목록에서 사라져요. 기존 개인 풀이와 결과는 보존되며 새 풀이는 시작할 수 없어요.`}
      >
        <div className="modal-actions">
          <Button variant="outline" onClick={() => setDeleteOpen(false)}>
            취소
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              try {
                await commit((current) => ({
                  ...current,
                  books: current.books.map((item) => {
                    if (item.id !== id) return item;
                    if (latest(item).id !== revision.id)
                      throw new Error('문제집이 변경됐어요. 최신 버전을 확인해주세요.');
                    return { ...item, deleted: true };
                  }),
                }));
                notify('문제집을 삭제했어요.');
                router.push('/');
              } catch (error) {
                notify((error as Error).message);
              }
            }}
          >
            문제집 삭제
          </Button>
        </div>
      </Modal>
    </>
  );
}

export function HistoryScreen({ id }: { id: string }) {
  const { state, commit, notify } = useStore();
  const [selected, setSelected] = useState<Revision | null>(null);
  const [reason, setReason] = useState('');
  const book = state.books.find((item) => item.id === id && !item.deleted);
  if (!book) return <MissingBook />;
  const revision = latest(book);
  async function rollback() {
    if (!selected || !book || !state.user) return;
    const next: Revision = {
      ...selected,
      id: crypto.randomUUID(),
      number: revision.number + 1,
      references: [
        ...selected.references.filter((ref) => ref.kind === 'link'),
        ...revision.references.filter((ref) => ref.kind === 'file'),
      ],
      editor: state.user.nickname,
      createdAt: new Date().toISOString(),
      summary: reason.trim(),
      rollbackFrom: selected.number,
    };
    try {
      await commit((current) => ({
        ...current,
        books: current.books.map((item) =>
          item.id === id ? { ...item, revisions: [...item.revisions, next] } : item,
        ),
      }));
      setSelected(null);
      setReason('');
      notify(`버전 ${next.number}로 되돌린 내용을 저장했어요.`);
    } catch (error) {
      notify((error as Error).message);
    }
  }
  return (
    <>
      <BackLink href={`/books/${id}`}>문제집으로 돌아가기</BackLink>
      <PageHeading
        title="수정 역사"
        description={revision.title}
        action={
          <Button variant="outline" asChild>
            <Link href={`/books/${id}/compare`}>
              <GitCompareArrows size={16} />
              버전 비교
            </Link>
          </Button>
        }
      />
      <div className="notice">
        <History size={19} />
        <span>
          함께 다듬어온 모든 기록이에요. 이전 내용으로 되돌려도 역사와 풀이 기록은 사라지지 않아요.
          <br />
          첨부파일 원본은 과거 버전으로 복구되지 않아요.
        </span>
      </div>
      <div className="history-list">
        {[...book.revisions].reverse().map((item) => (
          <article key={item.id} className="history-row">
            <div className="timeline-dot" />
            <div className="history-version">
              v{item.number}
              {item.id === revision.id && <span className="badge">현재</span>}
            </div>
            <div className="history-main">
              <strong>{item.summary}</strong>
              <p>
                <Avatar name={item.editor} />
                {item.editor}
                <span>· {formatDate(item.createdAt)}</span>
                {item.rollbackFrom && <span>· v{item.rollbackFrom}으로 롤백</span>}
              </p>
            </div>
            <div className="row-actions">
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/books/${id}/compare?to=${item.number}`}>내용 비교</Link>
              </Button>
              {item.id !== revision.id && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (!state.user) requestLogin();
                    else setSelected(item);
                  }}
                >
                  <RotateCcw size={14} />
                  되돌리기
                </Button>
              )}
            </div>
          </article>
        ))}
      </div>
      <Modal
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={`버전 ${selected?.number}로 되돌릴까요?`}
        description="선택한 내용으로 새 버전을 만들어요. 현재 첨부파일 목록과 인증 마크는 유지돼요."
      >
        <label className="field">
          되돌리는 이유
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={256}
            placeholder="변경 이유를 다른 사용자에게 알려주세요"
          />
        </label>
        <Link
          className="text-link"
          href={`/books/${id}/compare?from=${revision.number}&to=${selected?.number}`}
          onClick={() => setSelected(null)}
        >
          변경 내용 먼저 비교하기 <ArrowUpRight size={15} />
        </Link>
        <div className="modal-actions">
          <Button variant="outline" onClick={() => setSelected(null)}>
            취소
          </Button>
          <Button disabled={!reason.trim()} onClick={rollback}>
            새 버전으로 저장
          </Button>
        </div>
      </Modal>
    </>
  );
}

export function CompareScreen({ id }: { id: string }) {
  const { state } = useStore();
  const params = useSearchParams();
  const book = state.books.find((item) => item.id === id && !item.deleted);
  const [from, setFrom] = useState(
    Number(params.get('from')) || Math.max(1, (book?.revisions.length ?? 2) - 1),
  );
  const [to, setTo] = useState(Number(params.get('to')) || book?.revisions.length || 1);
  if (!book) return <MissingBook />;
  const before = book.revisions.find((item) => item.number === from) ?? book.revisions[0];
  const after = book.revisions.find((item) => item.number === to) ?? latest(book);
  const changedQuestions = after.questions.filter(
    (question) =>
      JSON.stringify(question) !==
      JSON.stringify(before.questions.find((item) => item.id === question.id)),
  ).length;
  return (
    <>
      <BackLink href={`/books/${id}/history`}>수정 역사로 돌아가기</BackLink>
      <PageHeading title="버전 비교" description="어떤 내용이 달라졌는지 나란히 살펴보세요." />
      <div className="compare-toolbar">
        <label className="field">
          기준 버전
          <select value={from} onChange={(event) => setFrom(Number(event.target.value))}>
            {book.revisions.map((item) => (
              <option key={item.id} value={item.number}>
                v{item.number}
              </option>
            ))}
          </select>
        </label>
        <ArrowRight size={19} />
        <label className="field">
          비교 버전
          <select value={to} onChange={(event) => setTo(Number(event.target.value))}>
            {book.revisions.map((item) => (
              <option key={item.id} value={item.number}>
                v{item.number}
              </option>
            ))}
          </select>
        </label>
        <span className="muted">문항 변경 {changedQuestions}개</span>
      </div>
      <div className="compare-grid">
        {[before, after].map((revision, side) => (
          <section className="compare-panel" key={side}>
            <header>
              <span className={`diff-label ${side ? 'diff-add' : 'diff-remove'}`}>
                {side ? '비교' : '기준'} · v{revision.number}
              </span>
              <span>{formatDate(revision.createdAt)}</span>
            </header>
            <h2>{revision.title}</h2>
            <div
              className={
                before.description !== after.description
                  ? side
                    ? 'diff-added'
                    : 'diff-removed'
                  : ''
              }
            >
              <p>{revision.description}</p>
            </div>
            <div className="tags">
              {revision.tags.map((tag) => (
                <span key={tag}>#{tag}</span>
              ))}
            </div>
            <h3>문항 {revision.questions.length}개</h3>
            {revision.questions.map((question, index) => {
              const other = (side ? before : after).questions.find(
                (item) => item.id === question.id,
              );
              const changed = JSON.stringify(question) !== JSON.stringify(other);
              const otherIndex = (side ? before : after).questions.findIndex(
                (item) => item.id === question.id,
              );
              return (
                <details
                  key={question.id}
                  className={changed ? (side ? 'diff-added' : 'diff-removed') : ''}
                >
                  <summary>
                    {index + 1}. {question.title}
                    {changed && (
                      <span className="badge">{other ? '수정' : side ? '추가' : '삭제'}</span>
                    )}
                    {!changed && otherIndex !== index && <span className="badge">순서 변경</span>}
                  </summary>
                  <pre>{question.passage}</pre>
                  {question.material && <pre>{question.material}</pre>}
                  {question.image && (
                    <img
                      className="question-image"
                      src={question.image}
                      alt={question.imageAlt || '문제 이미지'}
                    />
                  )}
                  {question.options.length > 0 && question.type === 'choice' && (
                    <ol>
                      {question.options.map((option) => (
                        <li key={option.id}>{option.text}</li>
                      ))}
                    </ol>
                  )}
                  <p>
                    정답:{' '}
                    {question.correct.length
                      ? question.correct
                          .map(
                            (value) =>
                              question.options.find((option) => option.id === value)?.text ?? value,
                          )
                          .join(', ')
                      : question.fields
                          .map(
                            (field) =>
                              `${field.label}: ${field.accepted.join(' / ')} (${field.caseSensitive ? '대소문자 구분' : '대소문자 무시'})`,
                          )
                          .join(', ')}
                  </p>
                  <p>{question.explanation}</p>
                </details>
              );
            })}
            <h3>참고자료</h3>
            {revision.references.length ? (
              revision.references.map((reference) => (
                <p key={reference.id}>
                  {reference.kind === 'file' ? '파일' : '링크'} ·{' '}
                  {reference.title || reference.name}
                  {reference.kind === 'file' &&
                    !latest(book).references.some((item) => item.id === reference.id) &&
                    ' · 제공 종료'}
                </p>
              ))
            ) : (
              <p className="muted">참고자료 없음</p>
            )}
            {revision.cover !== (side ? before : after).cover && (
              <p className="badge">커버 이미지 변경</p>
            )}
          </section>
        ))}
      </div>
    </>
  );
}

export function ProgressScreen() {
  const { state } = useStore();
  const [tab, setTab] = useState('진행 중');
  const attempts = [...state.attempts]
    .filter((attempt) => attempt.ownerId === (state.user?.id ?? null))
    .reverse();
  const filtered = attempts.filter((attempt) => attempt.completed === (tab === '완료'));
  return (
    <>
      <PageHeading title="풀던 문제집" />
      {!state.user && (
        <div className="notice">
          <History size={19} />
          <span>
            게스트의 풀이 기록은 이 브라우저에만 저장돼요. 로그인하면 기록을 가져올 수 있어요.
          </span>
          <button className="text-button" onClick={requestLogin}>
            로그인
            <ArrowRight size={15} />
          </button>
        </div>
      )}
      <div className="underline-tabs" role="tablist">
        {['진행 중', '완료'].map((value) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
          >
            {value}{' '}
            <span>
              {attempts.filter((attempt) => attempt.completed === (value === '완료')).length}
            </span>
          </button>
        ))}
      </div>
      {!filtered.length ? (
        <EmptyState
          title={tab === '완료' ? '아직 완료한 풀이가 없어요' : '첫 번째 배움을 시작해볼까요?'}
          description={
            tab === '완료'
              ? '문제를 모두 풀면 점수와 해설을 이곳에서 다시 볼 수 있어요.'
              : '마음에 드는 문제집을 골라 풀면 여기에서 이어갈 수 있어요.'
          }
          action={
            <Button asChild>
              <Link href="/">
                문제집 둘러보기
                <ArrowRight size={16} />
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="attempt-list">
          {filtered.map((attempt) => {
            const score = getScore(attempt);
            const answered =
              attempt.answeredCount ??
              getAttemptQuestions(attempt).filter((question) =>
                Object.values(attempt.answers[question.id] ?? {}).some((values) =>
                  values.some((value) => value.trim()),
                ),
              ).length;
            return (
              <article key={attempt.id} className="attempt-row">
                <Link
                  href={`/${attempt.completed ? 'results' : 'practice'}/${attempt.id}`}
                  className="attempt-thumbnail"
                >
                  <Cover revision={attempt.revision} compact />
                </Link>
                <div className="attempt-info">
                  <div className="inline-meta">
                    <span>{attempt.mode === 'instant' ? '즉시 공개' : '한꺼번에 채점'}</span>
                    <span>{formatDate(attempt.startedAt)}</span>
                  </div>
                  <h2>
                    <Link href={`/${attempt.completed ? 'results' : 'practice'}/${attempt.id}`}>
                      {attempt.revision.title}
                    </Link>
                  </h2>
                  <div className="attempt-progress">
                    <div className="progress-track">
                      <span
                        style={{
                          width: `${((attempt.completed ? (attempt.summary && !attempt.score ? score.total : score.correct) : answered) / score.total) * 100}%`,
                        }}
                      />
                    </div>
                    <span>
                      {attempt.completed
                        ? attempt.summary && !attempt.score
                          ? `${score.total}문항 채점 완료`
                          : `${score.correct} / ${score.total} 정답`
                        : `${answered} / ${score.total}문항 작성`}
                    </span>
                  </div>
                </div>
                {attempt.completed && (
                  <strong className="attempt-score">
                    {attempt.summary && !attempt.score ? '결과 보기' : score.percent}
                    <small>점</small>
                  </strong>
                )}
                <Button variant="outline" asChild>
                  <Link href={`/${attempt.completed ? 'results' : 'practice'}/${attempt.id}`}>
                    {attempt.completed ? '결과 보기' : '이어풀기'}
                    <ArrowRight size={15} />
                  </Link>
                </Button>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

export function ProfileScreen() {
  const { state, commit, notify, logout, cloud } = useStore();
  const [nickname, setNickname] = useState(state.user?.nickname ?? '');
  const [nicknameOpen, setNicknameOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  if (!state.user)
    return (
      <div className="guest-profile">
        <Avatar name="게스트" large />
        <h1>내 프로필</h1>
        <Button onClick={requestLogin}>
          로그인하고 시작하기
          <ArrowRight size={16} />
        </Button>
      </div>
    );
  const user = state.user;
  const ownBooks = state.books.filter((book) => book.authorId === user.id && !book.deleted);
  async function upload(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      const avatar = await readImage(file);
      await commit((current) => {
        if (current.user?.id !== user.id) return current;
        const next = { ...current.user, avatar };
        return { ...current, user: next, profile: next };
      });
      notify('프로필 사진을 변경했어요.');
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setUploading(false);
    }
  }
  return (
    <>
      <div className="profile-summary">
        <label className="profile-avatar-edit" title="프로필 사진 변경">
          <Avatar name={user.nickname} image={user.avatar} large />
          <input
            type="file"
            aria-label="프로필 사진 변경"
            disabled={uploading}
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="sr-only"
            onChange={(event) => {
              void upload(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <span className="avatar-edit-icon">
            <Pencil size={13} />
          </span>
        </label>
        <div className="profile-identity">
          <div className="profile-name">
            <h1>{user.nickname}</h1>
            <button
              className="icon-button"
              aria-label="닉네임 수정"
              onClick={() => {
                setNickname(user.nickname);
                setNicknameOpen(true);
              }}
            >
              <Pencil size={17} />
            </button>
          </div>
          <p>{user.email}</p>
          <Link href="/oauth/connections" className="profile-ai-link">
            AI 연결 관리
          </Link>
        </div>
        <Button variant="outline" size="sm" onClick={() => setLogoutOpen(true)}>
          <LogOut size={16} />
          로그아웃
        </Button>
      </div>
      <div className="section-heading">
        <h2>
          내 문제집 <span>{ownBooks.length}</span>
        </h2>
      </div>
      {ownBooks.length ? (
        <div className="book-grid">
          {ownBooks.map((book) => (
            <BookCard key={book.id} book={book} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="아직 만든 문제집이 없어요"
          description="나만의 문제집을 만들어보세요."
          action={
            <Button asChild>
              <Link href="/new">
                <Plus size={16} />
                문제집 만들기
              </Link>
            </Button>
          }
        />
      )}
      <Modal open={nicknameOpen} onOpenChange={setNicknameOpen} title="닉네임 수정">
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            try {
              if (!nickname.trim()) return;
              const next = { ...user, nickname: nickname.trim() };
              await commit((current) => ({
                ...current,
                user: next,
                profile: next,
                authorNames: { ...current.authorNames, [user.id]: next.nickname },
              }));
              setNicknameOpen(false);
              notify('닉네임을 변경했어요.');
            } catch (error) {
              notify((error as Error).message);
            }
          }}
        >
          <label className="field">
            닉네임
            <input
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              maxLength={256}
              required
            />
          </label>
          <div className="modal-actions">
            <Button type="button" variant="outline" onClick={() => setNicknameOpen(false)}>
              취소
            </Button>
            <Button type="submit" disabled={!nickname.trim()}>
              저장
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        title="로그아웃할까요?"
        description={
          cloud
            ? '계정의 풀이 기록은 서버에 보존돼요.'
            : '이 브라우저에 보관된 미리보기 기록은 같은 체험 계정으로 다시 볼 수 있어요.'
        }
      >
        <div className="modal-actions">
          <Button variant="outline" onClick={() => setLogoutOpen(false)}>
            취소
          </Button>
          <Button
            onClick={async () => {
              try {
                await logout();
                setLogoutOpen(false);
                notify('로그아웃했어요.');
              } catch (error) {
                notify((error as Error).message);
              }
            }}
          >
            로그아웃
          </Button>
        </div>
      </Modal>
    </>
  );
}
export function MissingBook() {
  return (
    <>
      <BackLink />
      <EmptyState
        title="이 문제집을 열 수 없어요"
        description="삭제되었거나 존재하지 않는 문제집이에요. 기존 풀이 기록은 풀던 문제집에서 확인해주세요."
        action={
          <Button variant="outline" asChild>
            <Link href="/progress">풀던 문제집 보기</Link>
          </Button>
        }
      />
    </>
  );
}
