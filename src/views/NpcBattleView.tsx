import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, RotateCcw, Trophy, Users, Volume2 } from 'lucide-react';
import { POEMS, shuffleArray } from '../data/poems';
import { useApp } from '../contexts/AppContext';
import { KarutaCard } from '../components/KarutaCard';
import { playSfx, speakJapanese, stopSpeech } from '../lib/audio';
import type { BattleRuleSet, NpcDifficulty, Poem, TeamId } from '../types';

const TEAM_BANNER_IMG = '/src/assets/images/team_battle_byobu_1797894539975.jpg';

const DIFF_LABELS: Record<NpcDifficulty, string> = {
  beginner: '初級',
  intermediate: '中級',
  advanced: '上級',
  master: '達人',
};

const DIFF_DESC: Record<NpcDifficulty, string> = {
  beginner: '反応ゆっくり・お手つき多め',
  intermediate: '標準的な速さと正確さ',
  advanced: '決まり字で素早く正確に取得',
  master: '達人級の反射神経（ほぼノーミス）',
};

interface Participant {
  id: string;
  name: string;
  isNpc: boolean;
  difficulty?: NpcDifficulty;
  team: TeamId;
  score: number;
  cardsTaken: number;
  fouls: number;
  streak: number;
  maxStreak: number;
}

function getNpcProfile(diff: NpcDifficulty, kLen: number) {
  const offset = (kLen - 1) * 140;
  switch (diff) {
    case 'beginner':
      return { delayMs: 2700 + Math.random() * 1900 + offset, accuracy: 0.58 };
    case 'intermediate':
      return { delayMs: 1600 + Math.random() * 1200 + offset * 0.85, accuracy: 0.78 };
    case 'advanced':
      return { delayMs: 900 + Math.random() * 750 + offset * 0.65, accuracy: 0.91 };
    case 'master':
      return { delayMs: 420 + Math.random() * 480 + offset * 0.45, accuracy: 0.97 };
  }
}

