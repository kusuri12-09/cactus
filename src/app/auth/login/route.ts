import { NextResponse } from 'next/server';
import { authClient, cloudConfigured } from '@/lib/supabase/server';
import { csv } from '@/lib/auth-policy';
import { cookies } from 'next/headers';
import { authReturn } from '@/lib/auth-return';

export async function GET(request: Request) {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!cloudConfigured() || !site || !csv(process.env.GOOGLE_ALLOWED_DOMAINS).length)
    return Response.json({ error: '로그인 환경설정이 필요해요.' }, { status: 503 });
  const client = await authClient();
  (await cookies()).set(
    'moa-auth-return',
    authReturn(new URL(request.url).searchParams.get('next')),
    {
      httpOnly: true,
      sameSite: 'lax',
      secure: new URL(site).protocol === 'https:',
      path: '/',
      maxAge: 600,
    },
  );
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: new URL('/auth/callback', site).href,
      scopes: 'openid email profile',
      queryParams: { prompt: 'select_account' },
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url) return NextResponse.redirect(new URL('/?authError=provider', site));
  const response = NextResponse.redirect(data.url);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
