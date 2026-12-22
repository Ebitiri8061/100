import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { fileURLToPath } from 'url';
import { POEMS, shuffleArray } from './src/data/poems.ts';
import type {
  BattleRuleSet,
  NpcDifficulty,
  Poem,
  RoomBoardCard,
  RoomParticipant,
  RoomState,
  TeamId,
} from './src/types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const NPC_NAMES = ['霞', '葵', '楓', '凪', '篝', '栞', '紬', '蓮'];
const AVATAR_COLORS = ['#1B4332', '#9B2C2C', '#2B4C7E', '#8A6B2F', '#4A3F55', '#2F5D50'];

interface ManagedRoom {
  state: RoomState;
  deck: Poem[];
  nextRoundTimer: ReturnType<typeof setTimeout> | null;
  startTimer: ReturnType<typeof setTimeout> | null;
  gameEndTimer: ReturnType<typeof setTimeout> | null;
  npcTimers: ReturnType<typeof setTimeout>[];
  sockets: Map<string, WebSocket>; // playerId -> ws
  createdAt: number;
  lastActivityAt: number;
}

const rooms = new Map<string, ManagedRoom>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

function clearTimers(room: ManagedRoom) {
  if (room.nextRoundTimer) {
    clearTimeout(room.nextRoundTimer);
    room.nextRoundTimer = null;
  }
  if (room.startTimer) {
    clearTimeout(room.startTimer);
    room.startTimer = null;
  }
  if (room.gameEndTimer) {
    clearTimeout(room.gameEndTimer);
    room.gameEndTimer = null;
  }
  for (const t of room.npcTimers) clearTimeout(t);
  room.npcTimers = [];
}

function clearNpcTimers(room: ManagedRoom) {
  for (const t of room.npcTimers) clearTimeout(t);
  room.npcTimers = [];
}

function sanitizeName(raw: unknown, fallback = '歌人'): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  return (s || fallback).slice(0, 20);
}

function pushLog(room: ManagedRoom, text: string, kind: 'grab' | 'foul' | 'system', team?: TeamId) {
  room.state.recentLogs.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    kind,
    team,
  });
  if (room.state.recentLogs.length > 10) {
    room.state.recentLogs.length = 10;
  }
}

