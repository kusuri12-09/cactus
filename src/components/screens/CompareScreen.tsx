'use client';

import { latest } from '@/lib/domain';
import { formatDate } from '@/lib/utils';
import { ArrowRight } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { BackLink, PageHeading } from '../Common';
import { MissingBook } from '../MissingBook';
import { useStore } from '../StoreProvider';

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
