import Link from 'next/link';
import { redirect } from 'next/navigation';
import { authClient, identity } from '@/lib/supabase/server';

export default async function ConnectionsPage() {
  if (!(await identity(false, true))) redirect('/auth/login?next=/oauth/connections');
  const { data, error } = await (await authClient(true)).auth.oauth.listGrants();
  return (
    <main className="oauth-panel">
      <h1>AI 연결 관리</h1>
      <Link href="/profile">프로필로</Link>
      {error ? (
        <p role="alert">연결 목록을 불러오지 못했습니다. OAuth Server 설정을 확인해주세요.</p>
      ) : !data?.length ? (
        <p>승인한 연결이 없습니다.</p>
      ) : (
        data.map((grant) => (
          <section key={grant.client.id}>
            <h2>{grant.client.name}</h2>
            <form action="/api/oauth/revoke" method="post">
              <input type="hidden" name="client_id" value={grant.client.id} />
              <button className="button">접근 철회</button>
            </form>
          </section>
        ))
      )}
    </main>
  );
}
