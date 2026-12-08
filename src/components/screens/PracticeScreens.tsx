'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  X,
  CheckCheck,
  RotateCcw,
  ListChecks,
  BookOpen,
  Flag,
  ChevronDown,
  CircleHelp,
} from 'lucide-react';
import { useStore } from '../StoreProvider';
import { Button } from '../ui/button';
import { Modal } from '../ui/dialog';
import { BackLink, EmptyState, PageHeading, ReferenceList, SaveStamp } from '../Common';
import {
  QUESTION_TYPES,
  latest,
  gradeQuestion,
  getAttemptQuestions,
  getScore,
  hasAnswer,
  selectQuestions,
  questionCount,
  questionTypeCount,
  type Answer,
  type Attempt,
  type Question,
  type QuestionType,
  type Workbook,
} from '@/lib/domain';
import { RichText } from '../RichText';
import { api } from '@/lib/cloud';
import { hydrateBook } from '@/lib/public-data';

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

function AnswerInput({
  question,
  answer,
  onChange,
  disabled,
  fieldId,
}: {
  question: Question;
  answer: Answer;
  onChange: (answer: Answer) => void;
  disabled: boolean;
  fieldId?: string;
}) {
  if (fieldId) {
    const field = question.fields.find((item) => item.id === fieldId);
    if (!field) return <span className="error-text">정의되지 않은 빈칸</span>;
    return (
      <input
        className="inline-blank"
        aria-label={`${field.id} 빈칸 답안`}
        placeholder={`(${field.id}) 답안`}
        value={answer[field.id]?.[0] ?? ''}
        maxLength={256}
        disabled={disabled}
        onChange={(event) => onChange({ ...answer, [field.id]: [event.target.value] })}
      />
    );
  }
  if (question.type === 'ox')
    return (
      <div className="ox-options">
        {['O', 'X'].map((option) => (
          <button
            key={option}
            disabled={disabled}
            aria-label={option}
            aria-pressed={answer.selection?.[0] === option}
            className={`ox-option ox-${option.toLowerCase()} ${answer.selection?.[0] === option ? 'selected' : ''}`}
            onClick={() =>
              onChange({ selection: answer.selection?.[0] === option ? [] : [option] })
            }
          >
            {option === 'O' ? <span className="ox-circle" /> : <X size={42} strokeWidth={1.4} />}
            {answer.selection?.[0] === option && <Check size={17} className="selected-mark" />}
          </button>
        ))}
      </div>
    );
  if (question.type === 'choice')
    return (
      <div className="answer-options">
        {question.options.map((option, index) => {
          const checked = answer.selection?.includes(option.id) ?? false;
          return (
            <button
              type="button"
              className={`answer-option ${checked ? 'selected' : ''}`}
              key={option.id}
              disabled={disabled}
              aria-pressed={checked}
              onClick={() =>
                onChange({
                  selection: checked
                    ? (answer.selection ?? []).filter((value) => value !== option.id)
                    : (question.multiple ?? question.correct.length > 1)
                      ? [...(answer.selection ?? []), option.id]
                      : [option.id],
                })
              }
            >
              <span className="option-index">{index + 1}</span>
              <span className="option-text">
                <RichText inline>{option.text}</RichText>
              </span>
              {checked && <Check size={17} />}
            </button>
          );
        })}
      </div>
    );
  return (
    <div className="short-answers">
      {question.fields.map((field) => (
        <label key={field.id} className="field">
          <span>
            {question.fields.length > 1 ? `(${field.id}) ` : ''}
            {field.label}
          </span>
          <input
            value={answer[field.id]?.[0] ?? ''}
            disabled={disabled}
            maxLength={256}
            placeholder="답안을 입력해주세요"
            onChange={(event) => onChange({ ...answer, [field.id]: [event.target.value] })}
          />
          <span className="helper">
            영문 대소문자 {field.caseSensitive ? '구분' : '무시'} · 공백 무시
          </span>
        </label>
      ))}
    </div>
  );
}

