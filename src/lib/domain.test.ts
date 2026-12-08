import { describe, expect, it } from 'vitest';
import seed from './seed.json';
import {
  changeVote,
  gradeQuestion,
  newQuestion,
  searchBooks,
  selectQuestions,
  validateFiles,
  validateRevision,
  workbookAuthor,
  type Workbook,
} from './domain';

describe('grading', () => {
  it('uses the current author profile while preserving the workbook snapshot as a fallback', () => {
    const book = { ...seed[0], authorId: 'owner', author: '이전 이름' } as Workbook;
    const user = { id: 'owner', nickname: '바뀐 이름', avatar: '', email: '', isAdmin: false };
    expect(workbookAuthor(book, { user })).toBe('바뀐 이름');
    expect(workbookAuthor(book, { user: null, authorNames: { owner: '공개 이름' } })).toBe(
      '공개 이름',
    );
    expect(workbookAuthor(book, { user: null })).toBe('이전 이름');
    expect(book.author).toBe('이전 이름');
  });
  it('requires the exact multi-select set and rejects extra choices', () => {
    const question = { ...newQuestion('choice'), correct: ['a', 'b'] };
    expect(gradeQuestion(question, { selection: ['b', 'a'] })).toBe(true);
    expect(gradeQuestion(question, { selection: ['a'] })).toBe(false);
    expect(gradeQuestion(question, { selection: ['a', 'b', 'c'] })).toBe(false);
  });
  it('grades individual case policies while ignoring whitespace', () => {
    const question = {
      ...newQuestion('short'),
      fields: [
        { id: 'a', label: '답', accepted: ['Python'], caseSensitive: false },
        { id: 'b', label: '답2', accepted: ['A B'], caseSensitive: true },
      ],
    };
    expect(gradeQuestion(question, { a: [' python '], b: [' A B '] })).toBe(true);
    expect(gradeQuestion(question, { a: ['PYTHON'], b: ['a b'] })).toBe(false);
    expect(gradeQuestion(question, { a: ['Python'], b: ['AB'] })).toBe(true);
    expect(gradeQuestion(question, { a: ['Python'] })).toBe(false);
  });
});
describe('question selection and search', () => {
  const books = seed as Workbook[];
  it('filters types before selecting all and never repeats randomly selected questions', () => {
    const questions = books[0].revisions[1].questions;
    const eligible = questions.filter(
      (question) => question.type === 'choice' || question.type === 'short',
    );
    expect(selectQuestions(questions, ['choice', 'short'], eligible.length)).toEqual(
      eligible.map((question) => question.id),
    );
    const selected = selectQuestions(questions, ['choice'], 10, () => 0.42);
    expect(new Set(selected).size).toBe(10);
    expect(() => selectQuestions(questions, [], 1)).toThrow();
  });
  it('searches title OR description OR tags, excluding question bodies', () => {
    const base = structuredClone(books[0]);
    const revision = base.revisions[1];
    revision.title = '수학';
    revision.description = '';
    revision.tags = [];
    expect(searchBooks([base], '수학')).toHaveLength(1);
    revision.title = '';
    revision.description = '수학 공부';
    expect(searchBooks([base], '수학')).toHaveLength(1);
    revision.description = '';
    revision.tags = ['수학'];
    expect(searchBooks([base], '수학')).toHaveLength(1);
    revision.tags = [];
    revision.questions[0].title = '수학';
    expect(searchBooks([base], '수학')).toHaveLength(0);
  });
  it('validates every sample revision before presenting it as editable content', () => {
    for (const book of books)
      for (const revision of book.revisions)
        expect(validateRevision(revision), `${book.id} v${revision.number}`).toBeNull();
  });
});
describe('limits and voting', () => {
  it('allows the exact document quota and rejects one byte more', () => {
    expect(validateFiles([{ name: 'a.pdf', size: 20_000_000 }])).toBeNull();
    expect(validateFiles([{ name: 'a.pdf', size: 20_000_001 }])).toContain('20MB');
    expect(validateFiles(Array.from({ length: 21 }, () => ({ name: 'a.md', size: 1 })))).toContain(
      '20개',
    );
    expect(validateFiles([{ name: 'a.png', size: 5_000_000 }])).toContain('5MB');
    expect(validateFiles([{ name: 'a.exe', size: 1 }])).toContain('형식');
  });
  it('requires cancellation before voting in the opposite direction', () => {
    expect(changeVote(undefined, 1)).toBe(1);
    expect(changeVote(1, 1)).toBeUndefined();
    expect(() => changeVote(1, -1)).toThrow('이미 추천한 문제집입니다');
    expect(() => changeVote(-1, 1)).toThrow('이미 비추천한 문제집입니다');
  });
});
