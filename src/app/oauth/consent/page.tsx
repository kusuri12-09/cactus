import { redirect } from 'next/navigation';
import Link from 'next/link';
import { authClient, identity } from '@/lib/supabase/server';

export default async function ConsentPage({
  searchParams,
}: {
  searchParams: Promise<{ authorization_id?: string }>;
}) {
  const id = (await searchParams).authorization_id;
  if (!id || !/^[A-Za-z0-9_-]{1,256}$/.test(id))
    return (
      <main className="oauth-panel">
        <h1>유효한 연결 요청이 필요합니다.</h1>
        <Link href="/docs/mcp">연결 안내</Link>
      </main>
    );
  const user = await identity(false, true);
  if (!user)
    redirect(`/auth/login?next=${encodeURIComponent(`/oauth/consent?authorization_id=${id}`)}`);
  const client = await authClient(true);
  const { data, error } = await client.auth.oauth.getAuthorizationDetails(id);
  if (error || !data)
    return (
      <main className="oauth-panel">
        <h1>연결 요청을 확인할 수 없습니다.</h1>
        <p>
          요청이 만료되었거나 OAuth Server 설정이 필요합니다. MCP 클라이언트에서 다시 연결해주세요.
        </p>
        <Link href="/docs/mcp">설정 안내</Link>
      </main>
    );
  if ('redirect_url' in data) redirect(data.redirect_url);
  return (
    <main className="oauth-panel">
      <h1>AI 연결 승인</h1>
      <h2>{data.client.name}</h2>
      <p>
        {user.nickname} 계정으로 공개 문제집을 생성할 수 있습니다. 개인 풀이·결과 조회와 기존 문제집
        수정·삭제는 허용하지 않습니다.
      </p>
      <p>요청 범위: {data.scope || '기본 인증'}</p>
      <p>돌아갈 주소: {data.redirect_uri}</p>
      <form action="/api/oauth/decision" method="post">
        <input type="hidden" name="authorization_id" value={id} />
        <button className="button" name="decision" value="approve">
          연결 승인
        </button>
        <button className="button" name="decision" value="deny">
          거부
        </button>
      </form>
      <p>
        <Link href="/oauth/connections">연결 관리</Link>
      </p>
    </main>
  );
}
