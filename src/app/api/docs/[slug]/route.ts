import { z } from 'zod';
import { documents } from '@/lib/docs';
import { adminClient, apiFailure, ApiError, checkOrigin, identity } from '@/lib/supabase/server';

const editSchema = z.object({
  content: z
    .string()
    .min(1)
    .max(100_000)
    .refine((value) => value.trim()),
});

export async function PUT(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    checkOrigin(request);
    const user = await identity(true);
    if (!user?.isAdmin) throw new ApiError('관리자만 공식 문서를 수정할 수 있어요.', 403);
    const { slug } = await params;
    if (!documents.some((document) => document.slug === slug))
      throw new ApiError('문서를 찾을 수 없어요.', 404);
    const parsed = editSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      throw new ApiError('본문은 비어 있지 않아야 하며 100,000자 이하여야 해요.');
    const { error } = await adminClient().from('moa_document_edits').upsert({
      slug,
      content: parsed.data.content,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new ApiError('문서를 저장하지 못했어요. 다시 시도해주세요.', 503);
    return Response.json({ ok: true });
  } catch (error) {
    return apiFailure(error);
  }
}
