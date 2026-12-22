import React from 'react';
import { LogIn, LogOut, Volume2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { speakJapanese } from '../lib/audio';

const AVATAR_COLORS = ['#1B4332', '#9B2C2C', '#2B4C7E', '#8A6B2F', '#4A3F55', '#2F5D50'];

export function SettingsView() {
  const { user, login, logout, settings, updateSettings, showToast } = useApp();

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-14 space-y-6">
      <div>
        <h1 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1C2420] dark:text-[#F3EFE6]">
          設定・アカウント
        </h1>
        <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9] mt-1">
          音声読み上げ、表示テーマ、プロフィール、クラウド同期を設定します。
        </p>
      </div>

      {/* Account section */}
      <section className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-6 space-y-4">
        <h2 className="font-mincho text-lg font-bold">アカウント連携</h2>
        {user ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={settings.displayName}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border border-[#B08D3A]/40"
                />
              ) : (
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold text-white"
                  style={{ backgroundColor: settings.avatarColor }}
                >
                  {(settings.displayName || '歌').slice(0, 1)}
                </div>
              )}
              <div className="min-w-0">
                <p className="font-semibold truncate">{user.displayName || settings.displayName}</p>
                <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0] truncate">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="px-4 py-2 rounded-lg border border-[#9B2C2C] text-[#9B2C2C] dark:text-[#F09A9A] text-sm font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              ログアウト
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[#5E6862] dark:text-[#A4B0A9] max-w-md">
              Googleアカウントでログインすると、100首の暗記進捗や対戦戦績がクラウド（Firestore）に自動保存されます。
            </p>
            <button
              type="button"
              onClick={() => void login()}
              className="px-5 py-2.5 rounded-lg bg-[#1B4332] text-[#FAF7F0] text-sm font-medium flex items-center gap-2 hover:bg-[#143326] cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Googleでログイン
            </button>
          </div>
        )}
      </section>

      {/* Profile */}
      <section className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-6 space-y-5">
        <h2 className="font-mincho text-lg font-bold">プロフィール設定</h2>
        <div className="space-y-2">
          <label className="text-sm font-medium block">ユーザー名（対戦・ロビーに表示）</label>
          <input
            type="text"
            maxLength={20}
            value={settings.displayName}
            onChange={(e) => updateSettings({ displayName: e.target.value })}
            className="w-full max-w-sm px-4 py-2 rounded-lg border border-[#DDD5C5] dark:border-[#2E3E36] bg-[#FAF7F0] dark:bg-[#131B17] text-sm focus:outline-none focus:border-[#1B4332]"
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium block">アイコンカラー</label>
          <div className="flex gap-2.5">
            {AVATAR_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => updateSettings({ avatarColor: color })}
                className={[
                  'w-8 h-8 rounded-full cursor-pointer transition-transform',
                  settings.avatarColor === color ? 'ring-2 ring-offset-2 ring-[#B08D3A] scale-110' : '',
                ].join(' ')}
                style={{ backgroundColor: color }}
                aria-label={color}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Audio & Display */}
      <section className="bg-[#FFFDF8] dark:bg-[#19231E] border border-[#DDD5C5] dark:border-[#2A3830] rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-mincho text-lg font-bold">音声・表示設定</h2>
          <button
            type="button"
            onClick={() => {
              speakJapanese('あきのたの、かりほのいほの、とまをあらみ', {
                volume: settings.volume,
                rate: settings.speechRate,
              });
              showToast('テスト読み上げ中…');
            }}
            className="px-3 py-1.5 rounded-lg border border-[#1B4332] text-xs font-medium text-[#1B4332] dark:text-[#8CC6A7] flex items-center gap-1 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            試聴
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span>音量</span>
            <span className="font-mono-num">{Math.round(settings.volume * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={settings.volume}
            onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
            className="w-full accent-[#1B4332]"
          />
        </div>

        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span>読み上げ速度</span>
            <span className="font-mono-num">{settings.speechRate.toFixed(2)}倍</span>
          </div>
          <input
            type="range"
            min="0.6"
            max="1.5"
            step="0.05"
            value={settings.speechRate}
            onChange={(e) => updateSettings({ speechRate: Number(e.target.value) })}
            className="w-full accent-[#1B4332]"
          />
        </div>

        <div className="divide-y divide-[#EAE2D3] dark:divide-[#2A3830] pt-2">
          {[
            {
              label: '効果音',
              desc: '札取り・正解・お手つき・勝利時の効果音を鳴らす',
              val: settings.soundEffects,
              toggle: () => updateSettings({ soundEffects: !settings.soundEffects }),
            },
            {
              label: '札の縦書き表示',
              desc: '下の句の札を伝統的な縦書きで表示する',
              val: settings.verticalCardText,
              toggle: () => updateSettings({ verticalCardText: !settings.verticalCardText }),
            },
            {
              label: '決まり字ヒント表示',
              desc: '暗記モードや練習時に決まり字を強調表示する',
              val: settings.showKimarijiHint,
              toggle: () => updateSettings({ showKimarijiHint: !settings.showKimarijiHint }),
            },
            {
              label: 'ダークテーマ（夜帳）',
              desc: '暗い環境で見やすい深緑ナイトモードに切り替える',
              val: settings.theme === 'night',
              toggle: () =>
                updateSettings({ theme: settings.theme === 'night' ? 'washi' : 'night' }),
            },
          ].map((item) => (
            <div key={item.label} className="py-3.5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">{item.label}</p>
                <p className="text-xs text-[#6B6355] dark:text-[#9CA8A0]">{item.desc}</p>
              </div>
              <button
                type="button"
                onClick={item.toggle}
                className={[
                  'px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer shrink-0',
                  item.val
                    ? 'bg-[#1B4332] text-[#FAF7F0] border-[#1B4332]'
                    : 'border-[#DDD5C5] dark:border-[#2E3E36] text-[#5E6862]',
                ].join(' ')}
              >
                {item.val ? 'ON' : 'OFF'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
