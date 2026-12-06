import 'server-only';
import { createClient, type User } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { allowedGoogleUser, csv } from '../auth-policy';
import type { Profile } from '../domain';

export function cloudConfigured() {
  return (
    process.env.MOA_PREVIEW_MODE !== 'true' &&
    !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
    !!process.env.SUPABASE_SECRET_KEY
  );
}

export function adminClient() {
  if (!cloudConfigured()) throw new Error('Supabase 환경변수를 확인해주세요.');
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function authClient(readOnlyCookies = false) {
  const jar = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (items) => {
          if (readOnlyCookies) return; // OAuth page cookies are refreshed by proxy before rendering.
          for (const item of items) jar.set(item.name, item.value, item.options);
        },
      },
    },
  );
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export async function identity(required = false, readOnlyCookies = false): Promise<Profile | null> {
  const client = await authClient(readOnlyCookies);
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (!user || error) {
    if (required) throw new ApiError('로그인이 필요해요.', 401);
    return null;
  }
  if (!allowedGoogleUser(user, csv(process.env.GOOGLE_ALLOWED_DOMAINS))) {
    await client.auth.signOut({ scope: 'local' });
    if (required) throw new ApiError('허용된 Google 계정으로 로그인해주세요.', 403);
    return null;
  }
  return profileForUser(user);
}

export async function profileForUser(user: User): Promise<Profile> {
  if (!allowedGoogleUser(user, csv(process.env.GOOGLE_ALLOWED_DOMAINS)))
    throw new ApiError('허용된 Google 계정으로 로그인해주세요.', 403);
  const { data, error: profileError } = await adminClient()
    .from('moa_profiles')
    .select('data')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) throw new ApiError('Supabase 테이블을 준비해주세요.', 503);
  return {
    id: user.id,
    nickname:
      data?.data?.nickname ??
      String(
        user.user_metadata.full_name ??
          user.user_metadata.name ??
          user.email?.split('@')[0] ??
          '학생',
      ).slice(0, 256),
    avatar:
      data?.data?.avatar ??
      String(user.user_metadata.avatar_url ?? user.user_metadata.picture ?? ''),
    email: user.email!,
    isAdmin: csv(process.env.ADMIN_GOOGLE_EMAILS).includes(user.email!.toLowerCase()),
  };
}

export function checkOrigin(request: Request) {
  const expected = process.env.NEXT_PUBLIC_SITE_URL;
  const origin = request.headers.get('origin');
  if (!expected || !origin || origin !== new URL(expected).origin)
    throw new ApiError('허용되지 않은 요청이에요.', 403);
}

export function apiFailure(error: unknown) {
  return Response.json(
    {
      error:
        error instanceof ApiError ? error.message : '요청을 처리하지 못했어요. 다시 시도해주세요.',
    },
    {
      status: error instanceof ApiError ? error.status : 500,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
