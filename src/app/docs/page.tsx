import Link from 'next/link';
import { documents } from '@/lib/docs';

export const metadata = { title: '공식 문서 · MOA' };
export default function DocsPage() {
  return (
    <>
      <p className="muted">MOA 안내서</p>
      <h1>공식 문서</h1>
      <p>문제집 제작부터 AI 연결까지, 필요한 내용을 찾아보세요.</p>
      <div className="docs-list">
        {documents.map((document) => (
          <article key={document.slug}>
            <span className="muted">
              {document.category} · <time>{document.date}</time>
            </span>
            <h2>
              <Link href={`/docs/${document.slug}`}>{document.title}</Link>
            </h2>
            <p>{document.description}</p>
          </article>
        ))}
      </div>
    </>
  );
}
