import type { User } from '@supabase/supabase-js';

export function csv(value = '') {
  return value
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function allowedGoogleUser(user: User, domains: string[]) {
  const email = user.email?.toLowerCase();
  return (
    !!email &&
    !!user.email_confirmed_at &&
    user.identities?.some((identity) => identity.provider === 'google') === true &&
    domains.includes(email.slice(email.lastIndexOf('@') + 1))
  );
}
