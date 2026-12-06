'use client';
import { useRef, useState, type ReactNode } from 'react';
import { Button } from './ui/button';

export function CopyCode({ value }: { value: string }) {
  const [message, setMessage] = useState('');
  return (
    <div>
      <pre className="docs-code">
        <code>{value}</code>
      </pre>
      <Button
        variant="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setMessage('복사했어요.');
          } catch {
            setMessage('복사하지 못했어요. 위 코드를 직접 선택해주세요.');
          }
        }}
      >
        예제 복사
      </Button>
      <span role="status">{message}</span>
    </div>
  );
}

export function CopyableCodeBlock({ children }: { children: ReactNode }) {
  const block = useRef<HTMLPreElement>(null);
  const [message, setMessage] = useState('');
  return (
    <div className="copyable-code">
      <pre ref={block}>{children}</pre>
      <Button
        variant="outline"
        size="sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(block.current?.textContent ?? '');
            setMessage('복사했어요.');
          } catch {
            setMessage('코드를 직접 선택해 복사해주세요.');
          }
        }}
      >
        코드 복사
      </Button>
      <span role="status">{message}</span>
    </div>
  );
}
