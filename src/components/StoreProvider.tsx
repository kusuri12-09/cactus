'use client';

import { catalogState, type PublicCatalog } from '@/lib/catalog';
import { api, mergeCloudState, saveCloudState, type CloudState } from '@/lib/cloud';
import type { AppState, Attempt } from '@/lib/domain';
import { bookMetadata, hydrateAttempt, hydrateBook, publicAttempt } from '@/lib/public-data';
import { backupLocalState, readState, setCloudStorageMode, writeState } from '@/lib/storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

const initialState: AppState = {
  books: [],
  attempts: [],
  user: null,
  profile: null,
  votes: {},
};
type Action = (current: AppState) => AppState;
type StoreValue = {
  state: AppState;
  update: (action: Action) => void;
  commit: (action: Action) => Promise<void>;
  logout: () => Promise<void>;
  cloud: boolean;
  ready: boolean;
  notify: (message: string, tone?: 'error') => void;
  saveError: boolean;
  hydrate: (patch: Partial<AppState>) => void;
};
const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({
  children,
  initialCatalog,
}: {
  children: ReactNode;
  initialCatalog?: PublicCatalog;
}) {
  const [state, setState] = useState<AppState>(() => ({
    ...initialState,
    ...(initialCatalog ? catalogState(initialCatalog) : {}),
  }));
  const current = useRef(state);
  const persisted = useRef<AppState | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<'cloud' | 'preview' | null>(null);
  const [toast, setToast] = useState<{ message: string; tone?: 'error' } | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [connectionError, setConnectionError] = useState('');
  const [retry, setRetry] = useState(0);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const update = useCallback((action: Action) => {
    const next = action(current.current);
    current.current = next;
    setState(next);
  }, []);
  const notify = useCallback((message: string, tone?: 'error') => setToast({ message, tone }), []);
  const hydrate = useCallback(
    (patch: Partial<AppState>) => {
      if (persisted.current) persisted.current = { ...persisted.current, ...patch };
      update((current) => ({ ...current, ...patch }));
    },
    [update],
  );

  useEffect(() => {
    document.documentElement.dataset.theme = state.appearance ?? 'system';
  }, [state.appearance]);
  useEffect(() => {
    let active = true;
    Promise.all([readState().catch(() => undefined), api<CloudState>('/api/state')])
      .then(async ([saved, result]) => {
        if (saved && result.mode === 'cloud')
          await backupLocalState(saved).catch(() => setSaveError(true));
        if (result.mode === 'cloud') {
          const index = result.state.user
            ? await api<{ attempts: Attempt[] }>('/api/attempts')
            : { attempts: [] };
          result.state = {
            ...result.state,
            books: current.current.books,
            attempts: index.attempts.map(hydrateAttempt),
            authorNames: current.current.authorNames,
            authorAvatars: current.current.authorAvatars,
            voteCounts: current.current.voteCounts,
            catalog: current.current.catalog,
          };
          if (saved)
            saved = {
              ...saved,
              books: [],
              attempts: saved.attempts.map((a) =>
                a.summary ? a : hydrateAttempt(publicAttempt(a)),
              ),
            };
        }
        if (!active) return;
        const next: AppState =
          result.mode === 'preview'
            ? (saved ?? result.state)
            : {
                ...mergeCloudState(saved, result.state),
                appearance: current.current.appearance ?? saved?.appearance,
              };
        setCloudStorageMode(result.mode === 'cloud');
        persisted.current = next;
        current.current = next;
        setMode(result.mode);
        setState(next);
        setReady(true);
        setConnectionError('');
      })
      .catch(() => {
        if (active) {
          setConnectionError('서버에 연결하지 못했어요. 기존 브라우저 기록은 유지됩니다.');
          setReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, [retry]);

  const persist = useCallback(
    async (next: AppState) => {
      if (!persisted.current || !mode) throw new Error('서버 연결을 먼저 확인해주세요.');
      let localError = false;
      try {
        await writeState(next);
      } catch (error) {
        if (mode === 'preview') throw error;
        localError = true;
      }
      if (mode === 'cloud') await saveCloudState(persisted.current, next);
      persisted.current = next;
      setSaveError(localError);
    },
    [mode],
  );

  const commit = useCallback(
    async (action: Action) => {
      const operation = writeQueue.current
        .catch(() => {})
        .then(async () => {
          const changed = action(current.current);
          const next =
            changed.books === current.current.books && changed.votes === current.current.votes
              ? changed
              : { ...changed, catalog: undefined };
          await persist(next);
          update(() => next);
        });
      writeQueue.current = operation;
      try {
        await operation;
      } catch (error) {
        setSaveError(true);
        throw error;
      }
    },
    [persist, update],
  );

  useEffect(() => {
    if (!ready || !mode || !persisted.current) return;
    const operation = writeQueue.current.catch(() => {}).then(() => persist(state));
    writeQueue.current = operation;
    void operation.catch((error: unknown) => {
      setSaveError(true);
      setToast({
        message: error instanceof Error ? error.message : '기록을 저장하지 못했어요.',
        tone: 'error',
      });
    });
  }, [state, ready, mode, persist]);

  const logout = useCallback(async () => {
    await writeQueue.current;
    if (mode === 'cloud') await api('/auth/logout', { method: 'POST' });
    update((value) => ({
      ...value,
      user: null,
      votes: mode === 'cloud' ? {} : value.votes,
      profile: mode === 'cloud' ? null : value.profile,
      books:
        mode === 'cloud' ? value.books.map((book) => hydrateBook(bookMetadata(book))) : value.books,
      attempts:
        mode === 'cloud' ? value.attempts.filter((attempt) => !attempt.ownerId) : value.attempts,
    }));
    persisted.current = current.current;
  }, [mode, update]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <StoreContext.Provider
      value={{
        state,
        update,
        commit,
        logout,
        cloud: mode !== 'preview',
        ready,
        notify,
        saveError,
        hydrate,
      }}
    >
      {connectionError && (
        <div className={state.catalog ? 'notice' : 'empty-state'}>
          {!state.catalog && <h1>연결을 확인해주세요</h1>}
          <p role="alert">{connectionError}</p>
          <button className="button button-outline" onClick={() => setRetry((value) => value + 1)}>
            다시 연결
          </button>
        </div>
      )}
      {(!connectionError || state.catalog) && children}
      {saveError && (
        <div role="alert" className="storage-error">
          기록을 저장하지 못했어요. 현재 화면을 유지하고 다시 저장해주세요.
          <button onClick={() => update((value) => ({ ...value }))}>다시 저장</button>
        </div>
      )}
      {toast && (
        <div
          role={toast.tone === 'error' ? 'alert' : 'status'}
          className="toast"
          data-tone={toast.tone}
        >
          {toast.message}
          <button aria-label="알림 닫기" onClick={() => setToast(null)}>
            ×
          </button>
        </div>
      )}
    </StoreContext.Provider>
  );
}
export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('StoreProvider is required');
  return store;
}
