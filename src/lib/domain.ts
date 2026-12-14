import type { TableStyle } from './table-style';

export const QUESTION_TYPES = {
  ox: 'OX',
  choice: '선택형',
  short: '단답형',
  blank: '빈칸형',
} as const;
export type QuestionType = keyof typeof QUESTION_TYPES;
export const BLANK_KEYS = [
  'ㄱ',
  'ㄴ',
  'ㄷ',
  'ㄹ',
  'ㅁ',
  'ㅂ',
  'ㅅ',
  'ㅇ',
  'ㅈ',
  'ㅊ',
  'ㅋ',
  'ㅌ',
  'ㅍ',
  'ㅎ',
] as const;
export const blankTokenPattern = new RegExp(`\\(([${BLANK_KEYS.join('')}])\\)`, 'g');
export type Answer = Record<string, string[]>;
export type AnswerField = { id: string; label: string; accepted: string[]; caseSensitive: boolean };
export type Question = {
  id: string;
  type: QuestionType;
  title: string;
  passage: string;
  material: string;
  image: string;
  imageAlt: string;
  explanation: string;
  options: { id: string; text: string }[];
  correct: string[];
  fields: AnswerField[];
  tableStyle?: TableStyle;
  multiple?: boolean;
};
export type Reference = {
  id: string;
  kind: 'link' | 'file';
  title: string;
  url: string;
  size: number;
  name: string;
};
export type Revision = {
  questionCount?: number;
  questionTypes?: Partial<Record<QuestionType, number>>;
  id: string;
  number: number;
  title: string;
  description: string;
  tags: string[];
  cover: string;
  subject: string;
  questions: Question[];
  references: Reference[];
  editor: string;
  createdAt: string;
  summary: string;
  rollbackFrom?: number;
};
export type Workbook = {
  content?: 'metadata' | 'questions' | 'editor';
  id: string;
  authorId: string;
  author: string;
  certified: boolean;
  deleted: boolean;
  revisions: Revision[];
};
export type Profile = {
  id: string;
  nickname: string;
  avatar: string;
  email: string;
  isAdmin: boolean;
};
export type Attempt = {
  score?: { correct: number; total: number; unanswered: number; percent: number };
  answeredCount?: number;
  summary?: boolean;
  id: string;
  ownerId: string | null;
  workbookId: string;
  revision: Revision;
  questionIds: string[];
  answers: Record<string, Answer>;
  checked: string[];
  mode: 'instant' | 'batch';
  current: number;
  completed: boolean;
  startedAt: string;
  updatedAt: string;
};
export type AppState = {
  bookDetailsLoaded?: string[];
  voteCounts?: Record<string, { likes: number; dislikes: number; score: number }>;
  ownCatalogFor?: string;
  catalog?: { ids: string[]; total: number; page: number; query: string; sort: string };
  authorAvatars?: Record<string, string>;
  authorNames?: Record<string, string>;
  appearance?: 'light' | 'dark';
  books: Workbook[];
  attempts: Attempt[];
  user: Profile | null;
  votes: Record<string, Record<string, 1 | -1>>;
  profile: Profile | null;
};
export const LIMITS = {
  text: 256,
  passage: 1000,
  explanation: 1000,
  questions: 100,
  files: 20,
  fileBytes: 20_000_000,
  imageBytes: 5_000_000,
};
export const FILE_EXTENSIONS = [
  'md',
  'ipynb',
  'py',
  'pdf',
  'hwpx',
  'docx',
  'pptx',
  'zip',
  'csv',
  'jpg',
  'png',
  'xlsx',
  'webp',
  'jpeg',
  'svg',
];
export const IMAGE_EXTENSIONS = ['jpg', 'png', 'webp', 'jpeg', 'svg'];

