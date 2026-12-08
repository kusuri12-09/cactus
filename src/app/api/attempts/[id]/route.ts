import { adminClient, apiFailure, ApiError, identity } from '@/lib/supabase/server';
import { publicAttempt } from '@/lib/public-data';
import type { Attempt } from '@/lib/domain';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = (await identity(true))!;
    const { data, error } = await adminClient()
      .from('moa_attempts')
      .select('data')
      .eq('id', (await params).id)
      .eq('owner_id', user.id)
      .maybeSingle();
    if (error) throw new ApiError('풀이 기록을 불러오지 못했어요.', 503);
    if (!data) throw new ApiError('풀이 기록을 찾을 수 없어요.', 404);
    return Response.json(
      { attempt: publicAttempt(data.data as Attempt) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return apiFailure(error);
  }
}
