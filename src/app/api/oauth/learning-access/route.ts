import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  adminClient,
  apiFailure,
  ApiError,
  authClient,
  checkOrigin,
  identity,
} from '@/lib/supabase/server';

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const user = await identity(true);
    if (!user) throw new ApiError('로그인이 필요해요.', 401);
    const form = await request.formData();
    const clientId = z.uuid().safeParse(form.get('client_id'));
    const decision = form.get('decision');
    if (!clientId.success || (decision !== 'allow' && decision !== 'deny'))
      throw new ApiError('연결 정보를 확인해주세요.');
    const table = adminClient().from('moa_mcp_learning_permissions');
    let result;
    if (decision === 'allow') {
      const { data, error } = await (await authClient()).auth.oauth.listGrants();
      if (error || !data?.some((grant) => grant.client.id === clientId.data))
        throw new ApiError('승인된 AI 연결을 찾을 수 없어요.', 403);
      result = await table.upsert({
        actor: user.id,
        client_id: clientId.data,
        granted_at: new Date().toISOString(),
      });
    } else {
      result = await table.delete().eq('actor', user.id).eq('client_id', clientId.data);
    }
    if (result.error) throw new ApiError('학습 기록 접근 설정을 저장하지 못했어요.', 503);
    return NextResponse.redirect(
      new URL('/oauth/connections', process.env.NEXT_PUBLIC_SITE_URL!),
      303,
    );
  } catch (error) {
    return apiFailure(error);
  }
}
