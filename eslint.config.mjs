import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  { rules: { '@next/next/no-img-element': 'off' } },
  globalIgnores([
    '.next/**',
    'dist/**',
    '.wrangler/**',
    '.vinext/**',
    '.taste-skill/**',
    'next-env.d.ts',
    'playwright-report/**',
    'test-results/**',
  ]),
]);
