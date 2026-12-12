import React from 'react';
import { GameHudSnapshot } from '../game/types';
import { formatDuration } from './TitleScreen';

interface GameModalsProps {
  hud: GameHudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnToTitle: () => void;
  onToggleMute: () => void;
  onSetSensitivity: (val: number) => void;
}

export const GameModals: React.FC<GameModalsProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnToTitle,
  onToggleMute,
  onSetSensitivity,
}) => {
  if (hud.phase === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-[#06090f]/86 p-4">
        <div className="w-full max-w-sm rounded-2xl bg-[#0c111a] border border-white/15 p-6">
          <div className="w-10 h-1 rounded-full bg-white/15 mx-auto mb-4 sm:hidden" />

          <h2
            className="text-xl font-semibold tracking-wider text-[#eef2f7] mb-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Paused
          </h2>
          <p className="text-xs text-[#8f9baa] mb-5 font-mono tabular-nums">
            {hud.nearDistrict} · Relays {hud.relaysRestored}/{hud.totalRelays}
          </p>

          <div className="space-y-4 mb-6 border-y border-white/10 py-4">
            <div>
              <div className="flex items-center justify-between text-xs text-[#c5cdd8] mb-2">
                <label htmlFor="look-sens">Camera Look Sensitivity</label>
                <span className="font-mono tabular-nums text-[#9aa4b2]">
                  {hud.sensitivity.toFixed(2)}x
                </span>
              </div>
              <input
                id="look-sens"
                type="range"
                min={0.4}
                max={2.2}
                step={0.05}
                value={hud.sensitivity}
                onChange={(e) => onSetSensitivity(parseFloat(e.target.value))}
                className="w-full horror-slider"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-[#c5cdd8]">Spatial Audio</span>
              <button
                type="button"
                onClick={onToggleMute}
                className="px-4 h-10 rounded-xl text-xs font-medium text-[#e3e8f0] bg-[#151e2e] border border-white/15 active:scale-95 transition-transform cursor-pointer"
              >
                {hud.muted ? 'Muted' : 'Sound On'}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full h-12 rounded-xl text-sm font-semibold text-[#06090f] bg-[#edf1f7] active:scale-[0.98] transition-transform cursor-pointer"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full h-11 rounded-xl text-xs font-medium text-[#d6dce5] bg-[#151e2e] border border-white/12 active:scale-[0.98] transition-transform cursor-pointer"
            >
              Restart Run
            </button>
            <button
              type="button"
              onClick={onReturnToTitle}
              className="w-full h-11 rounded-xl text-xs font-medium text-[#9aa4b2] hover:text-white cursor-pointer"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'caught') {
    return (
      <div className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-[#140507]/88 p-4">
        <div className="w-full max-w-sm rounded-2xl bg-[#0e0a0c] border border-[#8a2520]/50 p-6 text-center">
          <h2
            className="text-2xl font-semibold tracking-widest text-[#ebd0cc] mb-2"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            CLAIMED BY THE STORM
          </h2>
          <p className="text-xs sm:text-sm text-[#a69a9b] mb-5 leading-relaxed">
            You fell in {hud.nearDistrict}. Slip inside houses, hide in wardrobes while holding your
            breath, and throw bottles or flares to break pursuit.
          </p>

          <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums text-[#c4b5b5] border-y border-white/10 py-3.5 mb-6">
            <div>
              <div className="text-[#807375] text-[11px] mb-0.5">Relays</div>
              <div>
                {hud.relaysRestored}/{hud.totalRelays}
              </div>
            </div>
            <div>
              <div className="text-[#807375] text-[11px] mb-0.5">Survived</div>
              <div>{formatDuration(hud.elapsedSeconds)}</div>
            </div>
            <div>
              <div className="text-[#807375] text-[11px] mb-0.5">Notes</div>
              <div>{hud.collectedNotes.length}/6</div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="w-full h-12 rounded-xl text-sm font-semibold text-[#06090f] bg-[#edf1f7] active:scale-[0.98] transition-transform cursor-pointer"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={onReturnToTitle}
              className="w-full h-11 rounded-xl text-xs font-medium text-[#a69a9b] hover:text-white cursor-pointer"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'extracted') {
    return (
      <div className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-[#06090f]/88 p-4">
        <div className="w-full max-w-sm rounded-2xl bg-[#0c111a] border border-[#d98a2b]/40 p-6 text-center">
          <h2
            className="text-2xl font-semibold tracking-widest text-[#f3e5cf] mb-2"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            ESCAPED ASHENHOLLOW
          </h2>
          <p className="text-xs sm:text-sm text-[#9aa4b2] mb-5 leading-relaxed">
            Power flooded the valley grid and the North Extraction Gate opened before dawn.
          </p>

          <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums text-[#dce3ed] border-y border-white/10 py-3.5 mb-6">
            <div>
              <div className="text-[#7c8798] text-[11px] mb-0.5">Time</div>
              <div>{formatDuration(hud.elapsedSeconds)}</div>
            </div>
            <div>
              <div className="text-[#7c8798] text-[11px] mb-0.5">Best</div>
              <div>
                {hud.bestTimeSeconds !== null ? formatDuration(hud.bestTimeSeconds) : '--:--'}
              </div>
            </div>
            <div>
              <div className="text-[#7c8798] text-[11px] mb-0.5">Notes</div>
              <div>{hud.collectedNotes.length}/6</div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="w-full h-12 rounded-xl text-sm font-semibold text-[#06090f] bg-[#edf1f7] active:scale-[0.98] transition-transform cursor-pointer"
            >
              Play Again
            </button>
            <button
              type="button"
              onClick={onReturnToTitle}
              className="w-full h-11 rounded-xl text-xs font-medium text-[#9aa4b2] hover:text-white cursor-pointer"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
