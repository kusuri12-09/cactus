import { mcpResource } from '@/lib/mcp-auth';

export function GET() {
  return Response.json({
    resource: mcpResource(),
    authorization_servers: [`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`],
    bearer_methods_supported: ['header'],
    scopes_supported: ['openid', 'offline_access'],
    resource_name: 'MOA 문제집 생성',
    resource_documentation: new URL('/docs/mcp', mcpResource()).href,
  });
}
