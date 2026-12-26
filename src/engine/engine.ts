/**
 * Motor puro de TRAMA: creación de estado, generación de jugadas legales,
 * aplicación inmutable de jugadas y detección de fin de partida.
 */

import {
  BOARD_SIZE,
  CENTER_CELL,
  INITIAL_PAWNS,
  INITIAL_TEAM_PAWNS,
  WALL_GRID_SIZE,
  bothPlayersHavePath,
  getLegalPawnMovesForPlayer,
  getLegalPawnMovesFromList,
  getOpponent,
  getTeamForSeat,
  isGoalPosition,
  isSamePos,
  isWallGeometryValid,
} from './board';
import {
  GameConfig,
  GameOverStatus,
  GameState,
  Move,
  PlayerId,
  Position,
  SeatId,
  Wall,
  WallOrientation,
} from './types';

export const DEFAULT_CONFIG: GameConfig = {
  variant: 'classic',
  wallsPerPlayer: 10,
  initialTimeMs: 5 * 60 * 1000,
  incrementMs: 3 * 1000,
};

const HILL_TARGET_TURNS = 3;

/** Crea el estado inicial de una partida de TRAMA. */
export function createInitialState(partialConfig: Partial<GameConfig> = {}): GameState {
  const config: GameConfig = { ...DEFAULT_CONFIG, ...partialConfig };
  const is2v2 = config.variant === 'teams-2v2';
  const wallsPerSeat = is2v2 ? Math.min(config.wallsPerPlayer, 5) : config.wallsPerPlayer;

  const baseState: GameState = {
    boardSize: BOARD_SIZE,
    variant: config.variant,
    currentTurn: 1,
    activeSeat: 1,
    pawns: {
      1: { ...INITIAL_PAWNS[1] },
      2: { ...INITIAL_PAWNS[2] },
    },
    wallsRemaining: {
      1: is2v2 ? wallsPerSeat * 2 : wallsPerSeat,
      2: is2v2 ? wallsPerSeat * 2 : wallsPerSeat,
    },
    walls: [],
    turnNumber: 1,
    clocksMs: {
      1: config.initialTimeMs,
      2: config.initialTimeMs,
    },
    incrementMs: config.incrementMs,
    crownHolder: null,
    hillTurns: { 1: 0, 2: 0 },
    winner: null,
    winReason: null,
    lastMove: null,
    moveHistory: [],
  };

  if (is2v2) {
    baseState.teamPawns = {
      1: { ...INITIAL_TEAM_PAWNS[1] },
      2: { ...INITIAL_TEAM_PAWNS[2] },
      3: { ...INITIAL_TEAM_PAWNS[3] },
      4: { ...INITIAL_TEAM_PAWNS[4] },
    };
    baseState.seatWallsRemaining = {
      1: wallsPerSeat,
      2: wallsPerSeat,
      3: wallsPerSeat,
      4: wallsPerSeat,
    };
  }

  return baseState;
}

/** Devuelve los movimientos legales de peón para el asiento activo del estado. */
export function getActivePawnMoves(state: GameState): Position[] {
  if (state.winner !== null) return [];
  if (state.variant === 'teams-2v2' && state.teamPawns) {
    const self = state.teamPawns[state.activeSeat];
    const others = ([1, 2, 3, 4] as SeatId[])
      .filter((s) => s !== state.activeSeat)
      .map((s) => state.teamPawns![s]);
    return getLegalPawnMovesFromList(self, others, state.walls);
  }
  return getLegalPawnMovesForPlayer(state.pawns, state.currentTurn, state.walls);
}

function getActiveWallsLeft(state: GameState): number {
  if (state.variant === 'teams-2v2' && state.seatWallsRemaining) {
    return state.seatWallsRemaining[state.activeSeat];
  }
  return state.wallsRemaining[state.currentTurn];
}

/** Verifica si un muro específico es completamente legal (muros restantes, geometría y anti-encierro). */
export function isWallPlacementLegal(state: GameState, wall: Wall): boolean {
  if (state.winner !== null) return false;
  if (getActiveWallsLeft(state) <= 0) return false;
  if (!isWallGeometryValid(wall, state.walls)) return false;

  const nextWalls = [...state.walls, wall];
  return bothPlayersHavePath(
    state.pawns,
    nextWalls,
    state.variant,
    state.crownHolder,
    state.teamPawns
  );
}

