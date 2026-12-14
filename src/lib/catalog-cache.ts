import { revalidateTag } from 'next/cache';

export const PUBLIC_CATALOG_TAG = 'public-workbook-catalog';

export function invalidatePublicCatalog() {
  revalidateTag(PUBLIC_CATALOG_TAG, { expire: 0 });
}
