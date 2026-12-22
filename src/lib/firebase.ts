import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { MatchRecord, PoemProgress, StudyLog, UserSettings } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export { onAuthStateChanged };
export type { User };

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

export function getTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function loadUserBundle(uid: string): Promise<{
  profile: {
    displayName: string;
    photoURL: string;
    avatarColor: string;
    streakDays: number;
    lastActiveDate: string;
    settings: Partial<UserSettings>;
  } | null;
  progress: Record<number, PoemProgress>;
  matches: MatchRecord[];
  studyLogs: Record<string, StudyLog>;
}> {
  const profilePath = `users/${uid}`;
  let profileData = null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const data = snap.data();
      profileData = {
        displayName: String(data.displayName || '').slice(0, 40),
        photoURL: String(data.photoURL || '').slice(0, 500),
        avatarColor: String(data.avatarColor || '#1B4332').slice(0, 20),
        streakDays: Number(data.streakDays || 1),
        lastActiveDate: String(data.lastActiveDate || getTodayKey()),
        settings: (data.settings as Partial<UserSettings>) || {},
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  const progressMap: Record<number, PoemProgress> = {};
  const progressPath = `users/${uid}/progress`;
  try {
    const q = query(
      collection(db, 'users', uid, 'progress'),
      where('ownerId', '==', uid),
      limit(120),
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const pid = Number(d.poemId);
      if (pid >= 1 && pid <= 100) {
        progressMap[pid] = {
          poemId: pid,
          memorized: Boolean(d.memorized),
          favorite: Boolean(d.favorite),
          correctCount: Number(d.correctCount || 0),
          wrongCount: Number(d.wrongCount || 0),
          lastStudiedAt: d.lastStudiedAt ? String(d.lastStudiedAt) : undefined,
          lastCorrectAt: d.lastCorrectAt ? String(d.lastCorrectAt) : undefined,
          updatedAt: new Date().toISOString(),
        };
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, progressPath);
  }

  const matches: MatchRecord[] = [];
  const matchesPath = `users/${uid}/matches`;
  try {
    const q = query(
      collection(db, 'users', uid, 'matches'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      matches.push({
        id: docSnap.id,
        mode: d.mode,
        ruleSet: d.ruleSet,
        won: Boolean(d.won),
        isDraw: Boolean(d.isDraw),
        teamId: d.teamId,
        teamScore: d.teamScore,
        opponentScore: d.opponentScore,
        playerScore: Number(d.playerScore || 0),
        cardsTaken: Number(d.cardsTaken || 0),
        fouls: Number(d.fouls || 0),
        maxStreak: Number(d.maxStreak || 0),
        participantCount: Number(d.participantCount || 1),
        durationSec: Number(d.durationSec || 0),
        playedAt: String(d.playedAt || new Date().toISOString()),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, matchesPath);
  }

  const studyLogs: Record<string, StudyLog> = {};
  const logsPath = `users/${uid}/studyLogs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'studyLogs'),
      where('ownerId', '==', uid),
      limit(60),
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const key = String(d.dateKey);
      studyLogs[key] = {
        dateKey: key,
        studiedCount: Number(d.studiedCount || 0),
        quizCount: Number(d.quizCount || 0),
        quizCorrect: Number(d.quizCorrect || 0),
        karutaTaken: Number(d.karutaTaken || 0),
        updatedAt: new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, logsPath);
  }

  return { profile: profileData, progress: progressMap, matches, studyLogs };
}

export async function upsertUserProfile(
  uid: string,
  payload: {
    displayName: string;
    photoURL: string;
    avatarColor: string;
    streakDays: number;
    lastActiveDate: string;
    settings: UserSettings;
  },
  isNew: boolean,
) {
  const path = `users/${uid}`;
  const cleanSettings: UserSettings = {
    volume: Math.max(0, Math.min(1, Number(payload.settings.volume ?? 0.9))),
    speechRate: Math.max(0.5, Math.min(2, Number(payload.settings.speechRate ?? 1.0))),
    soundEffects: Boolean(payload.settings.soundEffects),
    animations: Boolean(payload.settings.animations),
    theme: payload.settings.theme === 'night' ? 'night' : 'washi',
    verticalCardText: Boolean(payload.settings.verticalCardText),
    showKimarijiHint: Boolean(payload.settings.showKimarijiHint),
    displayName: (payload.settings.displayName || payload.displayName || '歌人').slice(0, 40),
    avatarColor: (payload.settings.avatarColor || payload.avatarColor || '#1B4332').slice(0, 20),
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'users', uid), {
        ownerId: uid,
        displayName: (payload.displayName || '歌人').slice(0, 40),
        photoURL: (payload.photoURL || '').slice(0, 500),
        avatarColor: (payload.avatarColor || '#1B4332').slice(0, 20),
        streakDays: Math.max(0, Math.min(10000, Math.round(payload.streakDays))),
        lastActiveDate: payload.lastActiveDate,
        settings: cleanSettings,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid), {
        displayName: (payload.displayName || '歌人').slice(0, 40),
        photoURL: (payload.photoURL || '').slice(0, 500),
        avatarColor: (payload.avatarColor || '#1B4332').slice(0, 20),
        streakDays: Math.max(0, Math.min(10000, Math.round(payload.streakDays))),
        lastActiveDate: payload.lastActiveDate,
        settings: cleanSettings,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function savePoemProgressDoc(uid: string, item: PoemProgress, isNew: boolean) {
  const path = `users/${uid}/progress/${item.poemId}`;
  const baseData: Record<string, unknown> = {
    ownerId: uid,
    poemId: item.poemId,
    memorized: Boolean(item.memorized),
    favorite: Boolean(item.favorite),
    correctCount: Math.max(0, Math.min(100000, Math.round(item.correctCount))),
    wrongCount: Math.max(0, Math.min(100000, Math.round(item.wrongCount))),
    updatedAt: serverTimestamp(),
  };
  if (item.lastStudiedAt) baseData.lastStudiedAt = item.lastStudiedAt.slice(0, 40);
  if (item.lastCorrectAt) baseData.lastCorrectAt = item.lastCorrectAt.slice(0, 40);

  try {
    if (isNew) {
      await setDoc(doc(db, 'users', uid, 'progress', String(item.poemId)), baseData);
    } else {
      const updateData = { ...baseData };
      delete updateData.ownerId;
      delete updateData.poemId;
      await updateDoc(doc(db, 'users', uid, 'progress', String(item.poemId)), updateData);
    }
  } catch {
    // Fallback to setDoc if doc didn't exist yet on cloud
    try {
      await setDoc(doc(db, 'users', uid, 'progress', String(item.poemId)), baseData);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function saveMatchRecordDoc(uid: string, match: MatchRecord) {
  const safeId = match.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || `m_${Date.now()}`;
  const path = `users/${uid}/matches/${safeId}`;
  const data: Record<string, unknown> = {
    ownerId: uid,
    mode: match.mode,
    ruleSet: match.ruleSet,
    won: Boolean(match.won),
    isDraw: Boolean(match.isDraw),
    playerScore: Math.max(0, Math.min(100000, Math.round(match.playerScore))),
    cardsTaken: Math.max(0, Math.min(500, Math.round(match.cardsTaken))),
    fouls: Math.max(0, Math.min(500, Math.round(match.fouls))),
    maxStreak: Math.max(0, Math.min(500, Math.round(match.maxStreak))),
    participantCount: Math.max(1, Math.min(4, Math.round(match.participantCount))),
    durationSec: Math.max(0, Math.min(7200, Math.round(match.durationSec))),
    playedAt: match.playedAt.slice(0, 40),
    createdAt: serverTimestamp(),
  };
  if (match.teamId === 'A' || match.teamId === 'B') data.teamId = match.teamId;
  if (typeof match.teamScore === 'number') {
    data.teamScore = Math.max(0, Math.min(100000, Math.round(match.teamScore)));
  }
  if (typeof match.opponentScore === 'number') {
    data.opponentScore = Math.max(0, Math.min(100000, Math.round(match.opponentScore)));
  }

  try {
    await setDoc(doc(db, 'users', uid, 'matches', safeId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveStudyLogDoc(uid: string, log: StudyLog) {
  const path = `users/${uid}/studyLogs/${log.dateKey}`;
  const data = {
    ownerId: uid,
    dateKey: log.dateKey,
    studiedCount: Math.max(0, Math.min(10000, Math.round(log.studiedCount))),
    quizCount: Math.max(0, Math.min(10000, Math.round(log.quizCount))),
    quizCorrect: Math.max(0, Math.min(10000, Math.round(log.quizCorrect))),
    karutaTaken: Math.max(0, Math.min(10000, Math.round(log.karutaTaken))),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'studyLogs', log.dateKey), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