/** Devuelve todas las colocaciones de muro legales para el jugador activo. */
export function getLegalWallPlacements(state: GameState): Wall[] {
  if (state.winner !== null || getActiveWallsLeft(state) <= 0) {
    return [];
  }

  const legalWalls: Wall[] = [];
  const orientations: WallOrientation[] = ['H', 'V'];

  for (let row = 0; row < WALL_GRID_SIZE; row++) {
    for (let col = 0; col < WALL_GRID_SIZE; col++) {
      for (const orientation of orientations) {
        const wall: Wall = { row, col, orientation, owner: state.currentTurn };
        if (isWallGeometryValid(wall, state.walls)) {
          const nextWalls = [...state.walls, wall];
          if (
            bothPlayersHavePath(
              state.pawns,
              nextWalls,
              state.variant,
              state.crownHolder,
              state.teamPawns
            )
          ) {
            legalWalls.push(wall);
          }
        }
      }
    }
  }

  return legalWalls;
}

/** Devuelve todos los movimientos legales (peón + muros) del jugador activo. */
export function getLegalMoves(state: GameState): Move[] {
  if (state.winner !== null) {
    return [];
  }

  const moves: Move[] = [];
  const pawnTargets = getActivePawnMoves(state);
  for (const to of pawnTargets) {
    moves.push({ type: 'pawn', to });
  }

  const wallTargets = getLegalWallPlacements(state);
  for (const wall of wallTargets) {
    moves.push({ type: 'wall', wall });
  }

  return moves;
}

/** Comprueba si una jugada específica es legal en el estado actual. */
export function isLegalMove(state: GameState, move: Move): boolean {
  if (state.winner !== null) return false;

  if (move.type === 'pawn') {
    const legalPositions = getActivePawnMoves(state);
    return legalPositions.some((pos) => isSamePos(pos, move.to));
  }

  return isWallPlacementLegal(state, move.wall);
}

/**
 * Aplica una jugada de forma pura (inmutable) y devuelve el nuevo estado.
 */
export function applyMove(state: GameState, move: Move): GameState {
  if (!isLegalMove(state, move)) {
    throw new Error('Jugada ilegal en el estado actual');
  }

  const seat = state.activeSeat;
  const player: PlayerId = state.variant === 'teams-2v2' ? getTeamForSeat(seat) : state.currentTurn;
  const nextSeat: SeatId =
    state.variant === 'teams-2v2' ? (((seat % 4) + 1) as SeatId) : getOpponent(player);
  const nextPlayer: PlayerId =
    state.variant === 'teams-2v2' ? getTeamForSeat(nextSeat) : getOpponent(player);

  const nextPawns: Record<PlayerId, Position> = {
    1: { ...state.pawns[1] },
    2: { ...state.pawns[2] },
  };
  const nextTeamPawns = state.teamPawns
    ? {
        1: { ...state.teamPawns[1] },
        2: { ...state.teamPawns[2] },
        3: { ...state.teamPawns[3] },
        4: { ...state.teamPawns[4] },
      }
    : undefined;

  const nextWallsRemaining: Record<PlayerId, number> = { ...state.wallsRemaining };
  const nextSeatWallsRemaining = state.seatWallsRemaining
    ? { ...state.seatWallsRemaining }
    : undefined;
  let nextWalls = state.walls;
  let nextCrownHolder = state.crownHolder;
  const nextHillTurns: Record<PlayerId, number> = { ...state.hillTurns };

  let winner: PlayerId | 'draw' | null = null;
  let winReason: GameState['winReason'] = null;

  if (move.type === 'pawn') {
    if (state.variant === 'teams-2v2' && nextTeamPawns) {
      nextTeamPawns[seat] = { ...move.to };
      if (isGoalPosition(move.to, player, state.variant)) {
        winner = player;
        winReason = 'goal';
      }
    } else {
      nextPawns[player] = { ...move.to };

      if (state.variant === 'crown-hunt') {
        if (nextCrownHolder === player && isGoalPosition(move.to, player, 'crown-hunt', player)) {
          winner = player;
          winReason = 'crown';
        } else if (nextCrownHolder === null && isSamePos(move.to, CENTER_CELL)) {
          // El jugador recoge la corona del centro
          nextCrownHolder = player;
        }
      } else if (state.variant === 'king-of-hill') {
        // Si termina su turno en la colina, suma 1 punto de control
        if (isSamePos(move.to, CENTER_CELL)) {
          nextHillTurns[player] += 1;
          if (nextHillTurns[player] >= HILL_TARGET_TURNS) {
            winner = player;
            winReason = 'hill';
          }
        }
      } else if (isGoalPosition(move.to, player, state.variant)) {
        winner = player;
        winReason = 'goal';
      }
    }
  } else {
    const placedWall: Wall = {
      row: move.wall.row,
      col: move.wall.col,
      orientation: move.wall.orientation,
      owner: player,
    };
    nextWalls = [...state.walls, placedWall];
    nextWallsRemaining[player] = state.wallsRemaining[player] - 1;
    if (nextSeatWallsRemaining) {
      nextSeatWallsRemaining[seat] = nextSeatWallsRemaining[seat] - 1;
    }

    // En Rey de la Colina, si ya está en el centro y coloca muro, también mantiene control
    if (state.variant === 'king-of-hill' && isSamePos(nextPawns[player], CENTER_CELL)) {
      nextHillTurns[player] += 1;
      if (nextHillTurns[player] >= HILL_TARGET_TURNS) {
        winner = player;
        winReason = 'hill';
      }
    }
  }

  const nextClocks: Record<PlayerId, number> = { ...state.clocksMs };
  if (winner === null && state.incrementMs > 0) {
    nextClocks[player] = nextClocks[player] + state.incrementMs;
  }

  const nextState: GameState = {
    ...state,
    currentTurn: winner === null ? nextPlayer : player,
    activeSeat: winner === null ? nextSeat : seat,
    pawns: nextPawns,
    wallsRemaining: nextWallsRemaining,
    walls: nextWalls,
    turnNumber: state.turnNumber + 1,
    clocksMs: nextClocks,
    crownHolder: nextCrownHolder,
    hillTurns: nextHillTurns,
    winner,
    winReason,
    lastMove: move,
    moveHistory: [
      ...state.moveHistory,
      {
        player,
        seat,
        move,
        turn: state.turnNumber,
      },
    ],
  };

  if (nextTeamPawns) {
    nextState.teamPawns = nextTeamPawns;
  } else {
    delete nextState.teamPawns;
  }
  if (nextSeatWallsRemaining) {
    nextState.seatWallsRemaining = nextSeatWallsRemaining;
  } else {
    delete nextState.seatWallsRemaining;
  }

  return nextState;
}

