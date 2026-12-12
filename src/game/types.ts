import { LoreNoteDef } from './lore';

export type GamePhase = 'title' | 'playing' | 'paused' | 'caught' | 'extracted';

export type StalkerState =
  | 'PATROL'
  | 'INVESTIGATE'
  | 'STALK'
  | 'CHASE'
  | 'CHECK_HIDING'
  | 'STUNNED';

export interface RelayInfo {
  id: string;
  label: string;
  district: string;
  x: number;
  z: number;
  restored: boolean;
  progress: number;
}

export interface LandmarkInfo {
  id: string;
  name: string;
  x: number;
  z: number;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  blocksSight?: boolean;
  vaultable?: boolean;
  doorId?: string;
}

export interface ColliderCircle {
  x: number;
  z: number;
  radius: number;
  blocksSight?: boolean;
  vaultable?: boolean;
}

export interface IndoorZone {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  ceilingY: number;
}

export type PickupKind = 'battery' | 'flare' | 'bandage' | 'bottle' | 'note';

export interface PickupInfo {
  id: string;
  kind: PickupKind;
  x: number;
  z: number;
  collected: boolean;
  noteId?: string;
}

export interface GameHudSnapshot {
  phase: GamePhase;
  pointerLocked: boolean;
  relaysRestored: number;
  totalRelays: number;
  relays: RelayInfo[];
  extractionUnlocked: boolean;
  extractionPos: { x: number; z: number };
  playerX: number;
  playerZ: number;
  headingDeg: number;
  health: number;
  bleeding: boolean;
  bandaging: boolean;
  bandageProgress: number;
  battery: number;
  batteriesReserve: number;
  flashlightOn: boolean;
  flares: number;
  bandages: number;
  bottles: number;
  stamina: number;
  breath: number;
  isHiding: boolean;
  holdingBreath: boolean;
  isIndoors: boolean;
  crouching: boolean;
  leanDir: number; // -1, 0, 1
  noiseLevel: number; // 0 to 1
  radioSignal: number; // 0 to 1 static intensity
  dangerIntensity: number; // 0 to 1 proximity/terror
  damageFlash: number; // 0 to 1 crimson hit flash
  flareFlash: number; // 0 to 1 subtle red rim feedback
  lightningFlash: number; // 0 to 1 storm flash
  promptText: string | null;
  promptSubtext: string | null;
  interactProgress: number; // 0 to 1
  statusNotice: string | null;
  elapsedSeconds: number;
  bestTimeSeconds: number | null;
  flaresUsed: number;
  nearDistrict: string;
  mapOpen: boolean;
  inventoryOpen: boolean;
  activeNote: LoreNoteDef | null;
  collectedNotes: LoreNoteDef[];
  muted: boolean;
  sensitivity: number;
  webglError: string | null;
}

export interface PersistedSettings {
  bestTimeSeconds: number | null;
  muted: boolean;
  sensitivity: number;
}

export interface GameEngineAPI {
  startGame: () => void;
  resumeGame: () => void;
  pauseGame: () => void;
  restartGame: () => void;
  returnToTitle: () => void;
  toggleMute: () => void;
  setSensitivity: (val: number) => void;
  toggleMap: () => void;
  toggleInventory: () => void;
  closeNote: () => void;
  openNote: (noteId: string) => void;
  useBandage: () => void;
  useBattery: () => void;
  requestPointerLock: () => void;
  setVirtualMove: (x: number, y: number) => void;
  setVirtualSprint: (active: boolean) => void;
  setVirtualCrouch: (active: boolean) => void;
  setVirtualInteract: (active: boolean) => void;
  setVirtualJumpOrBreath: (active: boolean) => void;
  setVirtualLean: (dir: -1 | 0 | 1) => void;
  triggerFlashlight: () => void;
  triggerFlare: () => void;
  triggerBottle: () => void;
  dispose: () => void;
}
