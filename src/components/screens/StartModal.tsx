'use client';
import { api } from '@/lib/cloud';
import {
  QUESTION_TYPES,
  latest,
  questionTypeCount,
  questionCount,
  selectQuestions,
  type Attempt,
  type QuestionType,
  type Workbook,
} from '@/lib/domain';
import { hydrateBook } from '@/lib/public-data';
import { ArrowRight, BookOpen } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useStore } from '../StoreProvider';
import { Button } from '../ui/button';
import { Modal } from '../ui/dialog';

export function StartModal({
  open,
  onOpenChange,
  book,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  book: Workbook;
}) {
  const { state, update, notify, cloud } = useStore();
  const router = useRouter();
  const [mode, setMode] = useState<'instant' | 'batch'>('batch');
  const [types, setTypes] = useState<QuestionType[]>(['ox', 'choice', 'short', 'blank']);
  const [count, setCount] = useState('all');
  const [starting, setStarting] = useState(false);
  const revision = latest(book);
  const eligible = types.reduce((sum, type) => sum + questionTypeCount(revision, type), 0);
  async function start() {
    setStarting(true);
    try {
      const source = cloud
        ? hydrateBook(
            (
              await api<{ book: Workbook }>(
                `/api/books/${encodeURIComponent(book.id)}?view=questions`,
              )
            ).book,
          )
        : book;
      const selectedRevision = latest(source);
      const ids = selectQuestions(
        selectedRevision.questions,
        types,
        count === 'all' ? eligible : Number(count),
      );
      const now = new Date().toISOString();
      const attempt: Attempt = {
        id: crypto.randomUUID(),
        ownerId: state.user?.id ?? null,
        workbookId: book.id,
        revision: {
          ...selectedRevision,
          questions: selectedRevision.questions.filter((q) => ids.includes(q.id)),
        },
        questionIds: ids,
        answers: {},
        checked: [],
        mode,
        current: 0,
        completed: false,
        startedAt: now,
        updatedAt: now,
      };
      update((current) => ({ ...current, attempts: [...current.attempts, attempt] }));
      onOpenChange(false);
      router.push(`/practice/${attempt.id}`);
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setStarting(false);
    }
  }
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="문제풀기 시작하기"
      className="start-modal"
    >
      <div className="start-book">
        <BookOpen size={21} />
        <span>
          {revision.title}
          <small>총 {questionCount(revision)}문항</small>
        </span>
      </div>
      <fieldset className="setting-fieldset">
        <legend>채점 방식</legend>
        <div className="mode-options">
          {[
            { id: 'batch', title: '한꺼번에 채점', text: '모두 푼 뒤 확인해요.' },
            { id: 'instant', title: '정답 즉시 공개', text: '정답을 바로 보여줘요' },
          ].map((option) => (
            <label
              key={option.id}
              className={`mode-option ${mode === option.id ? 'selected' : ''}`}
            >
              <input
                type="radio"
                name="mode"
                value={option.id}
                checked={mode === option.id}
                onChange={() => setMode(option.id as 'instant' | 'batch')}
              />
              <span>
                <strong>{option.title}</strong>
                <small>{option.text}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="setting-fieldset">
        <legend>문제 유형</legend>
        <div className="type-chips">
          {Object.entries(QUESTION_TYPES).map(([type, label]) => {
            const available = questionTypeCount(revision, type as QuestionType);
            return available ? (
              <label
                key={type}
                className={types.includes(type as QuestionType) && available ? 'selected' : ''}
              >
                <input
                  type="checkbox"
                  checked={types.includes(type as QuestionType)}
                  onChange={() => {
                    setTypes((current) =>
                      current.includes(type as QuestionType)
                        ? current.filter((value) => value !== type)
                        : [...current, type as QuestionType],
                    );
                    setCount('all');
                  }}
                />
                {label}
                <span>{available}</span>
              </label>
            ) : null;
          })}
        </div>
      </fieldset>
      <div className="question-count-control">
        <label className="field">
          출제 문항 수
          <input
            type="number"
            min={1}
            max={eligible}
            step={1}
            disabled={count === 'all'}
            value={count === 'all' ? eligible : count}
            onChange={(event) => setCount(event.target.value)}
          />
        </label>
        <label className="checkbox-line">
          <input
            type="checkbox"
            checked={count === 'all'}
            onChange={(event) =>
              setCount(event.target.checked ? 'all' : String(Math.min(10, eligible)))
            }
          />
          모든 문항
        </label>
      </div>
      {!eligible && (
        <p role="alert" className="error-text">
          출제할 문제 유형을 하나 이상 선택해주세요.
        </p>
      )}
      <Button
        className="full-width"
        disabled={
          starting ||
          !eligible ||
          (count !== 'all' &&
            (!Number.isInteger(Number(count)) || Number(count) < 1 || Number(count) > eligible))
        }
        onClick={start}
      >
        문제풀기 시작
        <ArrowRight size={17} />
      </Button>
    </Modal>
  );
}
