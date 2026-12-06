'use client';

import { useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Modal } from './ui/dialog';
import { Button } from './ui/button';
import { parseWorkbookJson, workbookExample } from '@/lib/workbook-import';
import type { Revision } from '@/lib/domain';

const JsonEditor = dynamic(() => import('./JsonEditor').then((module) => module.JsonEditor), {
  ssr: false,
  loading: () => (
    <p className="muted" role="status">
      코드 에디터를 불러오는 중…
    </p>
  ),
});

export function JsonImport({
  dirty,
  draft,
  onImport,
  disabled = false,
}: {
  dirty: boolean;
  draft?: Revision;
  onImport: (revision: Revision) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState<Revision | null>(null);
  function change(value: string) {
    setValue(value);
    setRevision(null);
    setError('');
  }
  return (
    <>
      <Button
        variant="outline"
        disabled={disabled}
        onClick={() => {
          setRevision(null);
          setError('');
          setOpen(true);
        }}
      >
        JSON 가져오기
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="JSON 가져오기"
        wide
        description={
          <span className="json-import-description">
            <span>
              {draft
                ? '수정할 문제는 현재 화면의 번호(number)를 넣으세요. 번호가 없으면 새 문제로 추가합니다.'
                : '검증 후 제작 화면에 반영합니다. 공개하려면 문제집 만들기를 눌러주세요.'}
            </span>
            <Link href="/docs/json" target="_blank" rel="noreferrer">
              JSON 형식 안내 ↗
            </Link>
          </span>
        }
      >
        <div className="json-import">
          <label>
            JSON 파일 (최대 1MB)
            <input
              type="file"
              accept=".json,application/json"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setRevision(null);
                if (!file.name.toLowerCase().endsWith('.json')) {
                  setError('.json 파일을 선택해주세요.');
                  return;
                }
                if (file.size > 1_000_000) {
                  setError('JSON 파일은 1MB 이하만 가능합니다.');
                  return;
                }
                try {
                  change(await file.text());
                } catch {
                  setError('파일을 읽지 못했어요. 다시 선택해주세요.');
                }
              }}
            />
          </label>
          <JsonEditor value={value} onChange={change} />
          {error && (
            <pre role="alert" className="form-error">
              {error}
            </pre>
          )}
          {revision && (
            <div role="status">
              <strong>{revision.title}</strong> · {revision.questions.length}문항
              {dirty && !draft && (
                <p>
                  반영하면 현재 작성 내용과 첨부 목록을 교체합니다. 저장된 원본은 바뀌지 않습니다.
                </p>
              )}
            </div>
          )}
          <div className="heading-actions">
            <Button
              variant="outline"
              onClick={() => change(JSON.stringify(workbookExample, null, 2))}
            >
              예제 입력
            </Button>
            <Button
              onClick={() => {
                try {
                  setRevision(parseWorkbookJson(value, draft));
                  setError('');
                } catch (error) {
                  setError((error as Error).message);
                  setRevision(null);
                }
              }}
            >
              검증하기
            </Button>
            {revision && (
              <Button
                onClick={() => {
                  onImport(revision);
                  setOpen(false);
                }}
              >
                제작 화면에 반영
              </Button>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