function recomputeTeamTotals(room: ManagedRoom) {
  const teamScores = { A: 0, B: 0 };
  const teamCards = { A: 0, B: 0 };
  for (const p of room.state.participants) {
    teamScores[p.team] += p.score;
    teamCards[p.team] += p.cardsTaken;
  }
  room.state.teamScores = teamScores;
  room.state.teamCards = teamCards;
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: ManagedRoom) {
  room.lastActivityAt = Date.now();
  const payload = JSON.stringify({ type: 'room:state', state: room.state });
  for (const ws of room.sockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

function autoAssignTeamForNewcomer(participants: RoomParticipant[]): TeamId {
  const countA = participants.filter((p) => p.team === 'A').length;
  const countB = participants.filter((p) => p.team === 'B').length;
  return countA <= countB ? 'A' : 'B';
}

function ensureHost(room: ManagedRoom) {
  const currentHost = room.state.participants.find((p) => p.id === room.state.hostId && !p.isNpc);
  if (currentHost && currentHost.connected) return;
  const nextHuman =
    room.state.participants.find((p) => !p.isNpc && p.connected) ||
    room.state.participants.find((p) => !p.isNpc);
  if (nextHuman) {
    for (const p of room.state.participants) {
      p.isHost = p.id === nextHuman.id;
    }
    room.state.hostId = nextHuman.id;
    pushLog(room, `${nextHuman.name} がホストになりました`, 'system');
  }
}

function buildBoardCards(targetPoem: Poem, pool: Poem[], boardSize = 12): RoomBoardCard[] {
  const distractors = shuffleArray(pool.filter((p) => p.id !== targetPoem.id)).slice(
    0,
    Math.max(0, boardSize - 1),
  );
  const selected = shuffleArray([targetPoem, ...distractors]);
  return selected.map((poem, position) => ({
    poemId: poem.id,
    shimoNoKu: poem.shimoNoKu,
    shimoNoKuKana: poem.shimoNoKuKana,
    kimariji: poem.kimariji,
    position,
    ownerId: null,
    ownerTeam: null,
    claimedAt: null,
  }));
}

function getNpcTiming(difficulty: NpcDifficulty, kimarijiLength: number): { delayMs: number; accuracy: number } {
  const lenOffset = (kimarijiLength - 1) * 140;
  switch (difficulty) {
    case 'beginner':
      return {
        delayMs: 2800 + Math.random() * 1900 + lenOffset,
        accuracy: 0.58,
      };
    case 'intermediate':
      return {
        delayMs: 1650 + Math.random() * 1250 + lenOffset * 0.85,
        accuracy: 0.78,
      };
    case 'advanced':
      return {
        delayMs: 920 + Math.random() * 780 + lenOffset * 0.65,
        accuracy: 0.91,
      };
    case 'master':
      return {
        delayMs: 420 + Math.random() * 480 + lenOffset * 0.45,
        accuracy: 0.97,
      };
  }
}

function finishMatch(room: ManagedRoom, reason: string) {
  if (room.state.status === 'finished') return;
  clearTimers(room);
  recomputeTeamTotals(room);
  room.state.status = 'finished';
  room.state.finishedAt = Date.now();
  room.state.endsAt = Date.now();

  if (room.state.mode === 'team') {
    if (room.state.teamScores.A > room.state.teamScores.B) {
      room.state.winnerTeam = 'A';
    } else if (room.state.teamScores.B > room.state.teamScores.A) {
      room.state.winnerTeam = 'B';
    } else {
      room.state.winnerTeam = 'DRAW';
    }
    const topPlayer = [...room.state.participants].sort(
      (a, b) => b.score - a.score || b.cardsTaken - a.cardsTaken,
    )[0];
    room.state.winnerPlayerId = topPlayer ? topPlayer.id : null;
  } else {
    const sorted = [...room.state.participants].sort(
      (a, b) => b.score - a.score || b.cardsTaken - a.cardsTaken,
    );
    if (sorted.length >= 2 && sorted[0].score === sorted[1].score && sorted[0].cardsTaken === sorted[1].cardsTaken) {
      room.state.winnerPlayerId = null;
      room.state.winnerTeam = 'DRAW';
    } else {
      room.state.winnerPlayerId = sorted[0]?.id ?? null;
      room.state.winnerTeam = null;
    }
  }

  pushLog(room, reason, 'system');
  broadcastRoom(room);
}

function scheduleNpcActions(room: ManagedRoom) {
  clearNpcTimers(room);
  const round = room.state.currentRound;
  if (!round || room.state.status !== 'playing' || round.phase !== 'reading') return;

  const npcs = room.state.participants.filter((p) => p.isNpc);
  for (const npc of npcs) {
    const diff: NpcDifficulty = npc.npcDifficulty || 'intermediate';
    const poem = POEMS.find((p) => p.id === round.poemId);
    const kLen = poem ? poem.kimarijiLength : 3;
    const { delayMs, accuracy } = getNpcTiming(diff, kLen);

    // Ensure NPC NEVER grabs before grabAllowedAt
    const minWait = Math.max(0, round.grabAllowedAt - Date.now());
    const scheduledWait = minWait + Math.max(120, Math.round(delayMs));

    const timer = setTimeout(() => {
      if (room.state.status !== 'playing') return;
      if (!room.state.currentRound || room.state.currentRound.roundNumber !== round.roundNumber) return;
      if (room.state.currentRound.phase !== 'reading') return;

      const lockUntil = room.state.foulLockUntil[npc.id] || 0;
      if (Date.now() < lockUntil) return;

      const isCorrect = Math.random() < accuracy;
      if (isCorrect) {
        processGrab(room, npc.id, round.poemId);
      } else {
        const wrongChoices = room.state.boardCards.filter(
          (c) => c.ownerId === null && c.poemId !== round.poemId,
        );
        if (wrongChoices.length > 0) {
          const picked = wrongChoices[Math.floor(Math.random() * wrongChoices.length)];
          processGrab(room, npc.id, picked.poemId);
        }
      }
    }, scheduledWait);

    room.npcTimers.push(timer);
  }
}

function startNextRound(room: ManagedRoom) {
  if (room.state.status !== 'playing') return;

  const prevNumber = room.state.currentRound?.roundNumber || 0;
  const nextNumber = prevNumber + 1;

  if (room.state.ruleSet === 'competitive' && nextNumber > room.state.totalRounds) {
    finishMatch(room, '規定の首数を読み終え、試合終了です。');
    return;
  }

  if (room.state.ruleSet === 'game' && room.state.endsAt && Date.now() >= room.state.endsAt) {
    finishMatch(room, '制限時間終了！結果を集計します。');
    return;
  }

  let poem = room.deck[nextNumber - 1];
  if (!poem) {
    // Replenish deck if timed game goes beyond pool
    const extra = shuffleArray(POEMS);
    room.deck.push(...extra);
    poem = room.deck[nextNumber - 1];
  }

  const now = Date.now();
  const readDelayMs = 1000; // Wait 1s before grabs unlock (never before reading begins)
  const boardCards = buildBoardCards(poem, POEMS, 12);

  room.state.boardCards = boardCards;
  room.state.currentRound = {
    roundNumber: nextNumber,
    totalRounds: room.state.ruleSet === 'competitive' ? room.state.totalRounds : 0,
    poemId: poem.id,
    kamiNoKu: poem.kamiNoKu,
    kamiNoKuKana: poem.kamiNoKuKana,
    shimoNoKuKana: poem.shimoNoKuKana,
    kimariji: poem.kimariji,
    readingText: poem.readingText,
    phase: 'reading',
    readStartAt: now,
    grabAllowedAt: now + readDelayMs,
    winnerId: null,
    winnerTeam: null,
    winnerName: null,
    pointsAwarded: 0,
    reactionMs: null,
    lastEventText: null,
  };

  broadcastRoom(room);
  scheduleNpcActions(room);
}

function processGrab(room: ManagedRoom, playerId: string, cardPoemId: number): { ok: boolean; error?: string } {
  if (room.state.status !== 'playing' || !room.state.currentRound) {
    return { ok: false, error: '試合中ではありません。' };
  }
  const round = room.state.currentRound;
  if (round.phase !== 'reading') {
    return { ok: false, error: 'この札はすでに確定しています。' };
  }

  const participant = room.state.participants.find((p) => p.id === playerId);
  if (!participant) {
    return { ok: false, error: '参加者が見つかりません。' };
  }

  const now = Date.now();
  if (now < round.grabAllowedAt) {
    return { ok: false, error: '読み上げ開始前に札を取ることはできません。' };
  }

  const lockUntil = room.state.foulLockUntil[playerId] || 0;
  if (now < lockUntil) {
    return { ok: false, error: 'お手つきペナルティ中です。' };
  }

  const card = room.state.boardCards.find((c) => c.poemId === cardPoemId);
  if (!card || card.ownerId !== null) {
    return { ok: false, error: 'すでに他のプレイヤーに取られた札です。' };
  }

  if (cardPoemId === round.poemId) {
    // Atomic claim!
    clearNpcTimers(room);
    card.ownerId = participant.id;
    card.ownerTeam = participant.team;
    card.claimedAt = now;

    const reactionMs = Math.max(80, now - round.grabAllowedAt);
    participant.cardsTaken += 1;
    participant.streak += 1;
    participant.maxStreak = Math.max(participant.maxStreak, participant.streak);
    participant.lastReactionMs = reactionMs;

    let awarded = 1;
    if (room.state.ruleSet === 'game') {
      const speedBonus = Math.max(0, Math.round((5000 - Math.min(5000, reactionMs)) / 50));
      const streakBonus = Math.min(60, (participant.streak - 1) * 15);
      awarded = 100 + speedBonus + streakBonus;
    }
    participant.score += awarded;

    recomputeTeamTotals(room);

    round.phase = 'resolved';
    round.winnerId = participant.id;
    round.winnerTeam = participant.team;
    round.winnerName = participant.name;
    round.pointsAwarded = awarded;
    round.reactionMs = reactionMs;
    round.lastEventText = `${participant.name} が先取！（${(reactionMs / 1000).toFixed(2)}秒 / +${awarded}点）`;

    pushLog(
      room,
      `${room.state.mode === 'team' ? `[チーム${participant.team}] ` : ''}${participant.name} が取得 (+${awarded}点)`,
      'grab',
      participant.team,
    );

    broadcastRoom(room);

    if (room.state.ruleSet === 'competitive' && round.roundNumber >= room.state.totalRounds) {
      room.nextRoundTimer = setTimeout(() => {
        finishMatch(room, '全首の読み上げが終了しました。');
      }, 2200);
    } else if (room.state.ruleSet === 'game' && room.state.endsAt && Date.now() >= room.state.endsAt) {
      room.nextRoundTimer = setTimeout(() => {
        finishMatch(room, '制限時間終了！');
      }, 1500);
    } else {
      room.nextRoundTimer = setTimeout(() => {
        startNextRound(room);
      }, 2300);
    }
    return { ok: true };
  }

  // Wrong grab (お手つき)
  participant.fouls += 1;
  participant.streak = 0;
  const penalty = room.state.ruleSet === 'competitive' ? 1 : 30;
  participant.score = Math.max(0, participant.score - penalty);
  room.state.foulLockUntil[playerId] = now + 2400;
  recomputeTeamTotals(room);

  pushLog(
    room,
    `${room.state.mode === 'team' ? `[チーム${participant.team}] ` : ''}${participant.name} お手つき (-${penalty}点)`,
    'foul',
    participant.team,
  );
  broadcastRoom(room);
  return { ok: false, error: 'お手つき！2.4秒間操作できません。' };
}

function handleMessage(
  ws: WebSocket,
  raw: string,
  meta: { roomCode: string | null; playerId: string | null },
) {
  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(raw);
  } catch {
    sendJson(ws, { type: 'error', message: '不正なメッセージ形式です。' });
    return;
  }

  const action = String(msg.type || '');

  if (action === 'room:create') {
    const playerId = String(msg.playerId || '').trim().slice(0, 80);
    if (!playerId) {
      sendJson(ws, { type: 'error', message: 'プレイヤーIDが必要です。' });
      return;
    }
    const mode: 'solo' | 'team' = msg.mode === 'team' ? 'team' : 'solo';
    const ruleSet: BattleRuleSet = msg.ruleSet === 'game' ? 'game' : 'competitive';
    const totalRounds = [10, 15, 20, 30, 50].includes(Number(msg.totalRounds))
      ? Number(msg.totalRounds)
      : 10;
    const gameDurationSec = [60, 90, 120, 180].includes(Number(msg.gameDurationSec))
      ? Number(msg.gameDurationSec)
      : 90;
    const code = generateRoomCode();
    const hostParticipant: RoomParticipant = {
      id: playerId,
      name: sanitizeName(msg.name, 'ホスト'),
      avatarColor: typeof msg.avatarColor === 'string' ? msg.avatarColor.slice(0, 20) : AVATAR_COLORS[0],
      photoURL: typeof msg.photoURL === 'string' ? msg.photoURL.slice(0, 400) : '',
      isHost: true,
      isNpc: false,
      ready: true,
      team: 'A',
      score: 0,
      cardsTaken: 0,
      fouls: 0,
      streak: 0,
      maxStreak: 0,
      connected: true,
    };

    const room: ManagedRoom = {
      state: {
        code,
        mode,
        ruleSet,
        status: 'lobby',
        hostId: playerId,
        maxPlayers: 4,
        totalRounds,
        gameDurationSec,
        endsAt: null,
        startedAt: null,
        finishedAt: null,
        countdownEndsAt: null,
        participants: [hostParticipant],
        boardCards: [],
        currentRound: null,
        teamScores: { A: 0, B: 0 },
        teamCards: { A: 0, B: 0 },
        winnerTeam: null,
        winnerPlayerId: null,
        recentLogs: [{ id: 'init', text: `ルーム ${code} を作成しました`, kind: 'system' }],
        foulLockUntil: {},
      },
      deck: [],
      nextRoundTimer: null,
      startTimer: null,
      gameEndTimer: null,
      npcTimers: [],
      sockets: new Map([[playerId, ws]]),
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
    };

    rooms.set(code, room);
    meta.roomCode = code;
    meta.playerId = playerId;
    sendJson(ws, { type: 'room:joined', code, playerId, state: room.state });
    return;
  }

  if (action === 'room:join') {
    const code = String(msg.code || '').trim().toUpperCase().slice(0, 6);
    const playerId = String(msg.playerId || '').trim().slice(0, 80);
    const room = rooms.get(code);
    if (!room) {
      sendJson(ws, { type: 'error', message: '指定されたルームコードが見つかりません。' });
      return;
    }

    const existing = room.state.participants.find((p) => p.id === playerId);
    if (existing) {
      // Reconnection!
      existing.connected = true;
      existing.name = sanitizeName(msg.name, existing.name);
      room.sockets.set(playerId, ws);
      meta.roomCode = code;
      meta.playerId = playerId;
      pushLog(room, `${existing.name} が再接続しました`, 'system', existing.team);
      sendJson(ws, { type: 'room:joined', code, playerId, state: room.state });
      broadcastRoom(room);
      return;
    }

    if (room.state.participants.length >= room.state.maxPlayers) {
      sendJson(ws, { type: 'error', message: 'ルームが満員（最大4人）のため参加できません。' });
      return;
    }
    if (room.state.status !== 'lobby') {
      sendJson(ws, { type: 'error', message: '試合がすでに進行中です。' });
      return;
    }

    const assignedTeam = autoAssignTeamForNewcomer(room.state.participants);
    const newcomer: RoomParticipant = {
      id: playerId,
      name: sanitizeName(msg.name, `歌人${room.state.participants.length + 1}`),
      avatarColor:
        typeof msg.avatarColor === 'string'
          ? msg.avatarColor.slice(0, 20)
          : AVATAR_COLORS[room.state.participants.length % AVATAR_COLORS.length],
      photoURL: typeof msg.photoURL === 'string' ? msg.photoURL.slice(0, 400) : '',
      isHost: false,
      isNpc: false,
      ready: false,
      team: assignedTeam,
      score: 0,
      cardsTaken: 0,
      fouls: 0,
      streak: 0,
      maxStreak: 0,
      connected: true,
    };

    room.state.participants.push(newcomer);
    room.sockets.set(playerId, ws);
    meta.roomCode = code;
    meta.playerId = playerId;
    pushLog(room, `${newcomer.name} が参加しました`, 'system', newcomer.team);
    sendJson(ws, { type: 'room:joined', code, playerId, state: room.state });
    broadcastRoom(room);
    return;
  }

  // Remaining actions require an active room & playerId
  if (!meta.roomCode || !meta.playerId) {
    sendJson(ws, { type: 'error', message: 'ルームに参加していません。' });
    return;
  }
  const room = rooms.get(meta.roomCode);
  if (!room) {
    sendJson(ws, { type: 'error', message: 'ルームが存在しません。' });
    return;
  }
  const player = room.state.participants.find((p) => p.id === meta.playerId);
  if (!player) {
    sendJson(ws, { type: 'error', message: '参加者情報が見つかりません。' });
    return;
  }

  if (action === 'room:leave') {
    room.sockets.delete(meta.playerId);
    if (room.state.status === 'lobby') {
      room.state.participants = room.state.participants.filter((p) => p.id !== meta.playerId);
      pushLog(room, `${player.name} が退出しました`, 'system');
    } else {
      player.connected = false;
      pushLog(room, `${player.name} が退出しました`, 'system', player.team);
    }
    meta.roomCode = null;
    meta.playerId = null;

    const humansLeft = room.state.participants.filter((p) => !p.isNpc && p.connected);
    if (humansLeft.length === 0) {
      clearTimers(room);
      rooms.delete(room.state.code);
      sendJson(ws, { type: 'room:left' });
      return;
    }
    ensureHost(room);
    broadcastRoom(room);
    sendJson(ws, { type: 'room:left' });
    return;
  }

  if (action === 'room:toggle_ready') {
    if (room.state.status !== 'lobby') return;
    player.ready = !player.ready;
    broadcastRoom(room);
    return;
  }

  if (action === 'room:set_mode') {
    if (!player.isHost || room.state.status !== 'lobby') return;
    if (msg.mode === 'solo' || msg.mode === 'team') room.state.mode = msg.mode;
    if (msg.ruleSet === 'competitive' || msg.ruleSet === 'game') room.state.ruleSet = msg.ruleSet;
    if ([10, 15, 20, 30, 50].includes(Number(msg.totalRounds))) {
      room.state.totalRounds = Number(msg.totalRounds);
    }
    if ([60, 90, 120, 180].includes(Number(msg.gameDurationSec))) {
      room.state.gameDurationSec = Number(msg.gameDurationSec);
    }
    broadcastRoom(room);
    return;
  }

  if (action === 'room:assign_team') {
    if (room.state.status !== 'lobby') return;
    const targetId = String(msg.targetId || player.id);
    const team: TeamId = msg.team === 'B' ? 'B' : 'A';
    // Non-host can switch only themselves
    if (!player.isHost && targetId !== player.id) return;
    const target = room.state.participants.find((p) => p.id === targetId);
    if (!target) return;
    target.team = team;
    pushLog(room, `${target.name} をチーム${team}に移動しました`, 'system', team);
    broadcastRoom(room);
    return;
  }

  if (action === 'room:auto_balance') {
    if (!player.isHost || room.state.status !== 'lobby') return;
    const shuffled = shuffleArray(room.state.participants);
    shuffled.forEach((p, idx) => {
      p.team = idx % 2 === 0 ? 'A' : 'B';
    });
    pushLog(room, '自動チーム分けを行いました', 'system');
    broadcastRoom(room);
    return;
  }

  if (action === 'room:add_npc') {
    if (!player.isHost || room.state.status !== 'lobby') return;
    if (room.state.participants.length >= room.state.maxPlayers) {
      sendJson(ws, { type: 'error', message: '参加枠が満員です（最大4人）。' });
      return;
    }
    const diff: NpcDifficulty = ['beginner', 'intermediate', 'advanced', 'master'].includes(
      String(msg.difficulty),
    )
      ? (String(msg.difficulty) as NpcDifficulty)
      : 'intermediate';
    const requestedTeam: TeamId =
      msg.team === 'A' || msg.team === 'B'
        ? msg.team
        : autoAssignTeamForNewcomer(room.state.participants);
    const usedNames = new Set(room.state.participants.map((p) => p.name));
    const npcBaseName = NPC_NAMES.find((n) => !usedNames.has(`NPC・${n}`)) || '影';
    const npc: RoomParticipant = {
      id: `npc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `NPC・${npcBaseName}`,
      avatarColor: requestedTeam === 'A' ? '#1B4332' : '#9B2C2C',
      isHost: false,
      isNpc: true,
      npcDifficulty: diff,
      ready: true,
      team: requestedTeam,
      score: 0,
      cardsTaken: 0,
      fouls: 0,
      streak: 0,
      maxStreak: 0,
      connected: true,
    };
    room.state.participants.push(npc);
    pushLog(room, `${npc.name} を追加しました`, 'system', npc.team);
    broadcastRoom(room);
    return;
  }

  if (action === 'room:set_npc_difficulty') {
    if (!player.isHost || room.state.status !== 'lobby') return;
    const npcId = String(msg.targetId || '');
    const npc = room.state.participants.find((p) => p.id === npcId && p.isNpc);
    if (!npc) return;
    if (['beginner', 'intermediate', 'advanced', 'master'].includes(String(msg.difficulty))) {
      npc.npcDifficulty = String(msg.difficulty) as NpcDifficulty;
      broadcastRoom(room);
    }
    return;
  }

  if (action === 'room:remove_npc') {
    if (!player.isHost || room.state.status !== 'lobby') return;
    const npcId = String(msg.targetId || '');
    const target = room.state.participants.find((p) => p.id === npcId && p.isNpc);
    if (!target) return;
    room.state.participants = room.state.participants.filter((p) => p.id !== npcId);
    pushLog(room, `${target.name} を外しました`, 'system');
    broadcastRoom(room);
    return;
  }

  if (action === 'room:start') {
    if (!player.isHost || room.state.status !== 'lobby') return;
    if (room.state.participants.length < 2) {
      sendJson(ws, { type: 'error', message: '2人以上の参加者（またはNPC）が必要です。' });
      return;
    }
    if (room.state.mode === 'team') {
      const aCount = room.state.participants.filter((p) => p.team === 'A').length;
      const bCount = room.state.participants.filter((p) => p.team === 'B').length;
      if (aCount === 0 || bCount === 0) {
        sendJson(ws, { type: 'error', message: 'チームA・チームBそれぞれに1人以上配置してください。' });
        return;
      }
    }

    // Reset scores
    for (const p of room.state.participants) {
      p.score = 0;
      p.cardsTaken = 0;
      p.fouls = 0;
      p.streak = 0;
      p.maxStreak = 0;
    }
    room.state.teamScores = { A: 0, B: 0 };
    room.state.teamCards = { A: 0, B: 0 };
    room.state.winnerTeam = null;
    room.state.winnerPlayerId = null;
    room.state.foulLockUntil = {};
    room.state.currentRound = null;
    room.state.boardCards = [];
    room.deck = shuffleArray(POEMS);

    const now = Date.now();
    room.state.status = 'starting';
    room.state.countdownEndsAt = now + 3000;
    pushLog(room, 'まもなく試合を開始します！', 'system');
    broadcastRoom(room);

    room.startTimer = setTimeout(() => {
      const startNow = Date.now();
      room.state.status = 'playing';
      room.state.startedAt = startNow;
      room.state.countdownEndsAt = null;
      if (room.state.ruleSet === 'game') {
        room.state.endsAt = startNow + room.state.gameDurationSec * 1000;
        room.gameEndTimer = setTimeout(() => {
          finishMatch(room, '制限時間終了！結果を集計します。');
        }, room.state.gameDurationSec * 1000);
      } else {
        room.state.endsAt = null;
      }
      startNextRound(room);
    }, 3000);
    return;
  }

  if (action === 'game:grab') {
    const poemId = Number(msg.poemId);
    const result = processGrab(room, player.id, poemId);
    if (!result.ok && result.error) {
      sendJson(ws, { type: 'grab:rejected', message: result.error });
    }
    return;
  }

  if (action === 'room:rematch') {
    if (!player.isHost) return;
    clearTimers(room);
    for (const p of room.state.participants) {
      p.score = 0;
      p.cardsTaken = 0;
      p.fouls = 0;
      p.streak = 0;
      p.maxStreak = 0;
      p.ready = p.isHost || p.isNpc;
    }
    room.state.status = 'lobby';
    room.state.currentRound = null;
    room.state.boardCards = [];
    room.state.teamScores = { A: 0, B: 0 };
    room.state.teamCards = { A: 0, B: 0 };
    room.state.winnerTeam = null;
    room.state.winnerPlayerId = null;
    room.state.startedAt = null;
    room.state.finishedAt = null;
    room.state.endsAt = null;
    room.state.foulLockUntil = {};
    pushLog(room, 'ロビーに戻りました。再戦の準備ができます。', 'system');
    broadcastRoom(room);
    return;
  }
}

// Cleanup stale idle rooms every 10 minutes
setInterval(() => {
  const cutoff = Date.now() - 1000 * 60 * 60 * 2;
  for (const [code, room] of rooms.entries()) {
    if (room.lastActivityAt < cutoff) {
      clearTimers(room);
      rooms.delete(code);
    }
  }
}, 1000 * 60 * 10);

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, poems: POEMS.length, activeRooms: rooms.size });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ ok: false, message: 'ルームが見つかりません。' });
      return;
    }
    res.json({
      ok: true,
      code: room.state.code,
      mode: room.state.mode,
      ruleSet: room.state.ruleSet,
      status: room.state.status,
      participantCount: room.state.participants.length,
      maxPlayers: room.state.maxPlayers,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const meta: { roomCode: string | null; playerId: string | null } = {
      roomCode: null,
      playerId: null,
    };

    ws.on('message', (data) => {
      handleMessage(ws, data.toString(), meta);
    });

    ws.on('close', () => {
      if (!meta.roomCode || !meta.playerId) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      if (room.sockets.get(meta.playerId) === ws) {
        room.sockets.delete(meta.playerId);
      }
      const p = room.state.participants.find((item) => item.id === meta.playerId);
      if (p) {
        p.connected = false;
        ensureHost(room);
        pushLog(room, `${p.name} の接続が切れました（再接続待機中）`, 'system', p.team);
        broadcastRoom(room);
      }
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Hyakkaku server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
