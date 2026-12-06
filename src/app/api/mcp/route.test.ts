import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ identity: vi.fn(), create: vi.fn() }));
vi.mock('@/lib/mcp-auth', () => ({
  mcpIdentity: mocks.identity,
  mcpResource: () => 'https://moa.example/api/mcp',
}));
vi.mock('@/lib/create-workbook', () => ({ createImportedWorkbook: mocks.create }));
vi.mock('@/lib/supabase/server', () => ({
  cloudConfigured: () => true,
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
import { workbookExample } from '@/lib/workbook-import';

beforeEach(() => {
  process.env.NEXT_PUBLIC_SITE_URL = 'https://moa.example';
  mocks.identity.mockReset().mockResolvedValue({ id: 'verified-user' });
  mocks.create.mockReset().mockResolvedValue({ id: 'book', title: 'title', version: 1 });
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
it('advertises only the three creation tools and validates without publishing', async () => {
  const listing = await (await call('tools/list', {})).json();
  expect(listing.result.tools.map((tool: { name: string }) => tool.name)).toEqual([
    'get_workbook_schema',
    'validate_workbook',
    'create_workbook',
  ]);
  const checked = await (
    await call('tools/call', {
      name: 'validate_workbook',
      arguments: { workbook: workbookExample },
    })
  ).json();
  expect(JSON.parse(checked.result.content[0].text).valid).toBe(true);
  expect(mocks.create).not.toHaveBeenCalled();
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
