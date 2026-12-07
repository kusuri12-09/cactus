import { expect, test } from 'vitest';
import { coverSource } from './covers';

test('uses uploaded covers first and resolves default subjects safely', () => {
  expect(coverSource('/custom.webp', 'code')).toBe('/custom.webp');
  for (const subject of ['data', 'code', 'math', 'science', 'leaf', 'graph']) {
    expect(coverSource('', subject)).toBe(`/covers/${subject}.webp`);
  }
  expect(coverSource('', 'unknown')).toBe('/covers/data.webp');
  expect(coverSource('', '__proto__')).toBe('/covers/data.webp');
});
