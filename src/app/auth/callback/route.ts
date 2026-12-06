import { NextResponse } from 'next/server';
import { authClient, identity } from '@/lib/supabase/server';
import { cookies } from 'next/headers';
import { authReturn } from '@/lib/auth-return';

export async function GET(request: Request) {
  const site = process.env.NEXT_PUBLIC_SITE_URL!;
  const code = new URL(request.url).searchParams.get('code');
  const client = await authClient();
  try {
    if (!code) throw new Error('Missing OAuth code');
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (error) throw error;
    await identity(true);
    const jar = await cookies();
    const next = authReturn(jar.get('moa-auth-return')?.value);
    jar.delete('moa-auth-return');
    const response = NextResponse.redirect(new URL(next, site));
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch {
    await client.auth.signOut({ scope: 'local' });
    return NextResponse.redirect(new URL('/?authError=account', site));
  }
}
