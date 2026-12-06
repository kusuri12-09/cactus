import { expect, it } from 'vitest';
import { validateMcpClaims } from './mcp-policy';
import { authReturn } from './auth-return';

it('rejects website sessions and tokens intended for another service', () => {
  const resource = 'https://moa.example/api/mcp';
  const claims = {
    aud: resource,
    role: 'authenticated',
    client_id: crypto.randomUUID(),
    sub: crypto.randomUUID(),
    exp: 2000000000,
    iat: 1900000000,
  };
  expect(() => validateMcpClaims(claims, resource)).not.toThrow();
  expect(() => validateMcpClaims({ ...claims, aud: 'authenticated' }, resource)).toThrow();
  expect(() => validateMcpClaims({ ...claims, client_id: undefined }, resource)).toThrow();
  expect(() => validateMcpClaims({ ...claims, role: 'service_role' }, resource)).toThrow();
});
it('returns only to the allowed OAuth pages after Google sign-in', () => {
  expect(authReturn('/oauth/consent?authorization_id=abc')).toBe(
    '/oauth/consent?authorization_id=abc',
  );
  for (const value of [
    '//evil.example',
    'https://evil.example',
    '/oauth/consent\\evil',
    '/books/a',
  ])
    expect(authReturn(value)).toBe('/');
});
