/**
 * Cálculo estándar de rating ELO.
 * Factor K=16 para jugadores novatos (< 10 partidas) y K=32 para el resto.
 */

export const DEFAULT_ELO = 1200;
export const NOVICE_GAMES_THRESHOLD = 10;
export const K_NOVICE = 16;
export const K_STANDARD = 32;

/** Devuelve el factor K según la experiencia del jugador. */
export function getKFactor(gamesPlayed: number): number {
  return gamesPlayed < NOVICE_GAMES_THRESHOLD ? K_NOVICE : K_STANDARD;
}

/** Calcula la puntuación esperada (entre 0 y 1) del jugador A frente al jugador B. */
export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

export interface EloUpdateResult {
  newRating: number;
  delta: number;
  kFactor: number;
}

/**
 * Calcula el nuevo rating ELO y la variación para un jugador.
 * @param playerRating Rating actual del jugador.
 * @param opponentRating Rating actual del oponente.
 * @param score Resultado real: 1 (victoria), 0.5 (empate), 0 (derrota).
 * @param gamesPlayed Partidas previas del jugador para determinar K (16 o 32).
 */
export function calculateEloUpdate(
  playerRating: number,
  opponentRating: number,
  score: 0 | 0.5 | 1,
  gamesPlayed: number
): EloUpdateResult {
  const kFactor = getKFactor(gamesPlayed);
  const expected = expectedScore(playerRating, opponentRating);
  const delta = Math.round(kFactor * (score - expected));
  const newRating = Math.max(100, playerRating + delta);

  return {
    newRating,
    delta,
    kFactor,
  };
}
