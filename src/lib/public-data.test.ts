import { expect, it } from 'vitest';
import { importWorkbook } from './workbook-import';
import {
  bookMetadata,
  hydrateAttempt,
  hydrateBook,
  publicAttempt,
  publicQuestion,
} from './public-data';
import type { Attempt, Workbook } from './domain';

const revision = importWorkbook({
  questions: [
    {
      type: 'blank',
      title: '공개 문제',
      passage: '(ㄱ)',
      fields: [{ key: 'ㄱ', label: '답', answers: ['비밀정답'] }],
      explanation: '비밀해설',
    },
  ],
});
const book: Workbook = {
  id: 'book',
  authorId: 'owner',
  author: '작성자',
  certified: false,
  deleted: false,
  revisions: [{ ...revision, id: 'old' }, revision],
};

it('publishes metadata without question content or previous revision answers', () => {
  const metadata = bookMetadata(book);
  expect(metadata.revisions).toHaveLength(1);
  expect(metadata.revisions[0]).not.toHaveProperty('questions');
  expect(metadata.revisions[0].questionCount).toBe(1);
  expect(JSON.stringify(metadata)).not.toContain('비밀');
  expect(hydrateBook(metadata).revisions[0].questions).toEqual([]);
  expect(bookMetadata(hydrateBook(metadata)).revisions[0].questionCount).toBe(1);
});
it('preserves multi-select behavior when sanitizing an already-redacted cached question', () => {
  const question = {
    ...revision.questions[0],
    type: 'choice' as const,
    multiple: true,
    correct: [],
  };
  expect(publicQuestion(question).multiple).toBe(true);
});
it('publishes question fields without solutions and keeps them usable for input', () => {
  const question = publicQuestion(revision.questions[0]);
  expect(question).not.toHaveProperty('correct');
  expect(question).not.toHaveProperty('explanation');
  expect(question.fields[0]).not.toHaveProperty('accepted');
  expect(question.fields[0].id).toBe('ㄱ');
  expect(JSON.stringify(question)).not.toContain('비밀');
});
it('returns solutions only for checked questions in an owned attempt', () => {
  const q = revision.questions[0];
  const another = { ...q, id: 'second' };
  const attempt: Attempt = {
    id: 'attempt',
    ownerId: 'owner',
    workbookId: book.id,
    revision: { ...revision, questions: [q, another] },
    questionIds: [q.id, another.id],
    answers: {},
    checked: [q.id],
    mode: 'instant',
    current: 0,
    completed: false,
    startedAt: '',
    updatedAt: '',
  };
  const response = publicAttempt(attempt);
  expect(response.revision.questions[0]).toHaveProperty('explanation', '비밀해설');
  expect(response.revision.questions[1]).not.toHaveProperty('explanation');
  expect(hydrateAttempt(response).revision.questions[1].fields[0].accepted).toEqual([]);
});