export function NpcBattleView() {
  const { settings, recordMatch, recordKarutaTaken } = useApp();

  const [battleFormat, setBattleFormat] = useState<'solo' | 'team'>('team');
  const [ruleSet, setRuleSet] = useState<BattleRuleSet>('competitive');
  const [totalRounds, setTotalRounds] = useState(10);
  const [durationSec, setDurationSec] = useState(90);

  // NPC configs
  const [allyDiff, setAllyDiff] = useState<NpcDifficulty>('intermediate');
  const [enemy1Diff, setEnemy1Diff] = useState<NpcDifficulty>('intermediate');
  const [enemy2Diff, setEnemy2Diff] = useState<NpcDifficulty>('beginner');

  const [phase, setPhase] = useState<'setup' | 'countdown' | 'playing' | 'result'>('setup');
  const [countdown, setCountdown] = useState(3);
  const [timeLeft, setTimeLeft] = useState(90);
  const [roundNum, setRoundNum] = useState(0);
  const [target, setTarget] = useState<Poem | null>(null);
  const [board, setBoard] = useState<Poem[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [canGrab, setCanGrab] = useState(false);
  const [roundWinner, setRoundWinner] = useState<{ id: string; name: string; team: TeamId; pts: number; sec: number } | null>(null);
  const [foulLockUntil, setFoulLockUntil] = useState<Record<string, number>>({});
  const [wrongCardId, setWrongCardId] = useState<number | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string>('');

  const deckRef = useRef<Poem[]>([]);
  const roundResolvedRef = useRef(false);
  const grabAllowedAtRef = useRef(0);
  const npcTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const roundTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const matchStartedAtRef = useRef(0);
  const participantsRef = useRef<Participant[]>([]);
  const phaseRef = useRef(phase);

  participantsRef.current = participants;
  phaseRef.current = phase;

  const clearAllTimers = () => {
    stopSpeech();
    for (const t of npcTimersRef.current) clearTimeout(t);
    npcTimersRef.current = [];
    if (roundTimerRef.current) clearTimeout(roundTimerRef.current);
    if (readTimerRef.current) clearTimeout(readTimerRef.current);
  };

  useEffect(() => {
    return clearAllTimers;
  }, []);

  const finishMatch = useCallback(() => {
    if (phaseRef.current === 'result') return;
    clearAllTimers();
    setPhase('result');
    playSfx('victory', settings.soundEffects, settings.volume);

    const list = participantsRef.current;
    const me = list.find((p) => p.id === 'me');
    if (!me) return;

    const elapsed = Math.max(1, Math.round((Date.now() - matchStartedAtRef.current) / 1000));
    if (battleFormat === 'team') {
      const aScore = list.filter((p) => p.team === 'A').reduce((acc, p) => acc + p.score, 0);
      const bScore = list.filter((p) => p.team === 'B').reduce((acc, p) => acc + p.score, 0);
      recordMatch({
        mode: 'npc-team',
        ruleSet,
        won: aScore > bScore,
        isDraw: aScore === bScore,
        teamId: 'A',
        teamScore: aScore,
        opponentScore: bScore,
        playerScore: me.score,
        cardsTaken: me.cardsTaken,
        fouls: me.fouls,
        maxStreak: me.maxStreak,
        participantCount: 4,
        durationSec: elapsed,
      });
    } else {
      const sorted = [...list].sort((a, b) => b.score - a.score);
      const isDraw = sorted.length >= 2 && sorted[0].score === sorted[1].score;
      recordMatch({
        mode: 'npc-solo',
        ruleSet,
        won: !isDraw && sorted[0].id === 'me',
        isDraw,
        playerScore: me.score,
        cardsTaken: me.cardsTaken,
        fouls: me.fouls,
        maxStreak: me.maxStreak,
        participantCount: list.length,
        durationSec: elapsed,
      });
    }
  }, [battleFormat, recordMatch, ruleSet, settings.soundEffects, settings.volume]);

  const claimCard = useCallback(
    (playerId: string, cardPoem: Poem, currentTarget: Poem, currentBoard: Poem[]) => {
      if (roundResolvedRef.current || phaseRef.current !== 'playing') return;
      const now = Date.now();
      if (now < grabAllowedAtRef.current) {
        if (playerId === 'me') {
          setBannerMsg('読み上げ開始前に札を取ることはできません。');
          playSfx('foul', settings.soundEffects, settings.volume);
        }
        return;
      }

      if (cardPoem.id === currentTarget.id) {
        roundResolvedRef.current = true;
        for (const t of npcTimersRef.current) clearTimeout(t);
        npcTimersRef.current = [];

        const reactionMs = Math.max(90, now - grabAllowedAtRef.current);
        let winnerSnap: Participant | null = null;
        let awarded = 1;

        setParticipants((prev) =>
          prev.map((p) => {
            if (p.id !== playerId) return { ...p, streak: 0 };
            const nextStreak = p.streak + 1;
            if (ruleSet === 'game') {
              const speedBonus = Math.max(0, Math.round((5000 - Math.min(5000, reactionMs)) / 50));
              const streakBonus = Math.min(60, (nextStreak - 1) * 15);
              awarded = 100 + speedBonus + streakBonus;
            }
            const updated: Participant = {
              ...p,
              score: p.score + awarded,
              cardsTaken: p.cardsTaken + 1,
              streak: nextStreak,
              maxStreak: Math.max(p.maxStreak, nextStreak),
            };
            winnerSnap = updated;
            return updated;
          }),
        );

        if (playerId === 'me') {
          recordKarutaTaken(currentTarget.id);
        }
        playSfx(playerId === 'me' ? 'correct' : 'grab', settings.soundEffects, settings.volume);

        const found = participantsRef.current.find((p) => p.id === playerId) || winnerSnap;
        const wName = found ? found.name : '';
        const wTeam: TeamId = found ? found.team : 'A';
        setRoundWinner({
          id: playerId,
          name: wName,
          team: wTeam,
          pts: awarded,
          sec: reactionMs / 1000,
        });
        setBannerMsg(`${wName} が取得！（${(reactionMs / 1000).toFixed(2)}秒 / +${awarded}点）`);

        roundTimerRef.current = setTimeout(() => {
          setRoundNum((prevRound) => {
            if (ruleSet === 'competitive' && prevRound >= totalRounds) {
              finishMatch();
              return prevRound;
            }
            return prevRound + 1;
          });
        }, 2000);
      } else {
        // Foul (お手つき)
        const penalty = ruleSet === 'competitive' ? 1 : 30;
        setParticipants((prev) =>
          prev.map((p) =>
            p.id === playerId
              ? {
                  ...p,
                  fouls: p.fouls + 1,
                  streak: 0,
                  score: Math.max(0, p.score - penalty),
                }
              : p,
          ),
        );
        setFoulLockUntil((prev) => ({ ...prev, [playerId]: now + 2200 }));
        if (playerId === 'me') {
          setWrongCardId(cardPoem.id);
          setTimeout(() => setWrongCardId(null), 500);
          playSfx('foul', settings.soundEffects, settings.volume);
          setBannerMsg(`お手つき！（-${penalty}点・2.2秒間操作不可）`);
        } else {
          const npcName = participantsRef.current.find((p) => p.id === playerId)?.name || 'NPC';
          setBannerMsg(`${npcName} がお手つき！（-${penalty}点）`);
          void currentBoard;
        }
      }
    },
    [finishMatch, recordKarutaTaken, ruleSet, settings.soundEffects, settings.volume, totalRounds],
  );

  // Deal a new round whenever roundNum increments during playing
  useEffect(() => {
    if (phase !== 'playing' || roundNum === 0) return;
    roundResolvedRef.current = false;
    setRoundWinner(null);
    setCanGrab(false);

    if (roundNum > deckRef.current.length) {
      deckRef.current = [...deckRef.current, ...shuffleArray(POEMS)];
    }
    const poem = deckRef.current[roundNum - 1];
    const distractors = shuffleArray(POEMS.filter((p) => p.id !== poem.id)).slice(0, 11);
    const nextBoard = shuffleArray([poem, ...distractors]);

    setTarget(poem);
    setBoard(nextBoard);
    setBannerMsg(`第${roundNum}首を読み上げています…`);

    const readDelay = 950;
    grabAllowedAtRef.current = Date.now() + readDelay;

    speakJapanese(poem.kamiNoKuKana.replace(/\s+/g, '、'), {
      volume: settings.volume,
      rate: settings.speechRate,
    });

    readTimerRef.current = setTimeout(() => {
      setCanGrab(true);
      setBannerMsg('札を取ってください！');
    }, readDelay);

    // Schedule NPC actions strictly AFTER grabAllowedAtRef
    for (const t of npcTimersRef.current) clearTimeout(t);
    npcTimersRef.current = [];
    for (const p of participantsRef.current) {
      if (!p.isNpc) continue;
      const { delayMs, accuracy } = getNpcProfile(p.difficulty || 'intermediate', poem.kimarijiLength);
      const t = setTimeout(() => {
        if (roundResolvedRef.current || phaseRef.current !== 'playing') return;
        const ok = Math.random() < accuracy;
        if (ok) {
          claimCard(p.id, poem, poem, nextBoard);
        } else {
          const wrongs = nextBoard.filter((b) => b.id !== poem.id);
          const pick = wrongs[Math.floor(Math.random() * wrongs.length)];
          if (pick) claimCard(p.id, pick, poem, nextBoard);
        }
      }, readDelay + Math.round(delayMs));
      npcTimersRef.current.push(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, roundNum]);

  // Countdown for game mode
  useEffect(() => {
    if (phase !== 'playing' || ruleSet !== 'game') return;
    const id = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase, ruleSet]);

  useEffect(() => {
    if (phase === 'playing' && ruleSet === 'game' && timeLeft === 0) {
      finishMatch();
    }
  }, [phase, ruleSet, timeLeft, finishMatch]);

  const startMatch = () => {
    clearAllTimers();
    const initPlayers: Participant[] =
      battleFormat === 'team'
        ? [
            { id: 'me', name: settings.displayName || 'あなた', isNpc: false, team: 'A', score: 0, cardsTaken: 0, fouls: 0, streak: 0, maxStreak: 0 },
            { id: 'ally', name: `味方NPC・葵(${DIFF_LABELS[allyDiff]})`, isNpc: true, difficulty: allyDiff, team: 'A', score: 0, cardsTaken: 0, fouls: 0, streak: 0, maxStreak: 0 },
            { id: 'e1', name: `敵NPC・楓(${DIFF_LABELS[enemy1Diff]})`, isNpc: true, difficulty: enemy1Diff, team: 'B', score: 0, cardsTaken: 0, fouls: 0, streak: 0, maxStreak: 0 },
            { id: 'e2', name: `敵NPC・凪(${DIFF_LABELS[enemy2Diff]})`, isNpc: true, difficulty: enemy2Diff, team: 'B', score: 0, cardsTaken: 0, fouls: 0, streak: 0, maxStreak: 0 },
          ]
        : [
            { id: 'me', name: settings.displayName || 'あなた', isNpc: false, team: 'A', score: 0, cardsTaken: 0, fouls: 0, streak: 0, maxStreak: 0 },
            { id: 'e1', name: `NPC・楓(${DIFF_LABELS[enemy1Diff]})`, isNpc: true, difficulty: enemy1Diff, team: 'B', score: 0, cardsTaken: 0, fouls: 0, streak: 0, maxStreak: 0 },
          ];

    deckRef.current = shuffleArray(POEMS);
    setParticipants(initPlayers);
    setTimeLeft(durationSec);
    setFoulLockUntil({});
    setRoundNum(0);
    setCountdown(3);
    setPhase('countdown');
    playSfx('start', settings.soundEffects, settings.volume);

    let c = 3;
    const iv = setInterval(() => {
      c -= 1;
      if (c <= 0) {
        clearInterval(iv);
        matchStartedAtRef.current = Date.now();
        setPhase('playing');
        setRoundNum(1);
      } else {
        setCountdown(c);
      }
    }, 850);
  };

  const handlePlayerTap = (poem: Poem) => {
    if (!target || roundWinner) return;
    if (Date.now() < (foulLockUntil.me || 0)) {
      setBannerMsg('お手つきペナルティ中です。少しお待ちください。');
      return;
    }
    claimCard('me', poem, target, board);
  };

  const teamAScore = participants.filter((p) => p.team === 'A').reduce((s, p) => s + p.score, 0);
  const teamBScore = participants.filter((p) => p.team === 'B').reduce((s, p) => s + p.score, 0);

  if (phase === 'setup') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-6">
        <div className="relative rounded-2xl overflow-hidden border border-[#DDD5C5] dark:border-[#2A3830] min-h-[160px] flex items-end p-6">
          <img
            src={TEAM_BANNER_IMG}
            alt="緑と茜の屏風"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101914]/85 via-[#101914]/45 to-transparent" />
          <div className="relative text-[#FAF7F0]">
            <h1 className="font-mincho text-2xl sm:text-3xl font-bold">NPC対戦（個人戦・チーム戦）</h1>
            <p className="text-sm text-[#E5E0D5] mt-1">
              初級から達人までのNPCを自由に編成し、本格競技モードまたはゲームモードで勝負できます。
            </p>
          </div>
        </div>

        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-6 space-y-6">
          {/* Solo vs Team */}
          <div className="grid sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setBattleFormat('team')}
              className={[
                'p-4 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-3',
                battleFormat === 'team'
                  ? 'border-[#1B4332] bg-[#E8F0EB] dark:bg-[#1E3328]'
                  : 'border-[#DDD5C5] dark:border-[#2E3E36]',
              ].join(' ')}
            >
              <Users className="w-5 h-5 text-[#1B4332] dark:text-[#8CC6A7] shrink-0 mt-0.5" />
              <div>
                <p className="font-mincho font-bold text-base">2対2 NPCチーム戦</p>
                <p className="text-xs text-[#5E6862] dark:text-[#A4B0A9] mt-0.5">
                  あなた＋味方NPC vs 敵NPC×2。合計ポイントで勝敗を決めます。
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setBattleFormat('solo')}
              className={[
                'p-4 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-3',
                battleFormat === 'solo'
                  ? 'border-[#1B4332] bg-[#E8F0EB] dark:bg-[#1E3328]'
                  : 'border-[#DDD5C5] dark:border-[#2E3E36]',
              ].join(' ')}
            >
              <Bot className="w-5 h-5 text-[#1B4332] dark:text-[#8CC6A7] shrink-0 mt-0.5" />
              <div>
                <p className="font-mincho font-bold text-base">1対1 NPC個人戦</p>
                <p className="text-xs text-[#5E6862] dark:text-[#A4B0A9] mt-0.5">
                  選んだ強さのNPCと一騎打ちで札取り勝負を行います。
                </p>
              </div>
            </button>
          </div>

          {/* Ruleset */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#EAE2D3] dark:border-[#2A3830]">
            <div>
              <p className="text-sm font-semibold">対戦形式</p>
              <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                {ruleSet === 'competitive'
                  ? 'A. 本格競技モード：1枚1点・規定首数で勝敗確定'
                  : 'B. ゲームモード：制限時間制・速度＆連続正解ボーナス'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRuleSet('competitive')}
                className={[
                  'px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer',
                  ruleSet === 'competitive' ? 'bg-[#1B4332] text-white border-[#1B4332]' : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                ].join(' ')}
              >
                本格競技
              </button>
              <button
                type="button"
                onClick={() => setRuleSet('game')}
                className={[
                  'px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer',
                  ruleSet === 'game' ? 'bg-[#1B4332] text-white border-[#1B4332]' : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                ].join(' ')}
              >
                ゲームモード
              </button>
            </div>
          </div>

          {ruleSet === 'competitive' ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm font-semibold">出題首数</p>
              <div className="flex gap-2">
                {[10, 15, 20].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTotalRounds(n)}
                    className={[
                      'px-4 py-1.5 rounded-lg font-mono-num text-sm border cursor-pointer',
                      totalRounds === n ? 'bg-[#1B4332] text-white border-[#1B4332]' : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                    ].join(' ')}
                  >
                    {n}首
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm font-semibold">制限時間</p>
              <div className="flex gap-2">
                {[60, 90, 120].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDurationSec(sec)}
                    className={[
                      'px-4 py-1.5 rounded-lg font-mono-num text-sm border cursor-pointer',
                      durationSec === sec ? 'bg-[#1B4332] text-white border-[#1B4332]' : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                    ].join(' ')}
                  >
                    {sec}秒
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* NPC Difficulty selectors */}
          <div className="space-y-4 pt-4 border-t border-[#EAE2D3] dark:border-[#2A3830]">
            {battleFormat === 'team' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#1B4332] dark:text-[#8CC6A7]">
                    チームA 味方NPC（葵）
                  </p>
                  <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">{DIFF_DESC[allyDiff]}</p>
                </div>
                <div className="flex gap-1.5">
                  {(['beginner', 'intermediate', 'advanced', 'master'] as NpcDifficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setAllyDiff(d)}
                      className={[
                        'px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer',
                        allyDiff === d ? 'bg-[#1B4332] text-white border-[#1B4332]' : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                      ].join(' ')}
                    >
                      {DIFF_LABELS[d]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#9B2C2C] dark:text-[#E58A8A]">
                  {battleFormat === 'team' ? 'チームB 相手NPC 1（楓）' : '対戦相手NPC（楓）'}
                </p>
                <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">{DIFF_DESC[enemy1Diff]}</p>
              </div>
              <div className="flex gap-1.5">
                {(['beginner', 'intermediate', 'advanced', 'master'] as NpcDifficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setEnemy1Diff(d)}
                    className={[
                      'px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer',
                      enemy1Diff === d ? 'bg-[#9B2C2C] text-white border-[#9B2C2C]' : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                    ].join(' ')}
                  >
                    {DIFF_LABELS[d]}
                  </button>
                ))}
              </div>
            </div>

            {battleFormat === 'team' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#9B2C2C] dark:text-[#E58A8A]">
                    チームB 相手NPC 2（凪）
                  </p>
                  <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">{DIFF_DESC[enemy2Diff]}</p>
                </div>
                <div className="flex gap-1.5">
                  {(['beginner', 'intermediate', 'advanced', 'master'] as NpcDifficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setEnemy2Diff(d)}
                      className={[
                        'px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer',
                        enemy2Diff === d ? 'bg-[#9B2C2C] text-white border-[#9B2C2C]' : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                      ].join(' ')}
                    >
                      {DIFF_LABELS[d]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={startMatch}
            className="w-full py-3 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-semibold hover:bg-[#143326] transition-colors cursor-pointer"
          >
            {battleFormat === 'team' ? '2対2 チーム戦を開始' : 'NPC対戦を開始'}
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'countdown') {
    return (
      <div className="max-w-3xl mx-auto px-4 pt-20 text-center space-y-4">
        <p className="text-sm tracking-widest text-[#B08D3A] font-semibold">
          {battleFormat === 'team' ? '2対2 チーム戦 開始' : 'NPC対戦 開始'}
        </p>
        <p className="font-mono-num text-8xl font-bold text-[#1B4332] dark:text-[#8CC6A7]">
          {countdown}
        </p>
        <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9]">
          読み上げ開始後に札を取ることができます
        </p>
      </div>
    );
  }

  if (phase === 'result') {
    const isTeamWin = teamAScore > teamBScore;
    const isDraw = teamAScore === teamBScore;
    const sorted = [...participants].sort((a, b) => b.score - a.score);

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14">
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] karuta-frame-gold rounded-2xl p-8 space-y-6 text-center">
          <Trophy className="w-10 h-10 mx-auto text-[#B08D3A]" />
          <div>
            <p className="text-xs tracking-widest text-[#B08D3A] font-semibold mb-1">結果発表</p>
            <h1 className="font-mincho text-3xl sm:text-4xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
              {battleFormat === 'team'
                ? isDraw
                  ? '引き分け'
                  : isTeamWin
                    ? 'チームA 勝利！'
                    : 'チームB 勝利'
                : isDraw
                  ? '引き分け'
                  : sorted[0].id === 'me'
                    ? 'あなたの勝利！'
                    : `${sorted[0].name} の勝利`}
            </h1>
          </div>

          {battleFormat === 'team' && (
            <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
              <div className="rounded-xl p-4 bg-[#E8F0EB] dark:bg-[#1D3328] border border-[#1B4332]/30">
                <p className="text-xs font-semibold text-[#1B4332] dark:text-[#8CC6A7]">チームA</p>
                <p className="font-mono-num text-3xl font-bold text-[#1B4332] dark:text-[#F3EFE6]">
                  {teamAScore}
                </p>
              </div>
              <div className="rounded-xl p-4 bg-[#FBECEC] dark:bg-[#3A2020] border border-[#9B2C2C]/30">
                <p className="text-xs font-semibold text-[#9B2C2C] dark:text-[#E58A8A]">チームB</p>
                <p className="font-mono-num text-3xl font-bold text-[#9B2C2C] dark:text-[#F3EFE6]">
                  {teamBScore}
                </p>
              </div>
            </div>
          )}

          <div className="divide-y divide-[#EAE2D3] dark:divide-[#2A3830] text-left border border-[#EAE2D3] dark:border-[#2A3830] rounded-xl overflow-hidden">
            {sorted.map((p, idx) => (
              <div key={p.id} className="px-4 py-3 flex items-center justify-between text-sm">
                <div className="flex items-center gap-3">
                  <span className="font-mono-num font-bold text-[#B08D3A]">{idx + 1}位</span>
                  <span className={p.team === 'A' ? 'text-[#1B4332] dark:text-[#8CC6A7] font-semibold' : 'text-[#9B2C2C] dark:text-[#E58A8A] font-semibold'}>
                    {battleFormat === 'team' ? `[チーム${p.team}] ` : ''}
                    {p.name}
                  </span>
                </div>
                <span className="font-mono-num text-xs">
                  {p.score}点 · 取得{p.cardsTaken}枚 · お手つき{p.fouls}
                </span>
              </div>
            ))}
          </div>

          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={startMatch}
              className="px-5 py-2.5 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              再戦する
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="px-5 py-2.5 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] text-sm font-medium cursor-pointer"
            >
              設定へ戻る
            </button>
          </div>
        </div>
      </div>
    );
  }

  const teamAMembers = participants.filter((p) => p.team === 'A');
  const teamBMembers = participants.filter((p) => p.team === 'B');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-24 md:pb-14 space-y-4">
      {/* Split Team / Scoreboard HUD */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
        <div className="rounded-xl p-4 bg-[#E8F0EB] dark:bg-[#1A2F24] border border-[#1B4332]/30 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#1B4332] dark:text-[#8CC6A7]">
              {battleFormat === 'team' ? 'チームA（松）' : 'あなた'}
            </span>
            <span className="font-mono-num text-2xl font-bold text-[#1B4332] dark:text-[#F3EFE6]">
              {teamAScore}
            </span>
          </div>
          <div className="mt-2 space-y-1 text-xs">
            {teamAMembers.map((p) => (
              <div key={p.id} className="flex justify-between">
                <span className="truncate">{p.name}</span>
                <span className="font-mono-num">{p.score}点 · {p.cardsTaken}枚</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl p-4 bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] flex flex-col items-center justify-center text-center gap-1">
          <p className="font-mono-num text-xs text-[#6B6355] dark:text-[#9CA8A0]">
            {ruleSet === 'competitive' ? `第 ${roundNum} / ${totalRounds} 首` : `残り ${timeLeft} 秒`}
          </p>
          <p className="text-sm font-semibold text-[#1C2420] dark:text-[#F3EFE6]">{bannerMsg}</p>
          <div className="flex gap-2 mt-1">
            <button
              type="button"
              onClick={() =>
                target &&
                speakJapanese(target.kamiNoKuKana.replace(/\s+/g, '、'), {
                  volume: settings.volume,
                  rate: settings.speechRate,
                })
              }
              className="text-xs text-[#1B4332] dark:text-[#8CC6A7] flex items-center gap-1 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              読み直し
            </button>
            <span className="text-[#CFC6B4]">|</span>
            <button
              type="button"
              onClick={finishMatch}
              className="text-xs text-[#9B2C2C] dark:text-[#E58A8A] cursor-pointer"
            >
              中断して集計
            </button>
          </div>
        </div>

        <div className="rounded-xl p-4 bg-[#FBECEC] dark:bg-[#331E1E] border border-[#9B2C2C]/30 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#9B2C2C] dark:text-[#E58A8A]">
              {battleFormat === 'team' ? 'チームB（茜）' : '対戦相手'}
            </span>
            <span className="font-mono-num text-2xl font-bold text-[#9B2C2C] dark:text-[#F3EFE6]">
              {teamBScore}
            </span>
          </div>
          <div className="mt-2 space-y-1 text-xs">
            {teamBMembers.map((p) => (
              <div key={p.id} className="flex justify-between">
                <span className="truncate">{p.name}</span>
                <span className="font-mono-num">{p.score}点 · {p.cardsTaken}枚</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Reading Banner */}
      <div className="bg-[#1B4332] text-[#FAF7F0] rounded-2xl px-5 py-4 text-center">
        <p className="font-mincho text-xl sm:text-3xl font-bold tracking-wide">
          {target ? target.kamiNoKu : ''}
        </p>
      </div>

      {/* Board */}
      <div className="washi-surface border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-4 sm:p-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
          {board.map((poem) => {
            const isClaimed = roundWinner !== null && target?.id === poem.id;
            return (
              <KarutaCard
                key={poem.id}
                poemId={poem.id}
                shimoNoKuKana={poem.shimoNoKuKana}
                vertical={settings.verticalCardText}
                claimedBy={isClaimed ? roundWinner.name : null}
                claimedTeam={isClaimed ? roundWinner.team : null}
                isWrongFlash={wrongCardId === poem.id}
                disabled={!canGrab && !isClaimed}
                compact
                onClick={() => handlePlayerTap(poem)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
