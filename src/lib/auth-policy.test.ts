import { describe, expect, it } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { allowedGoogleUser, csv } from './auth-policy';

const user = {
  id: 'user',
  email: 'Student@School.Example',
  email_confirmed_at: '2026-12-05T00:00:00Z',
  identities: [{ provider: 'google' }],
} as User;
describe('Google account policy', () => {
  it('normalizes configured lists and requires an exact verified Google domain', () => {
    const domains = csv(' school.example, OTHER.example, ');
    expect(domains).toEqual(['school.example', 'other.example']);
    expect(allowedGoogleUser(user, domains)).toBe(true);
    expect(allowedGoogleUser({ ...user, email: 's@sub.school.example' }, domains)).toBe(false);
    expect(allowedGoogleUser({ ...user, email: 's@school.example.attacker.test' }, domains)).toBe(
      false,
    );
    expect(allowedGoogleUser({ ...user, email_confirmed_at: undefined }, domains)).toBe(false);
    expect(allowedGoogleUser({ ...user, identities: [] }, domains)).toBe(false);
    expect(allowedGoogleUser(user, [])).toBe(false);
  });
});
