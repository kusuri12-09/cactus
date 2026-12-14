import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  identity: vi.fn(),
  from: vi.fn(),
  eq: vi.fn(),
  rpc: vi.fn(),
  invalidate: vi.fn(),
}));
vi.mock('@/lib/catalog-cache', () => ({ invalidatePublicCatalog: mocks.invalidate }));
vi.mock('@/lib/supabase/server', () => ({
  identity: mocks.identity,
  adminClient: () => ({ from: mocks.from, rpc: mocks.rpc }),
  cloudConfigured: () => true,
  checkOrigin: vi.fn(),
  ApiError: class extends Error {},
  apiFailure: (error: Error) => Response.json({ error: error.message }, { status: 503 }),
}));
import { GET, POST } from './route';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('MOA_PREVIEW_MODE', 'false');
  mocks.identity.mockResolvedValue({ id: 'me', isAdmin: false });
  mocks.from.mockReturnValue({ select: () => ({ eq: mocks.eq }) });
  mocks.eq.mockResolvedValue({ data: [{ book_id: 'book', value: 1 }], error: null });
});

it('does not query public votes or author profiles for anonymous initialization', async () => {
  mocks.identity.mockResolvedValue(null);
  const response = await GET();
  expect((await response.json()).state).toMatchObject({ user: null, votes: {} });
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(mocks.from).not.toHaveBeenCalled();
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it('only loads votes belonging to the authenticated account', async () => {
  const response = await GET();
  expect(mocks.eq).toHaveBeenCalledWith('user_id', 'me');
  expect((await response.json()).state.votes).toEqual({ book: { me: 1 } });
  expect(response.headers.get('Cache-Control')).toBe('no-store');
});

it('invalidates public metadata only after a successful vote transaction', async () => {
  const request = () =>
    new Request('https://moa.example/api/state', {
      method: 'POST',
      body: JSON.stringify({ books: [], attempts: [], votes: [{ bookId: 'book', value: 1 }] }),
    });
  mocks.rpc.mockResolvedValueOnce({ error: { message: 'VOTE_CONFLICT' } });
  expect((await POST(request())).status).toBe(503);
  expect(mocks.invalidate).not.toHaveBeenCalled();
  mocks.rpc.mockResolvedValueOnce({ error: null });
  expect((await POST(request())).status).toBe(200);
  expect(mocks.invalidate).toHaveBeenCalledOnce();
});
