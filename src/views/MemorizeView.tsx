import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Play,
  Shuffle,
  Square,
  Star,
  Volume2,
} from 'lucide-react';
import { POEMS } from '../data/poems';
import { useApp } from '../contexts/AppContext';
import { playSfx, speakJapanese, stopSpeech } from '../lib/audio';

type FilterKind = 'all' | 'unmemorized' | 'memorized' | 'favorite';

export function MemorizeView() {
  const {
    progress,
    toggleMemorized,
    toggleFavorite,
    selectedPoemId,
    setSelectedPoemId,
    settings,
  } = useApp();

  const [filter, setFilter] = useState<FilterKind>('all');
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const pool = useMemo(() => {
    if (filter === 'memorized') return POEMS.filter((p) => progress[p.id]?.memorized);
    if (filter === 'unmemorized') return POEMS.filter((p) => !progress[p.id]?.memorized);
    if (filter === 'favorite') return POEMS.filter((p) => progress[p.id]?.favorite);
    return POEMS;
  }, [filter, progress]);

  useEffect(() => {
    if (selectedPoemId) {
      const idx = pool.findIndex((p) => p.id === selectedPoemId);
      if (idx >= 0) {
        setIndex(idx);
        setRevealed(false);
      } else {
        setFilter('all');
        const allIdx = POEMS.findIndex((p) => p.id === selectedPoemId);
        if (allIdx >= 0) setIndex(allIdx);
      }
      setSelectedPoemId(null);
    }
  }, [selectedPoemId, pool, setSelectedPoemId]);

  useEffect(() => {
    return () => stopSpeech();
  }, []);

  const safeIndex = pool.length === 0 ? 0 : Math.min(index, pool.length - 1);
  const poem = pool[safeIndex];
  const pState = poem ? progress[poem.id] : undefined;

  const go = (nextIdx: number) => {
    stopSpeech();
    setSpeaking(false);
    setRevealed(false);
    setIndex(nextIdx);
    playSfx('flip', settings.soundEffects, settings.volume);
  };

  const handleRandom = () => {
    if (pool.length <= 1) return;
    let next = safeIndex;
    while (next === safeIndex) {
      next = Math.floor(Math.random() * pool.length);
    }
    go(next);
  };

  const speakPart = (part: 'kami' | 'shimo' | 'full') => {
    if (!poem) return;
    const text =
      part === 'kami'
        ? poem.kamiNoKuKana.replace(/\s+/g, '、')
        : part === 'shimo'
          ? poem.shimoNoKuKana.replace(/\s+/g, '、')
          : poem.readingText;
    setSpeaking(true);
    speakJapanese(text, {
      volume: settings.volume,
      rate: settings.speechRate,
      onEnd: () => setSpeaking(false),
    });
  };

  const stopAudio = () => {
    stopSpeech();
    setSpeaking(false);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
            暗記モード
          </h1>
          <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9] mt-1">
            上の句を見て下の句を思い浮かべ、札をタップして答えを確認します。
          </p>
        </div>

        {/* Filter segmented tabs */}
        <div className="flex items-center gap-1 p-1 bg-[#EDE6D6] dark:bg-[#1E2A24] rounded-lg overflow-x-auto">
          {(
            [
              ['all', '全首'],
              ['unmemorized', '未暗記'],
              ['memorized', '暗記済'],
              ['favorite', 'お気に入り'],
            ] as [FilterKind, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setFilter(key);
                setIndex(0);
                setRevealed(false);
              }}
              className={[
                'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                filter === key
                  ? 'bg-[#FFFDF8] dark:bg-[#2B3B33] text-[#1B4332] dark:text-[#F3EFE6] shadow-sm'
                  : 'text-[#5E6862] dark:text-[#A4B0A9] hover:text-[#1C2420]',
              ].join(' ')}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {!poem ? (
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-10 text-center space-y-4">
          <p className="text-sm text-[#55615A] dark:text-[#B4BEB8]">
            該当する歌がまだありません。
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="px-5 py-2 bg-[#1B4332] text-[#FAF7F0] text-sm font-medium rounded-lg cursor-pointer"
          >
            全100首を表示
          </button>
        </div>
      ) : (
        <>
          {/* Main study card */}
          <div
            className="bg-[#FFFDF8] dark:bg-[#19231E] karuta-frame rounded-2xl p-6 sm:p-10 space-y-6 animate-karuta-pop"
            key={poem.id}
          >
            {/* Meta row */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE2D3] dark:border-[#2A3830] pb-4">
              <div className="flex items-center gap-2 text-sm text-[#5E6862] dark:text-[#A4B0A9]">
                <span className="font-mono-num font-semibold text-[#1B4332] dark:text-[#8CC6A7]">
                  第{poem.id}首
                </span>
                <span>·</span>
                <span>
                  {safeIndex + 1} / {pool.length}
                </span>
                <span>·</span>
                <span className="text-[#B08D3A] font-medium">
                  {poem.kimarijiLength}字決まり
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleFavorite(poem.id)}
                  className={[
                    'px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors',
                    pState?.favorite
                      ? 'border-[#B08D3A] bg-[#B08D3A]/12 text-[#8A6B2F] dark:text-[#E5C97B]'
                      : 'border-[#DDD5C5] dark:border-[#2E3E36] text-[#5E6862] dark:text-[#A4B0A9] hover:border-[#B08D3A]',
                  ].join(' ')}
                >
                  <Star className={`w-3.5 h-3.5 ${pState?.favorite ? 'fill-current' : ''}`} />
                  お気に入り
                </button>
              </div>
            </div>

            {/* Kami-no-ku */}
            <div className="text-center py-4 space-y-3">
              <p className="text-xs tracking-wider text-[#6B6355] dark:text-[#9CA8A0]">上の句</p>
              <p className="font-mincho text-2xl sm:text-4xl font-bold text-[#1C2420] dark:text-[#F3EFE6] leading-relaxed tracking-wide">
                {poem.kamiNoKu}
              </p>
              <p className="font-mincho text-sm sm:text-base text-[#5E6862] dark:text-[#A4B0A9]">
                {settings.showKimarijiHint ? (
                  <>
                    <span className="text-[#B08D3A] font-bold underline decoration-[#B08D3A] decoration-2 underline-offset-4">
                      {poem.kimariji}
                    </span>
                    <span>
                      {poem.kamiNoKuKana.replace(/\s+/g, ' ').slice(poem.kimariji.length)}
                    </span>
                  </>
                ) : (
                  poem.kamiNoKuKana
                )}
              </p>
              <p className="text-sm text-[#1B4332] dark:text-[#8CC6A7] font-medium pt-1">
                {poem.author}（{poem.authorKana}）
              </p>
            </div>

            {/* Reveal toggle */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setRevealed((r) => !r);
                  playSfx('flip', settings.soundEffects, settings.volume);
                }}
                className="px-6 py-2.5 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-medium hover:bg-[#143326] transition-colors flex items-center gap-2 cursor-pointer"
              >
                {revealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>{revealed ? '下の句を隠す' : '下の句・解説を表示'}</span>
              </button>
            </div>

            {/* Revealed Shimo-no-ku & Details */}
            {revealed && (
              <div className="pt-6 border-t border-[#EAE2D3] dark:border-[#2A3830] space-y-5 animate-karuta-pop">
                <div className="text-center space-y-2">
                  <p className="text-xs tracking-wider text-[#6B6355] dark:text-[#9CA8A0]">下の句</p>
                  <p className="font-mincho text-2xl sm:text-3xl font-bold text-[#1B4332] dark:text-[#8CC6A7] leading-relaxed">
                    {poem.shimoNoKu}
                  </p>
                  <p className="font-mincho text-sm text-[#5E6862] dark:text-[#A4B0A9]">
                    {poem.shimoNoKuKana}
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 bg-[#F4EFE4] dark:bg-[#131B17] rounded-xl p-5">
                  <div>
                    <p className="text-xs font-semibold text-[#8A6B2F] dark:text-[#E5C97B] mb-1.5">
                      決まり字
                    </p>
                    <p className="font-mincho text-xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
                      「{poem.kimariji}」
                      <span className="text-sm font-normal text-[#5E6862] dark:text-[#A4B0A9] ml-2">
                        {poem.kimarijiLength}字決まり
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#8A6B2F] dark:text-[#E5C97B] mb-1.5">
                      現代語訳
                    </p>
                    <p className="text-sm text-[#1C2420] dark:text-[#E5E2DC] leading-relaxed">
                      {poem.translation}
                    </p>
                  </div>
                  <div className="sm:col-span-2 pt-3 border-t border-[#E2D9C7] dark:border-[#26332C]">
                    <p className="text-xs font-semibold text-[#8A6B2F] dark:text-[#E5C97B] mb-1.5">
                      意味・解説
                    </p>
                    <p className="text-sm text-[#434E48] dark:text-[#C4CDC8] leading-relaxed">
                      {poem.commentary}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Audio controls */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => speakPart('kami')}
                className="px-3.5 py-2 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] text-xs font-medium text-[#1C2420] dark:text-[#F3EFE6] hover:border-[#1B4332] flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                上の句を読む
              </button>
              <button
                type="button"
                onClick={() => speakPart('shimo')}
                className="px-3.5 py-2 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] text-xs font-medium text-[#1C2420] dark:text-[#F3EFE6] hover:border-[#1B4332] flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                下の句を読む
              </button>
              <button
                type="button"
                onClick={() => speakPart('full')}
                className="px-3.5 py-2 rounded-lg border border-[#1B4332] text-xs font-medium text-[#1B4332] dark:text-[#8CC6A7] dark:border-[#5E9E7B] hover:bg-[#1B4332]/8 flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                全首を再生
              </button>
              {speaking && (
                <button
                  type="button"
                  onClick={stopAudio}
                  className="px-3.5 py-2 rounded-lg border border-[#9B2C2C] text-xs font-medium text-[#9B2C2C] flex items-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  停止
                </button>
              )}
            </div>
          </div>

          {/* Action bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => go(safeIndex === 0 ? pool.length - 1 : safeIndex - 1)}
                className="px-4 py-2.5 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] bg-[#FFFDF8] dark:bg-[#19231E] text-sm font-medium flex items-center gap-1 hover:border-[#1B4332] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                前の歌
              </button>
              <button
                type="button"
                onClick={() => go((safeIndex + 1) % pool.length)}
                className="px-4 py-2.5 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] bg-[#FFFDF8] dark:bg-[#19231E] text-sm font-medium flex items-center gap-1 hover:border-[#1B4332] cursor-pointer"
              >
                次の歌
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRandom}
                className="px-3.5 py-2.5 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] bg-[#FFFDF8] dark:bg-[#19231E] text-sm font-medium flex items-center gap-1.5 hover:border-[#B08D3A] cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
                ランダム
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleMemorized(poem.id, false)}
                className={[
                  'px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer',
                  !pState?.memorized
                    ? 'border-[#9B2C2C] bg-[#9B2C2C]/10 text-[#9B2C2C] dark:text-[#F09A9A]'
                    : 'border-[#DDD5C5] dark:border-[#2E3E36] text-[#5E6862] dark:text-[#A4B0A9]',
                ].join(' ')}
              >
                未暗記
              </button>
              <button
                type="button"
                onClick={() => toggleMemorized(poem.id, true)}
                className={[
                  'px-5 py-2.5 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors cursor-pointer',
                  pState?.memorized
                    ? 'bg-[#1B4332] text-[#FAF7F0]'
                    : 'border border-[#1B4332] text-[#1B4332] dark:text-[#8CC6A7] dark:border-[#5E9E7B] hover:bg-[#1B4332] hover:text-[#FAF7F0]',
                ].join(' ')}
              >
                <Check className="w-4 h-4" />
                覚えた
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
