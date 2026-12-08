import 'server-only';
import { z } from 'zod';
import { adminClient, ApiError } from './supabase/server';
import type { Workbook } from './domain';

export async function getAuthorNames(books: Workbook[]): Promise<Record<string, string>> {
  const ids = [...new Set(books.map((book) => book.authorId))].filter(
    (id) => z.uuid().safeParse(id).success,
  );
  if (!ids.length) return {};
  const { data, error } = await adminClient()
    .from('moa_profiles')
    .select('id,nickname:data->>nickname')
    .in('id', ids);
  if (error) throw new ApiError('작성자 정보를 불러오지 못했어요.', 503);
  return Object.fromEntries(
    (data ?? []).flatMap(({ id, nickname }) =>
      typeof nickname === 'string' && nickname.trim() ? [[id, nickname]] : [],
    ),
  );
}
