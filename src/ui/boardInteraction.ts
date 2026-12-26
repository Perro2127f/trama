/**
 * Utilidades puras de interacción del tablero.
 *
 * El tablero puede mostrarse girado 180° (perspectiva tipo Clash Royale: tú abajo,
 * rival arriba). Para que colocar muros sea intuitivo en cualquier orientación,
 * toda la interacción se calcula en "coordenadas de pantalla" (vr, vc) y aquí se
 * traduce a coordenadas reales del motor:
 *
 *  - Muro H: se ancla al BORDE SUPERIOR de una celda y se extiende a la derecha.
 *  - Muro V: se ancla al BORDE IZQUIERDO de una celda y se extiende hacia abajo.
 */

import { BOARD_SIZE, WALL_GRID_SIZE } from '../engine';
import { PlayerId, Position, Wall, WallOrientation } from '../engine/types';

export interface DisplayCell {
  vr: number; // fila visible 0..8 (0 = arriba)
  vc: number; // columna visible 0..8 (0 = izquierda)
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/** Convierte una celda real del motor a coordenadas de pantalla. */
export function toDisplayCell(row: number, col: number, flip: boolean): DisplayCell {
  return flip
    ? { vr: BOARD_SIZE - 1 - row, vc: BOARD_SIZE - 1 - col }
    : { vr: row, vc: col };
}

/** Convierte una celda de pantalla a coordenadas reales del motor. */
export function toRealCell(vr: number, vc: number, flip: boolean): Position {
  return flip
    ? { row: BOARD_SIZE - 1 - vr, col: BOARD_SIZE - 1 - vc }
    : { row: vr, col: vc };
}

/** Ancla un muro a una celda expresada en coordenadas de pantalla. */
export function anchorWallOnDisplayCell(
  orientation: WallOrientation,
  vr: number,
  vc: number,
  flip: boolean,
  owner?: PlayerId
): Wall {
  const startRow = clamp(vr, 0, WALL_GRID_SIZE);
  const startCol = clamp(vc, 0, WALL_GRID_SIZE);

  if (orientation === 'H') {
    const boundaryRow = clamp(startRow - 1, 0, WALL_GRID_SIZE - 1);
    const col = clamp(startCol, 0, WALL_GRID_SIZE - 1);
    return flip
      ? { row: WALL_GRID_SIZE - 1 - boundaryRow, col: WALL_GRID_SIZE - 1 - col, orientation, owner }
      : { row: boundaryRow, col, orientation, owner };
  }

  const boundaryCol = clamp(startCol - 1, 0, WALL_GRID_SIZE - 1);
  const row = clamp(startRow, 0, WALL_GRID_SIZE - 1);
  return flip
    ? { row: WALL_GRID_SIZE - 1 - row, col: WALL_GRID_SIZE - 1 - boundaryCol, orientation, owner }
    : { row, col: boundaryCol, orientation, owner };
}

/** Ancla un muro a una celda real del motor (semántica de pantalla). */
export function anchorWallOnCell(
  orientation: WallOrientation,
  row: number,
  col: number,
  flip: boolean,
  owner?: PlayerId
): Wall {
  const { vr, vc } = toDisplayCell(row, col, flip);
  return anchorWallOnDisplayCell(orientation, vr, vc, flip, owner);
}

/**
 * Posición visible de un muro colocado:
 * - H: boundary = fila visible del borde (0..7), start = columna visible inicial (0..7).
 * - V: boundary = columna visible del borde (0..7), start = fila visible inicial (0..7).
 */
export function getWallCoverage(wall: Wall, flip: boolean): { boundary: number; start: number } {
  if (wall.orientation === 'H') {
    return {
      boundary: flip ? WALL_GRID_SIZE - 1 - wall.row : wall.row,
      start: flip ? WALL_GRID_SIZE - 1 - wall.col : wall.col,
    };
  }
  return {
    boundary: flip ? WALL_GRID_SIZE - 1 - wall.col : wall.col,
    start: flip ? WALL_GRID_SIZE - 1 - wall.row : wall.row,
  };
}

/**
 * Indica si un muro cubre un hueco del tablero.
 * kind 'H': hueco horizontal (vr 0..7, vc 0..8)
 * kind 'V': hueco vertical (vr 0..8, vc 0..7)
 * kind 'X': intersección (vr 0..7, vc 0..7)
 */
export function isWallCoveringSlot(
  wall: Wall,
  kind: 'H' | 'V' | 'X',
  vr: number,
  vc: number,
  flip: boolean
): boolean {
  const { boundary, start } = getWallCoverage(wall, flip);

  if (kind === 'H') {
    return wall.orientation === 'H' && boundary === vr && (vc === start || vc === start + 1);
  }
  if (kind === 'V') {
    return wall.orientation === 'V' && boundary === vc && (vr === start || vr === start + 1);
  }
  // Intersección: extremos del muro (esquinas redondeadas)
  if (wall.orientation === 'H') {
    return boundary === vr && (vc === start || vc === start + 1);
  }
  return boundary === vc && (vr === start || vr === start + 1);
}

/**
 * Convierte un hueco (H o V) en el muro que empieza en ese hueco y crece
 * hacia la derecha (H) o hacia abajo (V) en pantalla.
 */
export function slotToWall(
  kind: 'H' | 'V',
  vr: number,
  vc: number,
  flip: boolean,
  owner?: PlayerId
): Wall {
  if (kind === 'H') {
    const boundary = clamp(vr, 0, WALL_GRID_SIZE - 1);
    const start = clamp(vc, 0, WALL_GRID_SIZE - 1);
    return {
      orientation: 'H',
      row: flip ? WALL_GRID_SIZE - 1 - boundary : boundary,
      col: flip ? WALL_GRID_SIZE - 1 - start : start,
      owner,
    };
  }
  const boundary = clamp(vc, 0, WALL_GRID_SIZE - 1);
  const start = clamp(vr, 0, WALL_GRID_SIZE - 1);
  return {
    orientation: 'V',
    row: flip ? WALL_GRID_SIZE - 1 - start : start,
    col: flip ? WALL_GRID_SIZE - 1 - boundary : boundary,
    owner,
  };
}

/** Gira un muro (H ↔ V) manteniendo la celda de anclaje visible. */
export function toggleWallAtAnchor(
  orientation: WallOrientation,
  anchor: DisplayCell,
  flip: boolean,
  owner?: PlayerId
): Wall {
  return anchorWallOnDisplayCell(orientation, anchor.vr, anchor.vc, flip, owner);
}
