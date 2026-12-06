'use client';

import {
  BadgeCheck,
  BookOpen,
  FileDown,
  ExternalLink,
  ArrowLeft,
  Check,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef } from 'react';
import { readFile } from '@/lib/storage';
import { useStore } from './StoreProvider';
import type { Reference, Revision } from '@/lib/domain';

export function Verified() {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  const pinned = useRef(false);
  function show() {
    const target = trigger.current;
    const content = tooltip.current;
    if (!target || !content) return;
    content.showPopover();
    const anchor = target.getBoundingClientRect();
    const bounds = content.getBoundingClientRect();
    content.style.left = `${Math.max(8, Math.min(anchor.x + anchor.width / 2 - bounds.width / 2, window.innerWidth - bounds.width - 8))}px`;
    content.style.top = `${anchor.bottom + bounds.height + 8 < window.innerHeight ? anchor.bottom + 8 : anchor.top - bounds.height - 8}px`;
  }
  function hide() {
    tooltip.current?.hidePopover();
    pinned.current = false;
  }
  useEffect(() => {
    const content = tooltip.current;
    const dismiss = () => {
      content?.hidePopover();
      pinned.current = false;
    };
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, []);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="verified"
        aria-label="인증된 문제집입니다"
        aria-describedby={id}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') show();
        }}
        onPointerLeave={() => {
          if (!pinned.current && document.activeElement !== trigger.current) hide();
        }}
        onFocus={show}
        onBlur={() => {
          if (!pinned.current) hide();
        }}
        onClick={() => {
          if (pinned.current) hide();
          else {
            show();
            pinned.current = true;
          }
        }}
      >
        <BadgeCheck size={15} />
      </button>
      <span
        ref={tooltip}
        id={id}
        role="tooltip"
        popover="auto"
        className="verified-tooltip"
        onToggle={(event) => {
          if (event.newState === 'closed') pinned.current = false;
        }}
      >
        인증된 문제집입니다
      </span>
    </>
  );
}
export function Avatar({
  name,
  image,
  large = false,
}: {
  name: string;
  image?: string;
  large?: boolean;
}) {
  return (
    <span className={`avatar ${large ? 'avatar-large' : ''}`}>
      {image ? (
        <img
          alt={`${name} 프로필`}
          src={image}
          onError={(event) => {
            event.currentTarget.src = '/default-avatar.svg';
          }}
        />
      ) : (
        <UserRound size={large ? 28 : 17} />
      )}
    </span>
  );
}
export function MoaMark({ small = false }: { small?: boolean }) {
  return (
    <img
      className={`moa-mark ${small ? 'moa-mark-small' : ''}`}
      src="/cactus.svg"
      width={40}
      height={40}
      alt=""
      aria-hidden="true"
    />
  );
}

export function Cover({ revision, compact = false }: { revision: Revision; compact?: boolean }) {
  return (
    <div className={`book-cover cover-${revision.subject} ${compact ? 'cover-compact' : ''}`}>
      <img
        className={revision.cover ? undefined : 'default-cover'}
        src={revision.cover || '/cactus.svg'}
        alt={`${revision.title} 표지`}
      />
    </div>
  );
}
export function BackLink({
  href = '/',
  children = '문제집 둘러보기',
}: {
  href?: string;
  children?: React.ReactNode;
}) {
  return (
    <Link className="back-link" href={href}>
      <ArrowLeft size={22} />
      {children}
    </Link>
  );
}
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <BookOpen size={30} strokeWidth={1.3} />
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}
export function ReferenceList({
  references,
  availableFiles,
}: {
  references: Reference[];
  availableFiles?: string[];
}) {
  const { notify } = useStore();
  async function download(reference: Reference) {
    try {
      const file = await readFile(reference.id);
      if (!file) {
        notify('더 이상 제공되지 않는 자료예요.');
        return;
      }
      const url = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = reference.name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      notify('파일을 다운로드하지 못했어요. 다시 시도해주세요.');
    }
  }
  return (
    <div className="reference-list">
      {references.map((reference) => {
        const removed =
          reference.kind === 'file' && availableFiles && !availableFiles.includes(reference.id);
        return reference.kind === 'link' ? (
          <a
            key={reference.id}
            className="reference-row"
            href={reference.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={18} />
            <span>
              {reference.title || reference.url}
              <small>외부 링크</small>
            </span>
            <ExternalLink size={14} />
          </a>
        ) : (
          <button
            key={reference.id}
            className="reference-row"
            disabled={!!removed}
            onClick={() => download(reference)}
          >
            <FileDown size={18} />
            <span>
              {reference.title || reference.name}
              <small>
                {removed
                  ? '더 이상 제공되지 않는 자료'
                  : `${(reference.size / 1_000_000).toFixed(2)} MB · 다운로드`}
              </small>
            </span>
            <FileDown size={14} />
          </button>
        );
      })}
    </div>
  );
}
export function SaveStamp({ text = '이 브라우저에 자동 저장됨' }: { text?: string }) {
  return (
    <span className="save-stamp">
      <Check size={14} />
      {text}
    </span>
  );
}
