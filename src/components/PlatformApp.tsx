'use client';

import { latest } from '@/lib/domain';
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  Compass,
  History,
  Layers,
  LogIn,
  Plus,
  SunMoon,
  UserRound,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Avatar, EmptyState, MoaMark } from './Common';
import { RemoteScreen } from './RemoteScreen';
import { HomeScreen } from './screens/HomeScreen';
import { useStore } from './StoreProvider';
import { Button } from './ui/button';
import { Modal } from './ui/dialog';

const DetailScreen = dynamic(() =>
  import('./screens/DetailScreen').then((module) => module.DetailScreen),
);
const HistoryScreen = dynamic(() =>
  import('./screens/HistoryScreen').then((module) => module.HistoryScreen),
);
const CompareScreen = dynamic(() =>
  import('./screens/CompareScreen').then((module) => module.CompareScreen),
);
const ProgressScreen = dynamic(() =>
  import('./screens/ProgressScreen').then((module) => module.ProgressScreen),
);
const ProfileScreen = dynamic(() =>
  import('./screens/ProfileScreen').then((module) => module.ProfileScreen),
);
const EditorScreen = dynamic(() =>
  import('./screens/EditorScreen').then((module) => module.EditorScreen),
);
const PracticeScreen = dynamic(() =>
  import('./screens/PracticeScreens').then((module) => module.PracticeScreen),
);
const ResultScreen = dynamic(() =>
  import('./screens/PracticeScreens').then((module) => module.ResultScreen),
);

export function requestLogin() {
  window.dispatchEvent(new Event('moa-login'));
}

