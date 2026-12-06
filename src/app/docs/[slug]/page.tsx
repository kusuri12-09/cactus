import { readFile } from 'node:fs/promises';
import path from 'node:path';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { RichText } from '@/components/RichText';
import { documents } from '@/lib/docs';
import { CopyCode } from '@/components/CopyCode';
import { workbookExample } from '@/lib/workbook-import';

declare const MOA_BUNDLED_ARTICLES: Record<string, string> | undefined;

export function generateStaticParams() {
  return documents.map(({ slug }) => ({ slug }));
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return {
    title: `${documents.find((document) => document.slug === slug)?.title ?? '문서'} · MOA`,
  };
}
export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const document = documents.find((document) => document.slug === slug);
  if (!document) notFound();
  const content =
    (typeof MOA_BUNDLED_ARTICLES !== 'undefined' ? MOA_BUNDLED_ARTICLES[slug] : undefined) ??
    (await readFile(path.join(process.cwd(), 'docs/articles', `${document.slug}.md`), 'utf8'));
  return (
    <article className="docs-article">
      <Link href="/docs">← 모든 문서</Link>
      <h1>{document.title}</h1>
      <time className="docs-date muted" dateTime={document.date}>
        {document.date}
      </time>
      <nav className="docs-toc" aria-label="문서 목차">
        {[...content.matchAll(/^## (.+)$/gm)].map((match) => (
          <a key={match[1]} href={`#${match[1].replace(/\s+/g, '-')}`}>
            {match[1]}
          </a>
        ))}
      </nav>
      <RichText document>{content}</RichText>
      {slug === 'json' && (
        <>
          <h2>최소 예제</h2>
          <CopyCode value={JSON.stringify(workbookExample, null, 2)} />
          <p className="docs-schema-link">
            <Link href="/api/workbook-schema">JSON Schema 보기</Link>
          </p>
        </>
      )}
    </article>
  );
}
