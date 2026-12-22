import React, { useMemo } from 'react';
import { POEMS } from '../data/poems';
import { useApp } from '../contexts/AppContext';

export function WeakPoemsView() {
  const { progress, navigate } = useApp();

  const weakList = useMemo(() => {
    return POEMS.map((poem) => {
      const p = progress[poem.id];
      const correct = p?.correctCount || 0;
      const wrong = p?.wrongCount || 0;
      const total = correct + wrong;
      const accuracy = total > 0 ? Math.round((correct / total) * 100) : null;
      return {
        poem,
        correct,
        wrong,
        total,
        accuracy,
        memorized: Boolean(p?.memorized),
        lastCorrectAt: p?.lastCorrectAt,
      };
    })
      .filter((item) => item.wrong > 0)
      .sort((a, b) => (a.accuracy ?? 100) - (b.accuracy ?? 100) || b.wrong - a.wrong);
  }, [progress]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
            苦手克服
          </h1>
          <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9] mt-1">
            クイズや札取りで間違えた歌を自動記録し、正答率の低い順に表示しています。
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('quiz')}
          className="px-5 py-2.5 rounded-lg bg-[#9B2C2C] text-white text-sm font-medium hover:bg-[#822323] transition-colors cursor-pointer"
        >
          苦手優先クイズへ
        </button>
      </div>

      {weakList.length === 0 ? (
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-10 text-center space-y-4">
          <p className="font-mincho text-xl font-semibold text-[#1C2420] dark:text-[#F3EFE6]">
            現在、苦手な歌は記録されていません
          </p>
          <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9]">
            クイズや札取り練習で間違えた歌が自動的にこちらへ追加されます。
          </p>
          <button
            type="button"
            onClick={() => navigate('quiz')}
            className="px-5 py-2.5 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-medium cursor-pointer"
          >
            クイズに挑戦する
          </button>
        </div>
      ) : (
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F4EFE4] dark:bg-[#141D18] text-xs text-[#6B6355] dark:text-[#9CA8A0] border-b border-[#DDD5C5] dark:border-[#2A3830]">
                <tr>
                  <th className="py-3 px-4 font-semibold">歌</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">決まり字</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">誤答</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">正解</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">正答率</th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">暗記</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE2D3] dark:divide-[#2A3830]">
                {weakList.map((item) => (
                  <tr key={item.poem.id} className="hover:bg-[#FAF7F0] dark:hover:bg-[#1F2B25]">
                    <td className="py-3.5 px-4">
                      <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                        第{item.poem.id}首 · {item.poem.author}
                      </p>
                      <p className="font-mincho font-semibold text-[#1C2420] dark:text-[#F3EFE6]">
                        {item.poem.kamiNoKu}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 font-mincho font-bold text-[#B08D3A] whitespace-nowrap">
                      {item.poem.kimariji}
                    </td>
                    <td className="py-3.5 px-3 font-mono-num text-[#9B2C2C] dark:text-[#E58A8A] font-semibold">
                      {item.wrong}
                    </td>
                    <td className="py-3.5 px-3 font-mono-num text-[#1B4332] dark:text-[#8CC6A7]">
                      {item.correct}
                    </td>
                    <td className="py-3.5 px-3 font-mono-num font-semibold">
                      {item.accuracy}%
                    </td>
                    <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                      {item.memorized ? '暗記済' : '未暗記'}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => navigate('memorize', { poemId: item.poem.id })}
                        className="text-xs font-medium text-[#1B4332] dark:text-[#C5A048] hover:underline cursor-pointer"
                      >
                        暗記へ
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
