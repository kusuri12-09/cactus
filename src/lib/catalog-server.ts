import 'server-only';
import { unstable_cache } from 'next/cache';
import { adminClient, ApiError } from './supabase/server';
import { PUBLIC_CATALOG_TAG } from './catalog-cache';
import type { PublicCatalog } from './catalog';

// Only public metadata enters this shared cache. Never read session cookies here.
const readCachedCatalog = unstable_cache(
  async (page: number, query: string, sort: string): Promise<PublicCatalog> => {
    const { data, error } = await adminClient().rpc('moa_public_book_catalog', {
      p_query: query,
      p_sort: sort,
      p_offset: (page - 1) * 12,
      p_limit: 12,
    });
    if (error) throw new ApiError('문제집 목록을 불러오지 못했어요.', 503);
    return data as PublicCatalog;
  },
  ['public-workbook-catalog-v1'],
  { revalidate: 30, tags: [PUBLIC_CATALOG_TAG] },
);

export function getPublicCatalog(page = 1, query = '', sort = 'recommended') {
  return readCachedCatalog(page, query, sort);
}
