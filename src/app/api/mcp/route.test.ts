import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ identity: vi.fn(), create: vi.fn(), lookup: vi.fn() }));
vi.mock('@/lib/mcp-auth', () => ({
  mcpIdentity: mocks.identity,
  mcpResource: () => 'https://moa.example/api/mcp',
}));
vi.mock('@/lib/create-workbook', () => ({ createImportedWorkbook: mocks.create }));
vi.mock('@/lib/supabase/server', () => ({
  cloudConfigured: () => true,
  adminClient: () => ({
    from: () => ({
      select: () => ({
        eq: (_column: string, id: string) => ({
          maybeSingle: () => mocks.lookup(id),
        }),
      }),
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

it('reads the latest public revision with question positions, answers and pagination', async () => {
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
  expect(mocks.lookup).toHaveBeenCalledWith('bigdata');
  const page = JSON.parse(result.content[0].text);
  expect(page).toMatchObject({
    version: 2,
    questionCount: 3,
    nextStart: 3,
    questions: [
      {
        number: 2,
        title: '두 번째 문항',
        correct: ['O'],
        explanation: old.questions[0].explanation,
        image: 'https://moa.example/api/files/example?inline=1',
      },
    ],
  });
  expect(page.questions[0]).not.toHaveProperty('id');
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
