import { describe, expect, it } from 'vitest';
import { chooseAIMove } from '../src/ai/ai';
import {
  applyClockTick,
  applyMove,
  calculateEloUpdate,
  createInitialState,
  getKFactor,
  getLegalMoves,
  getLegalPawnMovesForPlayer,
  isGameOver,
  isLegalMove,
  resolveTimeout,
  shortestPathLength,
} from '../src/engine';
import { GameState } from '../src/engine/types';

describe('Motor puro TRAMA', () => {
  it('inicializa el tablero 9x9 con peones en centros opuestos y 10 muros', () => {
    const state = createInitialState();
    expect(state.boardSize).toBe(9);
    expect(state.pawns[1]).toEqual({ row: 0, col: 4 }); // Fila 1, Columna 5
    expect(state.pawns[2]).toEqual({ row: 8, col: 4 }); // Fila 9, Columna 5
    expect(state.wallsRemaining[1]).toBe(10);
    expect(state.wallsRemaining[2]).toBe(10);
    expect(isGameOver(state).over).toBe(false);
  });

  it('detecta victoria cuando el Jugador 1 alcanza la fila meta opuesta (fila 9 / índice 8)', () => {
    const state: GameState = {
      ...createInitialState(),
      currentTurn: 1,
      pawns: {
        1: { row: 7, col: 4 },
        2: { row: 8, col: 0 },
      },
    };

    const next = applyMove(state, { type: 'pawn', to: { row: 8, col: 4 } });
    const status = isGameOver(next);
    expect(status.over).toBe(true);
    expect(status.winner).toBe(1);
    expect(status.reason).toBe('goal');
    expect(getLegalMoves(next)).toHaveLength(0);
  });

  it('permite salto recto cuando los peones son adyacentes sin muro detrás', () => {
    const state: GameState = {
      ...createInitialState(),
      currentTurn: 1,
      pawns: {
        1: { row: 4, col: 4 },
        2: { row: 5, col: 4 },
      },
    };

    const moves = getLegalPawnMovesForPlayer(state.pawns, 1, state.walls);
    // Puede saltar recto a (6,4), además de ir a (3,4), (4,3), (4,5)
    expect(moves).toContainEqual({ row: 6, col: 4 });
    expect(moves).not.toContainEqual({ row: 5, col: 4 });
  });

  it('permite salto diagonal cuando hay un muro justo detrás del rival bloqueando el salto recto', () => {
    const state: GameState = {
      ...createInitialState(),
      currentTurn: 1,
      pawns: {
        1: { row: 4, col: 4 },
        2: { row: 5, col: 4 },
      },
      // Muro horizontal entre fila 5 y 6 cubriendo col 4
      walls: [{ row: 5, col: 4, orientation: 'H', owner: 2 }],
    };

    const moves = getLegalPawnMovesForPlayer(state.pawns, 1, state.walls);
    expect(moves).not.toContainEqual({ row: 6, col: 4 });
    expect(moves).toContainEqual({ row: 5, col: 3 });
    expect(moves).toContainEqual({ row: 5, col: 5 });
  });

  it('rechaza muros solapados y muros cruzados', () => {
    const base = createInitialState();
    const afterFirstWall = applyMove(base, {
      type: 'wall',
      wall: { row: 3, col: 3, orientation: 'H' },
    });

    // Solapamiento exacto y parcial horizontal
    expect(
      isLegalMove(afterFirstWall, {
        type: 'wall',
        wall: { row: 3, col: 3, orientation: 'H' },
      })
    ).toBe(false);
    expect(
      isLegalMove(afterFirstWall, {
        type: 'wall',
        wall: { row: 3, col: 4, orientation: 'H' },
      })
    ).toBe(false);

    // Cruce perpendicular en la misma intersección (3,3)
    expect(
      isLegalMove(afterFirstWall, {
        type: 'wall',
        wall: { row: 3, col: 3, orientation: 'V' },
      })
    ).toBe(false);

    // Muro adyacente sin solapamiento (col 5) sí es legal
    expect(
      isLegalMove(afterFirstWall, {
        type: 'wall',
        wall: { row: 3, col: 5, orientation: 'H' },
      })
    ).toBe(true);
  });

  it('rechaza un muro que encierra completamente a un jugador (regla anti-encierro)', () => {
    // Encerrar al Jugador 1 en la esquina superior izquierda (0,0):
    // Ya tiene un muro vertical en col 0 (filas 0-1) y queremos cerrar abajo con H en (0,0)?
    // Colocamos V en (0,0) bloqueando derecha de (0,0) y (1,0), y H en (1,0) bloqueando abajo de (1,0),(1,1).
    // Si además cerramos (0,1) -> no, más directo:
    // J1 en (0,0). Muro V en (0,0) bloquea (0,0)->(0,1) y (1,0)->(1,1).
    // Muro H en (1,0) bloquea (1,0)->(2,0) y (1,1)->(2,1).
    // Si J1 está en (0,0) con V en (0,0) y H en (0,0) -> (0,0) queda totalmente aislado!
    // Nota: V(0,0) y H(0,0) cruzarían, así que usamos V(0,0) + H(0,1)? No, H(0,0) bloquea (0,0)->(1,0).
    // Usemos: J1 en (0,0), V en (0,0) [bloquea (0,0)-(0,1) y (1,0)-(1,1)],
    // H en (1,0) [bloquea (1,0)-(2,0) y (1,1)-(2,1)],
    // V en (1,1) no hace falta; solo falta cerrar (0,1)-(1,1) o (1,1)-(1,2):
    // Con V(0,0), H(1,0), y un muro V(0,1)? No:
    // Camino desde (0,0): abajo a (1,0), luego? (1,0)->(1,1) está bloqueado por V(0,0)!
    // Entonces (0,0) solo tiene salida a (1,0), y (1,0) solo tiene salida hacia abajo (2,0)!
    // Si ponemos V(0,0) primero, y luego intentamos poner H(1,0), (0,0) -> (1,0) -> (2,0) queda bloqueado en (1,0)->(2,0)!
    const state: GameState = {
      ...createInitialState(),
      currentTurn: 2,
      pawns: {
        1: { row: 0, col: 0 },
        2: { row: 8, col: 4 },
      },
      walls: [{ row: 0, col: 0, orientation: 'V', owner: 2 }],
    };

    // Verificar que antes del segundo muro J1 sí tiene camino
    expect(Number.isFinite(shortestPathLength(state.pawns[1], 1, state.walls))).toBe(true);

    // Intentar colocar H en (1,0) deja a J1 encerrado en {(0,0), (1,0)} sin salida
    const enclosingMove = {
      type: 'wall' as const,
      wall: { row: 1, col: 0, orientation: 'H' as const },
    };
    expect(isLegalMove(state, enclosingMove)).toBe(false);
    expect(() => applyMove(state, enclosingMove)).toThrow();
  });

  it('resuelve empate por tiempo cuando ambos relojes llegan a cero', () => {
    const state = createInitialState({ initialTimeMs: 1000, incrementMs: 0 });
    const drawState = resolveTimeout(state, 'both');
    const status = isGameOver(drawState);

    expect(status.over).toBe(true);
    expect(status.winner).toBe('draw');
    expect(status.reason).toBe('timeout-draw');

    // También mediante applyClockTick si ambos caen a 0
    const afterP1Zero = applyClockTick(
      { ...state, clocksMs: { 1: 500, 2: 0 } },
      500,
      1
    );
    expect(afterP1Zero.winner).toBe('draw');
    expect(afterP1Zero.winReason).toBe('timeout-draw');
  });

  it('soporta la variante blitz Carrera al Centro', () => {
    const state: GameState = {
      ...createInitialState({ variant: 'center-race', wallsPerPlayer: 6 }),
      pawns: {
        1: { row: 3, col: 4 },
        2: { row: 8, col: 4 },
      },
    };
    const next = applyMove(state, { type: 'pawn', to: { row: 4, col: 4 } });
    expect(next.winner).toBe(1);
    expect(next.winReason).toBe('goal');
  });

  it('calcula ELO con K=16 para novatos y K=32 para jugadores experimentados', () => {
    expect(getKFactor(0)).toBe(16);
    expect(getKFactor(9)).toBe(16);
    expect(getKFactor(10)).toBe(32);

    const noviceWin = calculateEloUpdate(1200, 1200, 1, 3);
    expect(noviceWin.kFactor).toBe(16);
    expect(noviceWin.delta).toBe(8);
    expect(noviceWin.newRating).toBe(1208);

    const veteranWin = calculateEloUpdate(1200, 1200, 1, 20);
    expect(veteranWin.kFactor).toBe(32);
    expect(veteranWin.delta).toBe(16);
    expect(veteranWin.newRating).toBe(1216);
  });

  it('la IA devuelve jugadas legales en análisis profundo y detecta victoria inmediata', () => {
    const state = createInitialState();
    const move = chooseAIMove(state);
    expect(isLegalMove(state, move)).toBe(true);

    const almostWin: GameState = {
      ...createInitialState(),
      currentTurn: 2,
      pawns: {
        1: { row: 4, col: 4 },
        2: { row: 1, col: 4 },
      },
    };
    const winningMove = chooseAIMove(almostWin);
    expect(winningMove).toEqual({ type: 'pawn', to: { row: 0, col: 4 } });
  });

  it('soporta Caza de la Corona: tomar E5 y regresar a la base para ganar', () => {
    const state: GameState = {
      ...createInitialState({ variant: 'crown-hunt', wallsPerPlayer: 8 }),
      pawns: { 1: { row: 3, col: 4 }, 2: { row: 8, col: 4 } },
    };
    const picked = applyMove(state, { type: 'pawn', to: { row: 4, col: 4 } });
    expect(picked.crownHolder).toBe(1);
    expect(picked.winner).toBeNull();

    // Jugador 1 con la corona en (1,4) regresa a fila 0
    const nearHome: GameState = {
      ...picked,
      currentTurn: 1,
      pawns: { 1: { row: 1, col: 4 }, 2: { row: 7, col: 4 } },
    };
    const won = applyMove(nearHome, { type: 'pawn', to: { row: 0, col: 4 } });
    expect(won.winner).toBe(1);
    expect(won.winReason).toBe('crown');
  });

  it('soporta Rey de la Colina: 3 turnos en el centro otorgan la victoria', () => {
    const state: GameState = {
      ...createInitialState({ variant: 'king-of-hill', wallsPerPlayer: 8 }),
      pawns: { 1: { row: 4, col: 4 }, 2: { row: 8, col: 4 } },
      hillTurns: { 1: 2, 2: 0 },
    };
    // Colocar un muro mientras está en la colina suma el 3er turno de control
    const won = applyMove(state, {
      type: 'wall',
      wall: { row: 6, col: 3, orientation: 'H' },
    });
    expect(won.winner).toBe(1);
    expect(won.winReason).toBe('hill');
  });

  it('soporta modo 2 vs 2 con 4 peones y rotación de asientos 1->2->3->4', () => {
    const state = createInitialState({ variant: 'teams-2v2', wallsPerPlayer: 5 });
    expect(state.activeSeat).toBe(1);
    expect(state.teamPawns?.[3]).toEqual({ row: 0, col: 6 });
    expect(state.teamPawns?.[4]).toEqual({ row: 8, col: 6 });

    const s2 = applyMove(state, { type: 'pawn', to: { row: 1, col: 2 } });
    expect(s2.activeSeat).toBe(2);
    expect(s2.currentTurn).toBe(2);

    const s3 = applyMove(s2, { type: 'pawn', to: { row: 7, col: 2 } });
    expect(s3.activeSeat).toBe(3);
    expect(s3.currentTurn).toBe(1);
  });
});
