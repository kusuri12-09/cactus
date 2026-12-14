import 'server-only';
import { createHash } from 'node:crypto';
import { prepareBook } from './cloud-policy';
import { importWorkbook, workbookImportSchema } from './workbook-import';
import { adminClient, ApiError } from './supabase/server';
import type { Profile, Workbook } from './domain';
import { invalidatePublicCatalog } from './catalog-cache';

export async function createImportedWorkbook(input: unknown, requestId: string, user: Profile) {
  const data = workbookImportSchema.parse(input);
  const revision = importWorkbook(data);
  const book = prepareBook(
    null,
    {
      id: crypto.randomUUID(),
      authorId: user.id,
      author: user.nickname,
      certified: false,
      deleted: false,
      revisions: [revision],
    },
    null,
    user,
  );
  const hash = createHash('sha256').update(JSON.stringify(data)).digest('hex');
  const { data: saved, error } = await adminClient().rpc('moa_create_imported_book', {
    p_actor: user.id,
    p_request: requestId,
    p_hash: hash,
    p_book: book,
  });
  if (error)
    throw new ApiError(
      error.message === 'REQUEST_CONFLICT'
        ? '같은 requestId로 다른 내용을 생성할 수 없습니다.'
        : '문제집 생성에 실패했습니다. 같은 requestId로 재시도해주세요.',
      409,
    );
  const result = saved as Workbook;
  invalidatePublicCatalog();
  return {
    id: result.id,
    title: result.revisions[0].title,
    version: 1,
    questionCount: result.revisions[0].questions.length,
    url: new URL(`/books/${result.id}`, process.env.NEXT_PUBLIC_SITE_URL!).href,
  };
}
