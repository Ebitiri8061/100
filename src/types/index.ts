export interface Poem {
  id: number;
  author: string;
  authorKana: string;
  kamiNoKu: string;
  kamiNoKuKana: string;
  /** Phonetic reading used for standard karuta kimariji matching */
  kamiNoKuMatch: string;
  shimoNoKu: string;
  shimoNoKuKana: string;
  kimariji: string;
  kimarijiLength: 1 | 2 | 3 | 4 | 5 | 6;
  translation: string;
  commentary: string;
  readingText: string;
}

export interface PoemProgress {
  poemId: number;
  memorized: boolean;
  favorite: boolean;
  correctCount: number;
  wrongCount: number;
  lastStudiedAt?: string;
  lastCorrectAt?: string;
  updatedAt: string;
}

export type QuizMode =
  | 'kami-to-shimo'
  | 'shimo-to-kami'
  | 'author'
  | 'kimariji'
  | 'random-100';

export type BattleRuleSet = 'competitive' | 'game';
export type TeamId = 'A' | 'B';
export type NpcDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'master';

export type MatchMode =
  | 'practice'
  | 'npc-solo'
  | 'npc-team'
  | 'online-solo'
  | 'online-team';

export interface MatchRecord {
  id: string;
  mode: MatchMode;
  ruleSet: BattleRuleSet;
  won: boolean;
  isDraw: boolean;
  teamId?: TeamId;
  teamScore?: number;
  opponentScore?: number;
  playerScore: number;
  cardsTaken: number;
  fouls: number;
  maxStreak: number;
  participantCount: number;
  durationSec: number;
  playedAt: string;
}

export interface StudyLog {
  dateKey: string;
  studiedCount: number;
  quizCount: number;
  quizCorrect: number;
  karutaTaken: number;
  updatedAt: string;
}

export interface UserSettings {
  volume: number; // 0..1
  speechRate: number; // 0.6..1.6
  soundEffects: boolean;
  animations: boolean;
  theme: 'washi' | 'night';
  verticalCardText: boolean;
  showKimarijiHint: boolean;
  displayName: string;
  avatarColor: string;
}

export interface UserProfileData {
  displayName: string;
  photoURL: string;
  avatarColor: string;
  streakDays: number;
  lastActiveDate: string;
  settings: UserSettings;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomParticipant {
  id: string;
  name: string;
  avatarColor: string;
  photoURL?: string;
  isHost: boolean;
  isNpc: boolean;
  npcDifficulty?: NpcDifficulty;
  ready: boolean;
  team: TeamId;
  score: number;
  cardsTaken: number;
  fouls: number;
  streak: number;
  maxStreak: number;
  connected: boolean;
  lastReactionMs?: number;
}

export interface RoomBoardCard {
  poemId: number;
  shimoNoKuKana: string;
  shimoNoKu: string;
  kimariji: string;
  position: number;
  ownerId: string | null; // null = active on board
  ownerTeam: TeamId | null;
  claimedAt: number | null;
}

export interface RoomRoundInfo {
  roundNumber: number;
  totalRounds: number;
  poemId: number;
  kamiNoKu: string;
  kamiNoKuKana: string;
  shimoNoKuKana: string;
  kimariji: string;
  readingText: string;
  phase: 'countdown' | 'reading' | 'resolved' | 'intermission';
  readStartAt: number; // server timestamp ms when reading starts
  grabAllowedAt: number; // server timestamp ms when grabs become valid
  winnerId: string | null;
  winnerTeam: TeamId | null;
  winnerName: string | null;
  pointsAwarded: number;
  reactionMs: number | null;
  lastEventText: string | null;
}

export interface RoomState {
  code: string;
  mode: 'solo' | 'team';
  ruleSet: BattleRuleSet;
  status: 'lobby' | 'starting' | 'playing' | 'finished';
  hostId: string;
  maxPlayers: number;
  totalRounds: number;
  gameDurationSec: number;
  endsAt: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  countdownEndsAt: number | null;
  participants: RoomParticipant[];
  boardCards: RoomBoardCard[];
  currentRound: RoomRoundInfo | null;
  teamScores: { A: number; B: number };
  teamCards: { A: number; B: number };
  winnerTeam: TeamId | 'DRAW' | null;
  winnerPlayerId: string | null;
  recentLogs: { id: string; text: string; team?: TeamId; kind: 'grab' | 'foul' | 'system' }[];
  foulLockUntil: Record<string, number>;
}

export type AppView =
  | 'home'
  | 'memorize'
  | 'quiz'
  | 'kimariji'
  | 'practice'
  | 'npc'
  | 'online'
  | 'team'
  | 'weak'
  | 'records'
  | 'list'
  | 'settings';
