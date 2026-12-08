import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { prepareBook } from './cloud-policy';
import {
  getAttemptQuestions,
  getScore,
  gradeQuestion,
  hasAnswer,
  latest,
  QUESTION_TYPES,
  type Attempt,
  type Profile,
  type Workbook,
} from './domain';
import { mcpResource } from './mcp-auth';
import { adminClient, ApiError } from './supabase/server';
import { importWorkbook, workbookUpdateSchema } from './workbook-import';
import { getAuthorNames } from './workbook-authors';

const bookId = z.string().trim().min(1).max(128);
const paging = {
  offset: z.number().int().min(0).max(1_000_000).default(0),
  limit: z.number().int().min(1).max(50).default(20),
};
const readOnly = { readOnlyHint: true, openWorldHint: false };

function bookUrl(id: string) {
  return new URL(`/books/${encodeURIComponent(id)}`, mcpResource());
}

export async function getPublicWorkbook(id: string) {
  const { data, error } = await adminClient()
    .from('moa_books')
    .select('data')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new ApiError('문제집을 불러오지 못했어요.', 503);
  const book = data?.data as Workbook | undefined;
  if (!book || book.deleted) throw new ApiError('공개 문제집을 찾을 수 없어요.', 404);
  return book;
}

async function metadata(book: Workbook) {
  const names = await getAuthorNames([book]);
  const revision = latest(book);
  return {
    bookId: book.id,
    title: revision.title,
    description: revision.description,
    tags: revision.tags,
    author: names[book.authorId] ?? book.author,
    certified: book.certified,
    version: revision.number,
    updatedAt: revision.createdAt,
    questionCount: revision.questions.length,
    questionTypes: Object.fromEntries(
      Object.keys(QUESTION_TYPES).map((type) => [
        type,
        revision.questions.filter((question) => question.type === type).length,
      ]),
    ),
    url: bookUrl(book.id).href,
  };
}

async function result(load: () => Promise<object>) {
  try {
    return { content: [{ type: 'text' as const, text: JSON.stringify(await load()) }] };
  } catch (error) {
    return {
      isError: true,
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify({
            error: error instanceof ApiError ? error.message : '요청을 처리하지 못했어요.',
          }),
        },
      ],
    };
  }
}

type McpUser = Profile & { clientId: string };

async function requireLearningAccess(user: McpUser) {
  const { data, error } = await adminClient().rpc('moa_mcp_learning_allowed', {
    p_actor: user.id,
    p_client: user.clientId,
  });
  if (error) throw new ApiError('학습 기록 공유 권한을 확인하지 못했어요.', 503);
  if (data !== true)
    throw new ApiError(
      `이 앱의 학습 기록 공유를 허용해주세요. ${new URL('/oauth/connections', mcpResource()).href}`,
      403,
    );
}

