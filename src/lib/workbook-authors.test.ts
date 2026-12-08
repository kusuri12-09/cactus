import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('./supabase/server', () => ({
  adminClient: () => ({ from: () => ({ select: () => ({ in: mocks.query }) }) }),
  ApiError: class extends Error {},
}));
import { getAuthorNames } from './workbook-authors';
import type { Workbook } from './domain';

beforeEach(() => mocks.query.mockReset());
it('loads only author profile names and keeps missing or system authors as fallbacks', async () => {
  const id = '917f0b73-925c-4f59-a92f-40ee3e381b08';
  mocks.query.mockResolvedValue({ data: [{ id, nickname: '새 닉네임' }], error: null });
  const books = [{ authorId: id }, { authorId: id }, { authorId: 'system' }] as Workbook[];
  expect(await getAuthorNames(books)).toEqual({ [id]: '새 닉네임' });
  expect(mocks.query).toHaveBeenCalledWith('id', [id]);
  expect(await getAuthorNames([{ authorId: 'system' }] as Workbook[])).toEqual({});
});
it('reports profile query failures rather than silently showing stale names', async () => {
  mocks.query.mockResolvedValue({ data: null, error: { message: 'unavailable' } });
  await expect(
    getAuthorNames([{ authorId: '917f0b73-925c-4f59-a92f-40ee3e381b08' }] as Workbook[]),
  ).rejects.toThrow('작성자 정보');
});
