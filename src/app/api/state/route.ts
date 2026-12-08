import { changeSchema } from '@/lib/cloud-schema';
import { prepareAttempt, prepareBook } from '@/lib/cloud-policy';
import { latest, type AppState, type Workbook } from '@/lib/domain';
import seed from '@/lib/seed.json';
import {
  adminClient,
  apiFailure,
  ApiError,
  checkOrigin,
  cloudConfigured,
  identity,
} from '@/lib/supabase/server';

export async function GET() {
  if (process.env.MOA_PREVIEW_MODE === 'true')
    return Response.json(
      {
        mode: 'preview',
        state: { books: seed, attempts: [], user: null, profile: null, votes: {} },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  try {
    if (!cloudConfigured()) throw new ApiError('Supabase 환경변수를 확인해주세요.', 503);
    const user = await identity();
    const db = adminClient();
    const [votes, avatars] = await Promise.all([
      db.from('moa_votes').select('book_id,user_id,value'),
      db.rpc('moa_workbook_author_avatars'),
    ]);
    if (votes.error || avatars.error) throw new ApiError('사용자 정보를 불러오지 못했어요.', 503);
    const voteMap: AppState['votes'] = {};
    for (const vote of votes.data ?? [])
      voteMap[vote.book_id] = { ...voteMap[vote.book_id], [vote.user_id]: vote.value };
    return Response.json(
      {
        mode: 'cloud',
        state: {
          books: [],
          attempts: [],
          user,
          profile: user,
          votes: voteMap,
          authorAvatars: Object.fromEntries(
            (avatars.data ?? []).map((row: { author_id: string; avatar: string }) => [
              row.author_id,
              row.avatar,
            ]),
          ),
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return apiFailure(error);
  }
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const user = (await identity(true))!;
    const parsed = changeSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new ApiError('저장할 데이터 형식을 확인해주세요.');
    const input = parsed.data;
    const db = adminClient();
    const books = [];
    const attempts = [];
    const imageIds = new Set<string>();
    function checkImage(value: string) {
      if (!value) return;
      const match = /^\/api\/files\/([0-9a-f-]{36})\?inline=1$/.exec(value);
      if (!match) throw new ApiError('이미지는 업로드 기능으로 등록해주세요.');
      imageIds.add(match[1]);
    }
    for (const change of input.books) {
      const result = await db
        .from('moa_books')
        .select('data')
        .eq('id', change.book.id)
        .maybeSingle();
      if (result.error) throw new ApiError('문제집을 불러오지 못했어요.', 503);
      const previous = result.data?.data as Workbook | undefined;
      let book: Workbook;
      try {
        book = prepareBook(previous ?? null, change.book, change.expectedRevision, user);
      } catch (error) {
        throw new ApiError((error as Error).message, 409);
      }
      if (previous && JSON.stringify(book) === JSON.stringify(previous)) continue;
      checkImage(latest(book).cover);
      for (const question of latest(book).questions) checkImage(question.image);
      books.push({ id: book.id, expected: previous ?? null, data: book });
    }
    for (const change of input.attempts) {
      const [oldAttempt, savedBook] = await Promise.all([
        db.from('moa_attempts').select('data,owner_id').eq('id', change.attempt.id).maybeSingle(),
        db.from('moa_books').select('data').eq('id', change.attempt.workbookId).maybeSingle(),
      ]);
      if (oldAttempt.error || savedBook.error)
        throw new ApiError('풀이 저장 정보를 확인하지 못했어요.', 503);
      if (oldAttempt.data && oldAttempt.data.owner_id !== user.id)
        throw new ApiError('다른 사용자의 기록이에요.', 403);
      const book =
        books.find((item) => item.id === change.attempt.workbookId)?.data ??
        (savedBook.data?.data as Workbook | undefined);
      if (!book) throw new ApiError('문제집을 찾을 수 없어요.', 404);
      try {
        const { revisionId, ...submission } =
          'revisionId' in change.attempt
            ? change.attempt
            : { ...change.attempt, revisionId: change.attempt.revision.id };
        const revision = book.revisions.find((r) => r.id === revisionId);
        if (!revision) throw new Error('문제집 버전을 찾을 수 없어요.');
        const attempt = prepareAttempt(
          oldAttempt.data?.data ?? null,
          { ...submission, revision },
          book,
          user,
        );
        attempts.push({
          id: attempt.id,
          expectedUpdatedAt: change.expectedUpdatedAt,
          data: attempt,
        });
      } catch (error) {
        throw new ApiError((error as Error).message, 409);
      }
    }
    if (input.profile && input.profile.avatar !== user.avatar) checkImage(input.profile.avatar);
    if (imageIds.size) {
      const result = await db
        .from('moa_files')
        .select('id,kind,active')
        .in('id', [...imageIds]);
      if (
        result.error ||
        result.data?.length !== imageIds.size ||
        result.data.some((file) => file.kind !== 'image' || !file.active)
      )
        throw new ApiError('사용할 수 없는 이미지예요.');
      for (const id of imageIds) {
        const { data: permitted, error: permissionError } = await db.rpc('moa_can_read_image', {
          p_id: id,
          p_actor: user.id,
        });
        if (permissionError || !permitted) throw new ApiError('사용할 수 없는 이미지예요.', 403);
      }
    }
    const { error } = await db.rpc('moa_apply_changes', {
      p_actor: user.id,
      p_admin: user.isAdmin,
      p_changes: {
        books,
        attempts,
        votes: input.votes,
        ...(input.profile ? { profile: input.profile } : {}),
      },
    });
    if (error) {
      const messages: Record<string, string> = {
        VERSION_CONFLICT:
          '다른 수정이 먼저 저장됐어요. 입력 내용을 보존한 뒤 최신 버전과 비교해주세요.',
        ATTEMPT_CONFLICT:
          '다른 기기에서 풀이가 변경됐어요. 현재 답안은 이 브라우저에 보관됩니다. 새로고침 후 별도 풀이로 이관할 수 있어요.',
        ATTEMPT_COMPLETED: '이미 완료된 풀이예요.',
        BOOK_DELETED: '삭제된 문제집은 새로 풀거나 수정할 수 없어요.',
        VOTE_CONFLICT: '이미 추천 또는 비추천한 문제집입니다. 기존 선택을 먼저 취소해주세요.',
        INVALID_ATTACHMENT: '첨부파일 정보를 확인해주세요.',
        FORBIDDEN: '이 작업을 수행할 권한이 없어요.',
      };
      throw new ApiError(
        messages[error.message] ?? '저장하지 못했어요. 연결 상태와 테이블 설정을 확인해주세요.',
        409,
      );
    }
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return apiFailure(error);
  }
}
