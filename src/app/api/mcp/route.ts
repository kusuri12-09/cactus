import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import {
  importWorkbook,
  WORKBOOK_IMPORT_VERSION,
  workbookExample,
  workbookImportSchema,
} from '@/lib/workbook-import';
import { createImportedWorkbook } from '@/lib/create-workbook';
import { mcpIdentity, mcpResource } from '@/lib/mcp-auth';
import { ApiError, cloudConfigured } from '@/lib/supabase/server';

export const runtime = 'nodejs';
function toolResult(value: object) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }] };
}
export async function POST(request: Request) {
  try {
    if (!cloudConfigured()) throw new ApiError('Supabase 환경설정이 필요합니다.', 503);
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(process.env.NEXT_PUBLIC_SITE_URL!).origin)
      throw new ApiError('허용되지 않은 Origin입니다.', 403);
    const user = await mcpIdentity(request);
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 1_000_000)
      throw new ApiError('요청은 1MB 이하만 가능합니다.', 413);
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new ApiError('올바른 JSON 요청이 필요합니다.');
    }
    const server = new McpServer({ name: 'moa', version: '1.0.0' });
    server.registerTool(
      'get_workbook_schema',
      {
        description: 'MOA 문제집 JSON 규격과 예제를 조회합니다.',
        inputSchema: z.object({}),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async () =>
        toolResult({
          version: WORKBOOK_IMPORT_VERSION,
          schema: z.toJSONSchema(workbookImportSchema, { io: 'input' }),
          example: workbookExample,
        }),
    );
    server.registerTool(
      'validate_workbook',
      {
        description: '저장하지 않고 문제집을 검증합니다. 생성 전 사용자에게 내용을 보여주세요.',
        inputSchema: z.object({ workbook: workbookImportSchema }),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async ({ workbook }) => {
        try {
          const revision = importWorkbook(workbook);
          return toolResult({
            valid: true,
            title: revision.title,
            questionCount: revision.questions.length,
          });
        } catch (error) {
          return { ...toolResult({ error: (error as Error).message }), isError: true };
        }
      },
    );
    server.registerTool(
      'create_workbook',
      {
        description:
          '사용자가 공개 생성을 승인한 문제집만 생성하세요. 먼저 validate_workbook을 호출하세요. 재시도 시 같은 requestId를 사용하세요.',
        inputSchema: z.object({ workbook: workbookImportSchema, requestId: z.uuid() }),
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true,
        },
      },
      async ({ workbook, requestId }) => {
        try {
          return toolResult(await createImportedWorkbook(workbook, requestId, user));
        } catch (error) {
          return {
            ...toolResult({
              error: error instanceof ApiError ? error.message : '문제집 입력을 확인해주세요.',
            }),
            isError: true,
          };
        }
      },
    );
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
    await server.connect(transport);
    try {
      return await transport.handleRequest(request, { parsedBody: body });
    } finally {
      await server.close();
    }
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 500;
    return Response.json(
      { error: error instanceof ApiError ? error.message : 'MCP 요청을 처리하지 못했습니다.' },
      {
        status,
        headers: {
          'Cache-Control': 'no-store',
          ...(status === 401
            ? {
                'WWW-Authenticate': `Bearer resource_metadata="${new URL('/.well-known/oauth-protected-resource/api/mcp', mcpResource()).href}", scope="openid offline_access"`,
              }
            : {}),
        },
      },
    );
  }
}
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: 'POST' } });
}
export function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: 'POST' } });
}
