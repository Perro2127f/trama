/**
 * Motor de Inteligencia Artificial de alto rendimiento para TRAMA (Quoridor 9x9).
 *
 * Técnicas implementadas:
 * - Búsqueda de camino más corto exacta con BFS optimizado (arreglos tipados).
 * - Minimax con poda Alfa-Beta e Iterative Deepening (profundidad dinámica 1..4/5 con límite de tiempo).
 * - Tabla de Transposición (caché de estados con cota EXACT / LOWER / UPPER).
 * - Balance ataque/defensa: evalúa cuánto alarga cada muro la ruta rival frente a la propia.
 * - Ordenación inteligente de jugadas: mejor jugada previa (PV), avance de peón y muros de alto impacto.
 * - Heurística multifactor: distancia al objetivo, progreso absoluto, obstáculos creados,
 *   economía de muros, movilidad/salidas, control del centro y paridad.
 * - Memoria anti-bucle: penaliza repetir posiciones recientes para nunca oscilar.
 */

import {
  CENTER_CELL,
  WALL_GRID_SIZE,
  applyMove,
  bothPlayersHavePath,
  getActivePawnMoves,
  getLegalMoves,
  getLegalPawnMovesForPlayer,
  getOpponent,
  getTeamForSeat,
  isSamePos,
  isWallGeometryValid,
  shortestPathLength,
} from '../engine';
import { GameState, Move, PlayerId, Position, SeatId, Wall, WallOrientation } from '../engine/types';

export type AIDifficulty = 'easy' | 'medium' | 'hard';

const WIN_SCORE = 100_000;
const TIME_BUDGET_MS = 480; // Respuesta profunda pero fluida sin congelar el navegador
const MAX_TT_SIZE = 45_000;

type TTFlag = 0 | 1 | 2; // 0 = EXACT, 1 = LOWER, 2 = UPPER
interface TTEntry {
  depth: number;
  score: number;
  flag: TTFlag;
  bestKey?: string;
}

const transpositionTable = new Map<string, TTEntry>();

function moveKey(move: Move): string {
  if (move.type === 'pawn') {
    return `P${move.to.row}${move.to.col}`;
  }
  return `W${move.wall.row}${move.wall.col}${move.wall.orientation}`;
}

function hashState(state: GameState, perspectiveTeam: PlayerId): string {
  let wallsKey = '';
  for (let i = 0; i < state.walls.length; i++) {
    const w = state.walls[i];
    wallsKey += `${w.row}${w.col}${w.orientation}`;
  }
  if (state.variant === 'teams-2v2' && state.teamPawns) {
    const tp = state.teamPawns;
    return `${perspectiveTeam}|2v2|${state.activeSeat}|${tp[1].row}${tp[1].col}${tp[2].row}${tp[2].col}${tp[3].row}${tp[3].col}${tp[4].row}${tp[4].col}|${state.wallsRemaining[1]},${state.wallsRemaining[2]}|${wallsKey}`;
  }
  return `${perspectiveTeam}|${state.variant}|${state.currentTurn}|${state.pawns[1].row}${state.pawns[1].col}${state.pawns[2].row}${state.pawns[2].col}|${state.wallsRemaining[1]},${state.wallsRemaining[2]}|${state.crownHolder ?? 0}|${state.hillTurns[1]},${state.hillTurns[2]}|${wallsKey}`;
}

function getActivePawnPosition(state: GameState): Position {
  if (state.variant === 'teams-2v2' && state.teamPawns) {
    return state.teamPawns[state.activeSeat];
  }
  return state.pawns[state.currentTurn];
}

function getActiveWallsCount(state: GameState): number {
  if (state.variant === 'teams-2v2' && state.seatWallsRemaining) {
    return state.seatWallsRemaining[state.activeSeat];
  }
  return state.wallsRemaining[state.currentTurn];
}

