import type { AppState, Workbook } from './domain';
import { hydrateBook } from './public-data';

export type PublicCatalog = {
  books: Workbook[];
  total: number;
  authorNames: Record<string, string>;
  authorAvatars?: Record<string, string>;
  voteCounts?: AppState['voteCounts'];
};

export function catalogState(result: PublicCatalog, page = 1, query = '', sort = 'recommended') {
  return {
    books: result.books.map(hydrateBook),
    authorNames: result.authorNames,
    authorAvatars: result.authorAvatars ?? {},
    voteCounts: result.voteCounts ?? {},
    catalog: { ids: result.books.map((book) => book.id), total: result.total, page, query, sort },
  };
}
