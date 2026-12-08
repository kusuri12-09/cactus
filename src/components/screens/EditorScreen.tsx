'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Plus,
  ArrowUp,
  ArrowDown,
  Trash2,
  Check,
  Eye,
  Upload,
  Link2,
  FileText,
  ImagePlus,
  X,
  ListChecks,
  BookOpen,
} from 'lucide-react';
import { useStore } from '../StoreProvider';
import { Button } from '../ui/button';
import { Modal } from '../ui/dialog';
import { BackLink, PageHeading } from '../Common';
import {
  QUESTION_TYPES,
  FILE_EXTENSIONS,
  latest,
  newQuestion,
  BLANK_KEYS,
  blankTokenPattern,
  validateRevision,
  validateFiles,
  isSafeLink,
  type Revision,
  type Question,
  type QuestionType,
  type Reference,
} from '@/lib/domain';
import { readImage, removeFile, saveFile } from '@/lib/storage';
import { QuestionView } from './PracticeScreens';
import { MissingBook } from './LibraryScreens';
import { requestLogin } from '../PlatformApp';
import { JsonImport } from '../JsonImport';
import { coverSource } from '@/lib/covers';
import { defaultTableStyle, type TableStyle } from '@/lib/table-style';

const consonants = [...BLANK_KEYS];
export function EditorScreen({ id }: { id?: string }) {
  const { state, commit, notify } = useStore();
  const router = useRouter();
  const book = state.books.find((item) => item.id === id && !item.deleted);
  const original = book ? latest(book) : undefined;
  const [baseVersion] = useState(original?.id);
  const [draft, setDraft] = useState<Revision>(() =>
    original
      ? structuredClone({ ...original, summary: '' })
      : {
          id: '',
          number: 1,
          title: '',
          description: '',
          tags: [],
          subject: 'data',
          cover: '',
          questions: [newQuestion()],
          references: [],
          editor: '',
          createdAt: '',
          summary: '',
        },
  );
  const [current, setCurrent] = useState(0);
  const [step, setStep] = useState('문제집 정보');
  const [tagInput, setTagInput] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [preview, setPreview] = useState(false);
  const [deleteQuestion, setDeleteQuestion] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  function changeDraft(patch: Partial<Revision>) {
    setDraft((value) => ({ ...value, ...patch }));
    setDirty(true);
    setError('');
  }
  function changeQuestion(patch: Partial<Question>) {
    changeDraft({
      questions: draft.questions.map((question, index) =>
        index === current ? { ...question, ...patch } : question,
      ),
    });
  }
  if (id && !book) return <MissingBook />;
  if (!state.user)
    return (
      <>
        <BackLink />
        <PageHeading
          title={id ? '함께 문제집 다듬기' : '나만의 문제집 만들기'}
          description="아는 것을 나누면 배움이 더 커져요."
        />
        <div className="editor-login">
          <BookOpen size={38} strokeWidth={1.3} />
          <h2>로그인하고 문제집을 만들어보세요</h2>
          <p>로그인한 사용자는 누구나 문제집을 만들고 수정할 수 있어요.</p>
          <Button onClick={requestLogin}>로그인하기</Button>
        </div>
      </>
    );
  const user = state.user;
  const question = draft.questions[current];
  const tableStyle = question.tableStyle ?? defaultTableStyle;
  async function uploadImage(file: File | undefined, target: 'cover' | 'question') {
    if (!file) return;
    try {
      const value = await readImage(file);
      if (target === 'cover') changeDraft({ cover: value });
      else changeQuestion({ image: value });
    } catch (error) {
      notify((error as Error).message);
    }
  }
  async function uploadReferences(files: FileList | null) {
    if (!files?.length || uploading) return;
    const added = Array.from(files).map((file) => ({ id: crypto.randomUUID(), file }));
    const existing = draft.references.filter((reference) => reference.kind === 'file');
    const validation = validateFiles([...existing, ...added.map((item) => item.file)]);
    if (validation) {
      notify(validation);
      return;
    }
    setUploading(true);
    try {
      await Promise.all(added.map((item) => saveFile(item.id, item.file)));
      changeDraft({
        references: [
          ...draft.references,
          ...added.map(({ id: fileId, file }): Reference => ({
            id: fileId,
            kind: 'file',
            title: file.name,
            name: file.name,
            url: '',
            size: file.size,
          })),
        ],
      });
    } catch {
      notify('파일을 저장하지 못했어요. 브라우저 저장 공간을 확인해주세요.');
    } finally {
      setUploading(false);
    }
  }
  function addLink() {
    if (!isSafeLink(linkUrl)) {
      notify('http:// 또는 https://로 시작하는 링크를 입력해주세요.');
      return;
    }
    changeDraft({
      references: [
        ...draft.references,
        {
          id: crypto.randomUUID(),
          kind: 'link',
          title: linkTitle.trim() || linkUrl,
          url: linkUrl,
          size: 0,
          name: '',
        },
      ],
    });
    setLinkTitle('');
    setLinkUrl('');
  }
  function addQuestion(type: QuestionType) {
    if (draft.questions.length >= 100) {
      notify('문제는 최대 100개까지 만들 수 있어요.');
      return;
    }
    changeDraft({ questions: [...draft.questions, newQuestion(type)] });
    setCurrent(draft.questions.length);
  }
  function moveQuestion(direction: number) {
    const next = current + direction;
    if (next < 0 || next >= draft.questions.length) return;
    const questions = [...draft.questions];
    [questions[current], questions[next]] = [questions[next], questions[current]];
    changeDraft({ questions });
    setCurrent(next);
  }
  async function publish() {
    if (saving || uploading) return;
    const problem = validateRevision(draft);
    if (problem) {
      setError(problem);
      notify(problem);
      return;
    }
    if (original && !draft.summary.trim()) {
      setError('수정한 이유를 짧게 남겨주세요.');
      return;
    }
    if (book && latest(book).id !== baseVersion) {
      setError(
        '다른 수정 내용이 먼저 저장됐어요. 입력한 내용을 보존한 채 최신 버전과 비교해주세요.',
      );
      return;
    }
    setSaving(true);
    const now = new Date().toISOString();
    const revision: Revision = {
      ...draft,
      id: crypto.randomUUID(),
      number: (original?.number ?? 0) + 1,
      editor: user.nickname,
      createdAt: now,
      summary: draft.summary.trim() || '문제집을 처음 만들었어요.',
    };
    const workbookId = id ?? crypto.randomUUID();
    const nextState = {
      ...state,
      books: id
        ? state.books.map((item) =>
            item.id === id ? { ...item, revisions: [...item.revisions, revision] } : item,
          )
        : [
            ...state.books,
            {
              id: workbookId,
              authorId: user.id,
              author: user.nickname,
              certified: false,
              deleted: false,
              revisions: [revision],
            },
          ],
    };
    try {
      await commit(() => nextState);
    } catch (error) {
      setSaving(false);
      setError(
        error instanceof Error
          ? error.message
          : '문제집을 저장하지 못했어요. 입력한 내용과 기존 파일은 유지했어요.',
      );
      return;
    }
    setDirty(false);
    const removed =
      original?.references.filter(
        (reference) =>
          reference.kind === 'file' &&
          !revision.references.some((item) => item.id === reference.id),
      ) ?? [];
    try {
      await Promise.all(removed.map((reference) => removeFile(reference.id)));
    } catch {
      notify('문제집은 저장했지만 사용하지 않는 파일 정리에 실패했어요.');
    }
    setSaving(false);
    notify(id ? '새 버전으로 수정 내용을 저장했어요.' : '새 문제집을 만들었어요.');
    router.push(`/books/${workbookId}`);
  }
  const fileReferences = draft.references.filter((reference) => reference.kind === 'file');
  return (
    <>
      <BackLink href={id ? `/books/${id}` : '/'}>{id ? '문제집으로' : '문제집 둘러보기'}</BackLink>
      <PageHeading
        title={id ? '문제집 수정하기' : '새 문제집 만들기'}
        description={
          id ? '인증 마크는 수정 후에도 유지돼요.' : '나의 정리를 모두의 배움으로 만들어보세요.'
        }
        action={
          <div className="heading-actions">
            <JsonImport
              disabled={saving || uploading}
              dirty={dirty}
              draft={id ? draft : undefined}
              onImport={(revision) => {
                changeDraft(revision);
                setCurrent(0);
                setTagInput('');
                setStep('문제집 정보');
              }}
            />
            <Button variant="outline" onClick={() => setPreview(true)}>
              <Eye size={16} />
              미리보기
            </Button>
            <Button disabled={saving || uploading} onClick={publish}>
              <Check size={16} />
              {uploading
                ? '파일 준비 중…'
                : saving
                  ? '저장 중…'
                  : id
                    ? '수정 저장'
                    : '문제집 만들기'}
            </Button>
          </div>
        }
      />
      <p className="helper editor-format-help">
        문제 내용·지문·보기·선택지·해설에 Markdown, 코드 블록, LaTeX 수식을 사용할 수 있어요.
        미리보기에서 확인하세요.
      </p>
      {error && (
        <div role="alert" className="form-error">
          {error}
        </div>
      )}
      <div className="editor-tabs" role="tablist">
        {['문제집 정보', '문제 만들기', '참고자료'].map((value, index) => (
          <button
            key={value}
            role="tab"
            aria-selected={step === value}
            onClick={() => setStep(value)}
          >
            <span>{index + 1}</span>
            {value}
            {index === 1 && <small>{draft.questions.length}</small>}
          </button>
        ))}
      </div>
      {step === '문제집 정보' && (
        <div className="editor-info-grid">
          <section className="form-panel">
            <h2>어떤 문제집인가요?</h2>
            <label className="field">
              문제집 제목 <span className="required">필수</span>
              <input
                placeholder="문제집의 내용을 잘 나타내는 이름을 지어주세요"
                value={draft.title}
                maxLength={256}
                onChange={(event) => changeDraft({ title: event.target.value })}
              />
              <span className="field-count">{draft.title.length} / 256</span>
            </label>
            <label className="field">
              문제집 소개 <span className="optional">선택</span>
              <textarea
                placeholder="어떤 내용을 공부할 수 있나요?"
                rows={4}
                value={draft.description}
                maxLength={256}
                onChange={(event) => changeDraft({ description: event.target.value })}
              />
              <span className="field-count">{draft.description.length} / 256</span>
            </label>
            <label className="field">
              태그 <span className="optional">선택</span>
              <div className="input-with-button">
                <input
                  aria-label="태그 입력"
                  placeholder="예: 빅데이터분석, 기말고사"
                  maxLength={256}
                  value={tagInput}
                  onChange={(event) => setTagInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      changeDraft({
                        tags: [
                          ...new Set([
                            ...draft.tags,
                            ...tagInput
                              .split(',')
                              .map((tag) => tag.trim().replace(/^#/, ''))
                              .filter(Boolean),
                          ]),
                        ],
                      });
                      setTagInput('');
                    }
                  }}
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    changeDraft({
                      tags: [
                        ...new Set([
                          ...draft.tags,
                          ...tagInput
                            .split(',')
                            .map((tag) => tag.trim().replace(/^#/, ''))
                            .filter(Boolean),
                        ]),
                      ],
                    });
                    setTagInput('');
                  }}
                >
                  추가
                </Button>
              </div>
            </label>
            <div className="tags editable-tags">
              {draft.tags.map((tag) => (
                <span key={tag}>
                  #{tag}
                  <button
                    aria-label={`${tag} 태그 삭제`}
                    onClick={() =>
                      changeDraft({ tags: draft.tags.filter((value) => value !== tag) })
                    }
                  >
                    <X size={13} />
                  </button>
                </span>
              ))}
            </div>
            <div className="notice">
              <ListChecks size={18} />
              <span>
                문제는 최소 1개, 최대 100개까지 만들 수 있어요.
                <br />
                정답과 해설을 함께 입력해주세요.
              </span>
            </div>
            <Button variant="outline" onClick={() => setStep('문제 만들기')}>
              문제 만들기로
              <Plus size={16} />
            </Button>
          </section>
          <aside className="form-panel cover-upload">
            <h2>
              커버 이미지 <span className="optional">선택</span>
            </h2>
            <label className="upload-area">
              <img src={coverSource(draft.cover, draft.subject)} alt="커버 미리보기" />
              <span>클릭하여 이미지 변경 · 5MB 미만</span>
              <input
                className="sr-only"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={(event) => uploadImage(event.target.files?.[0], 'cover')}
              />
            </label>
            {draft.cover && (
              <Button variant="ghost" size="sm" onClick={() => changeDraft({ cover: '' })}>
                기본 커버 사용
              </Button>
            )}
            <p className="helper">등록하지 않으면 모아의 기본 커버를 사용해요.</p>
            <label className="field">
              기본 커버 디자인
              <select
                value={draft.subject}
                onChange={(event) => changeDraft({ subject: event.target.value })}
              >
                <option value="data">데이터</option>
                <option value="code">프로그래밍</option>
                <option value="math">수학·통계</option>
                <option value="science">머신러닝</option>
                <option value="leaf">데이터 전처리</option>
                <option value="graph">회귀분석</option>
              </select>
            </label>
          </aside>
        </div>
      )}
      {step === '문제 만들기' && (
        <div className="editor-question-grid">
          <aside className="editor-question-list">
            <div className="section-heading">
              <h2>문항 목록</h2>
              <span>{draft.questions.length} / 100</span>
            </div>
            <div className="editor-question-items">
              {draft.questions.map((item, index) => (
                <button
                  key={item.id}
                  className={current === index ? 'selected' : ''}
                  onClick={() => setCurrent(index)}
                >
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <span>
                    {item.title || '새로운 문제'}
                    <small>{QUESTION_TYPES[item.type]}</small>
                  </span>
                </button>
              ))}
            </div>
            <Button
              variant="outline"
              className="full-width"
              disabled={draft.questions.length >= 100}
              onClick={() => addQuestion('ox')}
            >
              <Plus size={15} />
              문항 추가
            </Button>
          </aside>
          <section className="form-panel question-editor">
            <div className="section-heading">
              <h2>문제 {current + 1}</h2>
              <div className="row-actions">
                <button
                  className="icon-button"
                  aria-label="문제 위로 이동"
                  disabled={current === 0}
                  onClick={() => moveQuestion(-1)}
                >
                  <ArrowUp size={17} />
                </button>
                <button
                  className="icon-button"
                  aria-label="문제 아래로 이동"
                  disabled={current === draft.questions.length - 1}
                  onClick={() => moveQuestion(1)}
                >
                  <ArrowDown size={17} />
                </button>
                <button
                  className="icon-button danger"
                  aria-label="문제 삭제"
                  disabled={draft.questions.length <= 1}
                  onClick={() => setDeleteQuestion(true)}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
            <label className="field">
              문제 유형
              <select
                value={question.type}
                onChange={(event) => {
                  const type = event.target.value as QuestionType;
                  changeQuestion({
                    ...newQuestion(type),
                    id: question.id,
                    title: question.title,
                    passage:
                      type === 'blank'
                        ? question.passage || '이곳에 (ㄱ) 빈칸이 포함된 지문을 작성해주세요.'
                        : question.passage,
                    explanation: question.explanation,
                    image: question.image,
                    imageAlt: question.imageAlt,
                    tableStyle: question.tableStyle,
                  });
                }}
              >
                {Object.entries(QUESTION_TYPES).map(([type, label]) => (
                  <option key={type} value={type}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              문제 내용 <span className="required">필수</span>
              <textarea
                rows={2}
                value={question.title}
                maxLength={256}
                placeholder="학생에게 질문할 내용을 입력해주세요"
                onChange={(event) => changeQuestion({ title: event.target.value })}
              />
              <span className="field-count">{question.title.length} / 256</span>
            </label>
            <label className="field">
              지문{' '}
              {question.type === 'blank' ? (
                <span className="required">필수</span>
              ) : (
                <span className="optional">선택</span>
              )}
              <textarea
                rows={5}
                value={question.passage}
                maxLength={1000}
                placeholder={
                  question.type === 'blank'
                    ? '(ㄱ)부터 (ㅎ)까지 기본 자음 14개로 표시해주세요'
                    : '긴 설명이나 코드를 입력할 수 있어요'
                }
                onChange={(event) => changeQuestion({ passage: event.target.value })}
              />
              <span className="field-count">{question.passage.length} / 1000</span>
            </label>
            {question.type === 'blank' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const ids = [
                    ...new Set(
                      [...question.passage.matchAll(blankTokenPattern)].map((match) => match[1]),
                    ),
                  ];
                  if (!ids.length) {
                    notify('지문에 (ㄱ) 형식의 빈칸을 먼저 넣어주세요.');
                    return;
                  }
                  changeQuestion({
                    fields: ids.map(
                      (fieldId) =>
                        question.fields.find((field) => field.id === fieldId) ?? {
                          id: fieldId,
                          label: `(${fieldId}) 빈칸`,
                          accepted: [],
                          caseSensitive: false,
                        },
                    ),
                  });
                }}
              >
                <ListChecks size={15} />
                지문에서 빈칸 항목 가져오기
              </Button>
            )}
            <details className="optional-fields">
              <summary>표 표시 옵션</summary>
              <p className="muted">
                이 문항의 지문·보기·해설에 있는 표에 적용됩니다. 시각·단계가 많으면 세로 행으로
                배치하고, 합계 질문은 표 밖에 두세요.
              </p>
              <label className="table-style-toggle">
                <input
                  type="checkbox"
                  checked={tableStyle.header}
                  onChange={(event) =>
                    changeQuestion({ tableStyle: { ...tableStyle, header: event.target.checked } })
                  }
                />
                머리행 강조
              </label>
              <label className="table-style-toggle">
                <input
                  type="checkbox"
                  checked={tableStyle.firstColumn}
                  onChange={(event) =>
                    changeQuestion({
                      tableStyle: { ...tableStyle, firstColumn: event.target.checked },
                    })
                  }
                />
                첫 열 강조
              </label>
              <label className="field">
                강조 색상
                <select
                  value={tableStyle.tone}
                  onChange={(event) =>
                    changeQuestion({
                      tableStyle: { ...tableStyle, tone: event.target.value as TableStyle['tone'] },
                    })
                  }
                >
                  <option value="blue">블루</option>
                  <option value="green">그린</option>
                  <option value="neutral">그레이</option>
                </select>
              </label>
            </details>
            <details className="optional-fields">
              <summary>보기 자료·이미지 추가</summary>
              <label className="field">
                보기 자료
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={question.material}
                  onChange={(event) => changeQuestion({ material: event.target.value })}
                />
                <span className="field-count">{question.material.length} / 1000</span>
              </label>
              <label className="button button-outline upload-label">
                <ImagePlus size={16} />
                문제 이미지 선택
                <input
                  type="file"
                  className="sr-only"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={(event) => uploadImage(event.target.files?.[0], 'question')}
                />
              </label>
              {question.image && (
                <>
                  <img
                    className="editor-image-preview"
                    src={question.image}
                    alt={question.imageAlt || '문항 이미지 미리보기'}
                  />
                  <label className="field">
                    이미지 설명
                    <input
                      maxLength={256}
                      value={question.imageAlt}
                      onChange={(event) => changeQuestion({ imageAlt: event.target.value })}
                    />
                  </label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => changeQuestion({ image: '', imageAlt: '' })}
                  >
                    이미지 제거
                  </Button>
                </>
              )}
            </details>
            <div className="editor-answer-section">
              <h3>
                정답 설정 <span className="required">필수</span>
              </h3>
              {question.type === 'ox' ? (
                <div className="type-chips">
                  {['O', 'X'].map((value) => (
                    <label className={question.correct[0] === value ? 'selected' : ''} key={value}>
                      <input
                        type="radio"
                        name="correct-ox"
                        checked={question.correct[0] === value}
                        onChange={() => changeQuestion({ correct: [value] })}
                      />
                      {value === 'O' ? 'O' : 'X'}
                    </label>
                  ))}
                </div>
              ) : question.type === 'choice' ? (
                <>
                  <p className="helper">
                    정답인 선택지에 체크해주세요. 여러 개를 선택하면 복수선택 문제가 돼요.
                  </p>
                  <div className="editor-options">
                    {question.options.map((option, index) => (
                      <div key={option.id}>
                        <input
                          type="checkbox"
                          aria-label={`${index + 1}번 선택지를 정답으로 지정`}
                          checked={question.correct.includes(option.id)}
                          onChange={() =>
                            changeQuestion({
                              correct: question.correct.includes(option.id)
                                ? question.correct.filter((value) => value !== option.id)
                                : [...question.correct, option.id],
                            })
                          }
                        />
                        <span>{index + 1}</span>
                        <input
                          aria-label={`${index + 1}번 선택지 내용`}
                          value={option.text}
                          maxLength={256}
                          placeholder="선택지 내용"
                          onChange={(event) =>
                            changeQuestion({
                              options: question.options.map((item) =>
                                item.id === option.id
                                  ? { ...item, text: event.target.value }
                                  : item,
                              ),
                            })
                          }
                        />
                        <button
                          className="icon-button"
                          aria-label={`${index + 1}번 선택지 삭제`}
                          disabled={question.options.length <= 2}
                          onClick={() =>
                            changeQuestion({
                              options: question.options.filter((item) => item.id !== option.id),
                              correct: question.correct.filter((value) => value !== option.id),
                            })
                          }
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      changeQuestion({
                        options: [...question.options, { id: crypto.randomUUID(), text: '' }],
                      })
                    }
                  >
                    <Plus size={15} />
                    선택지 추가
                  </Button>
                </>
              ) : (
                <>
                  <p className="helper">
                    같은 항목의 허용 정답은 쉼표(,)로 구분해요. 예: 평균, 산술평균. 공백은 무시해요.
                  </p>
                  {question.fields.map((field, index) => (
                    <div key={field.id} className="answer-field-editor">
                      <div className="section-heading">
                        <strong>({field.id}) 답안 항목</strong>
                        {question.type === 'short' && question.fields.length > 1 && (
                          <button
                            className="icon-button"
                            aria-label={`${field.id} 답안 삭제`}
                            onClick={() =>
                              changeQuestion({
                                fields: question.fields.filter((item) => item.id !== field.id),
                              })
                            }
                          >
                            <X size={15} />
                          </button>
                        )}
                      </div>
                      <label className="field">
                        항목 이름
                        <input
                          value={field.label}
                          maxLength={256}
                          onChange={(event) =>
                            changeQuestion({
                              fields: question.fields.map((item, fieldIndex) =>
                                fieldIndex === index
                                  ? { ...item, label: event.target.value }
                                  : item,
                              ),
                            })
                          }
                        />
                      </label>
                      <label className="field">
                        허용 정답
                        <input
                          key={`${question.id}-${question.type}-${field.id}`}
                          defaultValue={field.accepted.join(', ')}
                          placeholder="평균, 산술평균"
                          onChange={(event) =>
                            changeQuestion({
                              fields: question.fields.map((item, fieldIndex) =>
                                fieldIndex === index
                                  ? {
                                      ...item,
                                      accepted: event.target.value
                                        .split(',')
                                        .map((value) => value.trim()),
                                    }
                                  : item,
                              ),
                            })
                          }
                        />
                      </label>
                      <label className="checkbox-line">
                        <input
                          type="checkbox"
                          checked={field.caseSensitive}
                          onChange={(event) =>
                            changeQuestion({
                              fields: question.fields.map((item, fieldIndex) =>
                                fieldIndex === index
                                  ? { ...item, caseSensitive: event.target.checked }
                                  : item,
                              ),
                            })
                          }
                        />
                        영문 대소문자 구분
                      </label>
                    </div>
                  ))}
                  {question.type === 'short' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={question.fields.length >= consonants.length}
                      onClick={() => {
                        const fieldId = consonants.find(
                          (value) => !question.fields.some((field) => field.id === value),
                        )!;
                        changeQuestion({
                          fields: [
                            ...question.fields,
                            {
                              id: fieldId,
                              label: `(${fieldId}) 답안`,
                              accepted: [],
                              caseSensitive: false,
                            },
                          ],
                        });
                      }}
                    >
                      <Plus size={15} />
                      답안 항목 추가
                    </Button>
                  )}
                </>
              )}
            </div>
            <label className="field">
              해설 <span className="required">필수</span>
              <textarea
                rows={5}
                maxLength={1000}
                value={question.explanation}
                placeholder="정답인 이유와 기억할 개념을 알려주세요"
                onChange={(event) => changeQuestion({ explanation: event.target.value })}
              />
              <span className="field-count">{question.explanation.length} / 1000 · 최소 1자</span>
            </label>
            <div className="editor-question-bottom">
              <Button variant="outline" onClick={() => setPreview(true)}>
                <Eye size={15} />
                현재 문제 미리보기
              </Button>
              <Button
                variant="outline"
                disabled={draft.questions.length >= 100}
                onClick={() => addQuestion(question.type)}
              >
                <Plus size={15} />
                다음 문제 추가
              </Button>
            </div>
          </section>
        </div>
      )}
      {step === '참고자료' && (
        <div className="reference-editor-grid">
          <section className="form-panel">
            <h2>
              <Link2 size={19} />
              참고 링크
            </h2>
            <label className="field">
              링크 제목
              <input
                value={linkTitle}
                maxLength={256}
                onChange={(event) => setLinkTitle(event.target.value)}
                placeholder="예: 수업 참고 문서"
              />
            </label>
            <label className="field">
              URL
              <input
                type="url"
                value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                placeholder="https://"
              />
            </label>
            <Button variant="outline" onClick={addLink}>
              <Plus size={15} />
              링크 추가
            </Button>
            <div className="reference-list">
              {draft.references
                .filter((reference) => reference.kind === 'link')
                .map((reference) => (
                  <div className="reference-row" key={reference.id}>
                    <Link2 size={17} />
                    <span>
                      {reference.title}
                      <small>{reference.url}</small>
                    </span>
                    <button
                      className="icon-button"
                      aria-label={`${reference.title} 링크 제거`}
                      onClick={() =>
                        changeDraft({
                          references: draft.references.filter((item) => item.id !== reference.id),
                        })
                      }
                    >
                      <X size={17} />
                    </button>
                  </div>
                ))}
            </div>
          </section>
          <section className="form-panel">
            <div className="section-heading">
              <h2>
                <FileText size={19} />
                참고 문서
              </h2>
              <span>{fileReferences.length} / 20개</span>
            </div>
            <label className="upload-area document-upload">
              <Upload size={27} strokeWidth={1.5} />
              <strong>파일을 선택해 첨부하세요</strong>
              <span>최대 20개 · 전체 20MB 이하 · 이미지 5MB 미만</span>
              <input
                type="file"
                className="sr-only"
                multiple
                accept={FILE_EXTENSIONS.map((extension) => `.${extension}`).join(',')}
                onChange={(event) => {
                  uploadReferences(event.target.files);
                  event.target.value = '';
                }}
              />
            </label>
            <p className="helper">허용 형식: {FILE_EXTENSIONS.join(', ')}</p>
            <div className="storage-meter">
              <span>사용 용량</span>
              <strong>
                {(
                  fileReferences.reduce((sum, reference) => sum + reference.size, 0) / 1_000_000
                ).toFixed(2)}{' '}
                / 20 MB
              </strong>
            </div>
            <div className="reference-list">
              {fileReferences.map((reference) => (
                <div key={reference.id} className="reference-row">
                  <FileText size={17} />
                  <span>
                    {reference.name}
                    <small>{(reference.size / 1_000_000).toFixed(2)} MB</small>
                  </span>
                  <button
                    className="icon-button"
                    aria-label={`${reference.name} 파일 제거`}
                    onClick={() =>
                      changeDraft({
                        references: draft.references.filter((item) => item.id !== reference.id),
                      })
                    }
                  >
                    <X size={17} />
                  </button>
                </div>
              ))}
            </div>
            <p className="helper">
              파일은 다운로드만 제공해요. 저장 시 제거·교체된 과거 파일은 복원할 수 없어요.
            </p>
          </section>
        </div>
      )}
      <div className="editor-save-panel">
        <label className="field">
          {id ? '수정 요약' : '처음 남기는 한마디'}
          {id && <span className="required">필수</span>}
          <input
            value={draft.summary}
            maxLength={256}
            onChange={(event) => changeDraft({ summary: event.target.value })}
            placeholder={
              id
                ? '무엇을 수정했는지 간단히 알려주세요'
                : '문제집을 소개하는 기록을 남겨보세요 (선택)'
            }
          />
        </label>
        <div className="editor-save-actions">
          <Button variant="ghost" onClick={() => setCancelOpen(true)}>
            취소
          </Button>
          <Button disabled={saving || uploading} onClick={publish}>
            <Check size={16} />
            {uploading ? '파일 준비 중…' : saving ? '저장 중…' : id ? '수정 저장' : '문제집 만들기'}
          </Button>
        </div>
      </div>
      <Modal
        open={preview}
        onOpenChange={setPreview}
        title="문제 미리보기"
        description={`${current + 1}번 문항 · ${QUESTION_TYPES[question.type]}`}
        wide
      >
        <QuestionView question={question} disabled />
        <div className="notice">
          미리보기에서는 답안을 제출하지 않아요. 입력한 내용과 정답은 저장 전에 다시 확인해주세요.
        </div>
      </Modal>
      <Modal
        open={deleteQuestion}
        onOpenChange={setDeleteQuestion}
        title={`${current + 1}번 문제를 삭제할까요?`}
        description="현재 편집 중인 목록에서 삭제해요. 저장 전까지 이전 버전은 바뀌지 않아요."
      >
        <div className="modal-actions">
          <Button variant="outline" onClick={() => setDeleteQuestion(false)}>
            취소
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              changeDraft({ questions: draft.questions.filter((_, index) => index !== current) });
              setCurrent(Math.max(0, current - 1));
              setDeleteQuestion(false);
            }}
          >
            문제 삭제
          </Button>
        </div>
      </Modal>
      <Modal
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="편집을 그만둘까요?"
        description="아직 저장하지 않은 수정 내용은 사라져요."
      >
        <div className="modal-actions">
          <Button variant="outline" onClick={() => setCancelOpen(false)}>
            계속 편집
          </Button>
          <Button asChild>
            <Link href={id ? `/books/${id}` : '/'}>편집 종료</Link>
          </Button>
        </div>
      </Modal>
    </>
  );
}
