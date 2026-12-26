/**
 * Preferencias locales del jugador (persistidas en localStorage).
 */

import { GameConfig } from '../engine';

export interface AppSettings {
  sound: boolean;
  animations: boolean;
  showCoords: boolean;
  variant: GameConfig['variant'];
  wallsPerPlayer: number;
  initialTimeMs: number;
  incrementMs: number;
}

export const SETTINGS_STORAGE_KEY = 'trama_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  sound: true,
  animations: true,
  showCoords: true,
  variant: 'classic',
  wallsPerPlayer: 10,
  initialTimeMs: 5 * 60 * 1000,
  incrementMs: 3 * 1000,
};

/** Carga los ajustes guardados, completando cualquier campo ausente con los valores por defecto. */
export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        sound: typeof parsed.sound === 'boolean' ? parsed.sound : DEFAULT_SETTINGS.sound,
        animations:
          typeof parsed.animations === 'boolean' ? parsed.animations : DEFAULT_SETTINGS.animations,
        showCoords:
          typeof parsed.showCoords === 'boolean' ? parsed.showCoords : DEFAULT_SETTINGS.showCoords,
        variant: parsed.variant ?? DEFAULT_SETTINGS.variant,
        wallsPerPlayer:
          typeof parsed.wallsPerPlayer === 'number'
            ? parsed.wallsPerPlayer
            : DEFAULT_SETTINGS.wallsPerPlayer,
        initialTimeMs:
          typeof parsed.initialTimeMs === 'number'
            ? parsed.initialTimeMs
            : DEFAULT_SETTINGS.initialTimeMs,
        incrementMs:
          typeof parsed.incrementMs === 'number'
            ? parsed.incrementMs
            : DEFAULT_SETTINGS.incrementMs,
      };
    }
  } catch {
    // Almacenamiento no disponible o datos corruptos: usar valores por defecto.
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignorar errores de cuota / modo privado.
  }
}