function getTeamBestDistance(state: GameState, team: PlayerId): number {
  if (state.variant === 'teams-2v2' && state.teamPawns) {
    const seats: SeatId[] = team === 1 ? [1, 3] : [2, 4];
    return Math.min(
      shortestPathLength(state.teamPawns[seats[0]], team, state.walls, state.variant),
      shortestPathLength(state.teamPawns[seats[1]], team, state.walls, state.variant)
    );
  }
  return shortestPathLength(state.pawns[team], team, state.walls, state.variant, state.crownHolder);
}

/** Devuelve las últimas posiciones recientes de un asiento para evitar oscilaciones. */
function getRecentPawnPositions(state: GameState, seat: SeatId, limit = 8): Position[] {
  const positions: Position[] = [];
  for (let i = state.moveHistory.length - 1; i >= 0 && positions.length < limit; i--) {
    const entry = state.moveHistory[i];
    const entrySeat = entry.seat ?? entry.player;
    if (entrySeat === seat && entry.move.type === 'pawn') {
      positions.push(entry.move.to);
    }
  }
  return positions;
}

/**
 * Selecciona la mejor jugada usando Iterative Deepening + Alfa-Beta + Tabla de Transposición.
 * Mantiene el parámetro opcional `difficulty` por compatibilidad con tests existentes,
 * pero siempre ejecuta el análisis profundo optimizado.
 */
export function chooseAIMove(state: GameState, _difficulty: AIDifficulty = 'hard'): Move {
  const allLegal = getLegalMoves(state);
  if (allLegal.length === 0) {
    throw new Error('No hay jugadas legales disponibles para la IA');
  }
  if (allLegal.length === 1) {
    return allLegal[0];
  }

  const aiTeam: PlayerId =
    state.variant === 'teams-2v2' ? getTeamForSeat(state.activeSeat) : state.currentTurn;

  // Limpiar caché si creció demasiado para mantener baja la memoria
  if (transpositionTable.size > MAX_TT_SIZE) {
    transpositionTable.clear();
  }

  const deadline = Date.now() + TIME_BUDGET_MS;
  const totalWalls = state.wallsRemaining[1] + state.wallsRemaining[2];
  const maxTargetDepth = totalWalls === 0 ? 5 : 4;

  const recentPositions = getRecentPawnPositions(state, state.activeSeat, 8);
  const currentSelfDist = getTeamBestDistance(state, aiTeam);

  let rootMoves = generateOrderedMoves(state, aiTeam, undefined, true);
  if (rootMoves.length === 0) {
    return allLegal[0];
  }

  let bestMoveOverall = rootMoves[0];
  let bestKeyOverall = moveKey(rootMoves[0]);

  try {
    // Iterative Deepening: profundiza paso a paso (1 -> 2 -> 3 -> 4/5) respetando el presupuesto de tiempo
    for (let depth = 1; depth <= maxTargetDepth; depth++) {
      if (Date.now() > deadline && depth > 2) break;

      rootMoves = generateOrderedMoves(state, aiTeam, bestKeyOverall, true);

      let iterBestMove = rootMoves[0];
      let iterBestScore = -Infinity;
      let alpha = -Infinity;
      const beta = Infinity;
      let completedIteration = true;

      for (const move of rootMoves) {
        if (Date.now() > deadline && depth > 2) {
          completedIteration = false;
          break;
        }

        const nextState = applyMove(state, move);
        const nextTeam: PlayerId =
          nextState.variant === 'teams-2v2'
            ? getTeamForSeat(nextState.activeSeat)
            : nextState.currentTurn;
        const nextIsMax = nextTeam === aiTeam;

        let score = negamaxAlphaBeta(
          nextState,
          depth - 1,
          alpha,
          beta,
          nextIsMax,
          aiTeam,
          deadline
        );

        // Balance anti-bucle y avance firme en la raíz
        if (move.type === 'pawn') {
          const revisits = recentPositions.filter((p) => isSamePos(p, move.to)).length;
          if (revisits > 0) {
            score -= 22 * revisits;
          }
          const nextDist = getTeamBestDistance(nextState, aiTeam);
          if (nextDist < currentSelfDist) {
            score += 4.5;
          } else if (nextDist > currentSelfDist) {
            score -= 7;
          }
        } else {
          // Ligero ajuste para no malgastar muros si no generan ventaja neta real
          const nextOppDist = getTeamBestDistance(nextState, getOpponent(aiTeam));
          const currOppDist = getTeamBestDistance(state, getOpponent(aiTeam));
          const nextSelfDist = getTeamBestDistance(nextState, aiTeam);
          const gain = (nextOppDist - currOppDist) - (nextSelfDist - currentSelfDist);
          if (gain <= 0) {
            score -= 10;
          }
        }

        if (score > iterBestScore) {
          iterBestScore = score;
          iterBestMove = move;
        }
        if (score > alpha) {
          alpha = score;
        }
      }

      if (completedIteration) {
        bestMoveOverall = iterBestMove;
        bestKeyOverall = moveKey(iterBestMove);
        // Si ya encontramos una victoria forzada, devolverla inmediatamente
        if (iterBestScore >= WIN_SCORE - 50) {
          return bestMoveOverall;
        }
      }
    }
  } catch {
    return bestMoveOverall ?? allLegal[0];
  }

  return bestMoveOverall;
}

