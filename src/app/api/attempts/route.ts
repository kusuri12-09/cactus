import { adminClient, apiFailure, ApiError, identity } from '@/lib/supabase/server';

export async function GET() {
  try {
    const user = await identity();
    if (!user) return Response.json({ attempts: [] }, { headers: { 'Cache-Control': 'no-store' } });
    const { data, error } = await adminClient().rpc('moa_attempt_index', { p_actor: user.id });
    if (error) throw new ApiError('풀이 기록을 불러오지 못했어요.', 503);
    return Response.json({ attempts: data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return apiFailure(error);
  }
}
