'use client';

import {
  QUESTION_TYPES,
  changeVote,
  latest,
  questionCount,
  questionTypeCount,
  workbookAuthor,
  type QuestionType,
} from '@/lib/domain';
import { formatDate } from '@/lib/utils';
import { voteTotals, withVote } from '@/lib/votes';
import {
  ArrowRight,
  BookOpen,
  Clock3,
  History,
  MoreVertical,
  Pencil,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Avatar, BackLink, Cover, EmptyState, ReferenceList, Verified } from '../Common';
import { MissingBook } from '../MissingBook';
import { requestLogin } from '../PlatformApp';
import { useStore } from '../StoreProvider';
import { Button } from '../ui/button';
import { Modal } from '../ui/dialog';
import { StartModal } from './StartModal';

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
  const counts = voteTotals(state, id);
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
      await commit((current) => withVote(current, id, userId, next));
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
              {counts.likes}
            </button>
            <button
              aria-pressed={mine === -1}
              aria-label="문제집 비추천"
              className={mine === -1 ? 'voted' : ''}
              onClick={() => vote(-1)}
            >
              <ThumbsDown size={17} />
              {counts.dislikes}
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
