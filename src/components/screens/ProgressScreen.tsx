'use client';

import { getAttemptQuestions, getScore } from '@/lib/domain';
import { formatDate } from '@/lib/utils';
import { ArrowRight, History } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Cover, EmptyState, PageHeading } from '../Common';
import { requestLogin } from '../PlatformApp';
import { useStore } from '../StoreProvider';
import { Button } from '../ui/button';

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
