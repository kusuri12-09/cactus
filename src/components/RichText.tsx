'use client';

import type { ReactNode } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import type { Root } from 'mdast';
import { visit } from 'unist-util-visit';
import { CopyableCodeBlock, JsonCode } from './CopyCode';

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
}: {
  children: string;
  inline?: boolean;
  blank?: (id: string) => ReactNode;
  document?: boolean;
}) {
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
      components={{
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
        a: ({ href, children }) => {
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
        },
        code: ({ children, className }) =>
          document && className === 'language-json' && typeof children === 'string' ? (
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
          ),
      }}
    >
      {children}
    </Markdown>
  );
  return inline ? (
    <span className="rich-text rich-inline">{content}</span>
  ) : (
    <div className="rich-text">{content}</div>
  );
}
