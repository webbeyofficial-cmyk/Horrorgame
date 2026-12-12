import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameModals } from './components/GameModals';
import { InventoryModal } from './components/InventoryModal';
import { MobileControls } from './components/MobileControls';
import { TitleScreen } from './components/TitleScreen';
import { TownMapOverlay } from './components/TownMapOverlay';
import { createHorrorEngine } from './game/engine';
import { loadSettings } from './game/storage';
import { GameEngineAPI, GameHudSnapshot } from './game/types';

function createInitialSnapshot(): GameHudSnapshot {
  const s = loadSettings();
  return {
    phase: 'title',
    pointerLocked: false,
    relaysRestored: 0,
    totalRelays: 4,
    relays: [],
    extractionUnlocked: false,
    extractionPos: { x: 0, z: -138 },
    playerX: 0,
    playerZ: 118,
    headingDeg: 0,
    health: 100,
    bleeding: false,
    bandaging: false,
    bandageProgress: 0,
    battery: 100,
    batteriesReserve: 0,
    flashlightOn: true,
    flares: 3,
    bandages: 2,
    bottles: 2,
    stamina: 100,
    breath: 100,
    isHiding: false,
    holdingBreath: false,
    isIndoors: false,
    crouching: false,
    leanDir: 0,
    noiseLevel: 0,
    radioSignal: 0,
    dangerIntensity: 0,
    damageFlash: 0,
    flareFlash: 0,
    lightningFlash: 0,
    promptText: null,
    promptSubtext: null,
    interactProgress: 0,
    statusNotice: null,
    elapsedSeconds: 0,
    bestTimeSeconds: s.bestTimeSeconds,
    flaresUsed: 0,
    nearDistrict: 'South Town Approach',
    mapOpen: false,
    inventoryOpen: false,
    activeNote: null,
    collectedNotes: [],
    muted: s.muted,
    sensitivity: s.sensitivity,
    webglError: null,
  };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngineAPI | null>(null);
  const [hud, setHud] = useState<GameHudSnapshot>(createInitialSnapshot);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = createHorrorEngine(mount, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const anyOverlayOpen = hud.mapOpen || hud.inventoryOpen || hud.activeNote !== null;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#06090f]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Ashenhollow 3D open-world viewport"
      />

      {/* WebGL Graceful Fallback Banner */}
      {hud.webglError && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06090f] p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-white/15 bg-[#0c1119] p-6">
            <h1
              className="text-lg font-semibold tracking-wider text-[#eef2f7] mb-2"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Graphics Unavailable
            </h1>
            <p className="text-sm text-[#9aa4b2]">{hud.webglError}</p>
          </div>
        </div>
      )}

      {/* Mobile Horror Launch Screen */}
      {!hud.webglError && hud.phase === 'title' && (
        <TitleScreen
          bestTimeSeconds={hud.bestTimeSeconds}
          muted={hud.muted}
          onStart={() => engineRef.current?.startGame()}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {/* Compact Mobile Top-Edge HUD */}
      {!hud.webglError && hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          onToggleMap={() => engineRef.current?.toggleMap()}
          onToggleInventory={() => engineRef.current?.toggleInventory()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.pauseGame()}
        />
      )}

      {/* Always-Active Native Mobile Game Circular Controls & Quick-Item Belt */}
      {!hud.webglError && hud.phase === 'playing' && !anyOverlayOpen && (
        <MobileControls
          hud={hud}
          onMove={(x, y) => engineRef.current?.setVirtualMove(x, y)}
          onSprintChange={(active) => engineRef.current?.setVirtualSprint(active)}
          onCrouchToggle={() => engineRef.current?.setVirtualCrouch(!hud.crouching)}
          onInteractChange={(active) => engineRef.current?.setVirtualInteract(active)}
          onJumpOrBreathChange={(active) => engineRef.current?.setVirtualJumpOrBreath(active)}
          onLeanChange={(dir) => engineRef.current?.setVirtualLean(dir)}
          onToggleFlashlight={() => engineRef.current?.triggerFlashlight()}
          onThrowFlare={() => engineRef.current?.triggerFlare()}
          onThrowBottle={() => engineRef.current?.triggerBottle()}
          onUseBandage={() => engineRef.current?.useBandage()}
        />
      )}

      {/* Field Pack & Survivor Notes Bottom Sheet */}
      {!hud.webglError && hud.phase === 'playing' && (hud.inventoryOpen || hud.activeNote) && (
        <InventoryModal
          hud={hud}
          onCloseInventory={() => engineRef.current?.toggleInventory()}
          onCloseNote={() => engineRef.current?.closeNote()}
          onOpenNote={(id) => engineRef.current?.openNote(id)}
          onUseBandage={() => engineRef.current?.useBandage()}
          onUseBattery={() => engineRef.current?.useBattery()}
        />
      )}

      {/* Valley Map Bottom Sheet */}
      {!hud.webglError && hud.phase === 'playing' && hud.mapOpen && (
        <TownMapOverlay hud={hud} onClose={() => engineRef.current?.toggleMap()} />
      )}

      {/* Pause, Caught & Extracted Mobile Sheets */}
      {!hud.webglError &&
        (hud.phase === 'paused' || hud.phase === 'caught' || hud.phase === 'extracted') && (
          <GameModals
            hud={hud}
            onResume={() => engineRef.current?.resumeGame()}
            onRestart={() => engineRef.current?.restartGame()}
            onReturnToTitle={() => engineRef.current?.returnToTitle()}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onSetSensitivity={(val) => engineRef.current?.setSensitivity(val)}
          />
        )}
    </main>
  );
}
