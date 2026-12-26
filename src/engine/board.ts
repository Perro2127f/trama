/**
 * Utilidades del tablero 9x9, detección de bloqueos por muros y búsqueda BFS.
 */

import { GameVariant, PlayerId, Position, SeatId, Wall } from './types';

export const BOARD_SIZE = 9;
export const WALL_GRID_SIZE = 8;

export const INITIAL_PAWNS: Record<PlayerId, Position> = {
  1: { row: 0, col: 4 }, // Fila 1, Columna 5
  2: { row: 8, col: 4 }, // Fila 9, Columna 5
};

export const INITIAL_TEAM_PAWNS: Record<SeatId, Position> = {
  1: { row: 0, col: 2 }, // Equipo Ámbar A
  2: { row: 8, col: 2 }, // Equipo Cian A
  3: { row: 0, col: 6 }, // Equipo Ámbar B
  4: { row: 8, col: 6 }, // Equipo Cian B
};

export const CENTER_CELL: Position = { row: 4, col: 4 }; // E5

const ORTHOGONAL_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export function isWithinBoard(pos: Position): boolean {
  return pos.row >= 0 && pos.row < BOARD_SIZE && pos.col >= 0 && pos.col < BOARD_SIZE;
}

export function isSamePos(a: Position, b: Position): boolean {
  return a.row === b.row && a.col === b.col;
}

export function getOpponent(player: PlayerId): PlayerId {
  return player === 1 ? 2 : 1;
}

export function getTeamForSeat(seat: SeatId): PlayerId {
  return seat === 1 || seat === 3 ? 1 : 2;
}

/** Verifica si una posición cumple la condición de meta para el jugador/variante. */
export function isGoalPosition(
  pos: Position,
  player: PlayerId,
  variant: GameVariant,
  crownHolder: PlayerId | null = null
): boolean {
  if (variant === 'center-race' || variant === 'king-of-hill') {
    return pos.row === CENTER_CELL.row && pos.col === CENTER_CELL.col;
  }
  if (variant === 'crown-hunt') {
    if (crownHolder === player) {
      // Ya tiene la corona: debe volver a su propia fila base
      return player === 1 ? pos.row === 0 : pos.row === BOARD_SIZE - 1;
    }
    // Aún no tiene la corona: su objetivo es la corona en el centro
    return pos.row === CENTER_CELL.row && pos.col === CENTER_CELL.col;
  }
  return player === 1 ? pos.row === BOARD_SIZE - 1 : pos.row === 0;
}

/** Determina si existe un muro bloqueando el paso directo entre dos casillas adyacentes. */
export function isBlockedByWall(from: Position, to: Position, walls: ReadonlyArray<Wall>): boolean {
  const dr = to.row - from.row;
  const dc = to.col - from.col;

  if (Math.abs(dr) === 1 && dc === 0) {
    const wallRow = Math.min(from.row, to.row);
    const c = from.col;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.orientation === 'H' && w.row === wallRow && (w.col === c || w.col === c - 1)) {
        return true;
      }
    }
    return false;
  }

  if (dr === 0 && Math.abs(dc) === 1) {
    const wallCol = Math.min(from.col, to.col);
    const r = from.row;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.orientation === 'V' && w.col === wallCol && (w.row === r || w.row === r - 1)) {
        return true;
      }
    }
    return false;
  }

  return true;
}

/** Verifica si un muro nuevo es geométricamente válido (dentro de límites, sin solaparse ni cruzar). */
export function isWallGeometryValid(wall: Wall, existingWalls: ReadonlyArray<Wall>): boolean {
  if (
    wall.row < 0 ||
    wall.row >= WALL_GRID_SIZE ||
    wall.col < 0 ||
    wall.col >= WALL_GRID_SIZE
  ) {
    return false;
  }

  for (let i = 0; i < existingWalls.length; i++) {
    const w = existingWalls[i];
    if (w.orientation === wall.orientation) {
      if (wall.orientation === 'H') {
        if (w.row === wall.row && Math.abs(w.col - wall.col) <= 1) {
          return false;
        }
      } else {
        if (w.col === wall.col && Math.abs(w.row - wall.row) <= 1) {
          return false;
        }
      }
    } else {
      if (w.row === wall.row && w.col === wall.col) {
        return false;
      }
    }
  }

  return true;
}

