/**
 * Tipos centrales del motor de juego TRAMA (lógica pura, sin dependencias de UI).
 */

export type PlayerId = 1 | 2;
export type SeatId = 1 | 2 | 3 | 4;

export type WallOrientation = 'H' | 'V';

export type GameVariant =
  | 'classic'
  | 'crown-hunt'
  | 'center-race'
  | 'king-of-hill'
  | 'no-walls'
  | 'teams-2v2';

export type WinReason = 'goal' | 'crown' | 'hill' | 'timeout' | 'timeout-draw' | 'resign';

export interface Position {
  row: number; // 0..8
  col: number; // 0..8
}

export interface Wall {
  row: number; // 0..7
  col: number; // 0..7
  orientation: WallOrientation;
  owner?: PlayerId;
}

export type Move =
  | {
      type: 'pawn';
      to: Position;
    }
  | {
      type: 'wall';
      wall: Wall;
    };

export interface GameConfig {
  variant: GameVariant;
  wallsPerPlayer: number;
  initialTimeMs: number;
  incrementMs: number;
}

export interface GameState {
  boardSize: number;
  variant: GameVariant;
  currentTurn: PlayerId;
  /** Asiento activo (1..4 en modo 2v2; 1 o 2 en 1v1). */
  activeSeat: SeatId;
  pawns: Record<PlayerId, Position>;
  /** Posiciones de los 4 peones en modo 2v2. */
  teamPawns?: Record<SeatId, Position>;
  wallsRemaining: Record<PlayerId, number>;
  /** Muros individuales por asiento en modo 2v2. */
  seatWallsRemaining?: Record<SeatId, number>;
  walls: Wall[];
  turnNumber: number;
  clocksMs: Record<PlayerId, number>;
  incrementMs: number;
  /** Portador de la corona en el modo Caza de la Corona. */
  crownHolder: PlayerId | null;
  /** Turnos acumulados en la colina central (Rey de la Colina). */
  hillTurns: Record<PlayerId, number>;
  winner: PlayerId | 'draw' | null;
  winReason: WinReason | null;
  lastMove: Move | null;
  moveHistory: Array<{
    player: PlayerId;
    seat?: SeatId;
    move: Move;
    turn: number;
  }>;
}

export interface GameOverStatus {
  over: boolean;
  winner: PlayerId | 'draw' | null;
  reason: WinReason | null;
}
