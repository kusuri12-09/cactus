import 'server-only';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { adminClient, ApiError, profileForUser } from './supabase/server';
import { validateMcpClaims } from './mcp-policy';

export function mcpResource() {
  return new URL('/api/mcp', process.env.NEXT_PUBLIC_SITE_URL!).href;
}
let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;
export async function mcpIdentity(request: Request) {
  const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) throw new ApiError('MCP 연결 승인이 필요합니다.', 401);
  const issuer = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`;
  jwks ??= createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  let subject: string;
  let clientId: string;
  let issuedAt: number;
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer,
      audience: mcpResource(),
      algorithms: ['ES256', 'RS256'],
      requiredClaims: ['sub', 'exp', 'iat', 'client_id'],
    });
    validateMcpClaims(payload, mcpResource());
    subject = payload.sub!;
    clientId = String(payload.client_id);
    issuedAt = payload.iat ?? 0;
  } catch {
    throw new ApiError('MCP 토큰이 만료되었거나 유효하지 않습니다. 다시 연결해주세요.', 401);
  }
  const db = adminClient();
  const { data: active, error: grantError } = await db.rpc('moa_mcp_grant_active', {
    p_actor: subject,
    p_client: clientId,
    p_issued_at: issuedAt,
  });
  if (grantError || !active)
    throw new ApiError('MCP 연결이 해제되었습니다. 다시 승인해주세요.', 401);
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user || data.user.id !== subject)
    throw new ApiError('유효한 사용자 세션이 필요합니다.', 401);
  return { ...(await profileForUser(data.user)), clientId };
}
