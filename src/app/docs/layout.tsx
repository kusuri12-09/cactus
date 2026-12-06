import Link from 'next/link';
import { MoaMark } from '@/components/Common';

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="docs-shell">
      <header>
        <Link href="/" className="brand">
          <MoaMark small />
          MOA
        </Link>
        <nav aria-label="문서 메뉴">
          <Link href="/docs">공식 문서</Link>
          <Link href="/">문제집으로</Link>
        </nav>
      </header>
      <main id="main">{children}</main>
    </div>
  );
}
