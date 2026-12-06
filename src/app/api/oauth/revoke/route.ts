import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiFailure, ApiError, authClient, checkOrigin, identity } from '@/lib/supabase/server';

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    await identity(true);
    const id = z.uuid().safeParse((await request.formData()).get('client_id'));
    if (!id.success) throw new ApiError('클라이언트 정보를 확인해주세요.');
    const { error } = await (await authClient()).auth.oauth.revokeGrant({ clientId: id.data });
    if (error) throw new ApiError('연결을 해제하지 못했습니다. 다시 시도해주세요.');
    return NextResponse.redirect(
      new URL('/oauth/connections', process.env.NEXT_PUBLIC_SITE_URL!),
      303,
    );
  } catch (error) {
    return apiFailure(error);
  }
}
