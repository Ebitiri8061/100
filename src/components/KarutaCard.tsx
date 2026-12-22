import React from 'react';
import type { TeamId } from '../types';

interface KarutaCardProps {
  shimoNoKuKana: string;
  poemId?: number;
  vertical?: boolean;
  claimedBy?: string | null;
  claimedTeam?: TeamId | null;
  isHighlighted?: boolean;
  isWrongFlash?: boolean;
  disabled?: boolean;
  compact?: boolean;
  showIdHint?: boolean;
  kimarijiHint?: string;
  onClick?: () => void;
}

export function KarutaCard({
  shimoNoKuKana,
  poemId,
  vertical = true,
  claimedBy,
  claimedTeam,
  isHighlighted = false,
  isWrongFlash = false,
  disabled = false,
  compact = false,
  showIdHint = false,
  kimarijiHint,
  onClick,
}: KarutaCardProps) {
  const lines = shimoNoKuKana.split(' ').filter(Boolean);
  const isClaimed = Boolean(claimedBy);

  const teamRing =
    claimedTeam === 'A'
      ? 'ring-2 ring-[#1B4332] bg-[#E8F0EB] dark:bg-[#1B3328]'
      : claimedTeam === 'B'
        ? 'ring-2 ring-[#9B2C2C] bg-[#FBECEC] dark:bg-[#3A2020]'
        : '';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || isClaimed}
      className={[
        'relative select-none rounded-md transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B08D3A]',
        'bg-[#FFFDF8] dark:bg-[#1D2722] text-[#1C2420] dark:text-[#F3EFE6]',
        isHighlighted ? 'karuta-frame-gold scale-[1.03]' : 'karuta-frame',
        isClaimed ? `${teamRing} opacity-65 animate-karuta-claim cursor-default` : '',
        isWrongFlash ? 'animate-foul-shake ring-2 ring-[#9B2C2C]' : '',
        !disabled && !isClaimed ? 'cursor-pointer hover:-translate-y-1 active:scale-[0.97]' : '',
        compact ? 'min-h-[112px] sm:min-h-[132px] p-3' : 'min-h-[144px] sm:min-h-[168px] p-4',
        'w-full flex items-center justify-center',
      ].join(' ')}
    >
      {showIdHint && poemId && (
        <span className="absolute top-2 left-2 font-mono-num text-[11px] text-[#7D7465] dark:text-[#9CA8A0]">
          {poemId}
        </span>
      )}

      {kimarijiHint && !isClaimed && (
        <span className="absolute bottom-2 right-2 text-[11px] font-medium text-[#B08D3A]">
          {kimarijiHint}
        </span>
      )}

      {vertical ? (
        <div
          className={[
            'writing-vertical font-mincho font-semibold leading-relaxed tracking-widest text-center',
            compact ? 'text-[15px] sm:text-[17px]' : 'text-[17px] sm:text-[20px]',
            'flex flex-col gap-1.5 items-start max-h-[130px]',
          ].join(' ')}
        >
          {lines.map((line, i) => (
            <span key={i}>{line}</span>
          ))}
        </div>
      ) : (
        <div
          className={[
            'font-mincho font-semibold leading-relaxed tracking-wide text-center',
            compact ? 'text-[15px] sm:text-[17px]' : 'text-[17px] sm:text-[19px]',
          ].join(' ')}
        >
          {lines.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      )}

      {isClaimed && (
        <div
          className={[
            'absolute inset-x-2 bottom-2 py-1 px-2 rounded text-[11px] font-medium text-center truncate',
            claimedTeam === 'B'
              ? 'bg-[#9B2C2C] text-white'
              : 'bg-[#1B4332] text-[#FAF7F0]',
          ].join(' ')}
        >
          {claimedTeam ? `チーム${claimedTeam} · ` : ''}
          {claimedBy}
        </div>
      )}
    </button>
  );
}
