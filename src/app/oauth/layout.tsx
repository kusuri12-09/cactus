import Link from 'next/link';
import { MoaMark } from '@/components/Common';

export default function OAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="docs-shell oauth-shell">
      <header>
        <Link href="/" className="brand">
          <MoaMark small /> MOA
        </Link>
        <nav aria-label="AI 연결 메뉴">
          <Link href="/docs/mcp">연결 안내</Link>
          <Link href="/profile">내 프로필</Link>
        </nav>
      </header>
      <main id="main" className="oauth-panel">
        {children}
      </main>
    </div>
  );
}
