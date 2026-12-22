import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Flame,
  HelpCircle,
  Layers,
  List,
  Settings,
  Swords,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { AppView } from '../types';

const HERO_IMG = '/src/assets/images/hero_hyakkaku_tatami_1797894539034.jpg';
const CREST_IMG = '/src/assets/images/hyakkaku_emblem_crest_1797894540366.jpg';

const MODE_LABELS: Record<string, string> = {
  practice: '札取り練習',
  'npc-solo': 'NPC個人戦',
  'npc-team': 'NPCチーム戦',
  'online-solo': 'オンライン個人戦',
  'online-team': 'オンラインチーム戦',
};

const MENUS: {
  id: number;
  title: string;
  desc: string;
  view: AppView;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: 'green' | 'red';
}[] = [
  { id: 1, title: '暗記する', desc: '1首ずつ上の句から下の句を覚える', view: 'memorize', icon: BookOpen },
  { id: 2, title: 'クイズ', desc: '4択・作者当て・決まり字・100首テスト', view: 'quiz', icon: HelpCircle },
  { id: 3, title: '札取り練習', desc: '読み上げに合わせて下の句の札を取る', view: 'practice', icon: Layers },
  { id: 4, title: 'NPC対戦', desc: '初級〜達人のNPCと本格・ゲーム対戦', view: 'npc', icon: Bot },
  { id: 5, title: 'オンライン対戦', desc: '最大4人の個人戦をルームで同時対戦', view: 'online', icon: Swords, highlight: 'green' },
  { id: 6, title: 'チーム対戦', desc: '2対2で力を合わせる本格チーム戦', view: 'team', icon: Users, highlight: 'red' },
  { id: 7, title: '苦手克服', desc: '間違えた歌を優先的に反復学習する', view: 'weak', icon: Target },
  { id: 8, title: '学習記録', desc: '暗記率・勝率・日別推移を確認する', view: 'records', icon: Trophy },
  { id: 9, title: '百人一首一覧', desc: '全100首の作者・決まり字・解説を検索', view: 'list', icon: List },
  { id: 10, title: '設定', desc: '音量・読み上げ速度・テーマ・アカウント', view: 'settings', icon: Settings },
];

