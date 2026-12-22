import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Copy,
  Crown,
  LogOut,
  Plus,
  RefreshCw,
  Shuffle,
  Trash2,
  Trophy,
  Users,
  Volume2,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { KarutaCard } from '../components/KarutaCard';
import { playSfx, speakJapanese, stopSpeech } from '../lib/audio';
import type { BattleRuleSet, NpcDifficulty, RoomState, TeamId } from '../types';

const TEAM_BANNER_IMG = '/src/assets/images/team_battle_byobu_1797894539975.jpg';
const SESSION_ROOM_KEY = 'hyakkaku_last_room_code';

const DIFF_LABELS: Record<NpcDifficulty, string> = {
  beginner: '初級',
  intermediate: '中級',
  advanced: '上級',
  master: '達人',
};

export function OnlineBattleView() {
  const {
    playerId,
    settings,
    user,
    onlineInitialMode,
    showToast,
    recordMatch,
    recordKarutaTaken,
  } = useApp();

  const [wsConnected, setWsConnected] = useState(false);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Entry form state
  const [createMode, setCreateMode] = useState<'solo' | 'team'>(onlineInitialMode);
  const [createRuleSet, setCreateRuleSet] = useState<BattleRuleSet>('competitive');
  const [createRounds, setCreateRounds] = useState(10);
  const [createDuration, setCreateDuration] = useState(90);
  const [joinCode, setJoinCode] = useState('');
  const [npcAddDiff, setNpcAddDiff] = useState<NpcDifficulty>('intermediate');
  const [npcAddTeam, setNpcAddTeam] = useState<TeamId>('B');

  // Dynamic ticks
  const [nowMs, setNowMs] = useState(() => Date.now());

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSpokenRoundRef = useRef<string>('');
  const savedFinishedAtRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    setCreateMode(onlineInitialMode);
  }, [onlineInitialMode]);

  const send = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    showToast('サーバーへ接続中です。少しお待ちください。');
    return false;
  }, [showToast]);

  const connectWs = useCallback(() => {
    if (!mountedRef.current) return;
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      if (!mountedRef.current) {
        ws.close();
        return;
      }
      setWsConnected(true);
      setErrorMsg(null);
      const savedCode = sessionStorage.getItem(SESSION_ROOM_KEY);
      if (savedCode) {
        ws.send(
          JSON.stringify({
            type: 'room:join',
            code: savedCode,
            playerId,
            name: settings.displayName || '歌人',
            avatarColor: settings.avatarColor,
            photoURL: user?.photoURL || '',
          }),
        );
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.type === 'room:joined') {
          setRoom(msg.state as RoomState);
          sessionStorage.setItem(SESSION_ROOM_KEY, String(msg.code));
          setErrorMsg(null);
        } else if (msg.type === 'room:state') {
          setRoom(msg.state as RoomState);
        } else if (msg.type === 'room:left') {
          setRoom(null);
          sessionStorage.removeItem(SESSION_ROOM_KEY);
          stopSpeech();
        } else if (msg.type === 'grab:rejected') {
          showToast(String(msg.message || '操作できませんでした'));
          playSfx('foul', settings.soundEffects, settings.volume);
        } else if (msg.type === 'error') {
          setErrorMsg(String(msg.message || 'エラーが発生しました'));
          showToast(String(msg.message || 'エラーが発生しました'));
          if (String(msg.message || '').includes('見つかりません')) {
            sessionStorage.removeItem(SESSION_ROOM_KEY);
          }
        }
      } catch {
        // ignore malformed message
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
      wsRef.current = null;
      if (mountedRef.current) {
        reconnectTimerRef.current = setTimeout(connectWs, 2000);
      }
    };
  }, [playerId, settings.avatarColor, settings.displayName, settings.soundEffects, settings.volume, showToast, user?.photoURL]);

  useEffect(() => {
    mountedRef.current = true;
    connectWs();
    return () => {
      mountedRef.current = false;
      stopSpeech();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Clock tick for countdowns, round timer, and foul lockouts
  useEffect(() => {
    if (!room || (room.status !== 'playing' && room.status !== 'starting')) return;
    const id = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(id);
  }, [room]);

  // Trigger speech reading when a new round starts
  useEffect(() => {
    if (!room || room.status !== 'playing' || !room.currentRound) return;
    const key = `${room.code}:${room.startedAt}:${room.currentRound.roundNumber}`;
    if (room.currentRound.phase === 'reading' && lastSpokenRoundRef.current !== key) {
      lastSpokenRoundRef.current = key;
      speakJapanese(room.currentRound.kamiNoKuKana.replace(/\s+/g, '、'), {
        volume: settings.volume,
        rate: settings.speechRate,
      });
    }
    if (room.currentRound.phase === 'resolved' && room.currentRound.winnerId === playerId) {
      playSfx('correct', settings.soundEffects, settings.volume);
      recordKarutaTaken(room.currentRound.poemId);
    }
  }, [room, playerId, settings.volume, settings.speechRate, settings.soundEffects, recordKarutaTaken]);

  // Save finished match record once
  useEffect(() => {
    if (!room || room.status !== 'finished' || !room.finishedAt) return;
    if (savedFinishedAtRef.current === room.finishedAt) return;
    savedFinishedAtRef.current = room.finishedAt;

    playSfx('victory', settings.soundEffects, settings.volume);
    const me = room.participants.find((p) => p.id === playerId);
    if (!me) return;

    const elapsed = Math.max(1, Math.round(((room.finishedAt || Date.now()) - (room.startedAt || Date.now())) / 1000));
    if (room.mode === 'team') {
      const oppTeam: TeamId = me.team === 'A' ? 'B' : 'A';
      recordMatch({
        mode: 'online-team',
        ruleSet: room.ruleSet,
        won: room.winnerTeam === me.team,
        isDraw: room.winnerTeam === 'DRAW',
        teamId: me.team,
        teamScore: room.teamScores[me.team],
        opponentScore: room.teamScores[oppTeam],
        playerScore: me.score,
        cardsTaken: me.cardsTaken,
        fouls: me.fouls,
        maxStreak: me.maxStreak,
        participantCount: room.participants.length,
        durationSec: elapsed,
      });
    } else {
      recordMatch({
        mode: 'online-solo',
        ruleSet: room.ruleSet,
        won: room.winnerPlayerId === playerId,
        isDraw: room.winnerTeam === 'DRAW',
        playerScore: me.score,
        cardsTaken: me.cardsTaken,
        fouls: me.fouls,
        maxStreak: me.maxStreak,
        participantCount: room.participants.length,
        durationSec: elapsed,
      });
    }
  }, [room, playerId, recordMatch, settings.soundEffects, settings.volume]);

  const handleCreateRoom = () => {
    send({
      type: 'room:create',
      playerId,
      name: settings.displayName || '歌人',
      avatarColor: settings.avatarColor,
      photoURL: user?.photoURL || '',
      mode: createMode,
      ruleSet: createRuleSet,
      totalRounds: createRounds,
      gameDurationSec: createDuration,
    });
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length < 4) {
      setErrorMsg('ルームコードを入力してください。');
      return;
    }
    send({
      type: 'room:join',
      code: cleaned,
      playerId,
      name: settings.displayName || '歌人',
      avatarColor: settings.avatarColor,
      photoURL: user?.photoURL || '',
    });
  };

  const copyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    showToast(`ルームコード「${room.code}」をコピーしました`);
  };

  // --- Not in a room yet ---
  if (!room) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-6">
        <div className="relative rounded-2xl overflow-hidden border border-[#DDD5C5] dark:border-[#2A3830] min-h-[168px] flex items-end p-6">
          <img
            src={TEAM_BANNER_IMG}
            alt="緑と茜の屏風"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101914]/88 via-[#101914]/45 to-transparent" />
          <div className="relative text-[#FAF7F0]">
            <h1 className="font-mincho text-2xl sm:text-3xl font-bold">
              オンライン対戦（個人戦・2対2チーム戦）
            </h1>
            <p className="text-sm text-[#E5E0D5] mt-1">
              最大4人でリアルタイム対戦。札の取得と勝敗判定はサーバー側で厳密に確定します。
            </p>
          </div>
        </div>

        {!wsConnected && (
          <div className="rounded-lg bg-[#FDF3DC] dark:bg-[#2F2817] border border-[#E5C97B]/60 px-4 py-3 text-xs text-[#6B531B] dark:text-[#F0DC9E]">
            リアルタイムサーバーに接続しています…
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg bg-[#FBECEC] dark:bg-[#3A2020] border border-[#9B2C2C]/40 px-4 py-3 text-sm text-[#9B2C2C] dark:text-[#F09A9A]">
            {errorMsg}
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Create room */}
          <div className="lg:col-span-7 bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-6 space-y-5">
            <h2 className="font-mincho text-xl font-bold">ルームを作成する</h2>

            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setCreateMode('team')}
                className={[
                  'p-4 rounded-xl border text-left cursor-pointer transition-colors',
                  createMode === 'team'
                    ? 'border-[#9B2C2C] bg-[#FBECEC] dark:bg-[#351F1F]'
                    : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                ].join(' ')}
              >
                <p className="font-mincho font-bold text-base flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#9B2C2C] dark:text-[#E58A8A]" />
                  2対2 チーム戦
                </p>
                <p className="text-xs text-[#5E6862] dark:text-[#A4B0A9] mt-1">
                  チームA vs チームB。合計ポイントで勝敗決定
                </p>
              </button>
              <button
                type="button"
                onClick={() => setCreateMode('solo')}
                className={[
                  'p-4 rounded-xl border text-left cursor-pointer transition-colors',
                  createMode === 'solo'
                    ? 'border-[#1B4332] bg-[#E8F0EB] dark:bg-[#1E3328]'
                    : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                ].join(' ')}
              >
                <p className="font-mincho font-bold text-base flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#1B4332] dark:text-[#8CC6A7]" />
                  個人戦（2〜4人）
                </p>
                <p className="text-xs text-[#5E6862] dark:text-[#A4B0A9] mt-1">
                  各自が札を奪い合いリアルタイム順位を競う
                </p>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EAE2D3] dark:border-[#2A3830]">
              <span className="text-sm font-semibold">対戦形式</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCreateRuleSet('competitive')}
                  className={[
                    'px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer',
                    createRuleSet === 'competitive'
                      ? 'bg-[#1B4332] text-white border-[#1B4332]'
                      : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                  ].join(' ')}
                >
                  本格競技
                </button>
                <button
                  type="button"
                  onClick={() => setCreateRuleSet('game')}
                  className={[
                    'px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer',
                    createRuleSet === 'game'
                      ? 'bg-[#1B4332] text-white border-[#1B4332]'
                      : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                  ].join(' ')}
                >
                  ゲームモード
                </button>
              </div>
            </div>

            {createRuleSet === 'competitive' ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-semibold">出題首数</span>
                <div className="flex gap-2">
                  {[10, 15, 20, 30].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCreateRounds(n)}
                      className={[
                        'px-3 py-1.5 rounded-lg font-mono-num text-xs font-semibold border cursor-pointer',
                        createRounds === n
                          ? 'bg-[#1B4332] text-white border-[#1B4332]'
                          : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                      ].join(' ')}
                    >
                      {n}首
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-semibold">制限時間</span>
                <div className="flex gap-2">
                  {[60, 90, 120, 180].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setCreateDuration(s)}
                      className={[
                        'px-3 py-1.5 rounded-lg font-mono-num text-xs font-semibold border cursor-pointer',
                        createDuration === s
                          ? 'bg-[#1B4332] text-white border-[#1B4332]'
                          : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                      ].join(' ')}
                    >
                      {s}秒
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={!wsConnected}
              onClick={handleCreateRoom}
              className="w-full py-3 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-semibold hover:bg-[#143326] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {createMode === 'team' ? '2対2 チーム戦ルームを作成' : '個人戦ルームを作成'}
            </button>
          </div>

          {/* Join room */}
          <form
            onSubmit={handleJoinRoom}
            className="lg:col-span-5 bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-6 flex flex-col justify-between gap-5"
          >
            <div className="space-y-4">
              <h2 className="font-mincho text-xl font-bold">コードで参加する</h2>
              <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9] leading-relaxed">
                友達から共有された6桁のルームコードを入力して同じ試合へ参加できます（最大4人）。
              </p>
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="例：ABC234"
                className="w-full px-4 py-3 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] bg-[#FAF7F0] dark:bg-[#131B17] font-mono-num text-xl font-bold tracking-[0.25em] text-center uppercase focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <button
              type="submit"
              disabled={!wsConnected}
              className="w-full py-3 rounded-lg border-2 border-[#1B4332] text-[#1B4332] dark:text-[#8CC6A7] dark:border-[#5E9E7B] text-sm font-semibold hover:bg-[#1B4332] hover:text-[#FAF7F0] transition-colors disabled:opacity-50 cursor-pointer"
            >
              ルームに参加する
            </button>
          </form>
        </div>
      </div>
    );
  }

  const me = room.participants.find((p) => p.id === playerId);
  const isHost = room.hostId === playerId;
  const teamAMembers = room.participants.filter((p) => p.team === 'A');
  const teamBMembers = room.participants.filter((p) => p.team === 'B');

  // --- LOBBY ---
  if (room.status === 'lobby') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-6">
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">
              {room.mode === 'team' ? '2対2 チーム戦' : '個人戦'} ·{' '}
              {room.ruleSet === 'competitive'
                ? `本格競技（${room.totalRounds}首）`
                : `ゲームモード（${room.gameDurationSec}秒）`}{' '}
              · {room.participants.length} / {room.maxPlayers}人
            </p>
            <div className="flex items-center gap-3 mt-1">
              <span className="font-mono-num text-3xl sm:text-4xl font-bold tracking-[0.2em] text-[#1B4332] dark:text-[#8CC6A7]">
                {room.code}
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="px-3 py-1.5 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] text-xs font-medium flex items-center gap-1 cursor-pointer hover:border-[#B08D3A]"
              >
                <Copy className="w-3.5 h-3.5" />
                コピー
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isHost && (
              <button
                type="button"
                onClick={() => send({ type: 'room:toggle_ready' })}
                className={[
                  'px-4 py-2 rounded-lg text-sm font-semibold border cursor-pointer',
                  me?.ready
                    ? 'bg-[#1B4332] text-white border-[#1B4332]'
                    : 'border-[#1B4332] text-[#1B4332] dark:text-[#8CC6A7]',
                ].join(' ')}
              >
                {me?.ready ? '準備完了 ✓' : '準備完了にする'}
              </button>
            )}
            <button
              type="button"
              onClick={() => send({ type: 'room:leave' })}
              className="px-4 py-2 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] text-sm font-medium flex items-center gap-1.5 cursor-pointer hover:border-[#9B2C2C] hover:text-[#9B2C2C]"
            >
              <LogOut className="w-4 h-4" />
              退出
            </button>
          </div>
        </div>

        {/* Host settings bar */}
        {isHost && (
          <div className="bg-[#F4EFE4] dark:bg-[#151E1A] border border-[#E2D9C7] dark:border-[#2A3830] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => send({ type: 'room:set_mode', mode: room.mode === 'team' ? 'solo' : 'team' })}
                className="px-3 py-1.5 rounded-lg bg-[#FFFDF8] dark:bg-[#1F2B25] border border-[#DDD5C5] dark:border-[#2E3E36] text-xs font-semibold cursor-pointer"
              >
                切替：{room.mode === 'team' ? '2対2チーム戦' : '個人戦'}
              </button>
              <button
                type="button"
                onClick={() =>
                  send({
                    type: 'room:set_mode',
                    ruleSet: room.ruleSet === 'competitive' ? 'game' : 'competitive',
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-[#FFFDF8] dark:bg-[#1F2B25] border border-[#DDD5C5] dark:border-[#2E3E36] text-xs font-semibold cursor-pointer"
              >
                形式：{room.ruleSet === 'competitive' ? '本格競技' : 'ゲームモード'}
              </button>
              {room.mode === 'team' && (
                <button
                  type="button"
                  onClick={() => send({ type: 'room:auto_balance' })}
                  className="px-3 py-1.5 rounded-lg bg-[#FFFDF8] dark:bg-[#1F2B25] border border-[#B08D3A] text-xs font-semibold text-[#8A6B2F] dark:text-[#E5C97B] flex items-center gap-1 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  自動チーム分け
                </button>
              )}
            </div>

            {room.participants.length < room.maxPlayers && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={npcAddDiff}
                  onChange={(e) => setNpcAddDiff(e.target.value as NpcDifficulty)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] bg-[#FFFDF8] dark:bg-[#1F2B25] text-xs"
                >
                  {(['beginner', 'intermediate', 'advanced', 'master'] as NpcDifficulty[]).map((d) => (
                    <option key={d} value={d}>
                      NPC {DIFF_LABELS[d]}
                    </option>
                  ))}
                </select>
                {room.mode === 'team' && (
                  <select
                    value={npcAddTeam}
                    onChange={(e) => setNpcAddTeam(e.target.value as TeamId)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] bg-[#FFFDF8] dark:bg-[#1F2B25] text-xs"
                  >
                    <option value="A">チームA</option>
                    <option value="B">チームB</option>
                  </select>
                )}
                <button
                  type="button"
                  onClick={() =>
                    send({ type: 'room:add_npc', difficulty: npcAddDiff, team: npcAddTeam })
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  NPC追加
                </button>
              </div>
            )}
          </div>
        )}

        {/* Team rosters or solo list */}
        {room.mode === 'team' ? (
          <div className="grid md:grid-cols-2 gap-5">
            {(['A', 'B'] as TeamId[]).map((tId) => {
              const members = tId === 'A' ? teamAMembers : teamBMembers;
              const isA = tId === 'A';
              return (
                <div
                  key={tId}
                  className={[
                    'rounded-2xl border p-5 space-y-3',
                    isA
                      ? 'bg-[#E8F0EB]/60 dark:bg-[#182920] border-[#1B4332]/40'
                      : 'bg-[#FBECEC]/60 dark:bg-[#2E1B1B] border-[#9B2C2C]/40',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between">
                    <h2
                      className={[
                        'font-mincho text-xl font-bold',
                        isA ? 'text-[#1B4332] dark:text-[#8CC6A7]' : 'text-[#9B2C2C] dark:text-[#E58A8A]',
                      ].join(' ')}
                    >
                      チーム{tId}（{isA ? '松' : '茜'}）
                    </h2>
                    <span className="font-mono-num text-xs text-[#5E6862] dark:text-[#A4B0A9]">
                      {members.length} / 2
                    </span>
                  </div>

                  <div className="space-y-2">
                    {members.map((p) => (
                      <div
                        key={p.id}
                        className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl px-4 py-3 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                            style={{ backgroundColor: isA ? '#1B4332' : '#9B2C2C' }}
                          >
                            {p.isNpc ? <Bot className="w-4 h-4" /> : p.name.slice(0, 1)}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate flex items-center gap-1">
                              {p.isHost && <Crown className="w-3.5 h-3.5 text-[#B08D3A]" />}
                              {p.name}
                              {p.isNpc && p.npcDifficulty && (
                                <span className="text-xs font-normal text-[#6B6355]">
                                  ({DIFF_LABELS[p.npcDifficulty]})
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#6B6355] dark:text-[#9CA8A0]">
                              {p.connected ? (p.ready ? '準備完了' : '待機中') : '切断中'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {(isHost || p.id === playerId) && (
                            <button
                              type="button"
                              onClick={() =>
                                send({
                                  type: 'room:assign_team',
                                  targetId: p.id,
                                  team: tId === 'A' ? 'B' : 'A',
                                })
                              }
                              className="px-2.5 py-1 rounded border border-[#DDD5C5] dark:border-[#2E3E36] text-[11px] cursor-pointer hover:border-[#B08D3A]"
                            >
                              {tId === 'A' ? 'Bへ移動' : 'Aへ移動'}
                            </button>
                          )}
                          {isHost && p.isNpc && (
                            <button
                              type="button"
                              onClick={() => send({ type: 'room:remove_npc', targetId: p.id })}
                              className="p-1.5 text-[#9B2C2C] cursor-pointer"
                              aria-label="NPC削除"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {members.length === 0 && (
                      <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0] py-4 text-center">
                        メンバーがまだいません
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {room.participants.map((p) => (
              <div
                key={p.id}
                className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl px-4 py-3.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0"
                    style={{ backgroundColor: p.avatarColor || '#1B4332' }}
                  >
                    {p.isNpc ? <Bot className="w-4 h-4" /> : p.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate flex items-center gap-1">
                      {p.isHost && <Crown className="w-3.5 h-3.5 text-[#B08D3A]" />}
                      {p.name}
                      {p.isNpc && p.npcDifficulty && ` (${DIFF_LABELS[p.npcDifficulty]})`}
                    </p>
                    <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                      {p.connected ? (p.ready ? '準備完了' : '待機中') : '切断中'}
                    </p>
                  </div>
                </div>
                {isHost && p.isNpc && (
                  <button
                    type="button"
                    onClick={() => send({ type: 'room:remove_npc', targetId: p.id })}
                    className="p-1.5 text-[#9B2C2C] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {isHost && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => send({ type: 'room:start' })}
              className="px-10 py-3.5 rounded-xl bg-[#1B4332] text-[#FAF7F0] text-base font-bold hover:bg-[#143326] transition-colors cursor-pointer"
            >
              試合を開始する
            </button>
          </div>
        )}
      </div>
    );
  }

  // --- STARTING COUNTDOWN ---
  if (room.status === 'starting') {
    const secs = Math.max(1, Math.ceil(((room.countdownEndsAt || nowMs) - nowMs) / 1000));
    return (
      <div className="max-w-3xl mx-auto px-4 pt-20 text-center space-y-4">
        <p className="text-sm font-semibold tracking-widest text-[#B08D3A]">
          {room.mode === 'team' ? '2対2 チーム戦 開始' : '個人戦 開始'}
        </p>
        <p className="font-mono-num text-8xl font-bold text-[#1B4332] dark:text-[#8CC6A7]">
          {secs}
        </p>
        <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9]">
          読み上げ開始前に札を取ることはできません
        </p>
      </div>
    );
  }

  // --- FINISHED ---
  if (room.status === 'finished') {
    const sorted = [...room.participants].sort((a, b) => b.score - a.score || b.cardsTaken - a.cardsTaken);
    const resultTitle =
      room.mode === 'team'
        ? room.winnerTeam === 'DRAW'
          ? '引き分け'
          : `チーム${room.winnerTeam} 勝利！`
        : room.winnerTeam === 'DRAW'
          ? '引き分け'
          : `${sorted[0]?.name || ''} の勝利！`;

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14">
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] karuta-frame-gold rounded-2xl p-8 space-y-6 text-center">
          <Trophy className="w-10 h-10 mx-auto text-[#B08D3A]" />
          <div>
            <p className="text-xs tracking-widest text-[#B08D3A] font-semibold">最終結果</p>
            <h1 className="font-mincho text-3xl sm:text-4xl font-bold mt-1">{resultTitle}</h1>
          </div>

          {room.mode === 'team' && (
            <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
              <div className="rounded-xl p-5 bg-[#E8F0EB] dark:bg-[#1B3328] border border-[#1B4332]/30">
                <p className="text-xs font-bold text-[#1B4332] dark:text-[#8CC6A7]">チームA（松）</p>
                <p className="font-mono-num text-4xl font-bold text-[#1B4332] dark:text-[#F3EFE6] mt-1">
                  {room.teamScores.A}
                </p>
                <p className="text-xs text-[#5E6862] dark:text-[#A4B0A9] mt-1">
                  取得 {room.teamCards.A}枚
                </p>
              </div>
              <div className="rounded-xl p-5 bg-[#FBECEC] dark:bg-[#3A2020] border border-[#9B2C2C]/30">
                <p className="text-xs font-bold text-[#9B2C2C] dark:text-[#E58A8A]">チームB（茜）</p>
                <p className="font-mono-num text-4xl font-bold text-[#9B2C2C] dark:text-[#F3EFE6] mt-1">
                  {room.teamScores.B}
                </p>
                <p className="text-xs text-[#5E6862] dark:text-[#A4B0A9] mt-1">
                  取得 {room.teamCards.B}枚
                </p>
              </div>
            </div>
          )}

          <div className="divide-y divide-[#EAE2D3] dark:divide-[#2A3830] border border-[#EAE2D3] dark:border-[#2A3830] rounded-xl text-left">
            {sorted.map((p, idx) => (
              <div key={p.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-3">
                  <span className="font-mono-num font-bold text-[#B08D3A]">{idx + 1}位</span>
                  <span
                    className={[
                      'font-semibold',
                      p.team === 'A'
                        ? 'text-[#1B4332] dark:text-[#8CC6A7]'
                        : 'text-[#9B2C2C] dark:text-[#E58A8A]',
                    ].join(' ')}
                  >
                    {room.mode === 'team' ? `[チーム${p.team}] ` : ''}
                    {p.name}
                  </span>
                </div>
                <span className="font-mono-num text-xs">
                  {p.score}点 · 取得{p.cardsTaken}枚 · お手つき{p.fouls} · 最大連続{p.maxStreak}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {isHost && (
              <button
                type="button"
                onClick={() => {
                  savedFinishedAtRef.current = null;
                  send({ type: 'room:rematch' });
                }}
                className="px-6 py-2.5 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                ロビーへ戻って再戦
              </button>
            )}
            <button
              type="button"
              onClick={() => send({ type: 'room:leave' })}
              className="px-6 py-2.5 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] text-sm font-medium cursor-pointer"
            >
              退出する
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- PLAYING ---
  const round = room.currentRound;
  const grabUnlocked = round ? nowMs >= round.grabAllowedAt && round.phase === 'reading' : false;
  const myLockUntil = room.foulLockUntil[playerId] || 0;
  const isFoulLocked = nowMs < myLockUntil;
  const gameSecsLeft = room.endsAt ? Math.max(0, Math.ceil((room.endsAt - nowMs) / 1000)) : null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-24 md:pb-14 space-y-4">
      {/* Arena HUD */}
      {room.mode === 'team' ? (
        <div className="grid md:grid-cols-3 gap-3 items-stretch">
          {/* Team A */}
          <div className="rounded-xl p-4 bg-[#E8F0EB] dark:bg-[#192E23] border border-[#1B4332]/40 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1B4332] dark:text-[#8CC6A7]">
                チームA（松）
              </span>
              <span className="font-mono-num text-3xl font-bold text-[#1B4332] dark:text-[#F3EFE6]">
                {room.teamScores.A}
              </span>
            </div>
            <div className="mt-2 space-y-1 text-xs">
              {teamAMembers.map((p) => (
                <div key={p.id} className="flex justify-between gap-2">
                  <span className="truncate font-medium">
                    {p.name}
                    {!p.connected ? ' (切断)' : ''}
                  </span>
                  <span className="font-mono-num shrink-0">
                    {p.score}点 · {p.cardsTaken}枚
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Center info */}
          <div className="rounded-xl p-4 bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] flex flex-col items-center justify-center text-center gap-1">
            <p className="font-mono-num text-xs text-[#6B6355] dark:text-[#9CA8A0]">
              ルーム {room.code} ·{' '}
              {room.ruleSet === 'competitive'
                ? `第 ${round?.roundNumber || 1} / ${room.totalRounds} 首`
                : `残り ${gameSecsLeft ?? 0} 秒`}
            </p>
            <p className="text-sm font-semibold text-[#1C2420] dark:text-[#F3EFE6]">
              {isFoulLocked
                ? `お手つきペナルティ (${((myLockUntil - nowMs) / 1000).toFixed(1)}秒)`
                : round?.phase === 'resolved'
                  ? round.lastEventText
                  : grabUnlocked
                    ? '札を取ってください！'
                    : '読み上げ中…'}
            </p>
            {round && (
              <button
                type="button"
                onClick={() =>
                  speakJapanese(round.kamiNoKuKana.replace(/\s+/g, '、'), {
                    volume: settings.volume,
                    rate: settings.speechRate,
                  })
                }
                className="text-xs text-[#1B4332] dark:text-[#8CC6A7] flex items-center gap-1 cursor-pointer mt-0.5"
              >
                <Volume2 className="w-3.5 h-3.5" />
                読み直し
              </button>
            )}
          </div>

          {/* Team B */}
          <div className="rounded-xl p-4 bg-[#FBECEC] dark:bg-[#331E1E] border border-[#9B2C2C]/40 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#9B2C2C] dark:text-[#E58A8A]">
                チームB（茜）
              </span>
              <span className="font-mono-num text-3xl font-bold text-[#9B2C2C] dark:text-[#F3EFE6]">
                {room.teamScores.B}
              </span>
            </div>
            <div className="mt-2 space-y-1 text-xs">
              {teamBMembers.map((p) => (
                <div key={p.id} className="flex justify-between gap-2">
                  <span className="truncate font-medium">
                    {p.name}
                    {!p.connected ? ' (切断)' : ''}
                  </span>
                  <span className="font-mono-num shrink-0">
                    {p.score}点 · {p.cardsTaken}枚
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-4 text-xs">
            {[...room.participants]
              .sort((a, b) => b.score - a.score)
              .map((p, idx) => (
                <div key={p.id} className="flex items-center gap-2">
                  <span className="font-mono-num font-bold text-[#B08D3A]">{idx + 1}位</span>
                  <span className="font-semibold">{p.name}</span>
                  <span className="font-mono-num">{p.score}点 ({p.cardsTaken}枚)</span>
                </div>
              ))}
          </div>
          <div className="font-mono-num text-sm font-bold text-[#1B4332] dark:text-[#8CC6A7]">
            {room.ruleSet === 'competitive'
              ? `第 ${round?.roundNumber || 1} / ${room.totalRounds} 首`
              : `残り ${gameSecsLeft ?? 0} 秒`}
          </div>
        </div>
      )}

      {/* Reading Banner */}
      <div className="bg-[#1B4332] text-[#FAF7F0] rounded-2xl px-6 py-4 text-center space-y-1">
        <p className="font-mincho text-xl sm:text-3xl font-bold tracking-wide">
          {round ? round.kamiNoKu : ''}
        </p>
        {round?.phase === 'resolved' && round.lastEventText && (
          <p className="text-xs font-semibold text-[#E5C97B]">{round.lastEventText}</p>
        )}
      </div>

      {/* Board */}
      <div className="washi-surface border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-4 sm:p-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
          {room.boardCards.map((card) => {
            const owner = card.ownerId
              ? room.participants.find((p) => p.id === card.ownerId)
              : null;
            return (
              <KarutaCard
                key={card.poemId}
                poemId={card.poemId}
                shimoNoKuKana={card.shimoNoKuKana}
                vertical={settings.verticalCardText}
                claimedBy={owner?.name || null}
                claimedTeam={card.ownerTeam}
                disabled={isFoulLocked || (!grabUnlocked && !owner)}
                compact
                onClick={() => send({ type: 'game:grab', poemId: card.poemId })}
              />
            );
          })}
        </div>
      </div>

      {/* Live Feed */}
      {room.recentLogs.length > 0 && (
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl px-4 py-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#5E6862] dark:text-[#A4B0A9]">
          {room.recentLogs.slice(0, 4).map((log) => (
            <span
              key={log.id}
              className={
                log.kind === 'foul'
                  ? 'text-[#9B2C2C] dark:text-[#E58A8A]'
                  : log.team === 'B'
                    ? 'text-[#9B2C2C] dark:text-[#E58A8A]'
                    : log.team === 'A'
                      ? 'text-[#1B4332] dark:text-[#8CC6A7]'
                      : ''
              }
            >
              {log.text}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
