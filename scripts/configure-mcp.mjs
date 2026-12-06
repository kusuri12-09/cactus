import env from '@next/env';
import { createClient } from '@supabase/supabase-js';

env.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
const site = new URL(process.env.NEXT_PUBLIC_SITE_URL);
if (site.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(site.hostname))
  throw new Error('배포 사이트는 HTTPS 주소가 필요합니다.');
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const resource = new URL('/api/mcp', site).href;
const { error } = await db.from('moa_mcp_config').upsert({ id: true, resource });
if (error) {
  console.error('MCP 대상 서비스 등록에 실패했습니다. DB 마이그레이션을 확인해주세요.');
  process.exitCode = 1;
} else
  console.log(
    'MCP 대상 서비스를 등록했습니다. OAuth Server와 Access Token Hook 연결은 Supabase 설정에서 완료해주세요.',
  );
