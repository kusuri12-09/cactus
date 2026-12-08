import { z } from 'zod';
import { readBook } from '@/lib/book-server';
import { gradeQuestion } from '@/lib/domain';
import { apiFailure, ApiError, checkOrigin } from '@/lib/supabase/server';

const inputSchema = z.strictObject({
  bookId: z.string().min(1).max(128),
  revisionId: z.string().min(1).max(128),
  questionIds: z.array(z.string().min(1).max(128)).min(1).max(100),
  answers: z.record(
    z.string().max(128),
    z.record(z.string().max(128), z.array(z.string().max(256)).max(100)),
  ),
});
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 1_000_000)
      throw new ApiError('채점 요청은 1MB 이하만 가능합니다.', 413);
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      throw new ApiError('올바른 JSON 요청이 필요합니다.');
    }
    const input = inputSchema.safeParse(payload);
    if (!input.success) throw new ApiError('채점할 답안을 확인해주세요.');
    const book = await readBook(input.data.bookId);
    const revision = book.revisions.find((r) => r.id === input.data.revisionId);
    if (!revision) throw new ApiError('문제집 버전을 찾을 수 없어요.', 404);
    const ids = new Set(input.data.questionIds);
    const questions = revision.questions.filter((q) => ids.has(q.id));
    if (ids.size !== input.data.questionIds.length || questions.length !== ids.size)
      throw new ApiError('채점할 문항을 확인해주세요.');
    return Response.json(
      {
        results: questions.map((question) => ({
          question,
          correct: gradeQuestion(question, input.data.answers[question.id]),
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return apiFailure(error);
  }
}
