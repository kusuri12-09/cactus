import type { JWTPayload } from 'jose';

export function validateMcpClaims(claims: JWTPayload, resource: string) {
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (
    !audiences.includes(resource) ||
    claims.role !== 'authenticated' ||
    typeof claims.client_id !== 'string' ||
    !/^[0-9a-f-]{36}$/i.test(claims.client_id) ||
    typeof claims.sub !== 'string' ||
    !/^[0-9a-f-]{36}$/i.test(claims.sub) ||
    typeof claims.exp !== 'number' ||
    typeof claims.iat !== 'number'
  )
    throw new Error('MOA MCP용 OAuth 토큰이 필요합니다.');
}
