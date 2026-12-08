import 'server-only';
import { adminClient, ApiError } from './supabase/server';
import type { Workbook } from './domain';

export async function readBook(id: string) {
  const { data, error } = await adminClient()
    .from('moa_books')
    .select('data')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new ApiError('문제집을 불러오지 못했어요.', 503);
  const book = data?.data as Workbook | undefined;
  if (!book || book.deleted) throw new ApiError('문제집을 찾을 수 없어요.', 404);
  return book;
}
