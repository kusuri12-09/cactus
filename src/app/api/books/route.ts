import { z } from 'zod';
import { apiFailure } from '@/lib/supabase/server';
import { getPublicCatalog } from '@/lib/catalog-server';

export async function GET(request: Request) {
  try {
    const params = z
      .object({
        page: z.coerce.number().int().min(1).max(100000).default(1),
        query: z.string().max(256).default(''),
        sort: z.enum(['recommended', 'recent']).default('recommended'),
      })
      .parse(Object.fromEntries(new URL(request.url).searchParams));
    return Response.json(await getPublicCatalog(params.page, params.query, params.sort), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return apiFailure(error);
  }
}
