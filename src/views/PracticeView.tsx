import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Volume2 } from 'lucide-react';
import { POEMS, shuffleArray } from '../data/poems';
import { useApp } from '../contexts/AppContext';
import { KarutaCard } from '../components/KarutaCard';
import { playSfx, speakJapanese, stopSpeech } from '../lib/audio';
import type { Poem } from '../types';

export function PracticeView() {
  const { settings, recordKarutaTaken, recordQuizAnswer, recordMatch } = useApp();

  const [phase, setPhase] = useState<'setup' | 'playing' | 'result'>('setup');
  const [durationSec, setDurationSec] = useState(60);
  const [timeLeft, setTimeLeft] = useState(60);
  const [target, setTarget] = useState<Poem | null>(null);
  const [board, setBoard] = useState<Poem[]>([]);
  const [takenCount, setTakenCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [fouls, setFouls] = useState(0);
  const [score, setScore] = useState(0);
  const [canGrab, setCanGrab] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; kind: 'ok' | 'err' | 'info' } | null>(null);
  const [wrongCardId, setWrongCardId] = useState<number | null>(null);
  const [claimedCardId, setClaimedCardId] = useState<number | null>(null);

  const deckRef = useRef<Poem[]>([]);
  const deckIdxRef = useRef(0);
  const grabTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roundStartRef = useRef(0);
  const endedRef = useRef(false);

  const cleanupTimers = () => {
    stopSpeech();
    if (grabTimerRef.current) clearTimeout(grabTimerRef.current);
    if (nextTimerRef.current) clearTimeout(nextTimerRef.current);
  };

  useEffect(() => {
    return cleanupTimers;
  }, []);

  const dealRound = useCallback(() => {
    if (endedRef.current) return;
    if (deckIdxRef.current >= deckRef.current.length) {
      deckRef.current = shuffleArray(POEMS);
      deckIdxRef.current = 0;
    }
    const poem = deckRef.current[deckIdxRef.current++];
    const distractors = shuffleArray(POEMS.filter((p) => p.id !== poem.id)).slice(0, 11);
    setTarget(poem);
    setBoard(shuffleArray([poem, ...distractors]));
    setClaimedCardId(null);
    setWrongCardId(null);
    setCanGrab(false);
    setFeedback({ text: '上の句を読み上げています…', kind: 'info' });

    speakJapanese(poem.kamiNoKuKana.replace(/\s+/g, '、'), {
      volume: settings.volume,
      rate: settings.speechRate,
    });

    if (grabTimerRef.current) clearTimeout(grabTimerRef.current);
    grabTimerRef.current = setTimeout(() => {
      roundStartRef.current = Date.now();
      setCanGrab(true);
      setFeedback({ text: '対応する下の句の札をタップしてください', kind: 'info' });
    }, 850);
  }, [settings.speechRate, settings.volume]);

  const finishPractice = useCallback(
    (finalTaken: number, finalScore: number, finalFouls: number, finalMaxStreak: number) => {
      if (endedRef.current) return;
      endedRef.current = true;
      cleanupTimers();
      setPhase('result');
      playSfx('victory', settings.soundEffects, settings.volume);
      recordMatch({
        mode: 'practice',
        ruleSet: 'game',
        won: finalTaken >= 5,
        isDraw: false,
        playerScore: finalScore,
        cardsTaken: finalTaken,
        fouls: finalFouls,
        maxStreak: finalMaxStreak,
        participantCount: 1,
        durationSec,
      });
    },
    [durationSec, recordMatch, settings.soundEffects, settings.volume],
  );

  // Timer countdown
  useEffect(() => {
    if (phase !== 'playing') return;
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
  }, [phase]);

  useEffect(() => {
    if (phase === 'playing' && timeLeft === 0) {
      finishPractice(takenCount, score, fouls, maxStreak);
    }
  }, [phase, timeLeft, finishPractice, takenCount, score, fouls, maxStreak]);

  const startPractice = () => {
    endedRef.current = false;
    deckRef.current = shuffleArray(POEMS);
    deckIdxRef.current = 0;
    setTakenCount(0);
    setStreak(0);
    setMaxStreak(0);
    setFouls(0);
    setScore(0);
    setTimeLeft(durationSec);
    setPhase('playing');
    playSfx('start', settings.soundEffects, settings.volume);
    setTimeout(dealRound, 250);
  };

  const handleTapCard = (poem: Poem) => {
    if (!target || claimedCardId !== null) return;
    if (!canGrab) {
      setFeedback({ text: '読み上げ開始前に札を取ることはできません。', kind: 'err' });
      playSfx('foul', settings.soundEffects, settings.volume);
      return;
    }

    if (poem.id === target.id) {
      const elapsed = Date.now() - roundStartRef.current;
      const bonus = Math.max(0, Math.round((5000 - Math.min(5000, elapsed)) / 60));
      const nextStreak = streak + 1;
      const pts = 100 + bonus + Math.min(50, (nextStreak - 1) * 10);

      setClaimedCardId(poem.id);
      setTakenCount((c) => c + 1);
      setStreak(nextStreak);
      setMaxStreak((m) => Math.max(m, nextStreak));
      setScore((s) => s + pts);
      recordKarutaTaken(poem.id);
      playSfx('correct', settings.soundEffects, settings.volume);
      setFeedback({
        text: `正解！ +${pts}点（${(elapsed / 1000).toFixed(2)}秒 · ${nextStreak}連続）`,
        kind: 'ok',
      });

      if (nextTimerRef.current) clearTimeout(nextTimerRef.current);
      nextTimerRef.current = setTimeout(dealRound, 1100);
    } else {
      setWrongCardId(poem.id);
      setFouls((f) => f + 1);
      setStreak(0);
      setScore((s) => Math.max(0, s - 20));
      recordQuizAnswer(target.id, false);
      playSfx('foul', settings.soundEffects, settings.volume);
      setFeedback({ text: 'お手つき（-20点）。もう一度よく聞いて選びましょう。', kind: 'err' });
      setTimeout(() => setWrongCardId(null), 500);
    }
  };

  if (phase === 'setup') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-6">
        <div>
          <h1 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
            札取り練習
          </h1>
          <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9] mt-1">
            読み上げられた上の句を聞き、12枚の中から対応する下の句の札を素早くタップします。
          </p>
        </div>

        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#1C2420] dark:text-[#F3EFE6]">制限時間</p>
              <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                時間内に取った枚数・連続正解・反応速度を計測します。
              </p>
            </div>
            <div className="flex items-center gap-2">
              {[60, 90, 120].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setDurationSec(sec)}
                  className={[
                    'px-4 py-2 rounded-lg font-mono-num text-sm font-semibold border cursor-pointer',
                    durationSec === sec
                      ? 'bg-[#1B4332] text-[#FAF7F0] border-[#1B4332]'
                      : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                  ].join(' ')}
                >
                  {sec}秒
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={startPractice}
            className="w-full py-3 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-semibold hover:bg-[#143326] transition-colors cursor-pointer"
          >
            札取り練習を始める
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'result') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14">
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] karuta-frame-gold rounded-2xl p-8 text-center space-y-5">
          <p className="text-xs tracking-widest text-[#B08D3A] font-semibold">練習終了</p>
          <h1 className="font-mincho text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
            取得 <span className="font-mono-num text-[#1B4332] dark:text-[#8CC6A7]">{takenCount}</span> 枚
          </h1>
          <div className="grid grid-cols-3 gap-4 max-w-md mx-auto pt-2 font-mono-num text-sm">
            <div>
              <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">スコア</p>
              <p className="text-xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">{score}</p>
            </div>
            <div>
              <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">最大連続</p>
              <p className="text-xl font-bold text-[#B08D3A]">{maxStreak}</p>
            </div>
            <div>
              <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">お手つき</p>
              <p className="text-xl font-bold text-[#9B2C2C] dark:text-[#E58A8A]">{fouls}</p>
            </div>
          </div>
          <div className="flex justify-center gap-3 pt-4">
            <button
              type="button"
              onClick={startPractice}
              className="px-5 py-2.5 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              もう一度
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="px-5 py-2.5 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] text-sm font-medium cursor-pointer"
            >
              戻る
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-14 space-y-5">
      {/* HUD */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl px-5 py-3">
        <div className="flex items-center gap-5 font-mono-num text-sm">
          <span className="font-bold text-lg text-[#1B4332] dark:text-[#8CC6A7]">
            残り {timeLeft}秒
          </span>
          <span className="text-[#5E6862] dark:text-[#A4B0A9]">取得 {takenCount}枚</span>
          <span className="text-[#B08D3A]">連続 {streak}</span>
          <span className="text-[#1C2420] dark:text-[#F3EFE6] font-semibold">{score}点</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              target &&
              speakJapanese(target.kamiNoKuKana.replace(/\s+/g, '、'), {
                volume: settings.volume,
                rate: settings.speechRate,
              })
            }
            className="px-3 py-1.5 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] text-xs font-medium flex items-center gap-1 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            読み直し
          </button>
          <button
            type="button"
            onClick={() => finishPractice(takenCount, score, fouls, maxStreak)}
            className="px-3 py-1.5 rounded-lg border border-[#9B2C2C] text-xs font-medium text-[#9B2C2C] cursor-pointer"
          >
            終了
          </button>
        </div>
      </div>

      {/* Reading Prompt */}
      <div className="bg-[#1B4332] text-[#FAF7F0] rounded-2xl px-6 py-5 text-center space-y-2">
        <p className="font-mincho text-xl sm:text-3xl font-bold tracking-wide">
          {target ? target.kamiNoKu : ''}
        </p>
        {feedback && (
          <p
            className={[
              'text-xs font-medium',
              feedback.kind === 'ok'
                ? 'text-[#A9DFBF]'
                : feedback.kind === 'err'
                  ? 'text-[#F5B7B1]'
                  : 'text-[#E5C97B]',
            ].join(' ')}
          >
            {feedback.text}
          </p>
        )}
      </div>

      {/* 12-card Tatami Board */}
      <div className="washi-surface border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-4 sm:p-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
          {board.map((poem) => (
            <KarutaCard
              key={poem.id}
              poemId={poem.id}
              shimoNoKuKana={poem.shimoNoKuKana}
              vertical={settings.verticalCardText}
              kimarijiHint={settings.showKimarijiHint ? poem.kimariji : undefined}
              claimedBy={claimedCardId === poem.id ? '取得' : null}
              claimedTeam={claimedCardId === poem.id ? 'A' : null}
              isWrongFlash={wrongCardId === poem.id}
              compact
              onClick={() => handleTapCard(poem)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
