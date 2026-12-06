import env from '@next/env';
import { createClient } from '@supabase/supabase-js';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

env.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
const operation = process.argv[2];
if (operation === 'seed') {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const books = JSON.parse(await readFile('src/lib/seed.json', 'utf8'));
  const { error } = await db.from('moa_books').upsert(
    books.map((book) => ({
      id: book.id,
      data: { ...book, authorId: 'system', author: 'MOA', certified: false },
    })),
    { onConflict: 'id', ignoreDuplicates: true },
  );
  if (error) {
    console.error('문제집 초기 데이터 등록에 실패했습니다. DB 마이그레이션을 확인해주세요.');
    process.exitCode = 1;
  } else console.log('초기 문제집을 등록했습니다. 기존 문제집은 변경하지 않았습니다.');
} else if (operation === 'migrate' || operation === 'check') {
  const connection = process.env.SUPABASE_DB_URL;
  if (!connection) throw new Error('SUPABASE_DB_URL을 입력해주세요.');
  let databaseUrl;
  try {
    databaseUrl = new URL(connection);
  } catch {
    console.error('SUPABASE_DB_URL 형식을 확인해주세요.');
    process.exit(1);
  }
  let password = databaseUrl.password;
  try {
    password = decodeURIComponent(password);
  } catch {
    console.error('DB 비밀번호의 URL 인코딩을 확인해주세요.');
    process.exit(1);
  }
  const args =
    operation === 'migrate'
      ? ['db', 'push', '--remote', connection, '--yes']
      : ['db', 'query', '--remote', connection, '--file', 'supabase/tests/security.sql', '--yes'];
  const result = spawnSync(
    process.execPath,
    [resolve('node_modules/supabase/dist/supabase.js'), ...args],
    { encoding: 'utf8', timeout: 90000 },
  );
  let output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  for (const value of [connection, databaseUrl.password, password, process.env.SUPABASE_SECRET_KEY])
    if (value) output = output.split(value).join('[REDACTED]');
  if (
    operation === 'check' &&
    result.status !== 0 &&
    output.includes('error: MOA_SECURITY_TEST_OK_ROLLED_BACK')
  )
    console.log(
      'DB 권한·소유권·인증·버전·투표·트랜잭션·풀이 보존 검사 통과. 테스트 데이터는 롤백했습니다.',
    );
  else {
    console.log(output);
    process.exitCode = result.status ?? 1;
  }
} else throw new Error('migrate, seed, check 중 하나를 지정해주세요.');
