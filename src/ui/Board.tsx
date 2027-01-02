/**
 * Tablero interactivo 9x9 de TRAMA:
 * - Perspectiva tipo Clash Royale (flipBoard): enemigo arriba, tú abajo
 * - Arrastrar y soltar muros (desde los botones Horizontal/Vertical o sobre el tablero)
 *   con previsualización en tiempo real verde (legal) / roja (ilegal)
 * - Modo Peón por defecto para evitar colocación accidental de muros en móvil
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crown } from 'lucide-react';
import {
  BOARD_SIZE,
  CENTER_CELL,
  WALL_GRID_SIZE,
  getActivePawnMoves,
  getTeamForSeat,
  isSamePos,
  isWallPlacementLegal,
} from '../engine';
import { GameState, Move, Position, SeatId, Wall, WallOrientation } from '../engine/types';

export type InteractionMode = 'auto' | 'pawn' | 'wall-H' | 'wall-V';

const BASE_COLS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
const BASE_ROWS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

interface BoardProps {
  state: GameState;
  interactive: boolean;
  interactionMode: InteractionMode;
  externalDragWall?: WallOrientation | null;
  themeId?: string;
  flipBoard?: boolean;
  showCoords?: boolean;
  reducedMotion?: boolean;
  onMove: (move: Move) => void;
  onInvalidAttempt?: (reason?: string) => void;
  onExternalDragEnd?: () => void;
}

export const Board: React.FC<BoardProps> = ({
  state,
  interactive,
  interactionMode,
  externalDragWall = null,
  themeId = 'theme_default',
  flipBoard = true,
  showCoords = true,
  reducedMotion = false,
  onMove,
  onInvalidAttempt,
  onExternalDragEnd,
}) => {
  const [hoveredWall, setHoveredWall] = useState<Wall | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const isBoardDraggingRef = useRef(false);

  const colLabels = flipBoard ? [...BASE_COLS].reverse() : BASE_COLS;
  const rowLabels = flipBoard ? [...BASE_ROWS].reverse() : BASE_ROWS;

  const legalPawnMoves = useMemo(() => {
    if (!interactive || state.winner !== null) return [];
    return getActivePawnMoves(state);
  }, [interactive, state]);

  const isLegalPawnCell = (pos: Position) =>
    legalPawnMoves.some((m) => isSamePos(m, pos));

  const previewValid = useMemo(() => {
    if (!hoveredWall || !interactive) return false;
    return isWallPlacementLegal(state, hoveredWall);
  }, [hoveredWall, interactive, state]);

  const activeWallsLeft =
    state.variant === 'teams-2v2' && state.seatWallsRemaining
      ? state.seatWallsRemaining[state.activeSeat]
      : state.wallsRemaining[state.currentTurn];

  /** Convierte coordenadas de pantalla (dedo/ratón) al muro más cercano del tablero. */
  const getWallFromClientXY = useCallback(
    (clientX: number, clientY: number, orientation: WallOrientation, isTouch = false): Wall | null => {
      const el = gridRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      // En móvil desplazamos 26px hacia arriba para que el dedo no tape la previsualización
      const effectiveY = isTouch ? clientY - 26 : clientY;
      const x = (clientX - rect.left) / rect.width;
      const y = (effectiveY - rect.top) / rect.height;
      if (x < -0.06 || x > 1.06 || y < -0.06 || y > 1.06) return null;

      const clampedX = Math.max(0, Math.min(1, x));
      const clampedY = Math.max(0, Math.min(1, y));

      const vr = Math.max(0, Math.min(WALL_GRID_SIZE - 1, Math.round(clampedY * BOARD_SIZE - 1)));
      const vc = Math.max(0, Math.min(WALL_GRID_SIZE - 1, Math.round(clampedX * BOARD_SIZE - 1)));

      return {
        row: flipBoard ? WALL_GRID_SIZE - 1 - vr : vr,
        col: flipBoard ? WALL_GRID_SIZE - 1 - vc : vc,
        orientation,
        owner: state.currentTurn,
      };
    },
    [flipBoard, state.currentTurn]
  );

  // Manejo de arrastrar y soltar desde los botones externos Horizontal / Vertical
  useEffect(() => {
    if (!externalDragWall || !interactive || state.winner !== null || activeWallsLeft <= 0) {
      return;
    }

    const handleMove = (e: PointerEvent) => {
      const wall = getWallFromClientXY(e.clientX, e.clientY, externalDragWall, e.pointerType === 'touch');
      setHoveredWall(wall);
    };

    const handleUp = (e: PointerEvent) => {
      const wall = getWallFromClientXY(e.clientX, e.clientY, externalDragWall, e.pointerType === 'touch');
      setHoveredWall(null);
      onExternalDragEnd?.();
      if (wall) {
        if (isWallPlacementLegal(state, wall)) {
          onMove({ type: 'wall', wall });
        } else {
          onInvalidAttempt?.();
        }
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [
    externalDragWall,
    interactive,
    state,
    activeWallsLeft,
    getWallFromClientXY,
    onMove,
    onInvalidAttempt,
    onExternalDragEnd,
  ]);

  const isSlotCoveredByWall = (
    wall: Wall,
    kind: 'H' | 'V' | 'X',
    r: number,
    c: number
  ): boolean => {
    if (kind === 'H') {
      return wall.orientation === 'H' && wall.row === r && (wall.col === c || wall.col + 1 === c);
    }
    if (kind === 'V') {
      return wall.orientation === 'V' && wall.col === c && (wall.row === r || wall.row + 1 === r);
    }
    return wall.row === r && wall.col === c;
  };

  const findPlacedWallAt = (kind: 'H' | 'V' | 'X', r: number, c: number): Wall | undefined =>
    state.walls.find((w) => isSlotCoveredByWall(w, kind, r, c));

  const handleCellClick = (row: number, col: number) => {
    if (!interactive || state.winner !== null) return;
    if (interactionMode === 'wall-H' || interactionMode === 'wall-V') return;

    const target: Position = { row, col };
    if (isLegalPawnCell(target)) {
      setHoveredWall(null);
      onMove({ type: 'pawn', to: target });
    }
  };

  const buildAnchoredWall = (
    orientation: WallOrientation,
    r: number,
    c: number
  ): Wall => {
    const anchoredRow = flipBoard
      ? orientation === 'V'
        ? Math.max(0, Math.min(r - 1, WALL_GRID_SIZE - 1))
        : Math.min(r, WALL_GRID_SIZE - 1)
      : Math.min(r, WALL_GRID_SIZE - 1);

    const anchoredCol = flipBoard
      ? orientation === 'H'
        ? Math.max(0, Math.min(c - 1, WALL_GRID_SIZE - 1))
        : Math.min(c, WALL_GRID_SIZE - 1)
      : Math.min(c, WALL_GRID_SIZE - 1);

    return {
      row: anchoredRow,
      col: anchoredCol,
      orientation,
      owner: state.currentTurn,
    };
  };

  const handleWallHover = (orientation: WallOrientation, r: number, c: number) => {
    if (!interactive || state.winner !== null || activeWallsLeft <= 0) {
      return;
    }
    if (interactionMode === 'pawn') return;
    const effectiveOrientation =
      interactionMode === 'wall-H' ? 'H' : interactionMode === 'wall-V' ? 'V' : orientation;
    setHoveredWall(buildAnchoredWall(effectiveOrientation, r, c));
  };

  const handleWallClick = (orientation: WallOrientation, r: number, c: number) => {
    if (!interactive || state.winner !== null) return;
    if (interactionMode === 'pawn') return;

    const effectiveOrientation =
      interactionMode === 'wall-H' ? 'H' : interactionMode === 'wall-V' ? 'V' : orientation;
    const wall = buildAnchoredWall(effectiveOrientation, r, c);

    if (isWallPlacementLegal(state, wall)) {
      setHoveredWall(null);
      onMove({ type: 'wall', wall });
    } else {
      setHoveredWall(wall);
      onInvalidAttempt?.();
    }
  };

  // Arrastrar directamente sobre el tablero SOLO en móvil (táctil) cuando está en modo muro
  const handleGridPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    if (!interactive || state.winner !== null || activeWallsLeft <= 0) return;
    if (interactionMode !== 'wall-H' && interactionMode !== 'wall-V') return;
    const orient: WallOrientation = interactionMode === 'wall-H' ? 'H' : 'V';
    isBoardDraggingRef.current = true;
    setHoveredWall(getWallFromClientXY(e.clientX, e.clientY, orient, true));
  };

  const handleGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch' || !isBoardDraggingRef.current) return;
    if (interactionMode !== 'wall-H' && interactionMode !== 'wall-V') return;
    const orient: WallOrientation = interactionMode === 'wall-H' ? 'H' : 'V';
    setHoveredWall(getWallFromClientXY(e.clientX, e.clientY, orient, true));
  };

  const handleGridPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch' || !isBoardDraggingRef.current) return;
    isBoardDraggingRef.current = false;
    if (interactionMode !== 'wall-H' && interactionMode !== 'wall-V') return;
    const orient: WallOrientation = interactionMode === 'wall-H' ? 'H' : 'V';
    const wall = getWallFromClientXY(e.clientX, e.clientY, orient, true);
    setHoveredWall(null);
    if (wall) {
      if (isWallPlacementLegal(state, wall)) {
        onMove({ type: 'wall', wall });
      } else {
        onInvalidAttempt?.();
      }
    }
  };

  const gridItems: React.ReactNode[] = [];
  const totalTracks = BOARD_SIZE * 2 - 1;

  for (let gr = 0; gr < totalTracks; gr++) {
    for (let gc = 0; gc < totalTracks; gc++) {
      const isRowEven = gr % 2 === 0;
      const isColEven = gc % 2 === 0;

      if (isRowEven && isColEven) {
        const vr = gr / 2;
        const vc = gc / 2;
        const r = flipBoard ? BOARD_SIZE - 1 - vr : vr;
        const c = flipBoard ? BOARD_SIZE - 1 - vc : vc;

        const pos: Position = { row: r, col: c };
        const is2v2 = state.variant === 'teams-2v2' && Boolean(state.teamPawns);
        const seatsHere: SeatId[] = is2v2
          ? ([1, 2, 3, 4] as SeatId[]).filter((s) => isSamePos(state.teamPawns![s], pos))
          : [];

        const hasP1 = !is2v2 && isSamePos(state.pawns[1], pos);
        const hasP2 = !is2v2 && isSamePos(state.pawns[2], pos);
        const hasAnyPawn = hasP1 || hasP2 || seatsHere.length > 0;

        const isLegal = interactionMode !== 'wall-H' && interactionMode !== 'wall-V' && isLegalPawnCell(pos);
        const isClassicGoal =
          state.variant === 'classic' ||
          state.variant === 'no-walls' ||
          state.variant === 'teams-2v2';
        const isGoalP1 =
          (isClassicGoal && r === BOARD_SIZE - 1) ||
          (state.variant === 'crown-hunt' && state.crownHolder === 1 && r === 0);
        const isGoalP2 =
          (isClassicGoal && r === 0) ||
          (state.variant === 'crown-hunt' && state.crownHolder === 2 && r === BOARD_SIZE - 1);
        const isCenterSpecial =
          (state.variant === 'center-race' ||
            state.variant === 'king-of-hill' ||
            state.variant === 'crown-hunt') &&
          r === CENTER_CELL.row &&
          c === CENTER_CELL.col;

        gridItems.push(
          <button
            key={`c-${r}-${c}`}
            type="button"
            className={[
              'board-cell',
              isGoalP1 ? 'goal-p1' : '',
              isGoalP2 ? 'goal-p2' : '',
              isCenterSpecial ? 'goal-center' : '',
              isLegal ? 'legal-move' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => handleCellClick(r, c)}
            aria-label={`Casilla ${BASE_COLS[c]}${BASE_ROWS[r]}`}
          >
            {(isGoalP1 || isGoalP2) && !hasAnyPawn && (
              <Crown
                size={14}
                className={`goal-crown ${isGoalP1 ? 'goal-crown-p1' : 'goal-crown-p2'}`}
              />
            )}

            {isCenterSpecial && !hasAnyPawn && (
              state.variant === 'crown-hunt' && state.crownHolder === null ? (
                <Crown size={18} color="#facc15" strokeWidth={2.4} />
              ) : (
                <span className="center-beacon" />
              )
            )}

            {isLegal && <span className={`legal-dot legal-dot-p${state.currentTurn}`} />}

            {hasP1 && (
              <span
                className={`pawn pawn-1 ${state.currentTurn === 1 ? 'pawn-active' : ''}`}
                title="Jugador 1"
              >
                {state.variant === 'crown-hunt' && state.crownHolder === 1 && (
                  <Crown size={12} className="pawn-crown" />
                )}
              </span>
            )}
            {hasP2 && (
              <span
                className={`pawn pawn-2 ${state.currentTurn === 2 ? 'pawn-active' : ''}`}
                title="Jugador 2"
              >
                {state.variant === 'crown-hunt' && state.crownHolder === 2 && (
                  <Crown size={12} className="pawn-crown" />
                )}
              </span>
            )}
            {seatsHere.map((seat) => {
              const team = getTeamForSeat(seat);
              return (
                <span
                  key={`seat-${seat}`}
                  className={`pawn pawn-${team} ${state.activeSeat === seat ? 'pawn-active' : ''}`}
                  title={`Jugador ${seat} (Equipo ${team})`}
                />
              );
            })}
          </button>
        );
      } else if (!isRowEven && isColEven) {
        const vr = (gr - 1) / 2;
        const vc = gc / 2;
        const r = flipBoard ? WALL_GRID_SIZE - 1 - vr : vr;
        const c = flipBoard ? BOARD_SIZE - 1 - vc : vc;

        const placed = findPlacedWallAt('H', r, c);
        const isPreview = hoveredWall && isSlotCoveredByWall(hoveredWall, 'H', r, c);

        gridItems.push(
          <div
            key={`h-${r}-${c}`}
            className={[
              'wall-slot wall-slot-h',
              placed ? `wall-placed wall-owner-${placed.owner ?? 1}` : '',
              !placed && isPreview ? (previewValid ? 'wall-preview-valid' : 'wall-preview-invalid') : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onMouseEnter={() => handleWallHover('H', r, c)}
            onMouseLeave={() => !isBoardDraggingRef.current && setHoveredWall(null)}
            onClick={() => handleWallClick('H', r, c)}
          />
        );
      } else if (isRowEven && !isColEven) {
        const vr = gr / 2;
        const vc = (gc - 1) / 2;
        const r = flipBoard ? BOARD_SIZE - 1 - vr : vr;
        const c = flipBoard ? WALL_GRID_SIZE - 1 - vc : vc;

        const placed = findPlacedWallAt('V', r, c);
        const isPreview = hoveredWall && isSlotCoveredByWall(hoveredWall, 'V', r, c);

        gridItems.push(
          <div
            key={`v-${r}-${c}`}
            className={[
              'wall-slot wall-slot-v',
              placed ? `wall-placed wall-owner-${placed.owner ?? 1}` : '',
              !placed && isPreview ? (previewValid ? 'wall-preview-valid' : 'wall-preview-invalid') : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onMouseEnter={() => handleWallHover('V', r, c)}
            onMouseLeave={() => !isBoardDraggingRef.current && setHoveredWall(null)}
            onClick={() => handleWallClick('V', r, c)}
          />
        );
      } else {
        const vr = (gr - 1) / 2;
        const vc = (gc - 1) / 2;
        const r = flipBoard ? WALL_GRID_SIZE - 1 - vr : vr;
        const c = flipBoard ? WALL_GRID_SIZE - 1 - vc : vc;

        const placed = findPlacedWallAt('X', r, c);
        const isPreview = hoveredWall && isSlotCoveredByWall(hoveredWall, 'X', r, c);
        const fallbackOrientation: WallOrientation =
          interactionMode === 'wall-V' ? 'V' : 'H';

        gridItems.push(
          <div
            key={`x-${r}-${c}`}
            className={[
              'wall-junction',
              placed ? `wall-placed wall-owner-${placed.owner ?? 1}` : '',
              !placed && isPreview ? (previewValid ? 'wall-preview-valid' : 'wall-preview-invalid') : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onMouseEnter={() => handleWallHover(fallbackOrientation, r, c)}
            onMouseLeave={() => !isBoardDraggingRef.current && setHoveredWall(null)}
            onClick={() => handleWallClick(fallbackOrientation, r, c)}
          />
        );
      }
    }
  }

  return (
    <div className={`board-frame ${themeId} ${reducedMotion ? 'reduced-motion' : ''}`}>
      <div className="board-middle-row">
        <div
          ref={gridRef}
          className="board-grid"
          style={{
            touchAction:
              interactionMode === 'wall-H' || interactionMode === 'wall-V' || externalDragWall
                ? 'none'
                : 'manipulation',
          }}
          onPointerDown={handleGridPointerDown}
          onPointerMove={handleGridPointerMove}
          onPointerUp={handleGridPointerUp}
          onMouseLeave={() => !isBoardDraggingRef.current && setHoveredWall(null)}
          role="grid"
          aria-label="Tablero TRAMA de 9 por 9"
        >
          {gridItems}
        </div>

        {showCoords && (
          <div className="coord-rows" aria-hidden="true">
            {rowLabels.map((n) => (
              <span key={`rr-${n}`}>{n}</span>
            ))}
          </div>
        )}
      </div>

      {showCoords && (
        <div className="coord-cols" aria-hidden="true">
          {colLabels.map((l) => (
            <span key={`cb-${l}`}>{l}</span>
          ))}
        </div>
      )}
    </div>
  );
};
