import { z } from 'zod';
import { validateFiles } from '@/lib/domain';
import { adminClient, apiFailure, ApiError, checkOrigin, identity } from '@/lib/supabase/server';

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const user = (await identity(true))!;
    const form = await request.formData();
    const file = form.get('file');
    const parsedId = z.uuid().safeParse(form.get('id'));
    if (!parsedId.success) throw new ApiError('파일 식별자를 확인해주세요.');
    const id = parsedId.data;
    const image = form.get('kind') === 'image';
    if (!(file instanceof File)) throw new ApiError('파일을 선택해주세요.');
    if (file.name.length > 256 || /[\x00-\x1f]/.test(file.name))
      throw new ApiError('파일 이름을 확인해주세요.');
    const validation = validateFiles([file]);
    if (validation) throw new ApiError(validation);
    if (
      image &&
      (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type) ||
        file.size >= 5_000_000)
    )
      throw new ApiError('이미지는 JPG, PNG, WEBP, SVG 형식의 5MB 미만 파일이 필요해요.');
    const db = adminClient();
    const { error: rowError } = await db.from('moa_files').insert({
      id,
      uploader_id: user.id,
      kind: image ? 'image' : 'document',
      name: file.name,
      size: file.size,
      mime: image ? file.type : 'application/octet-stream',
    });
    if (rowError) throw new ApiError('파일 정보를 저장하지 못했어요.', 409);
    const { error } = await db.storage.from('moa-files').upload(id, file, {
      upsert: false,
      contentType: image ? file.type : 'application/octet-stream',
    });
    if (error) {
      await db.from('moa_files').delete().eq('id', id).eq('uploader_id', user.id);
      throw new ApiError('파일 업로드에 실패했어요.', 503);
    }
    return Response.json(
      { url: `/api/files/${id}?inline=1` },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return apiFailure(error);
  }
}
