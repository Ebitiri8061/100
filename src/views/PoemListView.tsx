import React, { useMemo, useState } from 'react';
import { Check, Search, Star, Volume2 } from 'lucide-react';
import { POEMS } from '../data/poems';
import { useApp } from '../contexts/AppContext';
import { speakJapanese } from '../lib/audio';

export function PoemListView() {
  const { progress, toggleMemorized, toggleFavorite, navigate, settings } = useApp();
  const [query, setQuery] = useState('');
  const [kimarijiFilter, setKimarijiFilter] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<'all' | 'memorized' | 'unmemorized' | 'favorite'>('all');

  const filtered = useMemo(() => {
    const q = query.trim();
    return POEMS.filter((p) => {
      if (kimarijiFilter > 0 && p.kimarijiLength !== kimarijiFilter) return false;
      const st = progress[p.id];
      if (statusFilter === 'memorized' && !st?.memorized) return false;
      if (statusFilter === 'unmemorized' && st?.memorized) return false;
      if (statusFilter === 'favorite' && !st?.favorite) return false;
      if (!q) return true;
      return (
        String(p.id) === q ||
        p.author.includes(q) ||
        p.authorKana.includes(q) ||
        p.kamiNoKu.includes(q) ||
        p.kamiNoKuKana.includes(q) ||
        p.shimoNoKu.includes(q) ||
        p.shimoNoKuKana.includes(q) ||
        p.kimariji.includes(q)
      );
    });
  }, [query, kimarijiFilter, statusFilter, progress]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
            百人一首一覧
          </h1>
          <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9] mt-1">
            全100首（表示中：{filtered.length}首）
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7E7464]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="歌・作者・決まり字・番号で検索"
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] bg-[#FAF7F0] dark:bg-[#131B17] text-sm focus:outline-none focus:border-[#1B4332]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[0, 1, 2, 3, 4, 5, 6].map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => setKimarijiFilter(len)}
                className={[
                  'px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer',
                  kimarijiFilter === len
                    ? 'bg-[#1B4332] text-white border-[#1B4332]'
                    : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                ].join(' ')}
              >
                {len === 0 ? '全字数' : `${len}字`}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'すべて'],
                ['memorized', '暗記済'],
                ['unmemorized', '未暗記'],
                ['favorite', 'お気に入り'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(k)}
                className={[
                  'px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer',
                  statusFilter === k
                    ? 'bg-[#B08D3A] text-white border-[#B08D3A]'
                    : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Cards grid */}
      <div className="grid md:grid-cols-2 gap-4">
        {filtered.map((p) => {
          const st = progress[p.id];
          return (
            <div
              key={p.id}
              className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                  <span>
                    <strong className="font-mono-num text-[#1B4332] dark:text-[#8CC6A7]">
                      {p.id}
                    </strong>{' '}
                    · {p.author} · 決まり字{' '}
                    <strong className="text-[#B08D3A]">「{p.kimariji}」</strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        speakJapanese(p.readingText, {
                          volume: settings.volume,
                          rate: settings.speechRate,
                        })
                      }
                      className="p-1 text-[#1B4332] dark:text-[#8CC6A7] cursor-pointer"
                      aria-label="読み上げ"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(p.id)}
                      className={`p-1 cursor-pointer ${st?.favorite ? 'text-[#B08D3A]' : 'text-[#A09788]'}`}
                      aria-label="お気に入り"
                    >
                      <Star className={`w-4 h-4 ${st?.favorite ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>
                <p className="font-mincho text-lg font-bold text-[#1C2420] dark:text-[#F3EFE6]">
                  {p.kamiNoKu}
                </p>
                <p className="font-mincho text-base font-semibold text-[#1B4332] dark:text-[#8CC6A7]">
                  {p.shimoNoKu}
                </p>
                <p className="text-xs text-[#5E6862] dark:text-[#A4B0A9] leading-relaxed">
                  {p.translation}
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#EAE2D3] dark:border-[#2A3830]">
                <button
                  type="button"
                  onClick={() => toggleMemorized(p.id)}
                  className={[
                    'px-3 py-1 rounded-lg text-xs font-medium border flex items-center gap-1 cursor-pointer',
                    st?.memorized
                      ? 'bg-[#1B4332] text-white border-[#1B4332]'
                      : 'border-[#DDD5C5] dark:border-[#2E3E36]',
                  ].join(' ')}
                >
                  <Check className="w-3.5 h-3.5" />
                  {st?.memorized ? '暗記済' : '覚えた'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('memorize', { poemId: p.id })}
                  className="text-xs font-medium text-[#1B4332] dark:text-[#C5A048] hover:underline cursor-pointer"
                >
                  暗記モードで開く
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
