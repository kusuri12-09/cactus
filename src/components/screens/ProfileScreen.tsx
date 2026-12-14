'use client';

import { readImage } from '@/lib/storage';
import { ArrowRight, LogOut, Pencil, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { BookCard } from '../BookCard';
import { Avatar, EmptyState } from '../Common';
import { requestLogin } from '../PlatformApp';
import { useStore } from '../StoreProvider';
import { Button } from '../ui/button';
import { Modal } from '../ui/dialog';

export function ProfileScreen() {
  const { state, commit, notify, logout, cloud } = useStore();
  const [nickname, setNickname] = useState(state.user?.nickname ?? '');
  const [nicknameOpen, setNicknameOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  if (!state.user)
    return (
      <div className="guest-profile">
        <Avatar name="게스트" large />
        <h1>내 프로필</h1>
        <Button onClick={requestLogin}>
          로그인하고 시작하기
          <ArrowRight size={16} />
        </Button>
      </div>
    );
  const user = state.user;
  const ownBooks = state.books.filter((book) => book.authorId === user.id && !book.deleted);
  async function upload(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      const avatar = await readImage(file);
      await commit((current) => {
        if (current.user?.id !== user.id) return current;
        const next = { ...current.user, avatar };
        return { ...current, user: next, profile: next };
      });
      notify('프로필 사진을 변경했어요.');
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setUploading(false);
    }
  }
  return (
    <>
      <div className="profile-summary">
        <label className="profile-avatar-edit" title="프로필 사진 변경">
          <Avatar name={user.nickname} image={user.avatar} large />
          <input
            type="file"
            aria-label="프로필 사진 변경"
            disabled={uploading}
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="sr-only"
            onChange={(event) => {
              void upload(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <span className="avatar-edit-icon">
            <Pencil size={13} />
          </span>
        </label>
        <div className="profile-identity">
          <div className="profile-name">
            <h1>{user.nickname}</h1>
            <button
              className="icon-button"
              aria-label="닉네임 수정"
              onClick={() => {
                setNickname(user.nickname);
                setNicknameOpen(true);
              }}
            >
              <Pencil size={17} />
            </button>
          </div>
          <p>{user.email}</p>
          <Link href="/oauth/connections" className="profile-ai-link">
            AI 연결 관리
          </Link>
        </div>
        <Button variant="outline" size="sm" onClick={() => setLogoutOpen(true)}>
          <LogOut size={16} />
          로그아웃
        </Button>
      </div>
      <div className="section-heading">
        <h2>
          내 문제집 <span>{ownBooks.length}</span>
        </h2>
      </div>
      {ownBooks.length ? (
        <div className="book-grid">
          {ownBooks.map((book) => (
            <BookCard key={book.id} book={book} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="아직 만든 문제집이 없어요"
          description="나만의 문제집을 만들어보세요."
          action={
            <Button asChild>
              <Link href="/new">
                <Plus size={16} />
                문제집 만들기
              </Link>
            </Button>
          }
        />
      )}
      <Modal open={nicknameOpen} onOpenChange={setNicknameOpen} title="닉네임 수정">
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            try {
              if (!nickname.trim()) return;
              const next = { ...user, nickname: nickname.trim() };
              await commit((current) => ({
                ...current,
                user: next,
                profile: next,
                authorNames: { ...current.authorNames, [user.id]: next.nickname },
              }));
              setNicknameOpen(false);
              notify('닉네임을 변경했어요.');
            } catch (error) {
              notify((error as Error).message);
            }
          }}
        >
          <label className="field">
            닉네임
            <input
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              maxLength={256}
              required
            />
          </label>
          <div className="modal-actions">
            <Button type="button" variant="outline" onClick={() => setNicknameOpen(false)}>
              취소
            </Button>
            <Button type="submit" disabled={!nickname.trim()}>
              저장
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        title="로그아웃할까요?"
        description={
          cloud
            ? '계정의 풀이 기록은 서버에 보존돼요.'
            : '이 브라우저에 보관된 미리보기 기록은 같은 체험 계정으로 다시 볼 수 있어요.'
        }
      >
        <div className="modal-actions">
          <Button variant="outline" onClick={() => setLogoutOpen(false)}>
            취소
          </Button>
          <Button
            onClick={async () => {
              try {
                await logout();
                setLogoutOpen(false);
                notify('로그아웃했어요.');
              } catch (error) {
                notify((error as Error).message);
              }
            }}
          >
            로그아웃
          </Button>
        </div>
      </Modal>
    </>
  );
}
