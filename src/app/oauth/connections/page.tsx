import Link from 'next/link';
import { redirect } from 'next/navigation';
import { adminClient, authClient, identity } from '@/lib/supabase/server';
import { Button } from '@/components/ui/button';
import { Link2 } from 'lucide-react';

export default async function ConnectionsPage() {
  const user = await identity(false, true);
  if (!user) redirect('/auth/login?next=/oauth/connections');
  const { data, error } = await (await authClient(true)).auth.oauth.listGrants();
  const permissions = data?.length
    ? await adminClient()
        .from('moa_mcp_learning_permissions')
        .select('client_id,granted_at')
        .eq('actor', user.id)
    : null;
  return (
    <section className="oauth-card">
      <span className="oauth-icon">
        <Link2 size={22} aria-hidden />
      </span>
      <h1>AI 연결 관리</h1>
      {error ? (
        <p role="alert" className="form-error">
          연결 목록을 불러오지 못했습니다. OAuth Server 설정을 확인해주세요.
        </p>
      ) : !data?.length ? (
        <p className="oauth-empty">승인한 연결이 없어요.</p>
      ) : (
        <ul className="oauth-grants">
          {data.map((grant) => {
            const allowed = permissions?.data?.some(
              (entry) =>
                entry.client_id === grant.client.id &&
                Date.parse(entry.granted_at) >= Date.parse(grant.granted_at),
            );
            return (
              <li key={grant.client.id}>
                <div>
                  <h2>{grant.client.name}</h2>
                  <p className="muted">학습 기록·오답 공유 {allowed ? '허용됨' : '꺼짐'}</p>
                </div>
                <form action="/api/oauth/learning-access" method="post">
                  <input type="hidden" name="client_id" value={grant.client.id} />
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    name="decision"
                    value={allowed ? 'deny' : 'allow'}
                  >
                    {allowed ? '학습 기록 공유 중단' : '학습 기록 공유 허용'}
                  </Button>
                </form>
                <form action="/api/oauth/revoke" method="post">
                  <input type="hidden" name="client_id" value={grant.client.id} />
                  <Button type="submit" variant="destructive" size="sm">
                    접근 철회
                  </Button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
      <Link className="oauth-secondary-link" href="/profile">
        ← 프로필로
      </Link>
    </section>
  );
}
