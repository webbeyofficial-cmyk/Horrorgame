import React from 'react';
import {
  Backpack,
  Heart,
  Map as MapIcon,
  Pause,
  Radio,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameHudSnapshot } from '../game/types';
import { formatDuration } from './TitleScreen';

interface GameHudProps {
  hud: GameHudSnapshot;
  onToggleMap: () => void;
  onToggleInventory: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

const COMPASS_POINTS = [
  { deg: 0, label: 'N' },
  { deg: 45, label: 'NE' },
  { deg: 90, label: 'E' },
  { deg: 135, label: 'SE' },
  { deg: 180, label: 'S' },
  { deg: 225, label: 'SW' },
  { deg: 270, label: 'W' },
  { deg: 315, label: 'NW' },
];

function angleDiffDeg(a: number, b: number): number {
  let d = ((a - b + 540) % 360) - 180;
  if (d < -180) d += 360;
  return d;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onToggleMap,
  onToggleInventory,
  onToggleMute,
  onPause,
}) => {
  const noiseLabel =
    hud.noiseLevel > 0.68 ? 'Loud' : hud.noiseLevel > 0.28 ? 'Audible' : 'Quiet';

  const radioLabel =
    hud.radioSignal > 0.65
      ? 'Strong'
      : hud.radioSignal > 0.22
        ? 'Static'
        : 'Clear';

  const bearingTargets = hud.extractionUnlocked
    ? [{ id: 'extract', x: hud.extractionPos.x, z: hud.extractionPos.z, isExtraction: true }]
    : hud.relays
        .filter((r) => !r.restored)
        .map((r) => ({ id: r.id, x: r.x, z: r.z, isExtraction: false }));

  const overlayActive = hud.mapOpen || hud.inventoryOpen || hud.activeNote !== null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Wardrobe Slatted Peephole Overlay when Hiding */}
      {hud.isHiding && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              'repeating-linear-gradient(180deg, rgba(4,6,10,0.88) 0px, rgba(4,6,10,0.88) 22px, rgba(4,6,10,0.06) 22px, rgba(4,6,10,0.06) 44px)',
          }}
        />
      )}

      {/* Diegetic Proximity Terror Vignette */}
      <div
        className="absolute inset-0 transition-opacity duration-150"
        style={{
          opacity: Math.min(1, hud.dangerIntensity * 0.92),
          background:
            'radial-gradient(circle at center, rgba(6,9,15,0) 42%, rgba(92,14,14,0.48) 86%, rgba(42,4,4,0.82) 100%)',
        }}
      />

      {/* Wounded / Bleeding Arterial Edge Tint */}
      {(hud.damageFlash > 0.02 || hud.bleeding) && (
        <div
          className="absolute inset-0"
          style={{
            opacity: Math.min(0.85, hud.damageFlash * 0.8 + (hud.bleeding ? 0.3 : 0)),
            background:
              'radial-gradient(circle at center, rgba(120,12,12,0) 44%, rgba(138,18,18,0.62) 100%)',
          }}
        />
      )}

      {/* Brief Crimson Flare Strike Rim Flash */}
      {hud.flareFlash > 0.02 && (
        <div
          className="absolute inset-0"
          style={{
            opacity: hud.flareFlash * 0.42,
            background:
              'radial-gradient(circle at center, rgba(225,59,43,0) 48%, rgba(225,59,43,0.42) 100%)',
          }}
        />
      )}

      {/* =====================================================================
          COMPACT MOBILE GAME TOP BAR: Vitals (Left), Compass (Center), Circular Icons (Right)
      ====================================================================== */}
      <div className="relative flex items-start justify-between gap-2 px-3.5 sm:px-5 pt-3.5 sm:pt-4">
        {/* Top-Left: Compact Mobile Vitals & Mission Stack (zero giant web boxes) */}
        <div className="flex flex-col gap-1.5 min-w-[148px] max-w-[205px]">
          {/* Mission & Time line */}
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#eef2f7]">
            <span className="font-mono tabular-nums whitespace-nowrap">
              {hud.extractionUnlocked
                ? 'Gate Open'
                : `Relays ${hud.relaysRestored}/${hud.totalRelays}`}
            </span>
            <span className="text-[#697485]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-[11px] font-normal text-[#a5b0be] tabular-nums">
              {formatDuration(hud.elapsedSeconds)}
            </span>
          </div>

          {/* Slim Health Bar */}
          <div className="flex items-center gap-1.5">
            <Heart
              className={`w-3.5 h-3.5 shrink-0 ${
                hud.bleeding || hud.health <= 52 ? 'text-[#e05246]' : 'text-[#74a889]'
              }`}
            />
            <div className="flex-1 h-2 bg-[#090d15]/75 border border-white/15 rounded-sm overflow-hidden">
              <div
                className="h-full"
                style={{
                  width: `${hud.health}%`,
                  backgroundColor:
                    hud.health <= 52 || hud.bleeding ? '#d9483b' : '#74a889',
                }}
              />
            </div>
            <span
              className={`font-mono text-[10px] tabular-nums whitespace-nowrap ${
                hud.bleeding ? 'text-[#f08b81] font-semibold' : 'text-[#b6c0ce]'
              }`}
            >
              {hud.bleeding ? `${hud.health}% Bleed` : `${hud.health}%`}
            </span>
          </div>

          {/* Slim Stamina & Acoustic Noise micro bars */}
          <div className="flex items-center gap-2 pl-5">
            <div className="flex-1 h-1 bg-white/14 rounded-full overflow-hidden">
              <div className="h-full bg-[#d6dee8]" style={{ width: `${hud.stamina}%` }} />
            </div>
            <div className="w-11 h-1 bg-white/14 rounded-full overflow-hidden">
              <div
                className="h-full"
                style={{
                  width: `${Math.round(hud.noiseLevel * 100)}%`,
                  backgroundColor:
                    hud.noiseLevel > 0.68
                      ? '#d9483b'
                      : hud.noiseLevel > 0.28
                        ? '#d98a2b'
                        : '#6b947f',
                }}
              />
            </div>
          </div>

          {/* Location + Radio Interference + Noise Status Line */}
          <div className="flex items-center gap-1.5 text-[10px] text-[#95a1b2] pl-0.5 truncate">
            <Radio
              className={`w-3 h-3 shrink-0 ${
                hud.radioSignal > 0.45
                  ? 'text-[#e15b4b]'
                  : hud.radioSignal > 0.18
                    ? 'text-[#d98a2b]'
                    : 'text-[#7b8798]'
              }`}
            />
            <span
              className={`font-mono ${
                hud.radioSignal > 0.45
                  ? 'text-[#f08b81]'
                  : hud.radioSignal > 0.18
                    ? 'text-[#e5b56d]'
                    : 'text-[#8e9aa8]'
              }`}
            >
              {radioLabel}
            </span>
            <span className="text-[#566170]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-[#9aa4b2]">{noiseLabel}</span>
            {hud.isIndoors && (
              <>
                <span className="text-[#566170]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#c5d0de]">Indoors</span>
              </>
            )}
          </div>
        </div>

        {/* Top-Center: Compact Mobile Game Compass Ribbon (visible across mobile & landscape!) */}
        <div className="flex flex-col items-center shrink-0">
          <div className="relative w-36 sm:w-56 h-6 overflow-hidden border-b border-white/18">
            {COMPASS_POINTS.map((pt) => {
              const diff = angleDiffDeg(pt.deg, hud.headingDeg);
              if (Math.abs(diff) > 65) return null;
              const leftPct = 50 + (diff / 65) * 50;
              return (
                <div
                  key={pt.label}
                  className="absolute bottom-0.5 -translate-x-1/2 font-mono text-[10px] tracking-wider"
                  style={{
                    left: `${leftPct}%`,
                    color: pt.label === 'N' ? '#eef2f7' : '#8a96a8',
                    fontWeight: pt.label === 'N' ? 600 : 400,
                  }}
                >
                  {pt.label}
                </div>
              );
            })}

            {bearingTargets.map((t) => {
              const targetAngle =
                ((Math.atan2(t.x - hud.playerX, -(t.z - hud.playerZ)) * 180) / Math.PI + 360) % 360;
              const diff = angleDiffDeg(targetAngle, hud.headingDeg);
              if (Math.abs(diff) > 65) return null;
              const leftPct = 50 + (diff / 65) * 50;
              return (
                <div
                  key={t.id}
                  className="absolute top-0.5 -translate-x-1/2 w-1.5 h-1.5 rotate-45"
                  style={{
                    left: `${leftPct}%`,
                    backgroundColor: t.isExtraction ? '#d98a2b' : '#d14336',
                  }}
                />
              );
            })}

            <div className="absolute left-1/2 bottom-0 -translate-x-1/2 w-px h-1.5 bg-[#eef2f7]" />
          </div>
          <div className="mt-0.5 text-[10px] text-[#8a96a8] truncate max-w-[144px] sm:max-w-[220px]">
            {hud.nearDistrict}
          </div>
        </div>

        {/* Top-Right: Authentic Circular Mobile Game Utility Icons (44x44px hitboxes) */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={onToggleInventory}
            className={`relative w-11 h-11 rounded-full flex items-center justify-center border transition-transform active:scale-95 cursor-pointer ${
              hud.inventoryOpen
                ? 'bg-[#211b12]/92 border-[#d98a2b]/80 text-[#f8e4c2]'
                : 'bg-[#090d15]/74 border-white/18 text-[#d4dce6] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
            }`}
            aria-label="Open backpack and notes"
          >
            <Backpack className="w-4.5 h-4.5" />
            {hud.collectedNotes.length > 0 && (
              <span className="absolute -bottom-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#d98a2b] text-[#06090f] font-mono text-[9px] font-bold flex items-center justify-center tabular-nums">
                {hud.collectedNotes.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMap}
            className={`w-11 h-11 rounded-full flex items-center justify-center border transition-transform active:scale-95 cursor-pointer ${
              hud.mapOpen
                ? 'bg-[#211b12]/92 border-[#d98a2b]/80 text-[#f8e4c2]'
                : 'bg-[#090d15]/74 border-white/18 text-[#d4dce6] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
            }`}
            aria-label="Open town map"
          >
            <MapIcon className="w-4.5 h-4.5" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="w-11 h-11 rounded-full flex items-center justify-center bg-[#090d15]/74 border border-white/18 text-[#d4dce6] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-transform active:scale-95 cursor-pointer"
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
          >
            {hud.muted ? <VolumeX className="w-4.5 h-4.5" /> : <Volume2 className="w-4.5 h-4.5" />}
          </button>

          <button
            type="button"
            onClick={onPause}
            className="w-11 h-11 rounded-full flex items-center justify-center bg-[#090d15]/74 border border-white/18 text-[#d4dce6] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-transform active:scale-95 cursor-pointer"
            aria-label="Pause game"
          >
            <Pause className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>

      {/* Center Minimal Reticle, Bandaging Meter, Breath Bar & Contextual Interact Hint */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div
          className="rounded-full transition-transform duration-150"
          style={{
            width: hud.promptText ? 7 : 4,
            height: hud.promptText ? 7 : 4,
            backgroundColor: hud.promptText ? '#f4ead8' : 'rgba(226, 232, 240, 0.55)',
          }}
        />

        {hud.bandaging && (
          <div className="mt-4 flex flex-col items-center px-4 py-2 rounded-xl bg-[#090d15]/86 border border-[#d96154]/55">
            <span className="text-xs font-medium text-[#f2d4d0]">Wrapping Bandage</span>
            <div className="w-36 h-1.5 bg-white/15 rounded-full mt-1.5 overflow-hidden">
              <div
                className="h-full bg-[#d96154]"
                style={{ width: `${Math.round(hud.bandageProgress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {hud.isHiding && (
          <div className="mt-4 flex flex-col items-center px-4 py-2 rounded-xl bg-[#090d15]/88 border border-white/15">
            <div className="flex items-center gap-2.5 text-xs font-mono">
              <span className={hud.holdingBreath ? 'text-[#9fd6b7] font-semibold' : 'text-[#d4dce7]'}>
                {hud.holdingBreath ? 'Holding Breath' : 'Hold Breath Button'}
              </span>
              <span className="text-[#8f9baa] tabular-nums">{hud.breath}%</span>
            </div>
            <div className="w-40 h-1.5 bg-white/15 rounded-full mt-1.5 overflow-hidden">
              <div
                className="h-full"
                style={{
                  width: `${hud.breath}%`,
                  backgroundColor: hud.breath < 25 ? '#d9483b' : '#8cbcd6',
                }}
              />
            </div>
          </div>
        )}

        {hud.promptText && !overlayActive && (
          <div className="mt-4 flex flex-col items-center text-center px-3.5 py-2 rounded-xl bg-[#090d15]/82 border border-white/15 max-w-[260px]">
            <span className="text-xs font-medium tracking-wide text-[#eef2f7]">
              {hud.promptText.replace(/^Press E — |^Hold E — /, '')}
            </span>
            {hud.promptSubtext && (
              <span className="text-[11px] text-[#98a3b3] mt-0.5">{hud.promptSubtext}</span>
            )}
            {hud.interactProgress > 0 && (
              <div className="w-36 h-1.5 bg-white/15 rounded-full mt-2 overflow-hidden">
                <div
                  className="h-full bg-[#d98a2b]"
                  style={{ width: `${Math.round(hud.interactProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Transient World Notice (positioned cleanly below top bar so it never collides with thumb controls) */}
      {hud.statusNotice && (
        <div className="absolute top-[86px] sm:top-[78px] left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-xl bg-[#090d15]/86 border border-white/14 text-xs text-[#e6ecf4] tracking-wide whitespace-nowrap max-w-[88vw] truncate">
          {hud.statusNotice}
        </div>
      )}
    </div>
  );
};
