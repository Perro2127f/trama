/**
 * Metadatos de variantes, textos y formateadores compartidos por la UI.
 */

import { AIDifficulty } from '../ai/ai';
import { GameVariant, Move, PlayerId } from '../engine';

export const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
export const APP_VERSION = '1.1.0';

export type MatchMode = 'local' | 'ai' | 'online-private' | 'online-ranked';

export interface VariantOption {
  id: GameVariant;
  label: string;
  /** Texto corto para tarjetas y selector. */
  tagline: string;
  /** Objetivo resumido que se muestra en la partida. */
  objective: string;
  /** Explicación para la guía "Cómo jugar". */
  howTo: string;
  walls: number;
  timeMs: number;
  incMs: number;
  accent: string;
  icon: 'classic' | 'crown' | 'hill' | 'center' | 'sprint' | 'teams';
}

export const VARIANT_OPTIONS: VariantOption[] = [
  {
    id: 'classic',
    label: 'Clásico 9×9',
    tagline: '10 muros · 5 min + 3 s',
    objective: 'Lleva tu peón a la fila del rival',
    howTo:
      'El duelo original: llega a la fila de enfrente con tu peón y usa tus 10 muros para frenar al rival.',
    walls: 10,
    timeMs: 300000,
    incMs: 3000,
    accent: '#60a5fa',
    icon: 'classic',
  },
  {
    id: 'crown-hunt',
    label: 'Caza de la Corona',
    tagline: 'Toma E5 y vuelve · 8 muros · 5 min + 3 s',
    objective: 'Toma la corona en E5 y llévala a tu base',
    howTo:
      'La corona aparece en la casilla central E5. El primero en pisarla la recoge y debe volver a su fila de salida para ganar. El rival puede bloquearte el camino de vuelta.',
    walls: 8,
    timeMs: 300000,
    incMs: 3000,
    accent: '#fbbf24',
    icon: 'crown',
  },
  {
    id: 'king-of-hill',
    label: 'Rey de la Colina',
    tagline: '3 turnos en E5 · 8 muros · 5 min + 3 s',
    objective: 'Suma 3 turnos terminando sobre E5',
    howTo:
      'Controla la colina central (E5). Cada turno que termines sobre E5 suma 1 punto de control. El primero en llegar a 3 puntos gana.',
    walls: 8,
    timeMs: 300000,
    incMs: 3000,
    accent: '#f472b6',
    icon: 'hill',
  },
  {
    id: 'center-race',
    label: 'Carrera al Centro',
    tagline: 'El primero en pisar E5 · 6 muros · 3 min + 2 s',
    objective: 'Sé el primero en llegar a E5',
    howTo:
      'Modo relámpago: el primer peón que pise la casilla central E5 gana al instante. Con menos muros y menos tiempo, cada paso cuenta.',
    walls: 6,
    timeMs: 180000,
    incMs: 2000,
    accent: '#34d399',
    icon: 'center',
  },
  {
    id: 'no-walls',
    label: 'Sprint Sin Muros',
    tagline: 'Sin muros · 3 min + 1 s',
    objective: 'Sin muros: corre hasta la fila del rival',
    howTo:
      'Cero muros y reloj ajustado: solo importa la carrera por llegar a la fila rival. Los saltos sobre el peón contrario son tu única forma de ganar tiempo.',
    walls: 0,
    timeMs: 180000,
    incMs: 1000,
    accent: '#fb923c',
    icon: 'sprint',
  },
  {
    id: 'teams-2v2',
    label: '2 vs 2 por Equipos',
    tagline: '4 peones · turnos alternos · 5 muros c/u',
    objective: 'Tu equipo gana si un peón llega a la fila rival',
    howTo:
      'Cuatro peones en el tablero: Equipo Zafiro (asientos J1 y J3) contra Equipo Carmesí (J2 y J4). Los turnos rotan J1 → J2 → J3 → J4. Cada asiento tiene 5 muros y el primer equipo en cruzar el tablero gana.',
    walls: 5,
    timeMs: 360000,
    incMs: 3000,
    accent: '#a78bfa',
    icon: 'teams',
  },
];

export const DEFAULT_VARIANT_OPTION = VARIANT_OPTIONS[0];

export function getVariantOption(id: GameVariant): VariantOption {
  return VARIANT_OPTIONS.find((v) => v.id === id) ?? DEFAULT_VARIANT_OPTION;
}

export const DIFFICULTY_LABELS: Record<AIDifficulty, string> = {
  easy: 'Fácil',
  medium: 'Medio',
  hard: 'Difícil',
};

export function getTeamName(team: PlayerId): string {
  return team === 1 ? 'Equipo Zafiro' : 'Equipo Carmesí';
}

export function getTeamShortName(team: PlayerId): string {
  return team === 1 ? 'Zafiro' : 'Carmesí';
}

export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

/** Notación legible de una jugada (peones y muros). */
export function formatMoveNotation(move: Move | null): string {
  if (!move) return '—';
  if (move.type === 'pawn') {
    return `Peón → ${COLS[move.to.col]}${move.to.row + 1}`;
  }
  const { row, col, orientation } = move.wall;
  const a = `${COLS[col]}${row + 1}`;
  const b = orientation === 'H' ? `${COLS[col + 1]}${row + 1}` : `${COLS[col]}${row + 2}`;
  return `Muro ${orientation === 'H' ? '─' : '│'} ${a}·${b}`;
}

export function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('es', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}
