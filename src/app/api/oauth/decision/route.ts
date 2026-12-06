import { NextResponse } from 'next/server';
import { apiFailure, ApiError, authClient, checkOrigin, identity } from '@/lib/supabase/server';

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    await identity(true);
    const form = await request.formData();
    const id = form.get('authorization_id');
    const decision = form.get('decision');
    if (
      typeof id !== 'string' ||
      !/^[A-Za-z0-9_-]{1,256}$/.test(id) ||
      !['approve', 'deny'].includes(String(decision))
    )
      throw new ApiError('연결 요청을 확인해주세요.');
    const client = await authClient();
    const { data, error } =
      decision === 'approve'
        ? await client.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true })
        : await client.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
    if (error || !data) throw new ApiError('연결 요청이 만료되었거나 처리되지 않았습니다.');
    return NextResponse.redirect(data.redirect_url, 303);
  } catch (error) {
    return apiFailure(error);
  }
}
