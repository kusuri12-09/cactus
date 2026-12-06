import { z } from 'zod';
import { adminClient, apiFailure, ApiError, checkOrigin, identity } from '@/lib/supabase/server';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const parsedId = z.uuid().safeParse((await context.params).id);
    if (!parsedId.success) throw new ApiError('파일을 찾을 수 없어요.', 404);
    const id = parsedId.data;
    const db = adminClient();
    const { data: file, error } = await db
      .from('moa_files')
      .select('*')
      .eq('id', id)
      .eq('active', true)
      .maybeSingle();
    if (error) throw new ApiError('파일을 불러오지 못했어요.', 503);
    if (!file) throw new ApiError('더 이상 제공되지 않는 자료예요.', 404);
    if (file.kind === 'image') {
      const user = await identity();
      const { data: permitted, error: permissionError } = await db.rpc('moa_can_read_image', {
        p_id: id,
        p_actor: user?.id ?? null,
      });
      if (permissionError || !permitted) throw new ApiError('열 수 없는 이미지예요.', 404);
    }
    if (file.kind === 'document') {
      if (!file.book_id) {
        const user = await identity(true);
        if (file.uploader_id !== user?.id) throw new ApiError('열 수 없는 파일이에요.', 403);
      } else {
        const { data: book } = await db
          .from('moa_books')
          .select('data')
          .eq('id', file.book_id)
          .maybeSingle();
        if (!book || book.data.deleted) throw new ApiError('더 이상 제공되지 않는 자료예요.', 404);
      }
    }
    const { data, error: downloadError } = await db.storage.from('moa-files').download(id);
    if (downloadError || !data) throw new ApiError('파일을 다운로드하지 못했어요.', 503);
    const inline = file.kind === 'image' && new URL(request.url).searchParams.get('inline') === '1';
    return new Response(data, {
      headers: {
        'Content-Type': inline ? file.mime : 'application/octet-stream',
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    return apiFailure(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    checkOrigin(request);
    const user = (await identity(true))!;
    const parsedId = z.uuid().safeParse((await context.params).id);
    if (!parsedId.success) throw new ApiError('파일을 찾을 수 없어요.', 404);
    const id = parsedId.data;
    const db = adminClient();
    const { data: file } = await db.from('moa_files').select('*').eq('id', id).maybeSingle();
    if (!file) return Response.json({ ok: true });
    if (
      file.kind === 'image' ||
      (file.active && file.book_id) ||
      (!file.book_id && file.uploader_id !== user.id)
    )
      throw new ApiError('사용 중인 파일은 삭제할 수 없어요.', 403);
    const { error } = await db.storage.from('moa-files').remove([id]);
    if (error) throw new ApiError('파일 정리에 실패했어요.', 503);
    const { error: rowError } = await db.from('moa_files').update({ active: false }).eq('id', id);
    if (rowError) throw new ApiError('파일 정보를 정리하지 못했어요.', 503);
    return Response.json({ ok: true });
  } catch (error) {
    return apiFailure(error);
  }
}