export function QuestionView({
  question,
  answer = {},
  onChange = () => {},
  disabled = false,
}: {
  question: Question;
  answer?: Answer;
  onChange?: (value: Answer) => void;
  disabled?: boolean;
}) {
  return (
    <>
      <div className="inline-meta">
        <span className="badge">{QUESTION_TYPES[question.type]}</span>
        {question.type === 'choice' && (question.multiple ?? question.correct.length > 1) && (
          <span className="badge">복수선택</span>
        )}
      </div>
      <h2 className="question-title">
        <RichText inline>{question.title}</RichText>
      </h2>
      {question.passage && (
        <div className={`question-passage ${question.type === 'blank' ? 'blank-passage' : ''}`}>
          <RichText
            tableStyle={question.tableStyle}
            blank={
              question.type === 'blank'
                ? (fieldId) => (
                    <AnswerInput
                      fieldId={fieldId}
                      question={question}
                      answer={answer}
                      onChange={onChange}
                      disabled={disabled}
                    />
                  )
                : undefined
            }
          >
            {question.passage}
          </RichText>
        </div>
      )}
      {question.material && (
        <div className="question-material">
          <strong>보기</strong>
          <RichText tableStyle={question.tableStyle}>{question.material}</RichText>
        </div>
      )}
      {question.image && (
        <img
          className="question-image"
          src={question.image}
          alt={question.imageAlt || '문제에 첨부된 이미지'}
        />
      )}
      {question.type !== 'blank' && (
        <AnswerInput question={question} answer={answer} onChange={onChange} disabled={disabled} />
      )}
    </>
  );
}

export function AnswerExplanation({ question, answer }: { question: Question; answer?: Answer }) {
  const correct = gradeQuestion(question, answer);
  return (
    <div className={`explanation ${correct ? 'correct' : 'incorrect'}`}>
      <h3>
        {correct ? <CheckCheck size={20} /> : <CircleHelp size={20} />}
        {correct ? '잘 이해했어요. 정답이에요!' : '한 번 더 살펴볼까요?'}
      </h3>
      <p className="correct-answer">
        <strong>정답</strong>
        <RichText inline>
          {question.type === 'ox'
            ? question.correct.join(', ')
            : question.type === 'choice'
              ? question.correct
                  .map((id) => question.options.find((option) => option.id === id)?.text)
                  .join(' / ')
              : question.fields
                  .map(
                    (field) =>
                      `${question.fields.length > 1 ? `(${field.id}) ` : ''}${field.accepted.join(' 또는 ')}`,
                  )
                  .join(' · ')}
        </RichText>
      </p>
      <div className="explanation-text">
        <RichText tableStyle={question.tableStyle}>{question.explanation}</RichText>
      </div>
    </div>
  );
}

function CompletedAttemptRedirect({ id }: { id: string }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(`/results/${id}`);
  }, [id, router]);
  return (
    <div className="loading-state">
      <CheckCheck size={28} />
      <p>풀이 결과를 불러오고 있어요.</p>
    </div>
  );
}

