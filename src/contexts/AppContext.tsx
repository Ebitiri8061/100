import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  auth,
  getTodayKey,
  loadUserBundle,
  onAuthStateChanged,
  saveMatchRecordDoc,
  savePoemProgressDoc,
  saveStudyLogDoc,
  signInWithGoogle,
  signOutUser,
  upsertUserProfile,
  type User,
} from '../lib/firebase';
import type {
  AppView,
  MatchRecord,
  PoemProgress,
  StudyLog,
  UserSettings,
} from '../types';

const STORAGE_KEY_SETTINGS = 'hyakkaku_settings_v1';
const STORAGE_KEY_PROGRESS = 'hyakkaku_progress_v1';
const STORAGE_KEY_MATCHES = 'hyakkaku_matches_v1';
const STORAGE_KEY_LOGS = 'hyakkaku_study_logs_v1';
const STORAGE_KEY_STREAK = 'hyakkaku_streak_v1';
const STORAGE_KEY_PLAYER_ID = 'hyakkaku_player_id_v1';

const DEFAULT_SETTINGS: UserSettings = {
  volume: 0.9,
  speechRate: 0.95,
  soundEffects: true,
  animations: true,
  theme: 'washi',
  verticalCardText: true,
  showKimarijiHint: true,
  displayName: '歌人',
  avatarColor: '#1B4332',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function computeNextStreak(prevDate: string, prevStreak: number, today: string): number {
  if (prevDate === today) return Math.max(1, prevStreak);
  if (!prevDate) return 1;
  const prevMs = new Date(`${prevDate}T00:00:00`).getTime();
  const todayMs = new Date(`${today}T00:00:00`).getTime();
  const diffDays = Math.round((todayMs - prevMs) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) return Math.max(1, prevStreak) + 1;
  return 1;
}

interface AppContextValue {
  activeView: AppView;
  navigate: (view: AppView, opts?: { poemId?: number; battleMode?: 'solo' | 'team' }) => void;
  selectedPoemId: number | null;
  setSelectedPoemId: (id: number | null) => void;
  user: User | null;
  authReady: boolean;
  playerId: string;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  settings: UserSettings;
  updateSettings: (patch: Partial<UserSettings>) => void;
  progress: Record<number, PoemProgress>;
  toggleMemorized: (poemId: number, value?: boolean) => void;
  toggleFavorite: (poemId: number) => void;
  recordQuizAnswer: (poemId: number, correct: boolean) => void;
  recordKarutaTaken: (poemId: number) => void;
  matches: MatchRecord[];
  recordMatch: (match: Omit<MatchRecord, 'id' | 'playedAt'>) => void;
  studyLogs: Record<string, StudyLog>;
  streakDays: number;
  memorizedCount: number;
  todayLog: StudyLog;
  toast: string | null;
  showToast: (msg: string) => void;
  onlineInitialMode: 'solo' | 'team';
  setOnlineInitialMode: (m: 'solo' | 'team') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [selectedPoemId, setSelectedPoemId] = useState<number | null>(null);
  const [onlineInitialMode, setOnlineInitialMode] = useState<'solo' | 'team'>('solo');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileExistsRef = useRef<boolean>(false);

  const [playerId, setPlayerId] = useState<string>(() => {
    const existing = localStorage.getItem(STORAGE_KEY_PLAYER_ID);
    if (existing && /^[a-zA-Z0-9_-]+$/.test(existing)) return existing;
    const generated = `p_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    localStorage.setItem(STORAGE_KEY_PLAYER_ID, generated);
    return generated;
  });

  const [settings, setSettings] = useState<UserSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...readStorage<Partial<UserSettings>>(STORAGE_KEY_SETTINGS, {}),
  }));

  const [progress, setProgress] = useState<Record<number, PoemProgress>>(() =>
    readStorage<Record<number, PoemProgress>>(STORAGE_KEY_PROGRESS, {}),
  );

  const [matches, setMatches] = useState<MatchRecord[]>(() =>
    readStorage<MatchRecord[]>(STORAGE_KEY_MATCHES, []),
  );

  const [studyLogs, setStudyLogs] = useState<Record<string, StudyLog>>(() =>
    readStorage<Record<string, StudyLog>>(STORAGE_KEY_LOGS, {}),
  );

  const [streakState, setStreakState] = useState<{ days: number; lastDate: string }>(() => {
    const saved = readStorage<{ days: number; lastDate: string }>(STORAGE_KEY_STREAK, {
      days: 1,
      lastDate: getTodayKey(),
    });
    const today = getTodayKey();
    const nextDays = computeNextStreak(saved.lastDate, saved.days, today);
    return { days: nextDays, lastDate: today };
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'night') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    writeStorage(STORAGE_KEY_SETTINGS, settings);
  }, [settings]);

  useEffect(() => {
    writeStorage(STORAGE_KEY_PROGRESS, progress);
  }, [progress]);

  useEffect(() => {
    writeStorage(STORAGE_KEY_MATCHES, matches);
  }, [matches]);

  useEffect(() => {
    writeStorage(STORAGE_KEY_LOGS, studyLogs);
  }, [studyLogs]);

  useEffect(() => {
    writeStorage(STORAGE_KEY_STREAK, streakState);
  }, [streakState]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        setPlayerId(currentUser.uid);
        try {
          const bundle = await loadUserBundle(currentUser.uid);
          const today = getTodayKey();
          if (bundle.profile) {
            profileExistsRef.current = true;
            const mergedSettings: UserSettings = {
              ...DEFAULT_SETTINGS,
              ...bundle.profile.settings,
              displayName:
                bundle.profile.displayName ||
                currentUser.displayName ||
                settings.displayName ||
                '歌人',
              avatarColor: bundle.profile.avatarColor || settings.avatarColor,
            };
            const nextDays = computeNextStreak(
              bundle.profile.lastActiveDate,
              bundle.profile.streakDays,
              today,
            );
            setSettings(mergedSettings);
            setStreakState({ days: nextDays, lastDate: today });
            setProgress((prev) => ({ ...prev, ...bundle.progress }));
            if (bundle.matches.length > 0) setMatches(bundle.matches);
            setStudyLogs((prev) => ({ ...prev, ...bundle.studyLogs }));

            if (bundle.profile.lastActiveDate !== today) {
              void upsertUserProfile(
                currentUser.uid,
                {
                  displayName: mergedSettings.displayName,
                  photoURL: currentUser.photoURL || '',
                  avatarColor: mergedSettings.avatarColor,
                  streakDays: nextDays,
                  lastActiveDate: today,
                  settings: mergedSettings,
                },
                false,
              );
            }
          } else {
            profileExistsRef.current = false;
            const initSettings: UserSettings = {
              ...settings,
              displayName: (currentUser.displayName || settings.displayName || '歌人').slice(0, 40),
            };
            setSettings(initSettings);
            await upsertUserProfile(
              currentUser.uid,
              {
                displayName: initSettings.displayName,
                photoURL: currentUser.photoURL || '',
                avatarColor: initSettings.avatarColor,
                streakDays: streakState.days,
                lastActiveDate: today,
                settings: initSettings,
              },
              true,
            );
            profileExistsRef.current = true;
          }
        } catch (err) {
          console.error('Failed loading user data:', err);
        }
      } else {
        profileExistsRef.current = false;
      }
      setAuthReady(true);
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(async () => {
    try {
      const signedIn = await signInWithGoogle();
      showToast(`${signedIn.displayName || '歌人'} としてログインしました`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ログインに失敗しました';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('ログインできませんでした。もう一度お試しください。');
      }
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    try {
      await signOutUser();
      showToast('ログアウトしました');
    } catch {
      showToast('ログアウト中にエラーが発生しました');
    }
  }, [showToast]);

  const navigate = useCallback(
    (view: AppView, opts?: { poemId?: number; battleMode?: 'solo' | 'team' }) => {
      if (opts?.poemId) setSelectedPoemId(opts.poemId);
      if (opts?.battleMode) setOnlineInitialMode(opts.battleMode);
      else if (view === 'team') setOnlineInitialMode('team');
      else if (view === 'online') setOnlineInitialMode('solo');
      setActiveView(view);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [],
  );

  const profileSyncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const updateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (user) {
          if (profileSyncTimer.current) clearTimeout(profileSyncTimer.current);
          profileSyncTimer.current = setTimeout(() => {
            void upsertUserProfile(
              user.uid,
              {
                displayName: (next.displayName || user.displayName || '歌人').slice(0, 40),
                photoURL: user.photoURL || '',
                avatarColor: next.avatarColor || '#1B4332',
                streakDays: streakState.days,
                lastActiveDate: getTodayKey(),
                settings: next,
              },
              !profileExistsRef.current,
            ).catch(console.error);
          }, 900);
        }
        return next;
      });
    },
    [user, streakState.days],
  );

  const bumpStudyLog = useCallback(
    (delta: Partial<Pick<StudyLog, 'studiedCount' | 'quizCount' | 'quizCorrect' | 'karutaTaken'>>) => {
      const today = getTodayKey();
      setStudyLogs((prev) => {
        const current: StudyLog = prev[today] || {
          dateKey: today,
          studiedCount: 0,
          quizCount: 0,
          quizCorrect: 0,
          karutaTaken: 0,
          updatedAt: new Date().toISOString(),
        };
        const updated: StudyLog = {
          ...current,
          studiedCount: current.studiedCount + (delta.studiedCount || 0),
          quizCount: current.quizCount + (delta.quizCount || 0),
          quizCorrect: current.quizCorrect + (delta.quizCorrect || 0),
          karutaTaken: current.karutaTaken + (delta.karutaTaken || 0),
          updatedAt: new Date().toISOString(),
        };
        if (user) {
          void saveStudyLogDoc(user.uid, updated).catch(console.error);
        }
        return { ...prev, [today]: updated };
      });
    },
    [user],
  );

  const toggleMemorized = useCallback(
    (poemId: number, value?: boolean) => {
      const nowIso = new Date().toISOString();
      setProgress((prev) => {
        const existing = prev[poemId];
        const nextMemorized = typeof value === 'boolean' ? value : !existing?.memorized;
        const updated: PoemProgress = {
          poemId,
          memorized: nextMemorized,
          favorite: existing?.favorite || false,
          correctCount: existing?.correctCount || 0,
          wrongCount: existing?.wrongCount || 0,
          lastStudiedAt: nowIso,
          lastCorrectAt: nextMemorized ? nowIso : existing?.lastCorrectAt,
          updatedAt: nowIso,
        };
        if (user) {
          void savePoemProgressDoc(user.uid, updated, !existing).catch(console.error);
        }
        return { ...prev, [poemId]: updated };
      });
      bumpStudyLog({ studiedCount: 1 });
    },
    [user, bumpStudyLog],
  );

  const toggleFavorite = useCallback(
    (poemId: number) => {
      const nowIso = new Date().toISOString();
      setProgress((prev) => {
        const existing = prev[poemId];
        const updated: PoemProgress = {
          poemId,
          memorized: existing?.memorized || false,
          favorite: !existing?.favorite,
          correctCount: existing?.correctCount || 0,
          wrongCount: existing?.wrongCount || 0,
          lastStudiedAt: nowIso,
          lastCorrectAt: existing?.lastCorrectAt,
          updatedAt: nowIso,
        };
        if (user) {
          void savePoemProgressDoc(user.uid, updated, !existing).catch(console.error);
        }
        return { ...prev, [poemId]: updated };
      });
    },
    [user],
  );

  const recordQuizAnswer = useCallback(
    (poemId: number, correct: boolean) => {
      const nowIso = new Date().toISOString();
      setProgress((prev) => {
        const existing = prev[poemId];
        const updated: PoemProgress = {
          poemId,
          memorized: existing?.memorized || false,
          favorite: existing?.favorite || false,
          correctCount: (existing?.correctCount || 0) + (correct ? 1 : 0),
          wrongCount: (existing?.wrongCount || 0) + (correct ? 0 : 1),
          lastStudiedAt: nowIso,
          lastCorrectAt: correct ? nowIso : existing?.lastCorrectAt,
          updatedAt: nowIso,
        };
        if (user) {
          void savePoemProgressDoc(user.uid, updated, !existing).catch(console.error);
        }
        return { ...prev, [poemId]: updated };
      });
      bumpStudyLog({ studiedCount: 1, quizCount: 1, quizCorrect: correct ? 1 : 0 });
    },
    [user, bumpStudyLog],
  );

  const recordKarutaTaken = useCallback(
    (poemId: number) => {
      recordQuizAnswer(poemId, true);
      bumpStudyLog({ karutaTaken: 1 });
    },
    [recordQuizAnswer, bumpStudyLog],
  );

  const recordMatch = useCallback(
    (match: Omit<MatchRecord, 'id' | 'playedAt'>) => {
      const item: MatchRecord = {
        ...match,
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        playedAt: new Date().toISOString(),
      };
      setMatches((prev) => [item, ...prev].slice(0, 50));
      if (user) {
        void saveMatchRecordDoc(user.uid, item).catch(console.error);
      }
    },
    [user],
  );

  const memorizedCount = useMemo(
    () => Object.values(progress).filter((p) => p.memorized).length,
    [progress],
  );

  const todayLog = useMemo<StudyLog>(() => {
    const today = getTodayKey();
    return (
      studyLogs[today] || {
        dateKey: today,
        studiedCount: 0,
        quizCount: 0,
        quizCorrect: 0,
        karutaTaken: 0,
        updatedAt: new Date().toISOString(),
      }
    );
  }, [studyLogs]);

  const value = useMemo<AppContextValue>(
    () => ({
      activeView,
      navigate,
      selectedPoemId,
      setSelectedPoemId,
      user,
      authReady,
      playerId,
      login,
      logout,
      settings,
      updateSettings,
      progress,
      toggleMemorized,
      toggleFavorite,
      recordQuizAnswer,
      recordKarutaTaken,
      matches,
      recordMatch,
      studyLogs,
      streakDays: streakState.days,
      memorizedCount,
      todayLog,
      toast,
      showToast,
      onlineInitialMode,
      setOnlineInitialMode,
    }),
    [
      activeView,
      navigate,
      selectedPoemId,
      user,
      authReady,
      playerId,
      login,
      logout,
      settings,
      updateSettings,
      progress,
      toggleMemorized,
      toggleFavorite,
      recordQuizAnswer,
      recordKarutaTaken,
      matches,
      recordMatch,
      studyLogs,
      streakState.days,
      memorizedCount,
      todayLog,
      toast,
      showToast,
      onlineInitialMode,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