/** Descuenta tiempo del reloj del jugador activo y resuelve victoria o empate por tiempo. */
export function applyClockTick(state: GameState, elapsedMs: number, player: PlayerId = state.currentTurn): GameState {
  if (state.winner !== null || elapsedMs <= 0) {
    return state;
  }

  const nextClocks: Record<PlayerId, number> = {
    ...state.clocksMs,
    [player]: Math.max(0, state.clocksMs[player] - elapsedMs),
  };

  if (nextClocks[1] === 0 && nextClocks[2] === 0) {
    return {
      ...state,
      clocksMs: nextClocks,
      winner: 'draw',
      winReason: 'timeout-draw',
    };
  }

  if (nextClocks[player] === 0) {
    return {
      ...state,
      clocksMs: nextClocks,
      winner: getOpponent(player),
      winReason: 'timeout',
    };
  }

  return {
    ...state,
    clocksMs: nextClocks,
  };
}

/** Resuelve explícitamente un fin de partida por tiempo. */
export function resolveTimeout(state: GameState, timedOut: PlayerId | 'both'): GameState {
  if (state.winner !== null) return state;

  if (timedOut === 'both') {
    return {
      ...state,
      clocksMs: { 1: 0, 2: 0 },
      winner: 'draw',
      winReason: 'timeout-draw',
    };
  }

  return {
    ...state,
    clocksMs: { ...state.clocksMs, [timedOut]: 0 },
    winner: getOpponent(timedOut),
    winReason: 'timeout',
  };
}

/** Resuelve una rendición voluntaria de un jugador. */
export function resignGame(state: GameState, player: PlayerId): GameState {
  if (state.winner !== null) return state;

  return {
    ...state,
    winner: getOpponent(player),
    winReason: 'resign',
  };
}

/** Devuelve si la partida ha terminado, el ganador y el motivo. */
export function isGameOver(state: GameState): GameOverStatus {
  return {
    over: state.winner !== null,
    winner: state.winner,
    reason: state.winReason,
  };
}