/** Calcula los movimientos legales de peón dado el peón activo y la lista de otros peones en el tablero. */
export function getLegalPawnMovesFromList(
  self: Position,
  others: ReadonlyArray<Position>,
  walls: ReadonlyArray<Wall>
): Position[] {
  const moves: Position[] = [];
  const isOccupied = (p: Position) => others.some((o) => isSamePos(o, p));

  for (const [dr, dc] of ORTHOGONAL_DIRS) {
    const next: Position = { row: self.row + dr, col: self.col + dc };
    if (!isWithinBoard(next) || isBlockedByWall(self, next, walls)) {
      continue;
    }

    if (!isOccupied(next)) {
      moves.push(next);
      continue;
    }

    // Salto recto sobre el peón adyacente
    const straightJump: Position = { row: next.row + dr, col: next.col + dc };
    if (
      isWithinBoard(straightJump) &&
      !isBlockedByWall(next, straightJump, walls) &&
      !isOccupied(straightJump)
    ) {
      moves.push(straightJump);
    } else {
      // Salto diagonal si el salto recto está bloqueado
      const perpDirs: ReadonlyArray<readonly [number, number]> =
        dr !== 0
          ? [
              [0, -1],
              [0, 1],
            ]
          : [
              [-1, 0],
              [1, 0],
            ];

      for (const [pdr, pdc] of perpDirs) {
        const diag: Position = { row: next.row + pdr, col: next.col + pdc };
        if (isWithinBoard(diag) && !isBlockedByWall(next, diag, walls) && !isOccupied(diag)) {
          moves.push(diag);
        }
      }
    }
  }

  return moves;
}

/** Calcula los movimientos legales de peón para `player` en modo 1v1. */
export function getLegalPawnMovesForPlayer(
  pawns: Record<PlayerId, Position>,
  player: PlayerId,
  walls: ReadonlyArray<Wall>
): Position[] {
  return getLegalPawnMovesFromList(pawns[player], [pawns[getOpponent(player)]], walls);
}

/**
 * Calcula la distancia del camino más corto (BFS) desde `start` hasta la meta.
 */
export function shortestPathLength(
  start: Position,
  player: PlayerId,
  walls: ReadonlyArray<Wall>,
  variant: GameVariant = 'classic',
  crownHolder: PlayerId | null = null
): number {
  if (isGoalPosition(start, player, variant, crownHolder)) {
    return 0;
  }

  const visited = new Uint8Array(BOARD_SIZE * BOARD_SIZE);
  const queueRow = new Int8Array(BOARD_SIZE * BOARD_SIZE);
  const queueCol = new Int8Array(BOARD_SIZE * BOARD_SIZE);
  const queueDist = new Int16Array(BOARD_SIZE * BOARD_SIZE);

  let head = 0;
  let tail = 0;

  visited[start.row * BOARD_SIZE + start.col] = 1;
  queueRow[tail] = start.row;
  queueCol[tail] = start.col;
  queueDist[tail] = 0;
  tail++;

  while (head < tail) {
    const r = queueRow[head];
    const c = queueCol[head];
    const d = queueDist[head];
    head++;

    const current: Position = { row: r, col: c };

    for (let i = 0; i < 4; i++) {
      const [dr, dc] = ORTHOGONAL_DIRS[i];
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) {
        continue;
      }
      const idx = nr * BOARD_SIZE + nc;
      if (visited[idx]) {
        continue;
      }
      const next: Position = { row: nr, col: nc };
      if (isBlockedByWall(current, next, walls)) {
        continue;
      }
      if (isGoalPosition(next, player, variant, crownHolder)) {
        return d + 1;
      }
      visited[idx] = 1;
      queueRow[tail] = nr;
      queueCol[tail] = nc;
      queueDist[tail] = d + 1;
      tail++;
    }
  }

  return Infinity;
}

/** Verifica que todos los jugadores activos conserven al menos un camino libre hacia su meta. */
export function bothPlayersHavePath(
  pawns: Record<PlayerId, Position>,
  walls: ReadonlyArray<Wall>,
  variant: GameVariant = 'classic',
  crownHolder: PlayerId | null = null,
  teamPawns?: Record<SeatId, Position>
): boolean {
  if (variant === 'teams-2v2' && teamPawns) {
    return (
      Number.isFinite(shortestPathLength(teamPawns[1], 1, walls, variant)) &&
      Number.isFinite(shortestPathLength(teamPawns[2], 2, walls, variant)) &&
      Number.isFinite(shortestPathLength(teamPawns[3], 1, walls, variant)) &&
      Number.isFinite(shortestPathLength(teamPawns[4], 2, walls, variant))
    );
  }
  return (
    Number.isFinite(shortestPathLength(pawns[1], 1, walls, variant, crownHolder)) &&
    Number.isFinite(shortestPathLength(pawns[2], 2, walls, variant, crownHolder))
  );
}
