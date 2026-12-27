/**
 * Inteligencia Artificial para TRAMA (soporta 1v1, Caza de la Corona,
 * Rey de la Colina, Sprint Sin Muros y 2 vs 2).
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

/** Selecciona la mejor jugada para la IA según el nivel de dificultad. */
export function chooseAIMove(state: GameState, difficulty: AIDifficulty): Move {
  const allLegal = getLegalMoves(state);
  if (allLegal.length === 0) {
    throw new Error('No hay jugadas legales disponibles para la IA');
  }

  const aiTeam: PlayerId =
    state.variant === 'teams-2v2' ? getTeamForSeat(state.activeSeat) : state.currentTurn;

  try {
    if (difficulty === 'easy') {
      return chooseEasyMove(state, aiTeam);
    }
    if (difficulty === 'medium') {
      const totalWalls = state.wallsRemaining[1] + state.wallsRemaining[2];
      const depth = totalWalls <= 6 ? 3 : 2;
      return chooseMinimaxMove(state, aiTeam, depth, true, false);
    }
    const totalWalls = state.wallsRemaining[1] + state.wallsRemaining[2];
    const depth = totalWalls === 0 ? 4 : 3;
    return chooseMinimaxMove(state, aiTeam, depth, true, true);
  } catch {
    return allLegal[0];
  }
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

function chooseEasyMove(state: GameState, aiTeam: PlayerId): Move {
  const pawnMoves = getActivePawnMoves(state);
  const currentPos = getActivePawnPosition(state);
  const currentDist = shortestPathLength(currentPos, aiTeam, state.walls, state.variant, state.crownHolder);

  const weightedMoves: Array<{ move: Move; weight: number }> = [];

  for (const to of pawnMoves) {
    const nextDist = shortestPathLength(to, aiTeam, state.walls, state.variant, state.crownHolder);
    if (nextDist === 0) {
      return { type: 'pawn', to };
    }
    let weight = 3;
    if (nextDist < currentDist) weight = 10;
    else if (nextDist === currentDist) weight = 4;
    else weight = 1;

    weightedMoves.push({ move: { type: 'pawn', to }, weight });
  }

  if (getActiveWallsCount(state) > 0 && Math.random() < 0.22) {
    const candidateWalls = getCandidateWalls(state, aiTeam, 6);
    for (const wall of candidateWalls) {
      weightedMoves.push({ move: { type: 'wall', wall }, weight: 2 });
    }
  }

  if (weightedMoves.length === 0) {
    return getLegalMoves(state)[0];
  }

  const totalWeight = weightedMoves.reduce((acc, item) => acc + item.weight, 0);
  let r = Math.random() * totalWeight;
  for (const item of weightedMoves) {
    r -= item.weight;
    if (r <= 0) return item.move;
  }
  return weightedMoves[0].move;
}

function getCandidateWalls(state: GameState, playerTeam: PlayerId, limit: number): Wall[] {
  if (getActiveWallsCount(state) <= 0) return [];

  const opp = getOpponent(playerTeam);
  const pSelf = getActivePawnPosition(state);
  const pOpp =
    state.variant === 'teams-2v2' && state.teamPawns
      ? state.teamPawns[opp === 1 ? 1 : 2]
      : state.pawns[opp];

  const candidates: Array<{ wall: Wall; priority: number }> = [];
  const orientations: WallOrientation[] = ['H', 'V'];

  for (let row = 0; row < WALL_GRID_SIZE; row++) {
    for (let col = 0; col < WALL_GRID_SIZE; col++) {
      const distOpp = Math.abs(row - pOpp.row) + Math.abs(col - pOpp.col);
      const distSelf = Math.abs(row - pSelf.row) + Math.abs(col - pSelf.col);
      if (distOpp > 2 && distSelf > 2) continue;

      for (const orientation of orientations) {
        const wall: Wall = { row, col, orientation, owner: playerTeam };
        if (!isWallGeometryValid(wall, state.walls)) continue;

        const nextWalls = [...state.walls, wall];
        if (!bothPlayersHavePath(state.pawns, nextWalls, state.variant, state.crownHolder, state.teamPawns)) {
          continue;
        }

        const priority = (distOpp <= 1 ? 10 : 5) - distOpp;
        candidates.push({ wall, priority });
      }
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates.slice(0, limit).map((c) => c.wall);
}

/** Devuelve las últimas posiciones recientes de un asiento para evitar que avance y retroceda en bucle. */
function getRecentPawnPositions(state: GameState, seat: SeatId, limit = 6): Position[] {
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

function getPreviousPawnPosition(state: GameState, seat: SeatId): Position | null {
  const recent = getRecentPawnPositions(state, seat, 2);
  return recent.length >= 2 ? recent[1] : null;
}

function getOrderedCandidateMoves(state: GameState, richHeuristics: boolean): Move[] {
  const playerTeam: PlayerId =
    state.variant === 'teams-2v2' ? getTeamForSeat(state.activeSeat) : state.currentTurn;
  const pawnTargets = getActivePawnMoves(state);
  const prevPos = getPreviousPawnPosition(state, state.activeSeat);
  const moves: Move[] = [];

  const scoredPawn = pawnTargets.map((to) => {
    const dist = shortestPathLength(to, playerTeam, state.walls, state.variant, state.crownHolder);
    const repeatPenalty = prevPos && isSamePos(to, prevPos) ? 0.4 : 0;
    return {
      move: { type: 'pawn', to } as Move,
      score: dist + repeatPenalty,
      dist,
    };
  });
  scoredPawn.sort((a, b) => a.score - b.score);

  for (const item of scoredPawn) {
    if (item.dist === 0 && state.variant !== 'king-of-hill' && state.variant !== 'crown-hunt') {
      return [item.move];
    }
    moves.push(item.move);
  }

  const wallLimit = richHeuristics ? 14 : 9;
  const candidateWalls = getCandidateWalls(state, playerTeam, wallLimit);
  for (const wall of candidateWalls) {
    moves.push({ type: 'wall', wall });
  }

  return moves;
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

function evaluateState(state: GameState, maximizingTeam: PlayerId, richHeuristics: boolean): number {
  const opp = getOpponent(maximizingTeam);

  if (state.winner === maximizingTeam) return WIN_SCORE - state.turnNumber;
  if (state.winner === opp) return -WIN_SCORE + state.turnNumber;
  if (state.winner === 'draw') return 0;

  const selfDist = getTeamBestDistance(state, maximizingTeam);
  const oppDist = getTeamBestDistance(state, opp);

  // Factor dominante: ventaja de distancia + premio fuerte por acercarse realmente a la meta
  let score = (oppDist - selfDist) * 16 - selfDist * 2.2;

  // Bonificaciones especiales para Caza de la Corona y Rey de la Colina
  if (state.variant === 'crown-hunt') {
    if (state.crownHolder === maximizingTeam) score += 45;
    else if (state.crownHolder === opp) score -= 45;
  } else if (state.variant === 'king-of-hill') {
    score += (state.hillTurns[maximizingTeam] - state.hillTurns[opp]) * 35;
  }

  const wallDiff = state.wallsRemaining[maximizingTeam] - state.wallsRemaining[opp];
  score += wallDiff * (richHeuristics ? 3.5 : 2.2);

  if (state.variant !== 'teams-2v2') {
    const selfExits = getLegalPawnMovesForPlayer(state.pawns, maximizingTeam, state.walls).length;
    score += selfExits * 0.45;
  }

  if (!richHeuristics) {
    return score;
  }

  const selfPos = state.pawns[maximizingTeam];
  const oppPos = state.pawns[opp];
  const selfCenterControl = 4 - Math.abs(selfPos.col - CENTER_CELL.col);
  const oppCenterControl = 4 - Math.abs(oppPos.col - CENTER_CELL.col);
  score += (selfCenterControl - oppCenterControl) * 0.8;

  if (selfDist % 2 !== oppDist % 2) {
    score += state.currentTurn === maximizingTeam ? 1.2 : -1.2;
  }

  if (oppDist > 9) {
    score += (oppDist - 9) * 1.5;
  }

  return score;
}

function chooseMinimaxMove(
  state: GameState,
  aiTeam: PlayerId,
  maxDepth: number,
  useAlphaBeta: boolean,
  richHeuristics: boolean
): Move {
  const candidates = getOrderedCandidateMoves(state, richHeuristics);
  if (candidates.length === 0) {
    return getLegalMoves(state)[0];
  }
  if (candidates.length === 1) {
    return candidates[0];
  }

  let bestMove = candidates[0];
  let bestScore = -Infinity;
  let alpha = -Infinity;
  const beta = Infinity;

  const recentPositions = getRecentPawnPositions(state, state.activeSeat, 6);
  const currentSelfDist = getTeamBestDistance(state, aiTeam);

  for (const move of candidates) {
    const nextState = applyMove(state, move);
    const nextIsMax =
      (nextState.variant === 'teams-2v2' ? getTeamForSeat(nextState.activeSeat) : nextState.currentTurn) === aiTeam;
    let score = minimax(
      nextState,
      maxDepth - 1,
      alpha,
      beta,
      nextIsMax,
      aiTeam,
      useAlphaBeta,
      richHeuristics
    );

    // Penalización anti-bucle en el movimiento raíz: evita que la IA avance y regrese
    if (move.type === 'pawn') {
      const visitedCount = recentPositions.filter((p) => isSamePos(p, move.to)).length;
      if (visitedCount > 0) {
        score -= 18 * visitedCount;
      }
      const nextDist = getTeamBestDistance(nextState, aiTeam);
      if (nextDist < currentSelfDist) {
        score += 4;
      } else if (nextDist > currentSelfDist) {
        score -= 6;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
    if (useAlphaBeta) {
      alpha = Math.max(alpha, bestScore);
    }
  }

  return bestMove;
}

function minimax(
  state: GameState,
  depth: number,
  alpha: number,
  beta: number,
  isMaximizing: boolean,
  aiTeam: PlayerId,
  useAlphaBeta: boolean,
  richHeuristics: boolean
): number {
  if (depth === 0 || state.winner !== null) {
    return evaluateState(state, aiTeam, richHeuristics);
  }

  const candidates = getOrderedCandidateMoves(state, richHeuristics);
  if (candidates.length === 0) {
    return evaluateState(state, aiTeam, richHeuristics);
  }

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (const move of candidates) {
      const nextState = applyMove(state, move);
      const nextIsMax =
        (nextState.variant === 'teams-2v2' ? getTeamForSeat(nextState.activeSeat) : nextState.currentTurn) === aiTeam;
      const evalScore = minimax(nextState, depth - 1, alpha, beta, nextIsMax, aiTeam, useAlphaBeta, richHeuristics);
      if (evalScore > maxEval) maxEval = evalScore;
      if (useAlphaBeta) {
        if (maxEval > alpha) alpha = maxEval;
        if (beta <= alpha) break;
      }
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of candidates) {
      const nextState = applyMove(state, move);
      const nextIsMax =
        (nextState.variant === 'teams-2v2' ? getTeamForSeat(nextState.activeSeat) : nextState.currentTurn) === aiTeam;
      const evalScore = minimax(nextState, depth - 1, alpha, beta, nextIsMax, aiTeam, useAlphaBeta, richHeuristics);
      if (evalScore < minEval) minEval = evalScore;
      if (useAlphaBeta) {
        if (minEval < beta) beta = minEval;
        if (beta <= alpha) break;
      }
    }
    return minEval;
  }
}