export function PracticeScreen({ id }: { id: string }) {
  const { state, update, saveError, cloud, notify } = useStore();
  const [grading, setGrading] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [checkEmptyOpen, setCheckEmptyOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const attempt = state.attempts.find(
    (item) => item.id === id && item.ownerId === (state.user?.id ?? null),
  );
  if (!attempt)
    return (
      <EmptyState
        title="풀이 기록을 찾을 수 없어요"
        description="다른 계정의 기록이거나 이 브라우저에 저장되지 않은 기록이에요."
        action={
          <Button asChild>
            <Link href="/progress">풀던 문제집으로</Link>
          </Button>
        }
      />
    );
  if (attempt.completed) return <CompletedAttemptRedirect id={id} />;
  const questions = getAttemptQuestions(attempt);
  if (!state.books.some((book) => book.id === attempt.workbookId && !book.deleted))
    return (
      <>
        <BackLink href="/progress">풀던 문제집으로</BackLink>
        <PageHeading title="보관된 풀이 기록" description={attempt.revision.title} />
        <div className="notice">
          삭제되었거나 현재 제공되지 않는 문제집이에요. 기존 답안은 볼 수 있지만 이어풀기는
          제한됩니다.
        </div>
        {questions.map((item) => (
          <section className="question-card" key={item.id}>
            <QuestionView question={item} answer={attempt.answers[item.id]} disabled />
            {attempt.checked.includes(item.id) && (
              <AnswerExplanation question={item} answer={attempt.answers[item.id]} />
            )}
          </section>
        ))}
      </>
    );
  const question = questions[attempt.current];
  if (!question)
    return (
      <EmptyState
        title="문항을 불러오지 못했어요"
        description="풀던 문제집으로 돌아가 다른 기록을 열어주세요."
      />
    );
  const isChecked = attempt.checked.includes(question.id);
  const doneCount =
    attempt.mode === 'instant'
      ? attempt.checked.length
      : questions.filter((item) => hasAnswer(attempt.answers[item.id])).length;
  const score = getScore(attempt);
  function change(patch: Partial<Attempt>) {
    update((current) => ({
      ...current,
      attempts: current.attempts.map((item) =>
        item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item,
      ),
    }));
  }
  async function grade(ids: string[], complete: boolean) {
    if (grading) return;
    setGrading(true);
    try {
      const results = cloud
        ? (
            await api<{ results: { question: Question; correct: boolean }[] }>('/api/grade', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                bookId: attempt!.workbookId,
                revisionId: attempt!.revision.id,
                questionIds: ids,
                answers: attempt!.answers,
              }),
            })
          ).results
        : [];
      change({
        revision: {
          ...attempt!.revision,
          questions: attempt!.revision.questions.map(
            (q) => results.find((r) => r.question.id === q.id)?.question ?? q,
          ),
        },
        checked: [...new Set([...attempt!.checked, ...ids])],
        completed: complete,
      });
      setCheckEmptyOpen(false);
      setSubmitOpen(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : '채점하지 못했어요.', 'error');
    } finally {
      setGrading(false);
    }
  }
  function check() {
    void grade([question.id], false);
  }
  function finish() {
    void grade(
      questions.map((item) => item.id),
      true,
    );
  }
  function jump(index: number) {
    change({ current: index });
    setNavOpen(false);
  }
  const nav: ReactNode = (
    <>
      <div className="practice-nav-heading">
        <h2>풀이 현황</h2>
        <span>
          {doneCount} / {questions.length}
        </span>
      </div>
      <div className="progress-track">
        <span style={{ width: `${(doneCount / questions.length) * 100}%` }} />
      </div>
      <div className="question-map">
        {questions.map((item, index) => {
          const status = attempt.checked.includes(item.id)
            ? gradeQuestion(item, attempt.answers[item.id])
              ? 'correct'
              : 'incorrect'
            : hasAnswer(attempt.answers[item.id])
              ? 'answered'
              : 'unanswered';
          return (
            <button
              key={item.id}
              aria-label={`${index + 1}번 ${status === 'correct' ? '정답' : status === 'incorrect' ? '오답' : status === 'answered' ? '답안 작성' : '미응답'}`}
              aria-current={attempt.current === index ? 'step' : undefined}
              className={`${status} ${attempt.current === index ? 'current' : ''}`}
              onClick={() => jump(index)}
            >
              {index + 1}
              {status === 'correct' && <Check size={10} />}
              {status === 'incorrect' && <X size={10} />}
            </button>
          );
        })}
      </div>
      <p className="helper">번호를 눌러 원하는 문제로 이동할 수 있어요.</p>
    </>
  );
  const currentBook = state.books.find((book) => book.id === attempt.workbookId);
  return (
    <>
      <div className="practice-top">
        <BackLink href="/progress">저장하고 나가기</BackLink>
        <SaveStamp
          text={
            saveError
              ? '저장 상태를 확인해주세요'
              : cloud
                ? '자동 저장 · 클라우드 동기화'
                : '이 브라우저에 자동 저장됨'
          }
        />
      </div>
      <div className="practice-book-title">
        <span>{attempt.revision.title}</span>
        <span>{attempt.mode === 'instant' ? '정답 즉시 공개' : '한꺼번에 채점'}</span>
      </div>
      <div className="practice-layout">
        <div className="practice-main">
          <div className="question-card">
            <div className="question-card-heading">
              <span>
                문제 <strong>{String(attempt.current + 1).padStart(2, '0')}</strong>
                <span className="muted"> / {questions.length}</span>
              </span>
              <button className="text-button mobile-map-toggle" onClick={() => setNavOpen(true)}>
                <ListChecks size={17} />
                풀이 현황
              </button>
            </div>
            <QuestionView
              question={question}
              answer={attempt.answers[question.id] ?? {}}
              disabled={isChecked || grading}
              onChange={(answer) =>
                change({ answers: { ...attempt.answers, [question.id]: answer } })
              }
            />
            {isChecked && (
              <AnswerExplanation question={question} answer={attempt.answers[question.id]} />
            )}
            <div className="question-controls">
              <div>
                {attempt.current > 0 && (
                  <Button variant="outline" onClick={() => jump(attempt.current - 1)}>
                    <ArrowLeft size={22} />
                    이전
                  </Button>
                )}
              </div>
              <div>
                {attempt.mode === 'instant' && !isChecked ? (
                  <Button
                    disabled={grading}
                    onClick={() =>
                      hasAnswer(attempt.answers[question.id]) ? check() : setCheckEmptyOpen(true)
                    }
                  >
                    {grading ? '채점 중…' : '확인'}
                    <Check size={16} />
                  </Button>
                ) : attempt.current < questions.length - 1 ? (
                  <Button onClick={() => jump(attempt.current + 1)}>
                    다음
                    <ArrowRight size={16} />
                  </Button>
                ) : attempt.mode === 'batch' ? (
                  <Button onClick={() => setSubmitOpen(true)}>
                    제출
                    <Flag size={16} />
                  </Button>
                ) : attempt.checked.length === questions.length ? (
                  <Button onClick={finish}>
                    결과 보기
                    <ArrowRight size={16} />
                  </Button>
                ) : (
                  <Button
                    onClick={() =>
                      jump(questions.findIndex((item) => !attempt.checked.includes(item.id)))
                    }
                  >
                    남은 문제 확인
                    <ArrowRight size={16} />
                  </Button>
                )}
              </div>
            </div>
          </div>
          <div className="practice-help">
            <BookOpen size={16} />
            <span>
              {attempt.mode === 'instant'
                ? '확인한 답안은 수정할 수 없어요. 정답과 해설을 읽고 다음 문제로 넘어가세요.'
                : '제출 전에는 언제든 이전 문제로 돌아가 답안을 수정할 수 있어요.'}
            </span>
          </div>
          {attempt.revision.references.length > 0 && (
            <button className="text-button" onClick={() => setReferenceOpen(true)}>
              참고자료 보기
              <ChevronDown size={16} />
            </button>
          )}
        </div>
        <aside className="practice-sidebar">{nav}</aside>
      </div>
      <Modal open={navOpen} onOpenChange={setNavOpen} title="풀이 현황">
        {nav}
      </Modal>
      <Modal
        open={submitOpen}
        onOpenChange={setSubmitOpen}
        title={
          score.unanswered ? `아직 ${score.unanswered}문항이 비어 있어요` : '답안을 제출할까요?'
        }
        description={
          score.unanswered
            ? '답하지 않은 문제는 오답으로 처리돼요. 돌아가서 마저 풀거나 지금 제출할 수 있어요.'
            : '제출하면 답안을 수정할 수 없어요. 점수와 해설은 결과 페이지에서 확인할 수 있어요.'
        }
      >
        <div className="modal-actions">
          <Button variant="outline" onClick={() => setSubmitOpen(false)}>
            돌아가기
          </Button>
          <Button onClick={finish} disabled={grading}>
            {grading ? '채점 중…' : '제출하고 채점하기'}
          </Button>
        </div>
      </Modal>
      <Modal
        open={checkEmptyOpen}
        onOpenChange={setCheckEmptyOpen}
        title="답안 없이 확인할까요?"
        description="미응답은 오답으로 채점되고 나중에 수정할 수 없어요."
      >
        <div className="modal-actions">
          <Button variant="outline" onClick={() => setCheckEmptyOpen(false)}>
            답안 작성하기
          </Button>
          <Button onClick={check} disabled={grading}>
            확인
          </Button>
        </div>
      </Modal>
      <Modal open={referenceOpen} onOpenChange={setReferenceOpen} title="참고자료">
        <ReferenceList
          references={attempt.revision.references}
          availableFiles={
            currentBook
              ? latest(currentBook)
                  .references.filter((ref) => ref.kind === 'file')
                  .map((ref) => ref.id)
              : []
          }
        />
      </Modal>
    </>
  );
}

