import { redirect } from 'next/navigation';
import Link from 'next/link';
import { authClient, identity } from '@/lib/supabase/server';
import { Button } from '@/components/ui/button';
import { Link2 } from 'lucide-react';

export default async function ConsentPage({
  searchParams,
}: {
  searchParams: Promise<{ authorization_id?: string }>;
}) {
  const id = (await searchParams).authorization_id;
  if (!id || !/^[A-Za-z0-9_-]{1,256}$/.test(id))
    return (
      <section className="oauth-card">
        <h1>유효한 연결 요청이 필요합니다.</h1>
        <Button asChild variant="outline">
          <Link href="/docs/mcp">연결 안내</Link>
        </Button>
      </section>
    );
  const user = await identity(false, true);
  if (!user)
    redirect(`/auth/login?next=${encodeURIComponent(`/oauth/consent?authorization_id=${id}`)}`);
  const client = await authClient(true);
  const { data, error } = await client.auth.oauth.getAuthorizationDetails(id);
  if (error || !data)
    return (
      <section className="oauth-card">
        <h1>연결 요청을 확인할 수 없습니다.</h1>
        <p>
          요청이 만료되었거나 OAuth Server 설정이 필요합니다. MCP 클라이언트에서 다시 연결해주세요.
        </p>
        <Button asChild variant="outline">
          <Link href="/docs/mcp">설정 안내</Link>
        </Button>
      </section>
    );
  if ('redirect_url' in data) redirect(data.redirect_url);
  return (
    <section className="oauth-card">
      <span className="oauth-icon">
        <Link2 size={22} aria-hidden />
      </span>
      <h1>AI 연결 승인</h1>
      <h2>{data.client.name}</h2>
      <p className="muted">
        {user.nickname} 계정으로 공개 문제집을 읽고 생성·수정할 수 있어요. 삭제는 MOA에서 직접
        확인해야 하고, 학습 기록은 연결 관리에서 별도로 허용할 때만 공유돼요.
      </p>
      <dl className="oauth-details">
        <div>
          <dt>요청 범위</dt>
          <dd>{data.scope || '기본 인증'}</dd>
        </div>
        <div>
          <dt>돌아갈 주소</dt>
          <dd>{data.redirect_uri}</dd>
        </div>
      </dl>
      <form className="oauth-actions" action="/api/oauth/decision" method="post">
        <input type="hidden" name="authorization_id" value={id} />
        <Button type="submit" name="decision" value="approve">
          연결 승인
        </Button>
        <Button type="submit" variant="outline" name="decision" value="deny">
          거부
        </Button>
      </form>
      <Link className="oauth-secondary-link" href="/oauth/connections">
        연결 관리
      </Link>
    </section>
  );
}
