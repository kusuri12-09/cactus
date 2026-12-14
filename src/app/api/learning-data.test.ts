import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  readBook: vi.fn(),
  identity: vi.fn(),
  query: vi.fn(),
  filter: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock('@/lib/book-server', () => ({ readBook: mocks.readBook }));
vi.mock('@/lib/book-presentation', () => ({
  getBookPresentation: async () => ({ authorNames: {} }),
}));
vi.mock('@/lib/catalog-cache', () => ({ invalidatePublicCatalog: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  identity: mocks.identity,
  checkOrigin: vi.fn(),
  cloudConfigured: () => true,
  adminClient: () => ({
    rpc: mocks.rpc,
    from: (table: string) => ({
      select: () => {
        const query = {
          eq: (column: string, value: string) => {
            mocks.filter(column, value);
            return query;
          },
          maybeSingle: () => mocks.query(table),
        };
        return query;
      },
    }),
  }),
  ApiError: class extends Error {
    constructor(
      message: string,
      public status = 400,
    ) {
      super(message);
    }
  },
  apiFailure: (error: Error & { status?: number }) =>
    Response.json({ error: error.message }, { status: error.status ?? 500 }),
}));
import { GET as read } from './books/[id]/route';
import { POST as grade } from './grade/route';
import { GET as readAttempt } from './attempts/[id]/route';
import { POST as save } from './state/route';
import { importWorkbook } from '@/lib/workbook-import';

const revision = importWorkbook({
  questions: [
    { type: 'ox', title: '문제 1', answer: true, explanation: '비밀해설1' },
    {
      type: 'short',
      title: '문제 2',
      fields: [{ key: 'a', answers: ['비밀정답2'] }],
      explanation: '비밀해설2',
    },
  ],
});
const book = { id: 'book', deleted: false, revisions: [revision] };
const params = { params: Promise.resolve({ id: book.id }) };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.readBook.mockResolvedValue(book);
});
it('separates metadata, answer-free questions and explicit authenticated editing', async () => {
  const metadata = await (
    await read(new Request('https://moa.example/api/books/book'), params)
  ).json();
  expect(metadata.book.revisions[0]).not.toHaveProperty('questions');
  const questions = await (
    await read(new Request('https://moa.example/api/books/book?view=questions'), params)
  ).json();
  expect(JSON.stringify(questions)).not.toContain('비밀');
  expect(questions.book.revisions[0].questions[0]).not.toHaveProperty('correct');
  mocks.identity.mockRejectedValueOnce(
    Object.assign(new Error('로그인이 필요해요.'), { status: 401 }),
  );
  expect(
    (await read(new Request('https://moa.example/api/books/book?view=edit'), params)).status,
  ).toBe(401);
  mocks.identity.mockResolvedValueOnce({ id: 'editor' });
  const editing = await (
    await read(new Request('https://moa.example/api/books/book?view=edit'), params)
  ).json();
  expect(editing.book.revisions[0].questions[0].correct).toEqual(['O']);
});
it('grades only requested questions and never includes another question solution', async () => {
  const q = revision.questions[0];
  const response = await grade(
    new Request('https://moa.example/api/grade', {
      method: 'POST',
      body: JSON.stringify({
        bookId: book.id,
        revisionId: revision.id,
        questionIds: [q.id],
        answers: { [q.id]: { selection: ['O'] } },
      }),
    }),
  );
  const result = await response.json();
  expect(result.results).toHaveLength(1);
  expect(result.results[0]).toMatchObject({
    correct: true,
    question: { correct: ['O'], explanation: '비밀해설1' },
  });
  expect(JSON.stringify(result)).not.toContain('비밀정답2');
  const invalid = await grade(
    new Request('https://moa.example/api/grade', {
      method: 'POST',
      body: JSON.stringify({
        bookId: book.id,
        revisionId: revision.id,
        questionIds: ['missing'],
        answers: {},
      }),
    }),
  );
  expect(invalid.status).toBe(400);
});
it('scopes lazy attempt loads to the signed-in owner and redacts unchecked solutions', async () => {
  mocks.identity.mockResolvedValue({ id: 'owner' });
  mocks.query.mockResolvedValue({
    data: {
      data: {
        id: 'attempt',
        ownerId: 'owner',
        revision,
        questionIds: revision.questions.map((q) => q.id),
        answers: {},
        checked: [revision.questions[0].id],
      },
    },
    error: null,
  });
  const response = await readAttempt(new Request('https://moa.example/api/attempts/attempt'), {
    params: Promise.resolve({ id: 'attempt' }),
  });
  const result = await response.json();
  expect(mocks.filter).toHaveBeenCalledWith('owner_id', 'owner');
  expect(result.attempt.revision.questions[0]).toHaveProperty('correct');
  expect(JSON.stringify(result.attempt.revision.questions[1])).not.toContain('비밀');
});
it('saves lightweight attempt submissions using the authoritative server revision', async () => {
  mocks.identity.mockResolvedValue({ id: 'owner', isAdmin: false });
  mocks.query.mockImplementation(async (table: string) => ({
    data: table === 'moa_books' ? { data: book } : null,
    error: null,
  }));
  mocks.rpc.mockResolvedValue({ error: null });
  const response = await save(
    new Request('https://moa.example/api/state', {
      method: 'POST',
      body: JSON.stringify({
        books: [],
        votes: [],
        attempts: [
          {
            expectedUpdatedAt: null,
            attempt: {
              id: crypto.randomUUID(),
              ownerId: 'owner',
              workbookId: book.id,
              revisionId: revision.id,
              questionIds: [revision.questions[0].id],
              answers: {},
              checked: [],
              mode: 'instant',
              current: 0,
              completed: false,
              startedAt: '2026-12-08T00:00:00.000Z',
              updatedAt: '2026-12-08T00:00:00.000Z',
            },
          },
        ],
      }),
    }),
  );
  expect(response.status).toBe(200);
  const stored = mocks.rpc.mock.calls[0][1].p_changes.attempts[0].data;
  expect(stored.revision.questions[0].correct).toEqual(['O']);
  expect(stored).not.toHaveProperty('revisionId');
});
