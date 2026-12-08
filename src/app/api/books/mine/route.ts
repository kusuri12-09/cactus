import { adminClient, apiFailure, ApiError, identity } from '@/lib/supabase/server';

export async function GET() {
  try {
    const user = (await identity(true))!;
    const { data, error } = await adminClient().rpc('moa_author_catalog', { p_actor: user.id });
    if (error) throw new ApiError('내 문제집을 불러오지 못했어요.', 503);
    return Response.json({ books: data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return apiFailure(error);
  }
}
