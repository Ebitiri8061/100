import React, { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, Volume2, XCircle } from 'lucide-react';
import { POEMS, shuffleArray } from '../data/poems';
import { useApp } from '../contexts/AppContext';
import { playSfx, speakJapanese } from '../lib/audio';
import type { Poem, QuizMode } from '../types';

interface Question {
  poem: Poem;
  options: string[];
  correctOption: string;
  promptLabel: string;
  promptMain: string;
  promptSub?: string;
}

const MODE_OPTIONS: { value: QuizMode; label: string; desc: string }[] = [
  { value: 'kami-to-shimo', label: '上の句 → 下の句', desc: '上の句から正しい下の句を4択で解答' },
  { value: 'shimo-to-kami', label: '下の句 → 上の句', desc: '下の句から対応する上の句を4択で解答' },
  { value: 'author', label: '作者当て', desc: '歌から詠んだ歌人を4択で解答' },
  { value: 'kimariji', label: '決まり字クイズ', desc: '歌の正しい決まり字を4択で解答' },
  { value: 'random-100', label: '100首ランダムテスト', desc: '全100首を対象に出題形式を織り交ぜて挑戦' },
];

export function QuizView({ initialWeakOnly = false }: { initialWeakOnly?: boolean }) {
  const { recordQuizAnswer, progress, navigate, settings } = useApp();

  const [mode, setMode] = useState<QuizMode>('kami-to-shimo');
  const [count, setCount] = useState<10 | 20 | 50 | 100>(10);
  const [weakOnly, setWeakOnly] = useState(initialWeakOnly);
  const [phase, setPhase] = useState<'setup' | 'playing' | 'result'>('setup');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongPoems, setWrongPoems] = useState<Poem[]>([]);

  const weakPool = useMemo(() => {
    return POEMS.filter((p) => {
      const st = progress[p.id];
      return st && st.wrongCount > 0;
    }).sort((a, b) => {
      const sa = progress[a.id];
      const sb = progress[b.id];
      const accA = sa ? sa.correctCount / Math.max(1, sa.correctCount + sa.wrongCount) : 1;
      const accB = sb ? sb.correctCount / Math.max(1, sb.correctCount + sb.wrongCount) : 1;
      return accA - accB || (sb?.wrongCount || 0) - (sa?.wrongCount || 0);
    });
  }, [progress]);

  const buildQuestions = () => {
    const sourceBase = weakOnly && weakPool.length >= 4 ? weakPool : POEMS;
    const total = mode === 'random-100' ? 100 : Math.min(count, sourceBase.length);
    const chosen = shuffleArray(sourceBase).slice(0, total);
    const generated: Question[] = chosen.map((poem) => {
      const activeMode: QuizMode =
        mode === 'random-100'
          ? (['kami-to-shimo', 'shimo-to-kami', 'author', 'kimariji'] as const)[
              Math.floor(Math.random() * 4)
            ]
          : mode;

      const distractors = shuffleArray(POEMS.filter((p) => p.id !== poem.id)).slice(0, 3);

      if (activeMode === 'kami-to-shimo') {
        const correctOption = poem.shimoNoKu;
        return {
          poem,
          promptLabel: `第${poem.id}首 · 下の句を選ぶ`,
          promptMain: poem.kamiNoKu,
          promptSub: poem.kamiNoKuKana,
          correctOption,
          options: shuffleArray([correctOption, ...distractors.map((d) => d.shimoNoKu)]),
        };
      }
      if (activeMode === 'shimo-to-kami') {
        const correctOption = poem.kamiNoKu;
        return {
          poem,
          promptLabel: `第${poem.id}首 · 上の句を選ぶ`,
          promptMain: poem.shimoNoKu,
          promptSub: poem.shimoNoKuKana,
          correctOption,
          options: shuffleArray([correctOption, ...distractors.map((d) => d.kamiNoKu)]),
        };
      }
      if (activeMode === 'author') {
        const correctOption = `${poem.author}`;
        return {
          poem,
          promptLabel: `第${poem.id}首 · 作者を選ぶ`,
          promptMain: `${poem.kamiNoKu}\n${poem.shimoNoKu}`,
          correctOption,
          options: shuffleArray([correctOption, ...distractors.map((d) => d.author)]),
        };
      }
      // kimariji
      const correctOption = `${poem.kimariji}（${poem.kimarijiLength}字）`;
      const dOptions = distractors.map((d) => `${d.kimariji}（${d.kimarijiLength}字）`);
      return {
        poem,
        promptLabel: `第${poem.id}首 · 決まり字を選ぶ`,
        promptMain: poem.shimoNoKu,
        promptSub: `作者：${poem.author}`,
        correctOption,
        options: shuffleArray([correctOption, ...dOptions]),
      };
    });

    setQuestions(generated);
    setCurrentIdx(0);
    setSelectedOption(null);
    setCorrectCount(0);
    setWrongPoems([]);
    setPhase('playing');
  };

  const handleSelect = (opt: string) => {
    if (selectedOption !== null) return;
    const q = questions[currentIdx];
    const isCorrect = opt === q.correctOption;
    setSelectedOption(opt);
    recordQuizAnswer(q.poem.id, isCorrect);
    if (isCorrect) {
      setCorrectCount((c) => c + 1);
      playSfx('correct', settings.soundEffects, settings.volume);
    } else {
      setWrongPoems((prev) => [...prev, q.poem]);
      playSfx('foul', settings.soundEffects, settings.volume);
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      setPhase('result');
      playSfx('victory', settings.soundEffects, settings.volume);
    } else {
      setCurrentIdx((i) => i + 1);
      setSelectedOption(null);
    }
  };

  if (phase === 'setup') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-6">
        <div>
          <h1 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
            {weakOnly ? '苦手克服クイズ' : 'クイズモード'}
          </h1>
          <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9] mt-1">
            形式と出題数を選んで実力を試しましょう。間違えた歌は自動で苦手リストに記録されます。
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {MODE_OPTIONS.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => {
                setMode(m.value);
                if (m.value === 'random-100') setCount(100);
              }}
              className={[
                'text-left p-4 rounded-xl border transition-all cursor-pointer',
                mode === m.value
                  ? 'border-[#1B4332] bg-[#E8F0EB] dark:bg-[#1E3328] dark:border-[#6EA888]'
                  : 'border-[#DDD5C5] dark:border-[#2A3830] bg-[#FFFDF8] dark:bg-[#19231E] hover:border-[#B08D3A]',
              ].join(' ')}
            >
              <p className="font-mincho font-bold text-base text-[#1C2420] dark:text-[#F3EFE6]">
                {m.label}
              </p>
              <p className="text-xs text-[#5E6862] dark:text-[#A4B0A9] mt-1 leading-relaxed">
                {m.desc}
              </p>
            </button>
          ))}
        </div>

        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#1C2420] dark:text-[#F3EFE6]">出題数</p>
              <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                {mode === 'random-100' ? '100首ランダムテストは全100問固定です' : '挑戦したい問題数を選択'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {([10, 20, 50, 100] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={mode === 'random-100' && n !== 100}
                  onClick={() => setCount(n)}
                  className={[
                    'px-4 py-2 rounded-lg font-mono-num text-sm font-semibold border transition-colors cursor-pointer disabled:opacity-40',
                    count === n
                      ? 'bg-[#1B4332] text-[#FAF7F0] border-[#1B4332]'
                      : 'border-[#DDD5C5] dark:border-[#2E3E36] text-[#1C2420] dark:text-[#F3EFE6]',
                  ].join(' ')}
                >
                  {n}問
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-[#EAE2D3] dark:border-[#2A3830]">
            <div>
              <p className="text-sm font-semibold text-[#1C2420] dark:text-[#F3EFE6]">
                苦手な歌を優先出題
              </p>
              <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                現在の苦手候補：{weakPool.length}首（4首未満の場合は全首から出題）
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWeakOnly((v) => !v)}
              className={[
                'px-4 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors',
                weakOnly
                  ? 'bg-[#9B2C2C] text-white border-[#9B2C2C]'
                  : 'border-[#DDD5C5] dark:border-[#2E3E36] text-[#5E6862] dark:text-[#A4B0A9]',
              ].join(' ')}
            >
              {weakOnly ? '優先 ON' : 'OFF'}
            </button>
          </div>

          <button
            type="button"
            onClick={buildQuestions}
            className="w-full py-3 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-semibold hover:bg-[#143326] transition-colors cursor-pointer"
          >
            クイズを開始する
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'result') {
    const wrongCount = questions.length - correctCount;
    const accuracy = Math.round((correctCount / Math.max(1, questions.length)) * 100);

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-6">
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] karuta-frame-gold rounded-2xl p-8 text-center space-y-4">
          <p className="text-xs tracking-widest text-[#B08D3A] font-semibold">結果発表</p>
          <h1 className="font-mincho text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
            正答率 <span className="font-mono-num text-[#1B4332] dark:text-[#8CC6A7]">{accuracy}%</span>
          </h1>
          <div className="flex justify-center gap-8 pt-2 font-mono-num text-sm">
            <span className="text-[#1B4332] dark:text-[#8CC6A7] font-semibold">正解 {correctCount}</span>
            <span className="text-[#9B2C2C] dark:text-[#E58A8A] font-semibold">不正解 {wrongCount}</span>
            <span className="text-[#5E6862] dark:text-[#A4B0A9]">全 {questions.length}問</span>
          </div>
          <div className="flex justify-center gap-3 pt-4">
            <button
              type="button"
              onClick={buildQuestions}
              className="px-5 py-2.5 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              もう一度挑戦
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="px-5 py-2.5 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] text-sm font-medium cursor-pointer"
            >
              条件を変更
            </button>
          </div>
        </div>

        {wrongPoems.length > 0 && (
          <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EAE2D3] dark:border-[#2A3830]">
              <h2 className="font-mincho text-lg font-bold text-[#1C2420] dark:text-[#F3EFE6]">
                間違えた歌（{wrongPoems.length}首）
              </h2>
            </div>
            <div className="divide-y divide-[#EAE2D3] dark:divide-[#2A3830]">
              {wrongPoems.map((p) => (
                <div
                  key={`${p.id}-${Math.random()}`}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                      第{p.id}首 · {p.author} · 決まり字「{p.kimariji}」
                    </p>
                    <p className="font-mincho text-base font-semibold text-[#1C2420] dark:text-[#F3EFE6] mt-0.5">
                      {p.kamiNoKu} / {p.shimoNoKu}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('memorize', { poemId: p.id })}
                    className="self-start sm:self-center px-3.5 py-1.5 rounded-lg border border-[#1B4332] text-xs font-medium text-[#1B4332] dark:text-[#8CC6A7] whitespace-nowrap cursor-pointer"
                  >
                    暗記で確認
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const q = questions[currentIdx];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-6">
      <div className="flex items-center justify-between text-sm">
        <span className="font-mono-num font-semibold text-[#1B4332] dark:text-[#8CC6A7]">
          第 {currentIdx + 1} / {questions.length} 問
        </span>
        <span className="font-mono-num text-[#5E6862] dark:text-[#A4B0A9]">
          正解 {correctCount}
        </span>
      </div>

      <div className="bg-[#FFFDF8] dark:bg-[#19231E] karuta-frame rounded-2xl p-6 sm:p-8 space-y-6 animate-karuta-pop" key={currentIdx}>
        <div className="flex items-center justify-between">
          <p className="text-xs text-[#8A6B2F] dark:text-[#E5C97B] font-semibold">
            {q.promptLabel}
          </p>
          <button
            type="button"
            onClick={() =>
              speakJapanese(q.poem.kamiNoKuKana.replace(/\s+/g, '、'), {
                volume: settings.volume,
                rate: settings.speechRate,
              })
            }
            className="text-xs text-[#1B4332] dark:text-[#8CC6A7] flex items-center gap-1 cursor-pointer hover:underline"
          >
            <Volume2 className="w-4 h-4" />
            読み上げる
          </button>
        </div>

        <div className="text-center py-4 space-y-2">
          <p className="font-mincho text-2xl sm:text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6] whitespace-pre-line leading-relaxed">
            {q.promptMain}
          </p>
          {q.promptSub && (
            <p className="font-mincho text-sm text-[#5E6862] dark:text-[#A4B0A9]">{q.promptSub}</p>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {q.options.map((opt) => {
            const isSelected = selectedOption === opt;
            const isCorrect = opt === q.correctOption;
            let stateStyle =
              'border-[#DDD5C5] dark:border-[#2E3E36] bg-[#FAF7F0] dark:bg-[#131B17] hover:border-[#1B4332]';
            if (selectedOption !== null) {
              if (isCorrect) {
                stateStyle =
                  'border-[#1B4332] bg-[#E8F0EB] dark:bg-[#1B3829] text-[#1B4332] dark:text-[#A9DFBF]';
              } else if (isSelected && !isCorrect) {
                stateStyle =
                  'border-[#9B2C2C] bg-[#FBECEC] dark:bg-[#3A2020] text-[#9B2C2C] dark:text-[#F09A9A]';
              } else {
                stateStyle = 'border-[#E6DFD2] dark:border-[#26332C] opacity-55';
              }
            }

            return (
              <button
                key={opt}
                type="button"
                disabled={selectedOption !== null}
                onClick={() => handleSelect(opt)}
                className={[
                  'p-4 rounded-xl border text-left font-mincho text-base sm:text-lg font-semibold transition-all cursor-pointer flex items-center justify-between gap-2',
                  stateStyle,
                ].join(' ')}
              >
                <span>{opt}</span>
                {selectedOption !== null && isCorrect && (
                  <CheckCircle2 className="w-5 h-5 shrink-0 text-[#1B4332] dark:text-[#8CC6A7]" />
                )}
                {selectedOption !== null && isSelected && !isCorrect && (
                  <XCircle className="w-5 h-5 shrink-0 text-[#9B2C2C] dark:text-[#E58A8A]" />
                )}
              </button>
            );
          })}
        </div>

        {selectedOption !== null && (
          <div className="pt-4 border-t border-[#EAE2D3] dark:border-[#2A3830] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-[#55615A] dark:text-[#B4BEB8] space-y-0.5">
              <p className="font-semibold text-[#1C2420] dark:text-[#F3EFE6]">
                第{q.poem.id}首 {q.poem.author} · 決まり字「{q.poem.kimariji}」
              </p>
              <p>{q.poem.translation}</p>
            </div>
            <button
              type="button"
              onClick={handleNext}
              className="px-6 py-2.5 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-medium hover:bg-[#143326] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {currentIdx + 1 >= questions.length ? '結果を見る' : '次の問題'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
