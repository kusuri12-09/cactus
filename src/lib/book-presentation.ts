import 'server-only';
import { adminClient, ApiError } from './supabase/server';
import type { PublicCatalog } from './catalog';

export async function getBookPresentation(bookIds: string[]) {
  const { data, error } = await adminClient().rpc('moa_book_presentation', { p_book_ids: bookIds });
  if (error) throw new ApiError('작성자와 추천 정보를 불러오지 못했어요.', 503);
  return data as Pick<PublicCatalog, 'authorNames' | 'authorAvatars' | 'voteCounts'>;
}
