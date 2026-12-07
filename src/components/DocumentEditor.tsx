'use client';

import { useState } from 'react';
import { useStore } from './StoreProvider';
import { RichText } from './RichText';
import { Button } from './ui/button';

export function DocumentEditor({ slug, content }: { slug: string; content: string }) {
  const { state, ready, cloud } = useStore();
  const [draft, setDraft] = useState(content);
  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!ready || !cloud || !state.user?.isAdmin) return null;
  if (!editing)
    return (
      <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
        문서 수정
      </Button>
    );

  async function save() {
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`/api/docs/${encodeURIComponent(slug)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: draft }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      window.location.reload();
    } catch (error) {
      setError(
        error instanceof Error && error.message ? error.message : '문서를 저장하지 못했어요.',
      );
      setSaving(false);
    }
  }

  return (
    <section className="document-editor" aria-label="공식 문서 편집">
      <div className="heading-actions">
        <Button
          variant="outline"
          size="sm"
          aria-pressed={preview}
          onClick={() => setPreview(!preview)}
        >
          {preview ? '편집으로 돌아가기' : '미리보기'}
        </Button>
        <Button size="sm" disabled={saving || !draft.trim() || draft === content} onClick={save}>
          {saving ? '저장 중…' : '저장 및 공개'}
        </Button>
        <Button variant="ghost" size="sm" disabled={saving} onClick={() => setEditing(false)}>
          편집 닫기
        </Button>
      </div>
      {preview ? (
        <RichText document>{draft}</RichText>
      ) : (
        <label className="field">
          문서 본문
          <textarea
            rows={18}
            maxLength={100_000}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <small className="muted">
            Markdown, LaTeX 수식($…$, $$…$$), 코드 블록(백틱 3개)을 사용할 수 있어요.
          </small>
        </label>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
    </section>
  );
}