export function HomeView() {
  const { navigate, user, settings, memorizedCount, streakDays, todayLog, matches } = useApp();
  const unmemorizedCount = 100 - memorizedCount;
  const pct = Math.round((memorizedCount / 100) * 100);
  const recentMatches = matches.slice(0, 3);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-10">
      {/* Split Hero */}
      <section className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-xl overflow-hidden border border-[#DDD5C5] dark:border-[#2A3830] bg-[#F4EFE4] shrink-0">
              <img
                src={CREST_IMG}
                alt="百覚の紋章"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-[#6B6355] dark:text-[#A7B2AC] tracking-wider">
                百人一首学習・対戦アプリ
              </p>
              <h1 className="font-mincho text-3xl sm:text-4xl font-bold text-[#1B4332] dark:text-[#F3EFE6] tracking-wider">
                百覚 <span className="text-base font-normal text-[#8A6B2F] dark:text-[#C5A048] tracking-normal">ひゃっかく</span>
              </h1>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="font-mincho text-xl sm:text-2xl font-semibold text-[#1C2420] dark:text-[#F3EFE6] text-balance">
              100首を覚えて、100首で勝負する。
            </h2>
            <p className="text-sm text-[#55615A] dark:text-[#B4BEB8] leading-relaxed max-w-xl">
              暗記・クイズ・決まり字の習得から、NPC対戦・友達との個人戦・2対2のチーム戦まで。和の静けさの中で百人一首を学び競い合えます。
            </p>
          </div>

          {/* User greeting row */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#EAE2D3] dark:border-[#2A3830]">
            <div className="flex items-center gap-3 min-w-0">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={settings.displayName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border border-[#B08D3A]/40 shrink-0"
                />
              ) : (
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center font-mincho font-bold text-[#FFFDF8] shrink-0"
                  style={{ backgroundColor: settings.avatarColor || '#1B4332' }}
                >
                  {(settings.displayName || '歌').slice(0, 1)}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1C2420] dark:text-[#F3EFE6] truncate">
                  {settings.displayName}
                </p>
                <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                  {user ? 'クラウド同期中' : 'ゲスト利用中（設定からログイン可）'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('memorize')}
                className="px-4 py-2 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-medium hover:bg-[#143326] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
              >
                <span>暗記を続ける</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('team')}
                className="px-4 py-2 rounded-lg border border-[#9B2C2C] text-[#9B2C2C] dark:text-[#F09A9A] dark:border-[#C25B5B] text-sm font-medium hover:bg-[#9B2C2C]/8 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                2対2チーム戦
              </button>
            </div>
          </div>
        </div>

        {/* Hero Photograph */}
        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#DDD5C5] dark:border-[#2A3830] min-h-[240px] bg-[#24322B]">
          <img
            src={HERO_IMG}
            alt="畳の上に並べられた百人一首の札"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101C16]/80 via-[#101C16]/25 to-transparent flex flex-col justify-end p-6 text-[#FAF7F0]">
            <p className="text-xs tracking-wider text-[#E5C97B] mb-1">決まり字を鍛える</p>
            <p className="font-mincho text-lg font-semibold mb-3">
              1字から6字決まりまで全100首を正確に収録
            </p>
            <button
              type="button"
              onClick={() => navigate('kimariji')}
              className="self-start text-sm font-medium text-[#FAF7F0] underline underline-offset-4 hover:text-[#E5C97B] transition-colors cursor-pointer"
            >
              決まり字練習を開く
            </button>
          </div>
        </div>
      </section>

      {/* Progress KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-5">
          <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0] mb-1.5">暗記済みの歌数</p>
          <p className="font-mono-num text-3xl font-bold text-[#1B4332] dark:text-[#8CC6A7]">
            {memorizedCount}
            <span className="text-sm font-normal text-[#6B6355] dark:text-[#9CA8A0] ml-1">/ 100首</span>
          </p>
        </div>
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-5">
          <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0] mb-1.5">未暗記の歌数</p>
          <p className="font-mono-num text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
            {unmemorizedCount}
            <span className="text-sm font-normal text-[#6B6355] dark:text-[#9CA8A0] ml-1">首</span>
          </p>
        </div>
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-5">
          <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0] mb-1.5">今日の学習状況</p>
          <p className="font-mono-num text-3xl font-bold text-[#B08D3A] dark:text-[#E5C97B]">
            {todayLog.studiedCount}
            <span className="text-sm font-normal text-[#6B6355] dark:text-[#9CA8A0] ml-1">
              回 · クイズ{todayLog.quizCount}
            </span>
          </p>
        </div>
        <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-5">
          <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0] mb-1.5 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-[#B08D3A]" />
            連続学習日数
          </p>
          <p className="font-mono-num text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
            {streakDays}
            <span className="text-sm font-normal text-[#6B6355] dark:text-[#9CA8A0] ml-1">日</span>
          </p>
        </div>
      </section>

      {/* Overall progress bar */}
      <section className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-5">
        <div className="flex items-center justify-between text-sm mb-2.5">
          <span className="font-medium text-[#1C2420] dark:text-[#F3EFE6]">学習進捗</span>
          <span className="font-mono-num font-semibold text-[#1B4332] dark:text-[#8CC6A7]">{pct}%</span>
        </div>
        <div className="w-full h-2.5 bg-[#EAE2D3] dark:bg-[#27332C] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#1B4332] dark:bg-[#5E9E7B] transition-all duration-300 rounded-full"
            style={{ width: `${pct}%` }}
          />
        </div>
      </section>

      {/* 10 Main Menus */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <h2 className="font-mincho text-2xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
            学習・対戦メニュー
          </h2>
          <button
            type="button"
            onClick={() => navigate('kimariji')}
            className="text-sm font-medium text-[#1B4332] dark:text-[#C5A048] hover:underline cursor-pointer whitespace-nowrap"
          >
            決まり字練習へ
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {MENUS.map((menu) => {
            const Icon = menu.icon;
            const accentClass =
              menu.highlight === 'red'
                ? 'border-[#9B2C2C]/45 hover:border-[#9B2C2C]'
                : menu.highlight === 'green'
                  ? 'border-[#1B4332]/45 hover:border-[#1B4332]'
                  : 'border-[#DDD5C5] dark:border-[#2A3830] hover:border-[#B08D3A]';
            return (
              <button
                key={menu.id}
                type="button"
                onClick={() => navigate(menu.view)}
                className={[
                  'group text-left bg-[#FFFDF8] dark:bg-[#19231E] border rounded-xl p-4 transition-all duration-150 hover:-translate-y-0.5 cursor-pointer flex flex-col gap-3',
                  accentClass,
                ].join(' ')}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-xs text-[#7E7464] dark:text-[#96A39B]">
                    {String(menu.id).padStart(2, '0')}
                  </span>
                  <Icon
                    className={[
                      'w-5 h-5',
                      menu.highlight === 'red'
                        ? 'text-[#9B2C2C] dark:text-[#E58A8A]'
                        : 'text-[#1B4332] dark:text-[#C5A048]',
                    ].join(' ')}
                  />
                </div>
                <div>
                  <h3 className="font-mincho text-lg font-bold text-[#1C2420] dark:text-[#F3EFE6] group-hover:text-[#1B4332] dark:group-hover:text-[#E5C97B] transition-colors">
                    {menu.title}
                  </h3>
                  <p className="text-xs text-[#5E6862] dark:text-[#A4B0A9] mt-1 leading-relaxed">
                    {menu.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Results */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <h2 className="font-mincho text-2xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
            最近の成績
          </h2>
          {matches.length > 0 && (
            <button
              type="button"
              onClick={() => navigate('records')}
              className="text-sm font-medium text-[#1B4332] dark:text-[#C5A048] hover:underline cursor-pointer"
            >
              すべて見る
            </button>
          )}
        </div>

        {recentMatches.length === 0 ? (
          <div className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-[#55615A] dark:text-[#B4BEB8]">
              まだ対戦記録がありません。まずは札取り練習やNPC対戦に挑戦してみましょう。
            </p>
            <button
              type="button"
              onClick={() => navigate('npc')}
              className="px-4 py-2 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-medium hover:bg-[#143326] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              NPC対戦を始める
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#EAE2D3] dark:divide-[#2A3830] bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-xl">
            {recentMatches.map((m) => (
              <div
                key={m.id}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={[
                      'font-semibold',
                      m.isDraw
                        ? 'text-[#8A6B2F] dark:text-[#E5C97B]'
                        : m.won
                          ? 'text-[#1B4332] dark:text-[#8CC6A7]'
                          : 'text-[#9B2C2C] dark:text-[#E58A8A]',
                    ].join(' ')}
                  >
                    {m.isDraw ? '引分' : m.won ? '勝利' : '敗北'}
                  </span>
                  <span className="text-[#8E8575]">·</span>
                  <span className="font-medium text-[#1C2420] dark:text-[#F3EFE6]">
                    {MODE_LABELS[m.mode] || m.mode}
                  </span>
                  <span className="text-[#8E8575]">·</span>
                  <span className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">
                    {m.ruleSet === 'competitive' ? '本格競技' : 'ゲームモード'}
                  </span>
                </div>
                <div className="font-mono-num text-xs text-[#55615A] dark:text-[#B4BEB8]">
                  {typeof m.teamScore === 'number' && typeof m.opponentScore === 'number'
                    ? `チーム ${m.teamScore} - ${m.opponentScore} · 取得${m.cardsTaken}枚`
                    : `${m.playerScore}点 · 取得${m.cardsTaken}枚`}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