export function ResultScreen({ id }: { id: string }) {
  const { state } = useStore();
  const [startOpen, setStartOpen] = useState(false);
  const [filter, setFilter] = useState('전체');
  const attempt = state.attempts.find(
    (item) => item.id === id && item.ownerId === (state.user?.id ?? null),
  );
  if (!attempt?.completed)
    return (
      <EmptyState
        title="완료된 결과가 없어요"
        description="문제풀이를 마치면 결과를 확인할 수 있어요."
        action={
          <Button asChild>
            <Link href="/progress">풀던 문제집 보기</Link>
          </Button>
        }
      />
    );
  const score = getScore(attempt);
  const questions = getAttemptQuestions(attempt);
  const book = state.books.find((item) => item.id === attempt.workbookId && !item.deleted);
  const filtered = questions.filter(
    (question) =>
      filter === '전체' ||
      (filter === '정답'
        ? gradeQuestion(question, attempt.answers[question.id])
        : !gradeQuestion(question, attempt.answers[question.id])),
  );
  return (
    <>
      <BackLink href="/progress">풀던 문제집으로</BackLink>
      <PageHeading
        title={attempt.revision.title}
        action={
          <Button
            variant="outline"
            disabled={!book}
            title={!book ? '삭제된 문제집은 다시 풀 수 없어요.' : undefined}
            onClick={() => setStartOpen(true)}
          >
            <RotateCcw size={16} />
            다시 풀기
          </Button>
        }
      />
      <div className="result-score">
        <div
          className="score-circle"
          role="img"
          aria-label={`점수 ${score.percent}점, 100점 만점`}
          style={{ '--score': `${score.percent}%` } as React.CSSProperties}
        >
          <div>
            <strong>{score.percent}</strong>
            <span>점 / 100점</span>
          </div>
        </div>
      </div>
      <section className="result-stats" aria-label="풀이 요약">
        <div>
          <span>출제 문항</span>
          <strong>
            {score.total}
            <small>문항</small>
          </strong>
        </div>
        <div>
          <span>정답</span>
          <strong className="positive">
            {score.correct}
            <small>문항</small>
          </strong>
        </div>
        <div>
          <span>오답</span>
          <strong>
            {score.total - score.correct}
            <small>문항</small>
          </strong>
        </div>
        <div>
          <span>미응답</span>
          <strong>
            {score.unanswered}
            <small>문항</small>
          </strong>
        </div>
      </section>
      <div className="section-heading">
        <h2>문제와 해설 다시 보기</h2>
        <div className="segmented">
          {['전체', '정답', '오답'].map((value) => (
            <button
              key={value}
              className={filter === value ? 'selected' : ''}
              onClick={() => setFilter(value)}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <div className="result-questions">
        {filtered.map((question) => {
          const correct = gradeQuestion(question, attempt.answers[question.id]);
          return (
            <details className="result-question" key={question.id}>
              <summary>
                <span
                  className={`result-status ${correct ? 'correct' : 'incorrect'}`}
                  role="img"
                  aria-label={
                    hasAnswer(attempt.answers[question.id]) ? (correct ? '정답' : '오답') : '미응답'
                  }
                >
                  {correct ? <Check size={18} /> : <X size={18} />}
                </span>
                <span className="result-question-title">
                  <strong className="result-question-number">
                    {questions.indexOf(question) + 1}.
                  </strong>{' '}
                  <RichText inline>{question.title}</RichText>
                  <span className="badge result-question-type">
                    {QUESTION_TYPES[question.type]}
                  </span>
                </span>
                <ChevronDown size={17} />
              </summary>
              <div className="result-question-body">
                <QuestionView
                  question={question}
                  answer={attempt.answers[question.id] ?? {}}
                  disabled
                />
                <AnswerExplanation question={question} answer={attempt.answers[question.id]} />
              </div>
            </details>
          );
        })}
        {!filtered.length && (
          <EmptyState
            title="이 항목에 해당하는 문제가 없어요"
            description="다른 항목을 선택해보세요."
          />
        )}
      </div>
      {attempt.revision.references.length > 0 && (
        <section className="result-references">
          <h2>참고자료</h2>
          <ReferenceList
            references={attempt.revision.references}
            availableFiles={
              state.books.find((item) => item.id === attempt.workbookId)
                ? latest(state.books.find((item) => item.id === attempt.workbookId)!)
                    .references.filter((ref) => ref.kind === 'file')
                    .map((ref) => ref.id)
                : []
            }
          />
        </section>
      )}
      {book && <StartModal open={startOpen} onOpenChange={setStartOpen} book={book} />}
    </>
  );
}
