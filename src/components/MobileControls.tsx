import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Cross,
  Flame,
  Flashlight,
  Footprints,
  Hand,
  UserRound,
  Wind,
  Wine,
} from 'lucide-react';
import { GameHudSnapshot } from '../game/types';

interface MobileControlsProps {
  hud: GameHudSnapshot;
  onMove: (x: number, y: number) => void;
  onSprintChange: (active: boolean) => void;
  onCrouchToggle: () => void;
  onInteractChange: (active: boolean) => void;
  onJumpOrBreathChange: (active: boolean) => void;
  onLeanChange: (dir: -1 | 0 | 1) => void;
  onToggleFlashlight: () => void;
  onThrowFlare: () => void;
  onThrowBottle: () => void;
  onUseBandage: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  onMove,
  onSprintChange,
  onCrouchToggle,
  onInteractChange,
  onJumpOrBreathChange,
  onLeanChange,
  onToggleFlashlight,
  onThrowFlare,
  onThrowBottle,
  onUseBandage,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const callbacksRef = useRef({
    onMove,
    onSprintChange,
    onInteractChange,
    onJumpOrBreathChange,
    onLeanChange,
  });
  callbacksRef.current = {
    onMove,
    onSprintChange,
    onInteractChange,
    onJumpOrBreathChange,
    onLeanChange,
  };

  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprinting, setSprinting] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [holdingJumpBreath, setHoldingJumpBreath] = useState(false);

  const maxRadius = 48;

  const updateStickFromPoint = useCallback((clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    callbacksRef.current.onMove(dx / maxRadius, -dy / maxRadius);
  }, []);

  const resetStick = useCallback(() => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    callbacksRef.current.onMove(0, 0);
  }, []);

  useEffect(() => {
    const onWinPointerMove = (e: PointerEvent) => {
      if (pointerIdRef.current === null || e.pointerId !== pointerIdRef.current) return;
      updateStickFromPoint(e.clientX, e.clientY);
    };
    const onWinPointerUp = (e: PointerEvent) => {
      if (pointerIdRef.current === null || e.pointerId !== pointerIdRef.current) return;
      resetStick();
    };
    window.addEventListener('pointermove', onWinPointerMove);
    window.addEventListener('pointerup', onWinPointerUp);
    window.addEventListener('pointercancel', onWinPointerUp);
    return () => {
      window.removeEventListener('pointermove', onWinPointerMove);
      window.removeEventListener('pointerup', onWinPointerUp);
      window.removeEventListener('pointercancel', onWinPointerUp);
      callbacksRef.current.onMove(0, 0);
      callbacksRef.current.onSprintChange(false);
      callbacksRef.current.onInteractChange(false);
      callbacksRef.current.onJumpOrBreathChange(false);
      callbacksRef.current.onLeanChange(0);
    };
  }, [updateStickFromPoint, resetStick]);

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    try {
      if (!document.pointerLockElement && e.currentTarget.setPointerCapture) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    } catch {
      // Window-level listeners track drag safely when pointer capture is unavailable
    }
    updateStickFromPoint(e.clientX, e.clientY);
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStickFromPoint(e.clientX, e.clientY);
  };

  const handlePadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    resetStick();
  };

  const handleSprint = (active: boolean) => (e: React.PointerEvent) => {
    e.stopPropagation();
    setSprinting(active);
    onSprintChange(active);
  };

  const handleInteract = (active: boolean) => (e: React.PointerEvent) => {
    e.stopPropagation();
    setInteracting(active);
    onInteractChange(active);
  };

  const handleJumpOrBreath = (active: boolean) => (e: React.PointerEvent) => {
    e.stopPropagation();
    setHoldingJumpBreath(active);
    onJumpOrBreathChange(active);
  };

  const handleLean = (dir: -1 | 0 | 1) => (e: React.PointerEvent) => {
    e.stopPropagation();
    onLeanChange(dir);
  };

  const hasInteractPrompt = Boolean(hud.promptText);
  const actionLabel = hud.isHiding
    ? 'Exit'
    : hud.promptText?.includes('Hold E')
      ? 'Hold'
      : hud.promptText?.includes('Door')
        ? hud.promptText.includes('Close')
          ? 'Close'
          : 'Open'
        : hud.promptText?.includes('Hide')
          ? 'Hide'
          : hud.promptText?.includes('Read')
            ? 'Read'
            : hasInteractPrompt
              ? 'Take'
              : 'Use';

  // SVG Ring progress math
  const batteryCircumference = 2 * Math.PI * 25;
  const batteryOffset = batteryCircumference * (1 - hud.battery / 100);
  const interactCircumference = 2 * Math.PI * 33;
  const interactOffset = interactCircumference * (1 - hud.interactProgress);
  const breathCircumference = 2 * Math.PI * 27;
  const breathOffset = breathCircumference * (1 - hud.breath / 100);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none touch-none">
      {/* =====================================================================
          LEFT THUMB ZONE: LEAN ARC + FLOATING VIRTUAL ANALOG JOYSTICK
      ====================================================================== */}
      <div className="absolute bottom-6 left-5 sm:left-8 flex flex-col items-start gap-3 pointer-events-auto touch-none">
        {/* Compact Circular Peek Left / Peek Right / Sprint Arc above Joystick */}
        <div className="flex items-center gap-2.5 pl-1">
          {!hud.isHiding && (
            <>
              <button
                type="button"
                onPointerDown={handleLean(-1)}
                onPointerUp={handleLean(0)}
                onPointerCancel={handleLean(0)}
                onPointerLeave={handleLean(0)}
                className={`w-11 h-11 rounded-full flex items-center justify-center border transition-transform active:scale-95 touch-none cursor-pointer ${
                  hud.leanDir === -1
                    ? 'bg-[#e6ebf2]/92 text-[#06090f] border-white'
                    : 'bg-[#090d15]/68 text-[#cbd3de] border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                }`}
                aria-label="Peek left"
              >
                <CornerUpLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onPointerDown={handleLean(1)}
                onPointerUp={handleLean(0)}
                onPointerCancel={handleLean(0)}
                onPointerLeave={handleLean(0)}
                className={`w-11 h-11 rounded-full flex items-center justify-center border transition-transform active:scale-95 touch-none cursor-pointer ${
                  hud.leanDir === 1
                    ? 'bg-[#e6ebf2]/92 text-[#06090f] border-white'
                    : 'bg-[#090d15]/68 text-[#cbd3de] border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                }`}
                aria-label="Peek right"
              >
                <CornerUpRight className="w-4 h-4" />
              </button>
            </>
          )}

          {/* Sprint Hold Ring Button */}
          {!hud.isHiding && (
            <button
              type="button"
              onPointerDown={handleSprint(true)}
              onPointerUp={handleSprint(false)}
              onPointerCancel={handleSprint(false)}
              onPointerLeave={handleSprint(false)}
              className={`w-12 h-12 rounded-full flex flex-col items-center justify-center border transition-transform active:scale-95 touch-none cursor-pointer ${
                sprinting
                  ? 'bg-[#e6ebf2]/95 text-[#06090f] border-white'
                  : 'bg-[#090d15]/68 text-[#d5dce6] border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
              }`}
              aria-label="Hold to sprint"
            >
              <Footprints className="w-4 h-4" />
              <span className="text-[9px] font-medium leading-none mt-0.5">Run</span>
            </button>
          )}
        </div>

        {/* Virtual Analog Thumbstick */}
        <div
          ref={padRef}
          onPointerDown={handlePadPointerDown}
          onPointerMove={handlePadPointerMove}
          onPointerUp={handlePadPointerUp}
          onPointerCancel={handlePadPointerUp}
          role="application"
          aria-label="Virtual movement joystick"
          className="relative w-[144px] h-[144px] rounded-full bg-[#090d15]/58 border border-white/20 shadow-[inset_0_0_24px_rgba(0,0,0,0.55)] flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
        >
          {/* Subtle inner alignment ring & cardinal ticks */}
          <div className="w-[82px] h-[82px] rounded-full border border-white/10 pointer-events-none" />
          <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-1 h-2 bg-white/35 rounded-full pointer-events-none" />
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 w-1 h-2 bg-white/20 rounded-full pointer-events-none" />
          <div className="absolute left-2.5 top-1/2 -translate-y-1/2 w-2 h-1 bg-white/20 rounded-full pointer-events-none" />
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 w-2 h-1 bg-white/20 rounded-full pointer-events-none" />

          {/* Tactile Thumbstick Nub */}
          <div
            className="absolute w-14 h-14 rounded-full bg-[#e6ebf2]/22 border-2 border-[#e8edf5]/65 shadow-[0_4px_14px_rgba(0,0,0,0.45)] flex items-center justify-center pointer-events-none"
            style={{
              transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
            }}
          >
            <div className="w-4 h-4 rounded-full bg-[#f0f4f9]/45" />
          </div>
        </div>
      </div>

      {/* =====================================================================
          BOTTOM-CENTER: MOBILE QUICK-ITEM CONSUMABLE SLOTS (Bandage / Flare / Bottle)
      ====================================================================== */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-2 pointer-events-auto touch-none">
        {/* Bandage Quick Slot */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onUseBandage();
          }}
          className={`relative w-13 h-13 sm:w-14 sm:h-14 rounded-xl flex flex-col items-center justify-center border transition-transform active:scale-95 touch-none cursor-pointer ${
            hud.bleeding && hud.bandages > 0
              ? 'bg-[#2e0e10]/90 border-[#e05246] text-[#ffd4cf]'
              : hud.bandages > 0
                ? 'bg-[#090d15]/74 border-white/20 text-[#dbe2ec] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                : 'bg-[#090d15]/52 border-white/10 text-[#606b7a]'
          }`}
          aria-label="Use gauze bandage"
        >
          <Cross className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          <span className="text-[9px] font-medium mt-0.5 leading-none">Heal</span>
          <span className="absolute top-1 right-1.5 font-mono text-[10px] font-semibold tabular-nums">
            {hud.bandages}
          </span>
        </button>

        {/* Emergency Road Flare Quick Slot */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onThrowFlare();
          }}
          className={`relative w-13 h-13 sm:w-14 sm:h-14 rounded-xl flex flex-col items-center justify-center border transition-transform active:scale-95 touch-none cursor-pointer ${
            hud.flares > 0
              ? 'bg-[#1f0d0d]/82 border-[#d9483b]/60 text-[#f59c93] shadow-[inset_0_1px_0_rgba(255,140,120,0.14)]'
              : 'bg-[#090d15]/52 border-white/10 text-[#606b7a]'
          }`}
          aria-label="Throw emergency road flare"
        >
          <Flame className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          <span className="text-[9px] font-medium mt-0.5 leading-none">Flare</span>
          <span className="absolute top-1 right-1.5 font-mono text-[10px] font-semibold tabular-nums">
            {hud.flares}
          </span>
        </button>

        {/* Glass Distraction Bottle Quick Slot */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onThrowBottle();
          }}
          className={`relative w-13 h-13 sm:w-14 sm:h-14 rounded-xl flex flex-col items-center justify-center border transition-transform active:scale-95 touch-none cursor-pointer ${
            hud.bottles > 0
              ? 'bg-[#0d1c14]/82 border-[#68a379]/55 text-[#a6dbb5] shadow-[inset_0_1px_0_rgba(160,230,180,0.12)]'
              : 'bg-[#090d15]/52 border-white/10 text-[#606b7a]'
          }`}
          aria-label="Throw glass distraction bottle"
        >
          <Wine className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          <span className="text-[9px] font-medium mt-0.5 leading-none">Bottle</span>
          <span className="absolute top-1 right-1.5 font-mono text-[10px] font-semibold tabular-nums">
            {hud.bottles}
          </span>
        </button>
      </div>

      {/* =====================================================================
          RIGHT THUMB ZONE: ERGONOMIC MOBILE HORROR CIRCULAR FUNCTION ARC
          (Primary Hand/Action Ring + Flashlight Ring + Jump/Breath Ring + Crouch Ring)
      ====================================================================== */}
      <div className="absolute bottom-6 right-5 sm:right-8 w-[176px] h-[176px] pointer-events-none touch-none">
        {/* Top-Right of Arc: Jump / Vault OR Hold Breath (when hiding) */}
        <button
          type="button"
          onPointerDown={handleJumpOrBreath(true)}
          onPointerUp={handleJumpOrBreath(false)}
          onPointerCancel={handleJumpOrBreath(false)}
          onPointerLeave={handleJumpOrBreath(false)}
          className={`pointer-events-auto absolute top-0 right-1 w-[60px] h-[60px] rounded-full flex flex-col items-center justify-center border transition-transform active:scale-95 touch-none cursor-pointer ${
            holdingJumpBreath
              ? 'bg-[#8cbcd6]/95 text-[#06090f] border-[#d6eefc]'
              : hud.isHiding
                ? 'bg-[#0f1f2b]/92 text-[#bfe4fa] border-[#8cbcd6]/75'
                : 'bg-[#090d15]/72 text-[#d8e0ea] border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
          }`}
          aria-label={hud.isHiding ? 'Hold breath while hiding' : 'Jump or vault'}
        >
          {hud.isHiding && (
            <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 60 60">
              <circle
                cx="30"
                cy="30"
                r="27"
                fill="none"
                stroke="rgba(140,188,214,0.22)"
                strokeWidth="2.5"
              />
              <circle
                cx="30"
                cy="30"
                r="27"
                fill="none"
                stroke={hud.breath < 25 ? '#e05246' : '#8cbcd6'}
                strokeWidth="2.5"
                strokeDasharray={breathCircumference}
                strokeDashoffset={breathOffset}
                strokeLinecap="round"
              />
            </svg>
          )}
          {hud.isHiding ? <Wind className="w-5 h-5" /> : <ArrowUp className="w-5 h-5" />}
          <span className="text-[9px] font-medium leading-none mt-0.5">
            {hud.isHiding ? 'Breath' : 'Jump'}
          </span>
        </button>

        {/* Mid-Left of Arc: Flashlight with Live Circular Battery Ring */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onToggleFlashlight();
          }}
          className={`pointer-events-auto absolute top-8 left-1 w-[56px] h-[56px] rounded-full flex flex-col items-center justify-center border transition-transform active:scale-95 touch-none cursor-pointer ${
            hud.flashlightOn
              ? 'bg-[#221c13]/88 border-[#f6ebd4]/55 text-[#f8eed8]'
              : 'bg-[#090d15]/72 border-white/20 text-[#9aa4b2]'
          }`}
          aria-label="Toggle tactical flashlight"
        >
          <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 56 56">
            <circle
              cx="28"
              cy="28"
              r="25"
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="2.5"
            />
            <circle
              cx="28"
              cy="28"
              r="25"
              fill="none"
              stroke={
                hud.battery <= 18
                  ? '#e15b4b'
                  : hud.flashlightOn
                    ? '#f4d399'
                    : '#6c7685'
              }
              strokeWidth="2.5"
              strokeDasharray={batteryCircumference}
              strokeDashoffset={batteryOffset}
              strokeLinecap="round"
            />
          </svg>
          <Flashlight className="w-4.5 h-4.5" />
          <span className="font-mono text-[9px] tabular-nums leading-none mt-0.5">
            {hud.battery}%
          </span>
        </button>

        {/* Bottom-Left of Arc: Crouch Stealth Circular Toggle */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onCrouchToggle();
          }}
          className={`pointer-events-auto absolute bottom-1 left-4 w-[56px] h-[56px] rounded-full flex flex-col items-center justify-center border transition-transform active:scale-95 touch-none cursor-pointer ${
            hud.crouching
              ? 'bg-[#12261c]/90 border-[#5ea37c]/85 text-[#a4dfc0]'
              : 'bg-[#090d15]/72 border-white/20 text-[#cbd3de] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
          }`}
          aria-label="Toggle crouch stealth"
        >
          <UserRound className="w-4.5 h-4.5" />
          <span className="text-[9px] font-medium leading-none mt-0.5">
            {hud.crouching ? 'Low' : 'Crouch'}
          </span>
        </button>

        {/* Primary Right-Thumb Sweet Spot: Large 74px Contextual Hand/Action Button */}
        <button
          type="button"
          onPointerDown={handleInteract(true)}
          onPointerUp={handleInteract(false)}
          onPointerCancel={handleInteract(false)}
          onPointerLeave={handleInteract(false)}
          className={`pointer-events-auto absolute bottom-2 right-1 w-[74px] h-[74px] rounded-full flex flex-col items-center justify-center border-2 transition-transform active:scale-95 touch-none cursor-pointer ${
            hasInteractPrompt || hud.isHiding
              ? interacting
                ? 'bg-[#d98a2b] text-[#06090f] border-[#fae0b3]'
                : 'bg-[#1f160c]/92 text-[#f8dfb2] border-[#d98a2b]/90 shadow-[0_0_20px_rgba(217,138,43,0.28)]'
              : 'bg-[#090d15]/68 text-[#96a2b2] border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
          }`}
          aria-label="Interact, open door, hide, or restore relay"
        >
          {hud.interactProgress > 0 && (
            <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 74 74">
              <circle
                cx="37"
                cy="37"
                r="33"
                fill="none"
                stroke="#f8d493"
                strokeWidth="3.5"
                strokeDasharray={interactCircumference}
                strokeDashoffset={interactOffset}
                strokeLinecap="round"
              />
            </svg>
          )}
          <Hand className="w-6 h-6" />
          <span className="text-[10px] font-semibold tracking-wide uppercase leading-none mt-1">
            {actionLabel}
          </span>
        </button>
      </div>
    </div>
  );
};
