'use client';

import { latest, type Revision } from '@/lib/domain';
import { formatDate } from '@/lib/utils';
import { ArrowUpRight, GitCompareArrows, History, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Avatar, BackLink, PageHeading } from '../Common';
import { MissingBook } from '../MissingBook';
import { requestLogin } from '../PlatformApp';
import { useStore } from '../StoreProvider';
import { Button } from '../ui/button';
import { Modal } from '../ui/dialog';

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
