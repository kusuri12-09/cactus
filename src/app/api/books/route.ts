import { z } from 'zod';
import { adminClient, apiFailure, ApiError } from '@/lib/supabase/server';
import { getAuthorNames } from '@/lib/workbook-authors';
import type { Workbook } from '@/lib/domain';

export async function GET(request: Request) {
  try {
    const params = z
      .object({
        page: z.coerce.number().int().min(1).max(100000).default(1),
        query: z.string().max(256).default(''),
        sort: z.enum(['recommended', 'recent']).default('recommended'),
      })
      .parse(Object.fromEntries(new URL(request.url).searchParams));
    const { data, error } = await adminClient().rpc('moa_book_catalog', {
      p_query: params.query,
      p_sort: params.sort,
      p_offset: (params.page - 1) * 12,
      p_limit: 12,
    });
    if (error) throw new ApiError('문제집 목록을 불러오지 못했어요.', 503);
    const result = data as { books: Workbook[]; total: number };
    return Response.json(
      { ...result, authorNames: await getAuthorNames(result.books) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return apiFailure(error);
  }
}