export function registerWorkbookTools(server: McpServer, user: McpUser) {
  server.registerTool(
    'list_workbooks',
    {
      description: '공개 문제집을 조회합니다. query로 제목·소개·태그를 검색하세요.',
      inputSchema: z.strictObject({ query: z.string().trim().max(256).default(''), ...paging }),
      annotations: readOnly,
    },
    ({ query, offset, limit }) =>
      result(async () => {
        const { data, error } = await adminClient().rpc('moa_mcp_list_books', {
          p_query: query,
          p_offset: offset,
          p_limit: limit + 1,
        });
        if (error) throw new ApiError('문제집 목록을 불러오지 못했어요.', 503);
        const rows = (data ?? []) as { bookId: string }[];
        return {
          books: rows.slice(0, limit).map((row) => ({ ...row, url: bookUrl(row.bookId).href })),
          nextOffset: rows.length > limit ? offset + limit : null,
        };
      }),
  );

  server.registerTool(
    'get_workbook_metadata',
    {
      description:
        '공개 문제집의 제목, 소개, 작성자, 인증 여부, 최신 버전과 유형별 문항 수를 조회합니다.',
      inputSchema: z.strictObject({ bookId }),
      annotations: readOnly,
    },
    ({ bookId }) => result(async () => metadata(await getPublicWorkbook(bookId))),
  );

  server.registerTool(
    'update_workbook',
    {
      description:
        '사용자에게 수정안을 보여주고 저장을 승인받은 뒤 호출하세요. expectedVersion은 최신 버전 번호입니다. 번호를 지정한 문항을 교체하고 번호 없는 문항은 추가합니다. 생략한 정보는 유지합니다.',
      inputSchema: z.strictObject({
        bookId,
        expectedVersion: z.number().int().positive(),
        summary: z.string().trim().min(1).max(256),
        changes: workbookUpdateSchema,
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    },
    ({ bookId, expectedVersion, summary, changes }) =>
      result(async () => {
        const previous = await getPublicWorkbook(bookId);
        const revision = latest(previous);
        if (expectedVersion !== revision.number)
          throw new ApiError('문제집이 변경됐어요. 최신 버전을 다시 조회해주세요.', 409);
        if (!Object.keys(changes).length) throw new ApiError('수정할 내용을 입력해주세요.');
        let updated: Workbook;
        try {
          const draft = importWorkbook(changes, revision);
          const next = { ...draft, id: crypto.randomUUID(), summary };
          delete next.rollbackFrom;
          updated = prepareBook(
            previous,
            { ...previous, revisions: [...previous.revisions, next] },
            revision.id,
            user,
          );
        } catch (error) {
          throw new ApiError(error instanceof Error ? error.message : '수정 내용을 확인해주세요.');
        }
        const { error } = await adminClient().rpc('moa_apply_changes', {
          p_actor: user.id,
          p_admin: false,
          p_changes: { books: [{ id: bookId, expected: previous, data: updated }] },
        });
        if (error?.message === 'VERSION_CONFLICT')
          throw new ApiError('문제집이 변경됐어요. 최신 버전을 다시 조회해주세요.', 409);
        if (error) throw new ApiError('문제집을 저장하지 못했어요.', 503);
        return metadata(updated);
      }),
  );

  server.registerTool(
    'delete_workbook',
    {
      description:
        '최초 작성자에게 문제집 삭제 확인 링크를 제공합니다. 링크를 사용자에게 보여주세요. MOA에서 사용자가 확인하면 삭제됩니다.',
      inputSchema: z.strictObject({ bookId }),
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    },
    ({ bookId }) =>
      result(async () => {
        const book = await getPublicWorkbook(bookId);
        if (book.authorId !== user.id) throw new ApiError('작성자만 삭제할 수 있어요.', 403);
        const revision = latest(book);
        const url = bookUrl(bookId);
        url.searchParams.set('confirmDelete', revision.id);
        return {
          bookId,
          title: revision.title,
          status: 'confirmation_required',
          confirmationUrl: url.href,
        };
      }),
  );

  server.registerTool(
    'list_my_attempts',
    {
      description:
        '현재 연결 계정의 학습 기록을 조회합니다. 앱별 학습 기록 공유 허용이 필요합니다.',
      inputSchema: z.strictObject({
        bookId: bookId.optional(),
        status: z.enum(['completed', 'in_progress']).optional(),
        ...paging,
      }),
      annotations: readOnly,
    },
    ({ bookId, status, offset, limit }) =>
      result(async () => {
        await requireLearningAccess(user);
        let query = adminClient().from('moa_attempts').select('data').eq('owner_id', user.id);
        if (bookId) query = query.eq('data->>workbookId', bookId);
        if (status) query = query.eq('data->>completed', status === 'completed' ? 'true' : 'false');
        const { data, error } = await query
          .order('data->>updatedAt', { ascending: false })
          .order('id')
          .range(offset, offset + limit);
        if (error) throw new ApiError('학습 기록을 불러오지 못했어요.', 503);
        const rows = (data ?? []).map((row) => row.data as Attempt);
        return {
          attempts: rows.slice(0, limit).map((attempt) => {
            const score = attempt.completed ? getScore(attempt) : null;
            return {
              attemptId: attempt.id,
              bookId: attempt.workbookId,
              title: attempt.revision.title,
              version: attempt.revision.number,
              completed: attempt.completed,
              updatedAt: attempt.updatedAt,
              questionCount: attempt.questionIds.length,
              score: score
                ? { ...score, incorrect: score.total - score.correct - score.unanswered }
                : null,
            };
          }),
          nextOffset: rows.length > limit ? offset + limit : null,
        };
      }),
  );

  server.registerTool(
    'list_my_incorrect_answers',
    {
      description:
        '현재 연결 계정의 완료된 풀이에서 제출했으나 틀린 문항을 조회합니다. 앱별 학습 기록 공유 허용이 필요합니다.',
      inputSchema: z.strictObject({ attemptId: z.uuid(), ...paging }),
      annotations: readOnly,
    },
    ({ attemptId, offset, limit }) =>
      result(async () => {
        await requireLearningAccess(user);
        const { data, error } = await adminClient()
          .from('moa_attempts')
          .select('data')
          .eq('owner_id', user.id)
          .eq('id', attemptId)
          .maybeSingle();
        if (error) throw new ApiError('풀이 기록을 불러오지 못했어요.', 503);
        const attempt = data?.data as Attempt | undefined;
        if (!attempt?.completed) throw new ApiError('완료된 내 풀이를 찾을 수 없어요.', 404);
        const wrong = getAttemptQuestions(attempt).flatMap((question, index) => {
          const submitted = attempt.answers[question.id];
          if (!hasAnswer(submitted) || gradeQuestion(question, submitted)) return [];
          return [
            {
              number: index + 1,
              type: question.type,
              title: question.title,
              passage: question.passage,
              material: question.material,
              options: question.options,
              submitted,
              correct: question.correct,
              fields: question.fields,
              explanation: question.explanation,
              tableStyle: question.tableStyle,
            },
          ];
        });
        return {
          attemptId,
          title: attempt.revision.title,
          version: attempt.revision.number,
          incorrectAnswers: wrong.slice(offset, offset + limit),
          nextOffset: offset + limit < wrong.length ? offset + limit : null,
        };
      }),
  );
}
