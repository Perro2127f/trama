/**
 * Sistema de Temporadas bimestrales (reinicio cada 2 meses) y premios identificadores.
 */

export interface SeasonInfo {
  id: string;
  label: string;
  daysLeft: number;
  endsAtIso: string;
  resetDateLabel: string;
}

export interface SeasonBadge {
  seasonId: string;
  label: string;
  league: string;
  elo: number;
  color: string;
}

const BIMONTH_LABELS = [
  'Ene–Feb',
  'Mar–Abr',
  'May–Jun',
  'Jul–Ago',
  'Sep–Oct',
  'Nov–Dic',
];

/** Calcula la temporada bimestral actual (UTC) y los días restantes para el reinicio. */
export function getCurrentSeason(now: Date = new Date()): SeasonInfo {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth(); // 0..11
  const bimonthIdx = Math.floor(month / 2); // 0..5
  const id = `S${year}-${bimonthIdx + 1}`;
  const label = `Temp ${bimonthIdx + 1} · ${BIMONTH_LABELS[bimonthIdx]} ${year}`;

  const endMonth = (bimonthIdx + 1) * 2; // 2, 4, 6, 8, 10, 12
  const endDate =
    endMonth >= 12
      ? new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0))
      : new Date(Date.UTC(year, endMonth, 1, 0, 0, 0));

  const diffMs = Math.max(0, endDate.getTime() - now.getTime());
  const daysLeft = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  const resetDateLabel = endDate.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return {
    id,
    label,
    daysLeft,
    endsAtIso: endDate.toISOString(),
    resetDateLabel,
  };
}

/** Calcula el soft-reset de ELO al iniciar una nueva temporada (equilibrado hacia 1200). */
export function calculateSeasonResetElo(previousElo: number): number {
  return Math.max(100, Math.round(1200 + (previousElo - 1200) * 0.5));
}

/** Calcula la recompensa de monedas al cerrar una temporada según tu liga. */
export function getSeasonRewardCoins(leagueName: string): number {
  switch (leagueName) {
    case 'Gran Maestro':
      return 350;
    case 'Diamante':
      return 240;
    case 'Platino':
      return 160;
    case 'Oro':
      return 100;
    case 'Plata':
      return 60;
    default:
      return 35;
  }
}
