import { authClient, apiFailure, checkOrigin } from '@/lib/supabase/server';

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const client = await authClient();
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return apiFailure(error);
  }
}