export function latest(book: Workbook) {
  return book.revisions[book.revisions.length - 1];
}
export function questionCount(revision: Revision) {
  return revision.questionCount ?? revision.questions.length;
}
export function questionTypeCount(revision: Revision, type: QuestionType) {
  return (
    revision.questionTypes?.[type] ??
    revision.questions.filter((question) => question.type === type).length
  );
}
export function workbookAuthor(book: Workbook, state: Pick<AppState, 'user' | 'authorNames'>) {
  return state.user?.id === book.authorId
    ? state.user.nickname
    : (state.authorNames?.[book.authorId] ?? book.author);
}
export function newQuestion(type: QuestionType = 'ox'): Question {
  return {
    id: crypto.randomUUID(),
    type,
    title: '',
    passage: '',
    material: '',
    image: '',
    imageAlt: '',
    explanation: '',
    options: [
      { id: 'a', text: '' },
      { id: 'b', text: '' },
    ],
    correct: type === 'ox' ? ['O'] : [],
    fields: [{ id: 'ㄱ', label: '답안', accepted: [], caseSensitive: false }],
  };
}
export function normalizeAnswer(value: string, caseSensitive: boolean) {
  const trimmed = value.replace(/\s/g, '');
  return caseSensitive ? trimmed : trimmed.toLowerCase();
}
export function gradeQuestion(question: Question, answer?: Answer): boolean {
  if (!answer) return false;
  if (question.type === 'ox' || question.type === 'choice') {
    const selected = answer.selection ?? [];
    return (
      selected.length > 0 &&
      selected.length === question.correct.length &&
      question.correct.every((value) => selected.includes(value))
    );
  }
  return (
    question.fields.length > 0 &&
    question.fields.every((field) => {
      const value = answer[field.id]?.[0] ?? '';
      return (
        value.trim().length > 0 &&
        field.accepted.some(
          (expected) =>
            normalizeAnswer(expected, field.caseSensitive) ===
            normalizeAnswer(value, field.caseSensitive),
        )
      );
    })
  );
}
export function hasAnswer(answer?: Answer) {
  return (
    !!answer &&
    Object.values(answer).some((values) => values.some((value) => value.trim().length > 0))
  );
}
export function getAttemptQuestions(attempt: Attempt) {
  return attempt.questionIds
    .map((id) => attempt.revision.questions.find((question) => question.id === id))
    .filter((question): question is Question => !!question);
}
export function getScore(attempt: Attempt) {
  if (attempt.summary)
    return (
      attempt.score ?? {
        correct: 0,
        total: attempt.questionIds.length,
        unanswered: attempt.questionIds.length - (attempt.answeredCount ?? 0),
        percent: 0,
      }
    );
  const questions = getAttemptQuestions(attempt);
  const correct = questions.filter((question) =>
    gradeQuestion(question, attempt.answers[question.id]),
  ).length;
  return {
    correct,
    total: questions.length,
    unanswered: questions.filter((question) => !hasAnswer(attempt.answers[question.id])).length,
    percent: questions.length ? Math.round((correct / questions.length) * 1000) / 10 : 0,
  };
}
export function selectQuestions(
  questions: Question[],
  types: QuestionType[],
  count: number,
  random = Math.random,
) {
  const eligible = questions.filter((question) => types.includes(question.type));
  if (!Number.isInteger(count) || count < 1 || count > eligible.length)
    throw new Error('출제 문항 수를 다시 선택해주세요.');
  if (count === eligible.length) return eligible.map((question) => question.id);
  const shuffled = [...eligible];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled.slice(0, count).map((question) => question.id);
}
export function isSafeLink(value: string) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}
export function validateFiles(files: { name: string; size: number }[]) {
  if (files.length > LIMITS.files) return '문서는 최대 20개까지 첨부할 수 있어요.';
  if (files.reduce((sum, file) => sum + file.size, 0) > LIMITS.fileBytes)
    return '문서의 총용량은 20MB 이하여야 해요.';
  for (const file of files) {
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!FILE_EXTENSIONS.includes(extension)) return `${file.name}: 지원하지 않는 파일 형식이에요.`;
    if (IMAGE_EXTENSIONS.includes(extension) && file.size >= LIMITS.imageBytes)
      return `${file.name}: 이미지는 5MB 미만이어야 해요.`;
  }
  return null;
}
export function validateRevision(revision: Revision) {
  if (!revision.title.trim() || revision.title.length > LIMITS.text)
    return '문제집 제목은 1~256자로 작성해주세요.';
  if (revision.description.length > LIMITS.text) return '문제집 소개는 256자 이하여야 해요.';
  if (revision.tags.some((tag) => tag.length > LIMITS.text)) return '태그는 256자 이하여야 해요.';
  if (revision.questions.length < 1 || revision.questions.length > LIMITS.questions)
    return '문제는 1~100개가 필요해요.';
  for (const [index, question] of revision.questions.entries()) {
    const prefix = `${index + 1}번 문제: `;
    if (!question.title.trim() || question.title.length > LIMITS.text)
      return prefix + '질문을 1~256자로 작성해주세요.';
    if (question.passage.length > LIMITS.passage || question.material.length > LIMITS.passage)
      return prefix + '지문과 보기 자료는 각각 1000자 이하여야 해요.';
    if (!question.explanation.trim() || question.explanation.trim().length > LIMITS.explanation)
      return prefix + '해설은 1~1000자가 필요해요.';
    if (
      question.type === 'ox' &&
      (question.correct.length !== 1 || !['O', 'X'].includes(question.correct[0]))
    )
      return prefix + 'OX 정답을 선택해주세요.';
    if (
      question.type === 'choice' &&
      (question.options.length < 2 ||
        question.options.some(
          (option) => !option.text.trim() || option.text.length > LIMITS.text,
        ) ||
        question.correct.length === 0 ||
        question.correct.some((id) => !question.options.some((option) => option.id === id)))
    )
      return prefix + '선택지와 정답을 확인해주세요.';
    if (question.type === 'short' || question.type === 'blank') {
      if (
        !question.fields.length ||
        question.fields.some(
          (field) =>
            !field.label.trim() ||
            field.label.length > LIMITS.text ||
            !field.accepted.length ||
            field.accepted.some((value) => !value.trim() || value.length > LIMITS.text),
        )
      )
        return prefix + '답안 항목별 정답을 입력해주세요.';
      if (question.type === 'blank') {
        const tokens = [...question.passage.matchAll(blankTokenPattern)].map((match) => match[1]);
        const consonantMarkers = [...question.passage.matchAll(/\([ㄱ-ㅎ]+\)/g)];
        if (
          !tokens.length ||
          consonantMarkers.length !== tokens.length ||
          new Set(tokens).size !== tokens.length ||
          tokens.length !== question.fields.length ||
          new Set(question.fields.map((field) => field.id)).size !== tokens.length ||
          question.fields.some((field) => !tokens.includes(field.id))
        )
          return (
            prefix +
            '빈칸은 (ㄱ)부터 (ㅎ)까지 기본 자음 14개를 중복 없이 쓰고, 각각 정답을 입력해주세요.'
          );
      }
    }
  }
  if (
    revision.references.some(
      (reference) =>
        reference.title.length > LIMITS.text ||
        (reference.kind === 'link' && !isSafeLink(reference.url)),
    )
  )
    return '참고자료 제목 또는 링크를 확인해주세요.';
  return validateFiles(revision.references.filter((reference) => reference.kind === 'file'));
}
export function changeVote(previous: 1 | -1 | undefined, requested: 1 | -1): 1 | -1 | undefined {
  if (previous === requested) return undefined;
  if (previous)
    throw new Error(previous === 1 ? '이미 추천한 문제집입니다' : '이미 비추천한 문제집입니다');
  return requested;
}
export function searchBooks(books: Workbook[], query: string) {
  const keyword = query.trim().toLowerCase();
  return books.filter(
    (book) =>
      !book.deleted &&
      [latest(book).title, latest(book).description, ...latest(book).tags].some((value) =>
        value.toLowerCase().includes(keyword),
      ),
  );
}
