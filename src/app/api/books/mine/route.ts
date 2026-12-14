import { adminClient, apiFailure, ApiError, identity } from '@/lib/supabase/server';
import { getBookPresentation } from '@/lib/book-presentation';
import type { Workbook } from '@/lib/domain';

export async function GET() {
  try {
    const user = (await identity(true))!;
    const { data, error } = await adminClient().rpc('moa_author_catalog', { p_actor: user.id });
    if (error) throw new ApiError('내 문제집을 불러오지 못했어요.', 503);
    const books = data as Workbook[];
    return Response.json(
      { books, ...(await getBookPresentation(books.map((book) => book.id))) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return apiFailure(error);
  }
}