/**
 * Genera muros candidatos filtrando por impacto táctico real (ataque vs defensa):
 * solo prioriza muros que alargan significativamente el camino rival sin bloquear el propio.
 */
function getTacticalCandidateWalls(state: GameState, playerTeam: PlayerId, limit: number): Wall[] {
  if (getActiveWallsCount(state) <= 0) return [];

  const opp = getOpponent(playerTeam);
  const pSelf = getActivePawnPosition(state);
  const oppPositions: Position[] =
    state.variant === 'teams-2v2' && state.teamPawns
      ? [state.teamPawns[opp === 1 ? 1 : 2], state.teamPawns[opp === 1 ? 3 : 4]]
      : [state.pawns[opp]];

  const baseSelfDist = getTeamBestDistance(state, playerTeam);
  const baseOppDist = getTeamBestDistance(state, opp);

  const scored: Array<{ wall: Wall; impact: number }> = [];
  const orientations: WallOrientation[] = ['H', 'V'];

  for (let row = 0; row < WALL_GRID_SIZE; row++) {
    for (let col = 0; col < WALL_GRID_SIZE; col++) {
      // Ventana táctica alrededor de los peones rivales y del propio peón
      let distOpp = Infinity;
      for (const pOpp of oppPositions) {
        const d = Math.abs(row - pOpp.row) + Math.abs(col - pOpp.col);
        if (d < distOpp) distOpp = d;
      }
      const distSelf = Math.abs(row - pSelf.row) + Math.abs(col - pSelf.col);
      if (distOpp > 2 && distSelf > 1) continue;

      for (const orientation of orientations) {
        const wall: Wall = { row, col, orientation, owner: playerTeam };
        if (!isWallGeometryValid(wall, state.walls)) continue;

        const nextWalls = [...state.walls, wall];
        if (
          !bothPlayersHavePath(
            state.pawns,
            nextWalls,
            state.variant,
            state.crownHolder,
            state.teamPawns
          )
        ) {
          continue;
        }

        // Calcular ganancia neta exacta usando BFS (ataque - autodaño)
        const nextOppDist =
          state.variant === 'teams-2v2' && state.teamPawns
            ? Math.min(
                shortestPathLength(state.teamPawns[opp === 1 ? 1 : 2], opp, nextWalls, state.variant),
                shortestPathLength(state.teamPawns[opp === 1 ? 3 : 4], opp, nextWalls, state.variant)
              )
            : shortestPathLength(state.pawns[opp], opp, nextWalls, state.variant, state.crownHolder);

        const nextSelfDist =
          state.variant === 'teams-2v2' && state.teamPawns
            ? Math.min(
                shortestPathLength(state.teamPawns[playerTeam === 1 ? 1 : 2], playerTeam, nextWalls, state.variant),
                shortestPathLength(state.teamPawns[playerTeam === 1 ? 3 : 4], playerTeam, nextWalls, state.variant)
              )
            : shortestPathLength(state.pawns[playerTeam], playerTeam, nextWalls, state.variant, state.crownHolder);

        const oppDelta = nextOppDist - baseOppDist;
        const selfDelta = nextSelfDist - baseSelfDist;
        const netGain = oppDelta - selfDelta;

        // Descartar muros inútiles en el árbol salvo que estén muy cerca para defensa
        if (netGain <= 0 && distSelf > 1) continue;

        const impact = netGain * 10 - distOpp * 0.6 + (oppDelta >= 2 ? 6 : 0);
        scored.push({ wall, impact });
      }
    }
  }

  scored.sort((a, b) => b.impact - a.impact);
  return scored.slice(0, limit).map((s) => s.wall);
}

