'use client';

import 'katex/dist/katex.min.css';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import type { Root } from 'mdast';
import { visit } from 'unist-util-visit';
import { CopyableCodeBlock, JsonCode } from './CopyCode';
import { defaultTableStyle, type TableStyle } from '@/lib/table-style';

const RenderContext = createContext<{
  blank?: (id: string) => ReactNode;
  inline: boolean;
  document: boolean;
}>({ inline: false, document: false });

function BlankLink({ href, children }: { href?: string; children?: ReactNode }) {
  const { blank, inline } = useContext(RenderContext);
  const field = /^#moa-blank-(\d+)$/.exec(href ?? '');
  return blank && field ? (
    blank(String.fromCharCode(Number(field[1])))
  ) : inline ? (
    <span>{children}</span>
  ) : (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

function BlankCode({ children, className }: { children?: ReactNode; className?: string }) {
  const { blank, document } = useContext(RenderContext);
  return document && className === 'language-json' && typeof children === 'string' ? (
    <JsonCode value={children} />
  ) : (
    <code className={className}>
      {blank && typeof children === 'string'
        ? children
            .split(/(\([ㄱ-ㅎ]\))/g)
            .map((part, index) => (
              <span key={index}>{/^\([ㄱ-ㅎ]\)$/.test(part) ? blank(part[1]) : part}</span>
            ))
        : children}
    </code>
  );
}

function remarkBlanks() {
  return (tree: Root) => {
    visit(tree, 'text', (node, index, parent) => {
      if (!parent || index === undefined || !/\([ㄱ-ㅎ]\)/.test(node.value)) return;
      const parts = node.value.split(/(\([ㄱ-ㅎ]\))/g);
      parent.children.splice(
        index,
        1,
        ...parts.map((part) =>
          /^\([ㄱ-ㅎ]\)$/.test(part)
            ? {
                type: 'link' as const,
                url: `#moa-blank-${part.charCodeAt(1)}`,
                children: [{ type: 'text' as const, value: part }],
              }
            : { type: 'text' as const, value: part },
        ),
      );
      return index + parts.length;
    });
  };
}

export function RichText({
  children,
  inline = false,
  blank,
  document = false,
  tableStyle = defaultTableStyle,
}: {
  children: string;
  inline?: boolean;
  blank?: (id: string) => ReactNode;
  document?: boolean;
  tableStyle?: TableStyle;
}) {
  const components = useMemo<Components>(
    () => ({
      ...(document
        ? {
            h2: ({ children }: { children?: ReactNode }) => (
              <h2 id={String(children).replace(/\s+/g, '-')}>{children}</h2>
            ),
            pre: ({ children }: { children?: ReactNode }) => (
              <CopyableCodeBlock>{children}</CopyableCodeBlock>
            ),
          }
        : {}),
      p: ({ children }) => (inline ? <span>{children}</span> : <p>{children}</p>),
      ...(!document && !inline
        ? {
            table: ({ children }: { children?: ReactNode }) => (
              <div className="rich-table-scroll" role="region" aria-label="문제 표" tabIndex={0}>
                <table>{children}</table>
              </div>
            ),
          }
        : {}),
      a: BlankLink,
      code: BlankCode,
    }),
    [inline, document],
  );
  const content = (
    <Markdown
      remarkPlugins={[remarkGfm, remarkMath, ...(blank ? [remarkBlanks] : [])]}
      rehypePlugins={[rehypeKatex]}
      skipHtml
      disallowedElements={
        inline
          ? [
              'h1',
              'h2',
              'h3',
              'h4',
              'h5',
              'h6',
              'pre',
              'ul',
              'ol',
              'li',
              'blockquote',
              'table',
              'thead',
              'tbody',
              'tr',
              'th',
              'td',
              'hr',
              'div',
            ]
          : undefined
      }
      unwrapDisallowed
      components={components}
    >
      {children}
    </Markdown>
  );
  return (
    <RenderContext.Provider value={{ blank, inline, document }}>
      {inline ? (
        <span className="rich-text rich-inline">{content}</span>
      ) : (
        <div
          className="rich-text"
          data-table-style={document ? undefined : tableStyle.tone}
          data-table-header={tableStyle.header}
          data-table-first-column={tableStyle.firstColumn}
        >
          {content}
        </div>
      )}
    </RenderContext.Provider>
  );
}
