import { readFile } from 'node:fs/promises';
import path from 'node:path';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { RichText } from '@/components/RichText';
import { documents } from '@/lib/docs';
import { CopyCode } from '@/components/CopyCode';
import { DocumentEditor } from '@/components/DocumentEditor';
import { adminClient, cloudConfigured } from '@/lib/supabase/server';
import { workbookExample } from '@/lib/workbook-import';

declare const MOA_BUNDLED_ARTICLES: Record<string, string> | undefined;

export const dynamic = 'force-dynamic';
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
  const saved = cloudConfigured()
    ? await adminClient()
        .from('moa_document_edits')
        .select('content,updated_at')
        .eq('slug', slug)
        .maybeSingle()
    : null;
  if (saved?.error) throw new Error('공식 문서를 불러오지 못했어요.');
  const content =
    saved?.data?.content ??
    (typeof MOA_BUNDLED_ARTICLES !== 'undefined' ? MOA_BUNDLED_ARTICLES[slug] : undefined) ??
    (await readFile(path.join(process.cwd(), 'docs/articles', `${document.slug}.md`), 'utf8'));
  const date = saved?.data?.updated_at
    ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(
        new Date(saved.data.updated_at),
      )
    : document.date;
  return (
    <article className="docs-article" data-document={slug}>
      <Link href="/docs">← 모든 문서</Link>
      <h1>{document.title}</h1>
      <time className="docs-date muted" dateTime={date}>
        {date}
      </time>
      <div className="document-editor-slot">
        <DocumentEditor slug={slug} content={content} />
      </div>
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
