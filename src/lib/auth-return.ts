export function authReturn(value: string | null | undefined) {
  if (!value || !/^\/oauth\/(consent|connections)(\?|$)/.test(value) || value.includes('\\'))
    return '/';
  return value;
}
