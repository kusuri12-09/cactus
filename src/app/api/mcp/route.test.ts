import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('@/lib/workbook-authors', () => ({ getAuthorNames: async () => ({}) }));
const mocks = vi.hoisted(() => ({
  identity: vi.fn(),
  create: vi.fn(),
  lookup: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock('@/lib/mcp-auth', () => ({
  mcpIdentity: mocks.identity,
  mcpResource: () => 'https://moa.example/api/mcp',
}));
vi.mock('@/lib/create-workbook', () => ({ createImportedWorkbook: mocks.create }));
vi.mock('@/lib/supabase/server', () => ({
  cloudConfigured: () => true,
  adminClient: () => ({
    rpc: mocks.rpc,
    from: () => ({
      select: () => {
        const filters: Record<string, string> = {};
        const query = {
          eq: (column: string, value: string) => {
            filters[column] = value;
            return query;
          },
          maybeSingle: () => mocks.lookup(filters.id, filters.owner_id),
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
}));
import { POST } from './route';
import { importWorkbook, workbookExample } from '@/lib/workbook-import';

beforeEach(() => {
  process.env.NEXT_PUBLIC_SITE_URL = 'https://moa.example';
  mocks.identity.mockReset().mockResolvedValue({ id: 'verified-user' });
  mocks.create.mockReset().mockResolvedValue({ id: 'book', title: 'title', version: 1 });
  mocks.lookup.mockReset();
  mocks.rpc.mockReset();
});
function call(method: string, params: object) {
  return POST(
    new Request('https://moa.example/api/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'MCP-Protocol-Version': '2025-11-25',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
  );
}
it('advertises the read and creation tools and validates without publishing', async () => {
  const listing = await (await call('tools/list', {})).json();
  expect(listing.result.tools.map((tool: { name: string }) => tool.name)).toEqual([
    'get_workbook_schema',
    'validate_workbook',
    'create_workbook',
    'read_workbook_questions',
    'list_workbooks',
    'get_workbook_metadata',
    'update_workbook',
    'delete_workbook',
    'list_my_attempts',
    'list_my_incorrect_answers',
  ]);
  expect(listing.result.tools.at(-1).annotations.readOnlyHint).toBe(true);
  const checked = await (
    await call('tools/call', {
      name: 'validate_workbook',
      arguments: { workbook: workbookExample },
    })
  ).json();
  expect(JSON.parse(checked.result.content[0].text).valid).toBe(true);
  expect(mocks.create).not.toHaveBeenCalled();
});

function readQuestions(args: object) {
  return call('tools/call', { name: 'read_workbook_questions', arguments: args });
}

async function invoke(name: string, args: object) {
  const { result } = await (await call('tools/call', { name, arguments: args })).json();
  return { isError: result.isError === true, data: JSON.parse(result.content[0].text) };
}

it('searches the public catalog and returns metadata without the owner ID or answers', async () => {
  mocks.rpc.mockResolvedValue({ data: [{ bookId: 'bigdata' }, { bookId: 'next' }] });
  const list = await invoke('list_workbooks', { query: 'Python', limit: 1 });
  expect(mocks.rpc).toHaveBeenCalledWith('moa_mcp_list_books', {
    p_query: 'Python',
    p_offset: 0,
    p_limit: 2,
  });
  expect(list.data).toEqual({
    books: [{ bookId: 'bigdata', url: 'https://moa.example/books/bigdata' }],
    nextOffset: 1,
  });
  mocks.lookup.mockResolvedValue({
    data: {
      data: {
        id: 'bigdata',
        authorId: 'private',
        author: 'MOA',
        deleted: false,
        revisions: [importWorkbook(workbookExample)],
      },
    },
  });
  const meta = await invoke('get_workbook_metadata', { bookId: 'bigdata' });
  expect(meta.data).toMatchObject({ author: 'MOA', questionCount: 1, questionTypes: { ox: 1 } });
  expect(meta.data).not.toHaveProperty('authorId');
  expect(meta.data).not.toHaveProperty('questions');
});

it('writes a new revision with optimistic locking and only issues deletion links to authors', async () => {
  const revision = importWorkbook(workbookExample);
  const previous = {
    id: 'bigdata',
    authorId: 'other-user',
    author: 'MOA',
    deleted: false,
    certified: true,
    revisions: [revision],
  };
  mocks.lookup.mockResolvedValue({ data: { data: previous } });
  mocks.rpc.mockResolvedValue({ error: null });
  const args = {
    bookId: 'bigdata',
    expectedVersion: 1,
    summary: '태그 수정',
    changes: { tags: ['새 태그'] },
  };
  expect((await invoke('update_workbook', { ...args, expectedVersion: 2 })).isError).toBe(true);
  expect(mocks.rpc).not.toHaveBeenCalled();
  expect((await invoke('update_workbook', args)).data).toMatchObject({
    version: 2,
    tags: ['새 태그'],
  });
  expect(mocks.rpc.mock.calls[0][1].p_changes.books[0]).toMatchObject({
    expected: previous,
    data: { certified: true, revisions: [revision, { questions: revision.questions }] },
  });
  mocks.rpc.mockClear();
  expect((await invoke('delete_workbook', { bookId: 'bigdata' })).isError).toBe(true);
  mocks.lookup.mockResolvedValue({ data: { data: { ...previous, authorId: 'verified-user' } } });
  const deletion = await invoke('delete_workbook', { bookId: 'bigdata' });
  expect(deletion.data).toMatchObject({
    status: 'confirmation_required',
    confirmationUrl: 'https://moa.example/books/bigdata?confirmDelete=' + revision.id,
  });
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it('blocks private reads without app permission and reads only the signed-in owners completed snapshots', async () => {
  const attemptId = crypto.randomUUID();
  mocks.identity.mockResolvedValue({ id: 'verified-user', clientId: 'test-client' });
  mocks.rpc.mockResolvedValueOnce({ data: false }).mockResolvedValue({ data: true });
  expect((await invoke('list_my_incorrect_answers', { attemptId })).isError).toBe(true);
  expect(mocks.lookup).not.toHaveBeenCalled();
  const revision = importWorkbook(workbookExample);
  const [question] = revision.questions;
  mocks.lookup.mockResolvedValueOnce({ data: null }).mockResolvedValueOnce({
    data: {
      data: {
        completed: true,
        revision,
        questionIds: [question.id],
        answers: { [question.id]: { selection: ['X'] } },
      },
    },
  });
  expect((await invoke('list_my_incorrect_answers', { attemptId })).isError).toBe(true);
  const own = await invoke('list_my_incorrect_answers', { attemptId });
  expect(mocks.lookup).toHaveBeenCalledWith(attemptId, 'verified-user');
  expect(own.data.incorrectAnswers).toMatchObject([
    { number: 1, submitted: { selection: ['X'] }, correct: ['O'] },
  ]);
});

it('reads public questions with pagination without revealing answers or explanations', async () => {
  const old = importWorkbook(workbookExample);
  const latest = {
    ...old,
    number: 2,
    questions: [
      old.questions[0],
      { ...old.questions[0], title: '두 번째 문항', image: '/api/files/example?inline=1' },
      { ...old.questions[0], title: '세 번째 문항' },
    ],
  };
  mocks.lookup.mockResolvedValue({ data: { data: { deleted: false, revisions: [old, latest] } } });
  const { result } = await (await readQuestions({ bookId: 'bigdata', start: 2, limit: 1 })).json();
  expect(mocks.lookup).toHaveBeenCalledWith('bigdata', undefined);
  const page = JSON.parse(result.content[0].text);
  expect(page).toMatchObject({
    version: 2,
    questionCount: 3,
    nextStart: 3,
    questions: [
      {
        number: 2,
        title: '두 번째 문항',
        image: 'https://moa.example/api/files/example?inline=1',
      },
    ],
  });
  expect(page.questions[0]).not.toHaveProperty('id');
  expect(page.questions[0]).not.toHaveProperty('correct');
  expect(page.questions[0]).not.toHaveProperty('explanation');
  const editing = await (
    await readQuestions({ bookId: 'bigdata', start: 2, limit: 1, forEditing: true })
  ).json();
  expect(JSON.parse(editing.result.content[0].text).questions[0]).toMatchObject({
    correct: ['O'],
    explanation: old.questions[0].explanation,
  });
  const last = await (await readQuestions({ bookId: 'bigdata', start: page.nextStart })).json();
  expect(JSON.parse(last.result.content[0].text).nextStart).toBeNull();
  const outside = await (await readQuestions({ bookId: 'bigdata', start: 4 })).json();
  expect(outside.result.isError).toBe(true);
});

it('does not expose deleted or missing books, and requires MCP identity before lookup', async () => {
  mocks.lookup
    .mockResolvedValueOnce({ data: { data: { deleted: true } } })
    .mockResolvedValueOnce({ data: null });
  const deleted = await (await readQuestions({ bookId: 'deleted' })).json();
  const missing = await (await readQuestions({ bookId: 'missing' })).json();
  expect(deleted.result.isError).toBe(true);
  expect(deleted.result.content).toEqual(missing.result.content);
  mocks.lookup.mockClear();
  const { ApiError } = await import('@/lib/supabase/server');
  mocks.identity.mockRejectedValueOnce(new ApiError('Unauthorized', 401));
  expect((await readQuestions({ bookId: 'bigdata' })).status).toBe(401);
  expect(mocks.lookup).not.toHaveBeenCalled();
});
it('uses the verified actor and rejects attempts to set certification', async () => {
  const requestId = crypto.randomUUID();
  const created = await (
    await call('tools/call', {
      name: 'create_workbook',
      arguments: { workbook: workbookExample, requestId },
    })
  ).json();
  expect(created.result.isError).not.toBe(true);
  expect(mocks.create).toHaveBeenCalledWith(
    expect.objectContaining({ title: workbookExample.title }),
    requestId,
    { id: 'verified-user' },
  );
  mocks.create.mockClear();
  const rejected = await (
    await call('tools/call', {
      name: 'create_workbook',
      arguments: { workbook: { ...workbookExample, certified: true }, requestId },
    })
  ).json();
  expect(rejected.result.isError).toBe(true);
  expect(mocks.create).not.toHaveBeenCalled();
});
