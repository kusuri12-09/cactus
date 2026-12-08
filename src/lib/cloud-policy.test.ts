import { describe, expect, it } from 'vitest';
import seed from './seed.json';
import { prepareAttempt, prepareBook } from './cloud-policy';
import { latest, type Attempt, type Profile, type Workbook } from './domain';

const book = structuredClone(seed[0]) as Workbook;
const user: Profile = {
  id: 'owner',
  nickname: '서버 이름',
  email: 'student@school.example',
  avatar: '',
  isAdmin: false,
};
const base = { ...book, authorId: user.id, certified: false };
const attempt: Attempt = {
  id: crypto.randomUUID(),
  ownerId: user.id,
  workbookId: base.id,
  revision: latest(base),
  questionIds: [latest(base).questions[0].id],
  answers: {},
  checked: [],
  mode: 'instant',
  current: 0,
  completed: false,
  startedAt: '2026-12-05T00:00:00.000Z',
  updatedAt: '2026-12-05T00:00:00.000Z',
};

describe('server mutation policy', () => {
  it('accepts identical checked answers in a different key order and still rejects edits', () => {
    const revision = structuredClone(latest(base));
    const question = revision.questions[0];
    question.type = 'blank';
    question.passage = '(ㅅ) (ㄱ)';
    question.fields = [
      { id: 'ㅅ', label: '적중', accepted: ['H'], caseSensitive: false },
      { id: 'ㄱ', label: '페이지', accepted: ['4'], caseSensitive: false },
    ];
    const savedBook = { ...base, revisions: [revision] };
    const saved = {
      ...attempt,
      revision,
      checked: [question.id],
      answers: { [question.id]: { ㄱ: ['4'], ㅅ: ['H'] } },
    };
    const incoming = {
      ...saved,
      answers: { [question.id]: { ㅅ: ['H'], ㄱ: ['4'] } },
      updatedAt: '2026-12-08T00:00:00.000Z',
    };
    expect(prepareAttempt(saved, incoming, savedBook, user).answers).toEqual(saved.answers);
    expect(() =>
      prepareAttempt(
        saved,
        { ...incoming, answers: { [question.id]: { ㅅ: ['F'], ㄱ: ['4'] } } },
        savedBook,
        user,
      ),
    ).toThrow('이미 확인한');
    const completed = { ...saved, completed: true };
    const { id, ...remaining } = completed;
    const reordered = { ...remaining, id };
    expect(
      prepareAttempt(completed, { ...reordered, answers: incoming.answers }, savedBook, user),
    ).toBe(completed);
  });
  it('enforces deletion ownership and permanent administrator certification', () => {
    expect(() =>
      prepareBook(base, { ...base, deleted: true }, latest(base).id, { ...user, id: 'other' }),
    ).toThrow('작성자');
    expect(prepareBook(base, { ...base, deleted: true }, latest(base).id, user).deleted).toBe(true);
    expect(() => prepareBook(base, { ...base, certified: true }, latest(base).id, user)).toThrow(
      '관리자',
    );
    const certified = prepareBook(base, { ...base, certified: true }, latest(base).id, {
      ...user,
      isAdmin: true,
    });
    expect(() =>
      prepareBook(certified, base, latest(base).id, { ...user, isAdmin: true }),
    ).toThrow();
  });
  it('appends one authoritative version and rejects stale editing', () => {
    const edited = {
      ...base,
      authorId: 'spoof',
      revisions: [
        ...base.revisions,
        {
          ...latest(base),
          id: crypto.randomUUID(),
          editor: '가짜 이름',
          number: 999,
          title: '수정',
          summary: '변경 이유',
        },
      ],
    };
    const saved = prepareBook(base, edited, latest(base).id, user, '2026-12-05T01:00:00.000Z');
    expect(saved.authorId).toBe(user.id);
    expect(latest(saved)).toMatchObject({
      editor: user.nickname,
      number: latest(base).number + 1,
      createdAt: '2026-12-05T01:00:00.000Z',
    });
    expect(saved.revisions.slice(0, -1)).toEqual(base.revisions);
    expect(() => prepareBook(base, edited, 'stale', user)).toThrow('다른 수정');
    expect(prepareBook(saved, edited, latest(base).id, user)).toEqual(saved);
  });
  it('treats submitted snapshots as untrusted and locks checked answers', () => {
    const tampered = structuredClone(attempt);
    tampered.revision.questions[0].title = '조작한 문제';
    expect(prepareAttempt(null, tampered, base, user).revision).toEqual(latest(base));
    const checked = {
      ...attempt,
      answers: { [attempt.questionIds[0]]: { selection: ['O'] } },
      checked: attempt.questionIds,
    };
    expect(() => prepareAttempt(checked, { ...checked, answers: {} }, base, user)).toThrow(
      '이미 확인한',
    );
    expect(() => prepareAttempt(attempt, attempt, base, { ...user, id: 'other' })).toThrow(
      '다른 사용자',
    );
    expect(() => prepareAttempt(null, attempt, { ...base, deleted: true }, user)).toThrow('삭제');
    expect(() =>
      prepareAttempt(null, { ...attempt, questionIds: ['missing'] }, base, user),
    ).toThrow('출제');
  });
});
