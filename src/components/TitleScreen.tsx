import React from 'react';
import { Play, Volume2, VolumeX } from 'lucide-react';

interface TitleScreenProps {
  bestTimeSeconds: number | null;
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  bestTimeSeconds,
  muted,
  onStart,
  onToggleMute,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none select-none">
      {/* Atmospheric vignette framing the stormy moonlit chapel */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,9,15,0.52) 0%, rgba(6,9,15,0.18) 38%, rgba(6,9,15,0.88) 100%)',
        }}
      />

      {/* Top-Right Compact Circular Mobile Sound Button */}
      <div className="relative z-10 flex items-center justify-between px-5 pt-5 pointer-events-auto">
        {bestTimeSeconds !== null ? (
          <div className="font-mono text-xs text-[#b5bfcc] tabular-nums">
            Best Escape · {formatDuration(bestTimeSeconds)}
          </div>
        ) : (
          <div />
        )}

        <button
          type="button"
          onClick={onToggleMute}
          className="w-11 h-11 rounded-full flex items-center justify-center bg-[#090d15]/78 border border-white/20 text-[#dce3ed] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] active:scale-95 transition-transform cursor-pointer"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
        >
          {muted ? <VolumeX className="w-4.5 h-4.5" /> : <Volume2 className="w-4.5 h-4.5" />}
        </button>
      </div>

      {/* Bottom-Centered Mobile Game Launch Lockup */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 pb-10 sm:pb-12 pointer-events-auto">
        <svg
          viewBox="0 0 460 108"
          className="w-full max-w-[360px] sm:max-w-[430px] h-auto mb-3"
          role="img"
          aria-label="Ashenhollow"
        >
          <line x1="20" y1="16" x2="206" y2="16" stroke="rgba(214,220,229,0.24)" strokeWidth="1" />
          <path
            d="M222 24 L230 6 L238 24 M230 2 L230 14 M225 8 L235 8"
            fill="none"
            stroke="#d98a2b"
            strokeWidth="1.25"
          />
          <line x1="254" y1="16" x2="440" y2="16" stroke="rgba(214,220,229,0.24)" strokeWidth="1" />

          <text
            x="230"
            y="78"
            textAnchor="middle"
            fill="#eef2f7"
            fontFamily="Cinzel, Georgia, serif"
            fontSize="46"
            fontWeight="600"
            letterSpacing="6"
          >
            ASHENHOLLOW
          </text>
          <line x1="36" y1="96" x2="424" y2="96" stroke="rgba(214,220,229,0.16)" strokeWidth="1" />
        </svg>

        <p className="text-xs sm:text-sm text-[#b9c3d0] max-w-sm leading-relaxed mb-7">
          Restore all four power relays across the storm-soaked valley and escape through the North
          Gate. Hide indoors, hold your breath, and survive the dark.
        </p>

        <button
          type="button"
          onClick={onStart}
          className="w-full max-w-[260px] h-14 rounded-2xl flex items-center justify-center gap-2.5 text-sm font-semibold tracking-wider uppercase text-[#06090f] bg-[#edf1f7] hover:bg-white active:scale-[0.97] shadow-[0_10px_28px_rgba(0,0,0,0.5)] transition-transform cursor-pointer"
        >
          <Play className="w-4.5 h-4.5 fill-current" />
          <span>Play</span>
        </button>
      </div>
    </div>
  );
};
