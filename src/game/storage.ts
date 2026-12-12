import { PersistedSettings } from './types';

const STORAGE_KEY = 'ashenhollow_settings_v1';

const DEFAULT_SETTINGS: PersistedSettings = {
  bestTimeSeconds: null,
  muted: false,
  sensitivity: 1.0,
};

export function loadSettings(): PersistedSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
    return {
      bestTimeSeconds:
        typeof parsed.bestTimeSeconds === 'number' && Number.isFinite(parsed.bestTimeSeconds)
          ? parsed.bestTimeSeconds
          : null,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
      sensitivity:
        typeof parsed.sensitivity === 'number' && Number.isFinite(parsed.sensitivity)
          ? Math.max(0.3, Math.min(2.5, parsed.sensitivity))
          : 1.0,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: PersistedSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}
