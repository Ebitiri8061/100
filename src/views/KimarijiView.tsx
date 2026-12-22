import React, { useMemo, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { getPoemsByKimarijiLength, shuffleArray } from '../data/poems';
import { useApp } from '../contexts/AppContext';
import { playSfx, speakJapanese } from '../lib/audio';
import type { Poem } from '../types';

const LENGTH_NOTES: Record<1 | 2 | 3 | 4 | 5 | 6, string> = {
  1: '「む・す・め・ふ・さ・ほ・せ」の7首。最初の1文字で確定します。',
  2: '42首ある最重要グループ。2文字目の響きまで一気に反応しましょう。',
  3: '37首。似た出だしの歌（あきの／あきか等）と対にして覚えます。',
  4: '6首。こころあ・こころに、ちぎりき・ちぎりお、なにわが・なにわえの3組です。',
  5: '2首。「よのなかよ」「よのなかは」の親子2首のみです。',
  6: '6首。わたのはら・きみがため・あさぼらけの3組です。',
};

export function KimarijiView() {
  const { navigate, settings, recordQuizAnswer } = useApp();
  const [selectedLen, setSelectedLen] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [tab, setTab] = useState<'list' | 'drill'>('list');

  // Drill state
  const [drillPoem, setDrillPoem] = useState<Poem>(() => getPoemsByKimarijiLength(1)[0]);
  const [revealedChars, setRevealedChars] = useState(1);
  const [guessInput, setGuessInput] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const poems = useMemo(() => getPoemsByKimarijiLength(selectedLen), [selectedLen]);
  const cleanKana = drillPoem.kamiNoKuKana.replace(/\s+/g, '');

  const startDrill = (len: 1 | 2 | 3 | 4 | 5 | 6) => {
    const group = getPoemsByKimarijiLength(len);
    const chosen = group[Math.floor(Math.random() * group.length)];
    setDrillPoem(chosen);
    setRevealedChars(1);
    setGuessInput(null);
    setFeedback(null);
  };

  const drillOptions = useMemo(() => {
    const others = shuffleArray(poems.filter((p) => p.id !== drillPoem.id)).slice(0, 3);
    return shuffleArray([drillPoem, ...others]);
  }, [drillPoem, poems]);

  const handleGuess = (pickedPoem: Poem) => {
    if (guessInput !== null) return;
    setGuessInput(pickedPoem.id);
    const ok = pickedPoem.id === drillPoem.id;
    recordQuizAnswer(drillPoem.id, ok);
    playSfx(ok ? 'correct' : 'foul', settings.soundEffects, settings.volume);
    setFeedback(
      ok
        ? `正解！決まり字は「${drillPoem.kimariji}」（${drillPoem.kimarijiLength}字目）です。`
        : `不正解… 正解は「${drillPoem.shimoNoKu}」（決まり字：${drillPoem.kimariji}）でした。`,
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
            決まり字練習
          </h1>
          <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9] mt-1">
            1字決まりから6字決まりまで、何文字目で判別できるかを鍛えます。
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EDE6D6] dark:bg-[#1E2A24] rounded-lg">
          <button
            type="button"
            onClick={() => setTab('list')}
            className={[
              'px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors',
              tab === 'list'
                ? 'bg-[#FFFDF8] dark:bg-[#2B3B33] text-[#1B4332] dark:text-[#F3EFE6] shadow-sm'
                : 'text-[#5E6862] dark:text-[#A4B0A9]',
            ].join(' ')}
          >
            分類一覧
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('drill');
              startDrill(selectedLen);
            }}
            className={[
              'px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors',
              tab === 'drill'
                ? 'bg-[#FFFDF8] dark:bg-[#2B3B33] text-[#1B4332] dark:text-[#F3EFE6] shadow-sm'
                : 'text-[#5E6862] dark:text-[#A4B0A9]',
            ].join(' ')}
          >
            文字数判別ドリル
          </button>
        </div>
      </div>

      {/* 1..6 selector */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
        {([1, 2, 3, 4, 5, 6] as const).map((len) => {
          const count = getPoemsByKimarijiLength(len).length;
          return (
            <button
              key={len}
              type="button"
              onClick={() => {
                setSelectedLen(len);
                if (tab === 'drill') startDrill(len);
              }}
              className={[
                'py-3 px-2 rounded-xl border text-center transition-colors cursor-pointer',
                selectedLen === len
                  ? 'bg-[#1B4332] text-[#FAF7F0] border-[#1B4332]'
                  : 'bg-[#FFFDF8] dark:bg-[#19231E] border-[#DDD5C5] dark:border-[#2A3830] hover:border-[#B08D3A]',
              ].join(' ')}
            >
              <p className="font-mincho font-bold text-base">{len}字決まり</p>
              <p
                className={[
                  'font-mono-num text-xs mt-0.5',
                  selectedLen === len ? 'text-[#E5C97B]' : 'text-[#6B6355] dark:text-[#9CA8A0]',
                ].join(' ')}
              >
                {count}首
              </p>
            </button>
          );
        })}
      </div>

      <p className="text-sm text-[#4D5A53] dark:text-[#B4BEB8] bg-[#F4EFE4] dark:bg-[#161F1B] border border-[#E5DEC9] dark:border-[#26332C] rounded-lg px-4 py-3">
        {LENGTH_NOTES[selectedLen]}
      </p>

      {tab === 'list' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {poems.map((p) => (
            <div
              key={p.id}
              className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono-num text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                    第{p.id}首 · {p.author}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      speakJapanese(p.readingText, {
                        volume: settings.volume,
                        rate: settings.speechRate,
                      })
                    }
                    className="text-[#1B4332] dark:text-[#8CC6A7] cursor-pointer"
                    aria-label="読み上げ"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="font-mincho text-2xl font-bold text-[#B08D3A] tracking-wider">
                  {p.kimariji}
                </p>
                <p className="font-mincho text-sm text-[#1C2420] dark:text-[#F3EFE6] mt-1.5">
                  {p.kamiNoKu}
                </p>
                <p className="font-mincho text-sm text-[#1B4332] dark:text-[#8CC6A7] mt-0.5">
                  {p.shimoNoKu}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('memorize', { poemId: p.id })}
                className="self-start text-xs font-medium text-[#1B4332] dark:text-[#C5A048] hover:underline cursor-pointer"
              >
                暗記カードで開く
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] karuta-frame rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-3">
            <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">
              現在 {revealedChars} 文字目まで表示（決まり字は {drillPoem.kimarijiLength} 文字目）
            </p>
            <div className="font-mincho text-4xl sm:text-5xl font-bold tracking-[0.25em] text-[#1C2420] dark:text-[#F3EFE6] min-h-[56px] flex items-center justify-center">
              {cleanKana.slice(0, revealedChars)}
              {revealedChars < cleanKana.length && (
                <span className="text-[#C5BDAC] dark:text-[#3A4A42]">…</span>
              )}
            </div>
            <div className="flex justify-center gap-2 pt-2">
              <button
                type="button"
                disabled={revealedChars >= cleanKana.length || guessInput !== null}
                onClick={() => setRevealedChars((n) => Math.min(cleanKana.length, n + 1))}
                className="px-4 py-2 rounded-lg border border-[#B08D3A] text-xs font-semibold text-[#8A6B2F] dark:text-[#E5C97B] cursor-pointer disabled:opacity-40"
              >
                もう1文字めくる
              </button>
              <button
                type="button"
                onClick={() => startDrill(selectedLen)}
                className="px-4 py-2 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] text-xs font-medium cursor-pointer"
              >
                次の問題へ
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {drillOptions.map((opt) => {
              const chosen = guessInput === opt.id;
              const isAns = opt.id === drillPoem.id;
              const style =
                guessInput === null
                  ? 'border-[#DDD5C5] dark:border-[#2E3E36] hover:border-[#1B4332]'
                  : isAns
                    ? 'border-[#1B4332] bg-[#E8F0EB] dark:bg-[#1E3328]'
                    : chosen
                      ? 'border-[#9B2C2C] bg-[#FBECEC] dark:bg-[#3A2020]'
                      : 'border-[#E6DFD2] opacity-55';
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={guessInput !== null}
                  onClick={() => handleGuess(opt)}
                  className={`p-4 rounded-xl border text-left font-mincho font-semibold text-base sm:text-lg transition-colors cursor-pointer ${style}`}
                >
                  {opt.shimoNoKu}
                </button>
              );
            })}
          </div>

          {feedback && (
            <div className="text-center text-sm font-medium text-[#1B4332] dark:text-[#E5C97B]">
              {feedback}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