/** Genera y ordena jugadas: PV primero -> peones por menor BFS -> muros de alto impacto. */
function generateOrderedMoves(
  state: GameState,
  playerTeam: PlayerId,
  preferredKey?: string,
  isRoot = false
): Move[] {
  const pawnTargets = getActivePawnMoves(state);
  const moves: Move[] = [];

  const scoredPawns = pawnTargets.map((to) => {
    const dist = shortestPathLength(to, playerTeam, state.walls, state.variant, state.crownHolder);
    return {
      move: { type: 'pawn', to } as Move,
      dist,
    };
  });
  scoredPawns.sort((a, b) => a.dist - b.dist);

  for (const item of scoredPawns) {
    if (
      item.dist === 0 &&
      state.variant !== 'king-of-hill' &&
      state.variant !== 'crown-hunt'
    ) {
      return [item.move]; // Victoria inmediata
    }
    moves.push(item.move);
  }

  const wallLimit = isRoot ? 12 : 7;
  const candidateWalls = getTacticalCandidateWalls(state, playerTeam, wallLimit);
  for (const wall of candidateWalls) {
    moves.push({ type: 'wall', wall });
  }

  if (preferredKey) {
    const idx = moves.findIndex((m) => moveKey(m) === preferredKey);
    if (idx > 0) {
      const [pvMove] = moves.splice(idx, 1);
      moves.unshift(pvMove);
    }
  }

  return moves;
}

/**
 * Función de evaluación heurística profunda desde la perspectiva de `maximizingTeam`.
 */
