'use client';
import Link from 'next/link';
import { BackLink, EmptyState } from './Common';
import { Button } from './ui/button';

export function MissingBook() {
  return (
    <>
      <BackLink />
      <EmptyState
        title="이 문제집을 열 수 없어요"
        description="삭제되었거나 존재하지 않는 문제집이에요. 기존 풀이 기록은 풀던 문제집에서 확인해주세요."
        action={
          <Button variant="outline" asChild>
            <Link href="/progress">풀던 문제집 보기</Link>
          </Button>
        }
      />
    </>
  );
}
