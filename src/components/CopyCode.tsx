'use client';
import { useRef, useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import { jsonLanguage } from '@codemirror/lang-json';
import { highlightTree } from '@lezer/highlight';
import { jsonHighlighter } from '@/lib/json-highlight';
import { Button } from './ui/button';

export function JsonCode({ value }: { value: string }) {
  const content: ReactNode[] = [];
  let end = 0;
  highlightTree(jsonLanguage.parser.parse(value), jsonHighlighter, (from, to, classes) => {
    content.push(
      value.slice(end, from),
      <span key={from} className={classes}>
        {value.slice(from, to)}
      </span>,
    );
    end = to;
  });
  return (
    <code>
      {content}
      {value.slice(end)}
    </code>
  );
}

export function CopyCode({ value }: { value: string }) {
  return (
    <CopyableCodeBlock>
      <JsonCode value={value} />
    </CopyableCodeBlock>
  );
}

export function CopyableCodeBlock({ children }: { children: ReactNode }) {
  const block = useRef<HTMLPreElement>(null);
  const [message, setMessage] = useState('');
  const copied = message === '복사했어요.';
  return (
    <div className="copyable-code">
      <pre ref={block}>{children}</pre>
      <Button
        variant="outline"
        size="sm"
        aria-label="코드 복사"
        title={copied ? message : '코드 복사'}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(block.current?.textContent ?? '');
            setMessage('복사했어요.');
          } catch {
            setMessage('코드를 직접 선택해 복사해주세요.');
          }
        }}
      >
        {copied ? <Check size={16} /> : <Copy size={16} />}
      </Button>
      <span role="status" className={copied || !message ? 'sr-only' : undefined}>
        {message}
      </span>
    </div>
  );
}