function evaluateState(state: GameState, maximizingTeam: PlayerId): number {
  const opp = getOpponent(maximizingTeam);

  if (state.winner === maximizingTeam) return WIN_SCORE - state.turnNumber;
  if (state.winner === opp) return -WIN_SCORE + state.turnNumber;
  if (state.winner === 'draw') return 0;

  const selfDist = getTeamBestDistance(state, maximizingTeam);
  const oppDist = getTeamBestDistance(state, opp);

  // 1. Diferencia de camino más corto (factor dominante) + progreso absoluto hacia la meta
  let score = (oppDist - selfDist) * 18 - selfDist * 2.4;

  // 2. Objetivos especiales de variantes
  if (state.variant === 'crown-hunt') {
    if (state.crownHolder === maximizingTeam) score += 55;
    else if (state.crownHolder === opp) score -= 55;
  } else if (state.variant === 'king-of-hill') {
    score += (state.hillTurns[maximizingTeam] - state.hillTurns[opp]) * 42;
  }

  // 3. Economía de muros (valorar tener reserva estratégica en el final)
  const wallDiff = state.wallsRemaining[maximizingTeam] - state.wallsRemaining[opp];
  score += wallDiff * 4.2;

  // 4. Movilidad local (evitar quedar encerrado en callejones sin salidas)
  if (state.variant !== 'teams-2v2') {
    const selfExits = getLegalPawnMovesForPlayer(state.pawns, maximizingTeam, state.walls).length;
    const oppExits = getLegalPawnMovesForPlayer(state.pawns, opp, state.walls).length;
    score += (selfExits - oppExits) * 0.7;
  }

  // 5. Control del centro (columnas centrales abren más rutas alternativas)
  const selfPos = state.pawns[maximizingTeam];
  const oppPos = state.pawns[opp];
  const selfCenter = 4 - Math.abs(selfPos.col - CENTER_CELL.col);
  const oppCenter = 4 - Math.abs(oppPos.col - CENTER_CELL.col);
  score += (selfCenter - oppCenter) * 0.9;

  // 6. Ventaja de turno/paridad en carreras ajustadas
  if (selfDist % 2 !== oppDist % 2) {
    score += state.currentTurn === maximizingTeam ? 1.5 : -1.5;
  }

  // 7. Premio por obstáculos efectivos que desvían mucho al rival
  if (oppDist >= 10) {
    score += (oppDist - 9) * 2.2;
  }

  return score;
}

/** Alfa-Beta con Tabla de Transposición y control de presupuesto de tiempo. */
function negamaxAlphaBeta(
  state: GameState,
  depth: number,
  alpha: number,
  beta: number,
  isMaximizing: boolean,
  aiTeam: PlayerId,
  deadline: number
): number {
  if (depth === 0 || state.winner !== null || Date.now() > deadline) {
    return evaluateState(state, aiTeam);
  }

  const origAlpha = alpha;
  const origBeta = beta;
  const key = hashState(state, aiTeam);
  const cached = transpositionTable.get(key);

  if (cached && cached.depth >= depth) {
    if (cached.flag === 0) return cached.score;
    if (cached.flag === 1 && cached.score > alpha) alpha = cached.score;
    else if (cached.flag === 2 && cached.score < beta) beta = cached.score;
    if (alpha >= beta) return cached.score;
  }

  const currentTeam: PlayerId =
    state.variant === 'teams-2v2' ? getTeamForSeat(state.activeSeat) : state.currentTurn;
  const candidates = generateOrderedMoves(state, currentTeam, cached?.bestKey, false);

  if (candidates.length === 0) {
    return evaluateState(state, aiTeam);
  }

  let bestScore = isMaximizing ? -Infinity : Infinity;
  let bestMoveKey = moveKey(candidates[0]);

  for (const move of candidates) {
    const nextState = applyMove(state, move);
    const nextTeam: PlayerId =
      nextState.variant === 'teams-2v2'
        ? getTeamForSeat(nextState.activeSeat)
        : nextState.currentTurn;
    const nextIsMax = nextTeam === aiTeam;

    const score = negamaxAlphaBeta(
      nextState,
      depth - 1,
      alpha,
      beta,
      nextIsMax,
      aiTeam,
      deadline
    );

    if (isMaximizing) {
      if (score > bestScore) {
        bestScore = score;
        bestMoveKey = moveKey(move);
      }
      if (bestScore > alpha) alpha = bestScore;
    } else {
      if (score < bestScore) {
        bestScore = score;
        bestMoveKey = moveKey(move);
      }
      if (bestScore < beta) beta = bestScore;
    }

    if (beta <= alpha) {
      break;
    }
  }

  // No guardar en caché si la iteración fue interrumpida por tiempo límite
  if (Date.now() <= deadline) {
    let flag: TTFlag = 0;
    if (bestScore <= origAlpha) flag = 2;
    else if (bestScore >= origBeta) flag = 1;

    transpositionTable.set(key, {
      depth,
      score: bestScore,
      flag,
      bestKey: bestMoveKey,
    });
  }

  return bestScore;
}
