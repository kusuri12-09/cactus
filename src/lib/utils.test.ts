import { expect, it } from 'vitest';
import { formatDate } from './utils';

it('shows numeric dates in KST with a 24-hour clock', () => {
  expect(formatDate('2026-12-04T01:00:00Z')).toBe('2026.12.4 10:00');
  expect(formatDate('2026-12-03T15:05:00Z')).toBe('2026.12.4 00:05');
});
