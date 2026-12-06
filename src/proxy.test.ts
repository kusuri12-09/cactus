import { afterEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('@supabase/ssr', () => ({ createServerClient: mocks.refresh }));
import { proxy } from './proxy';

afterEach(() => vi.unstubAllEnvs());
it('persists refreshed cookies in both the OAuth render request and response', async () => {
  vi.stubEnv('MOA_PREVIEW_MODE', 'false');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'test');
  mocks.refresh.mockImplementation(
    (
      _url: string,
      _key: string,
      options: { cookies: { setAll: (items: { name: string; value: string }[]) => void } },
    ) => ({
      auth: {
        getUser: async () => options.cookies.setAll([{ name: 'session', value: 'refreshed' }]),
      },
    }),
  );
  const request = new NextRequest('https://moa.example/oauth/consent');
  const response = await proxy(request);
  expect(request.cookies.get('session')?.value).toBe('refreshed');
  expect(response.cookies.get('session')?.value).toBe('refreshed');
  expect(response.headers.get('Cache-Control')).toBe('no-store');
});
