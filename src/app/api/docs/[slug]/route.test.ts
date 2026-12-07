import { beforeEach, expect, it, vi } from 'vitest';
import { PUT } from './route';
import { ApiError } from '@/lib/supabase/server';

const mocks = vi.hoisted(() => ({ identity: vi.fn(), upsert: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  checkOrigin: () => {},
  identity: mocks.identity,
  adminClient: () => ({ from: () => ({ upsert: mocks.upsert }) }),
  ApiError: class extends Error {
    constructor(
      message: string,
      public status = 400,
    ) {
      super(message);
    }
  },
  apiFailure: (error: { status: number }) => Response.json({}, { status: error.status }),
}));

const markdown = '## 수정\n\n$x^2$\n\n```js\nconsole.log(1)\n```';
function save(content = markdown, slug = 'mcp') {
  return PUT(
    new Request('https://moa.example/api/docs/' + slug, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),
    { params: Promise.resolve({ slug }) },
  );
}

beforeEach(() => {
  mocks.identity.mockReset();
  mocks.upsert.mockReset().mockResolvedValue({ error: null });
});

it('rejects guests and non-admin accounts before accessing document storage', async () => {
  mocks.identity
    .mockRejectedValueOnce(new ApiError('로그인 필요', 401))
    .mockResolvedValueOnce({ isAdmin: false });
  expect((await save()).status).toBe(401);
  expect((await save()).status).toBe(403);
  expect(mocks.upsert).not.toHaveBeenCalled();
});

it('preserves Markdown, LaTeX and code for administrators and rejects invalid edits', async () => {
  mocks.identity.mockResolvedValue({ isAdmin: true });
  expect((await save('   ')).status).toBe(400);
  expect((await save(markdown, 'unknown')).status).toBe(404);
  expect((await save()).status).toBe(200);
  expect(mocks.upsert).toHaveBeenCalledExactlyOnceWith({
    slug: 'mcp',
    content: markdown,
    updated_at: expect.any(String),
  });
});