export function PlatformApp() {
  const pathname = usePathname();
  const router = useRouter();
  const { state, ready, update, commit, notify, cloud } = useStore();
  const [loginOpen, setLoginOpen] = useState(false);
  const [migrationDismissed, setMigrationDismissed] = useState(false);
  useEffect(() => {
    const showLogin = () => setLoginOpen(true);
    window.addEventListener('moa-login', showLogin);
    if (new URLSearchParams(window.location.search).has('authError')) {
      notify(
        '로그인을 완료하지 못했어요. 허용 도메인과 Google 로그인 설정을 확인해주세요.',
        'error',
      );
      window.history.replaceState(null, '', window.location.pathname);
    }
    return () => window.removeEventListener('moa-login', showLogin);
  }, [notify]);
  const segments = pathname.split('/').filter(Boolean);
  const currentTab =
    segments[0] === 'progress' ? 'progress' : segments[0] === 'profile' ? 'profile' : 'home';
  const guestAttempts = state.attempts.filter((attempt) => !attempt.ownerId);
  const migrationOpen = !!state.user && guestAttempts.length > 0 && !migrationDismissed;
  function previewLogin() {
    const profile = state.profile ?? {
      id: 'demo-student',
      nickname: '김민서',
      avatar: '',
      email: 'student@school.example',
      isAdmin: false,
    };
    update((current) => ({
      ...current,
      user: profile,
      profile,
    }));
    setLoginOpen(false);
    setMigrationDismissed(false);
    notify('미리보기 계정으로 전환했어요. 실제 Google 로그인은 아직 연결되지 않았어요.');
  }
  async function migrate(shouldDelete: boolean) {
    if (!state.user) return;
    try {
      await commit((current) => ({
        ...current,
        attempts: shouldDelete
          ? current.attempts.filter((attempt) => attempt.ownerId)
          : current.attempts.map((attempt) =>
              attempt.ownerId ? attempt : { ...attempt, ownerId: current.user!.id },
            ),
      }));
      setMigrationDismissed(true);
      notify(
        shouldDelete
          ? '미인증 상태의 풀이 기록을 삭제했어요.'
          : '이 계정으로 풀이 기록을 가져왔어요.',
      );
      if (shouldDelete && segments[0] === 'practice') router.push('/progress');
    } catch (error) {
      notify((error as Error).message);
    }
  }
  let screen: React.ReactNode;
  if (!segments.length && (ready || state.catalog)) screen = <HomeScreen />;
  else if (!ready)
    screen = (
      <div className="loading-state">
        <BookOpen size={28} />
        <p>문제집을 펼치고 있어요.</p>
      </div>
    );
  else if (!segments.length) screen = <HomeScreen />;
  else if (segments[0] === 'new') screen = <EditorScreen key="new" />;
  else if (segments[0] === 'books' && segments[1]) {
    const id = segments[1];
    if (segments[2] === 'edit') screen = <EditorScreen key={`${id}-edit`} id={id} />;
    else if (segments[2] === 'history') screen = <HistoryScreen id={id} />;
    else if (segments[2] === 'compare') screen = <CompareScreen key={pathname} id={id} />;
    else screen = <DetailScreen key={id} id={id} />;
  } else if (segments[0] === 'practice' && segments[1])
    screen = <PracticeScreen key={segments[1]} id={segments[1]} />;
  else if (segments[0] === 'results' && segments[1]) screen = <ResultScreen id={segments[1]} />;
  else if (segments[0] === 'progress') screen = <ProgressScreen />;
  else if (segments[0] === 'profile') screen = <ProfileScreen key={state.user?.id ?? 'guest'} />;
  else
    screen = (
      <EmptyState
        title="이 페이지를 찾을 수 없어요"
        description="주소를 확인하거나 문제집 목록으로 돌아가 주세요."
        action={
          <Button asChild>
            <Link href="/">메인으로</Link>
          </Button>
        }
      />
    );

  if (ready && segments[1] && ['books', 'practice', 'results'].includes(segments[0])) {
    const kind =
      segments[0] !== 'books'
        ? 'attempt'
        : ['edit', 'history', 'compare'].includes(segments[2])
          ? 'edit'
          : 'metadata';
    screen = (
      <RemoteScreen key={`${pathname}-${state.user?.id ?? 'guest'}`} id={segments[1]} kind={kind}>
        {screen}
      </RemoteScreen>
    );
  }
  if (ready && segments[0] === 'profile' && state.user)
    screen = (
      <RemoteScreen key={`profile-${state.user.id}`} id={state.user.id} kind="profile">
        {screen}
      </RemoteScreen>
    );
  return (
    <div className="app-shell" data-theme={state.appearance ?? 'system'}>
      <a className="skip-link" href="#main">
        본문으로 이동
      </a>
      <aside className="sidebar">
        <Link href="/" className="brand">
          <span className="brand-symbol">
            <MoaMark small />
          </span>
          <span>MOA</span>
        </Link>
        <nav aria-label="주 메뉴">
          {[
            { id: 'home', href: '/', label: '문제집 둘러보기', icon: Compass },
            { id: 'progress', href: '/progress', label: '풀던 문제집', icon: History },
            { id: 'profile', href: '/profile', label: '내 프로필', icon: UserRound },
          ].map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className={`nav-item ${currentTab === item.id ? 'active' : ''}`}
              aria-current={currentTab === item.id ? 'page' : undefined}
            >
              <item.icon size={19} />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-decks">
          <span className="sidebar-section-label">문제집 바로가기</span>
          {state.books
            .filter((book) => !book.deleted)
            .slice(0, 3)
            .map((book) => (
              <Link key={book.id} href={`/books/${book.id}`}>
                <Layers size={15} />
                <span>{latest(book).title}</span>
              </Link>
            ))}
          {state.user && (
            <Link href="/new" className="sidebar-create">
              <Plus size={15} />새 문제집
            </Link>
          )}
        </div>
        <div className="sidebar-bottom">
          {!cloud && (
            <>
              <span className="preview-label">화면 미리보기</span>
              <p>이 브라우저에 저장하고 있어요.</p>
            </>
          )}
          <button
            className="sidebar-user"
            onClick={() => (state.user ? router.push('/profile') : setLoginOpen(true))}
          >
            <Avatar name={state.user?.nickname ?? '게스트'} image={state.user?.avatar} />
            <span>
              {state.user?.nickname ?? '게스트로 둘러보는 중'}
              <small>
                {state.user
                  ? cloud
                    ? state.user.isAdmin
                      ? '관리자'
                      : '학생'
                    : '미리보기'
                  : '로그인하고 기록을 모아보세요'}
              </small>
            </span>
            <ChevronDown size={14} />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="mobile-brand">
            <Link href="/" className="brand">
              <MoaMark small />
              MOA
            </Link>
          </div>
          <div className="breadcrumb">
            {currentTab === 'progress'
              ? '풀던 문제집'
              : currentTab === 'profile'
                ? '내 프로필'
                : '문제집'}
          </div>
          <div className="topbar-actions">
            <Link href="/docs" className="docs-link" aria-label="공식 문서">
              <BookOpen size={17} />
            </Link>
            <button
              className="icon-button theme-switch"
              aria-label="화면 테마 전환"
              title="밝은 화면 / 어두운 화면"
              onClick={() => {
                const dark = state.appearance
                  ? state.appearance === 'dark'
                  : window.matchMedia('(prefers-color-scheme: dark)').matches;
                update((current) => ({ ...current, appearance: dark ? 'light' : 'dark' }));
              }}
            >
              <SunMoon size={17} />
            </button>
            {!cloud && <span className="preview-label">미리보기</span>}
            {!state.user && (
              <Button variant="ghost" size="sm" onClick={() => setLoginOpen(true)}>
                <LogIn size={16} />
                로그인
              </Button>
            )}
            {state.user && (
              <Button asChild variant="outline" size="sm">
                <Link href="/new">
                  <Plus size={16} />
                  <span className="create-label">문제집 만들기</span>
                </Link>
              </Button>
            )}
          </div>
        </header>
        <main
          id="main"
          className={`main-content ${segments[0] === 'practice' ? 'practice-content' : ''}`}
        >
          {screen}
        </main>
      </div>
      <nav className="mobile-nav" aria-label="모바일 주 메뉴">
        <Link href="/" className={currentTab === 'home' ? 'active' : ''}>
          <Compass size={21} />
          메인
        </Link>
        <Link href="/progress" className={currentTab === 'progress' ? 'active' : ''}>
          <History size={21} />
          풀던 문제집
        </Link>
        <Link href="/profile" className={currentTab === 'profile' ? 'active' : ''}>
          <UserRound size={21} />내 프로필
        </Link>
      </nav>
      <Modal open={loginOpen} onOpenChange={setLoginOpen} title="LOGIN" className="login-modal">
        <div className="login-illustration">
          <MoaMark />
        </div>
        {cloud ? (
          <Button variant="outline" className="full-width" asChild>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- OAuth requires full document navigation for PKCE cookies. */}
            <a href="/auth/login">
              <span className="google-g">G</span>Google로 계속하기
            </a>
          </Button>
        ) : (
          <Button variant="outline" className="full-width" disabled>
            <span className="google-g">G</span>Google로 계속하기
          </Button>
        )}
        <p className="helper centered">
          허용된 학교 Google 계정으로 로그인할 수 있어요.
          <br />
          {!cloud && '실제 로그인은 Supabase 연결 후 제공됩니다.'}
        </p>
        {!cloud && (
          <div className="preview-login">
            <span>지금은 화면을 먼저 체험해보세요</span>
            <Button className="full-width" onClick={previewLogin}>
              미리보기로 계속하기
              <ArrowUpRight size={16} />
            </Button>
          </div>
        )}
      </Modal>
      <Modal
        open={migrationOpen}
        onOpenChange={() => setMigrationDismissed(true)}
        title="이 계정으로 풀던 기록을 이관할까요?"
        description={`${state.user?.email ?? ''} 계정으로 가져올 수 있는 기록이 ${guestAttempts.length}개 있어요. 기존 계정 기록은 그대로 유지돼요.`}
      >
        <div className="notice">
          ‘풀던 기록 삭제’를 누르면 이 브라우저의 미인증 풀이와 결과가 삭제되며 복구할 수 없어요.
        </div>
        <div className="modal-actions">
          <Button variant="destructive" onClick={() => migrate(true)}>
            풀던 기록 삭제
          </Button>
          <Button onClick={() => migrate(false)}>여기로 기록 이관</Button>
        </div>
      </Modal>
    </div>
  );
}
