import React from 'react';
import { BookOpen, Home, Swords, Trophy, HelpCircle } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { AppView } from '../types';

const NAV_ITEMS: { label: string; view: AppView; matches: AppView[]; icon: React.ComponentType<{ className?: string }> }[] = [
  { label: 'ホーム', view: 'home', matches: ['home', 'list', 'settings'], icon: Home },
  { label: '暗記', view: 'memorize', matches: ['memorize', 'kimariji', 'weak'], icon: BookOpen },
  { label: 'クイズ', view: 'quiz', matches: ['quiz', 'practice'], icon: HelpCircle },
  { label: '対戦', view: 'team', matches: ['npc', 'online', 'team'], icon: Swords },
  { label: '記録', view: 'records', matches: ['records'], icon: Trophy },
];

export function Header() {
  const { activeView, navigate, user, settings } = useApp();

  return (
    <>
      <header className="sticky top-0 z-30 bg-[#FAF7F0]/95 dark:bg-[#121815]/95 backdrop-blur border-b border-[#DDD5C5] dark:border-[#2A3830]">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-mincho text-2xl font-bold tracking-[0.14em] text-[#1B4332] dark:text-[#D9E7DF] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B08D3A]"
          >
            百覚
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4D5A53] dark:text-[#B4BEB8]">
            {NAV_ITEMS.map((item) => {
              const active = item.matches.includes(activeView);
              return (
                <button
                  key={item.view}
                  type="button"
                  onClick={() => navigate(item.view)}
                  className={[
                    'py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2',
                    active
                      ? 'text-[#1B4332] dark:text-[#F3EFE6] border-[#B08D3A]'
                      : 'border-transparent hover:text-[#1B4332] dark:hover:text-[#F3EFE6]',
                  ].join(' ')}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-medium hover:bg-[#143326] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={settings.displayName}
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-full object-cover"
                />
              ) : (
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold bg-[#B08D3A] text-[#FFFDF8]"
                >
                  {(settings.displayName || '歌').slice(0, 1)}
                </span>
              )}
              <span className="max-w-[96px] truncate">{user ? settings.displayName : '設定'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Compact mobile bottom navigation (<= 10% viewport height) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-15 bg-[#FAF7F0]/98 dark:bg-[#121815]/98 backdrop-blur border-t border-[#DDD5C5] dark:border-[#2A3830] flex items-center justify-around px-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.matches.includes(activeView);
          return (
            <button
              key={item.view}
              type="button"
              onClick={() => navigate(item.view)}
              className={[
                'flex flex-col items-center justify-center gap-0.5 min-w-[56px] py-1.5 text-[11px] font-medium transition-colors cursor-pointer',
                active
                  ? 'text-[#1B4332] dark:text-[#C5A048]'
                  : 'text-[#67736C] dark:text-[#96A39B]',
              ].join(' ')}
            >
              <Icon className="w-5 h-5" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
