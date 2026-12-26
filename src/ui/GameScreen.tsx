/**
 * Pantalla de partida con disposición tipo Clash Royale:
 *   [ HUD del ENEMIGO · arriba ]
 *   [ Objetivo / estado del turno ]
 *   [ TABLERO ]
 *   [ HUD TÚ · abajo ]
 *   [ Dock de acciones ]
 * En escritorio se añade un panel lateral con objetivo, historial y ayuda.
 */

import React from 'react';
import {
  ArrowLeft,
  Bug,
  CircleHelp,
  Columns2,
  Cpu,
  Crown,
  Flag,
  Minus,
  Move as MoveIcon,
  ScrollText,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AIDifficulty } from '../ai/ai';
import { GameState, Move, PlayerId, getTeamForSeat } from '../engine';
import { AvatarId, PlayerProfile } from '../multiplayer/profile';
import { AvatarIcon } from './AvatarIcon';
import { Board, InteractionMode } from './Board';
import {
  DIFFICULTY_LABELS,
  MatchMode,
  formatClock,
  formatMoveNotation,
  getTeamName,
  getTeamShortName,
  getVariantOption,
} from './gameMeta';
import { VariantIcon } from './VariantIcon';

export interface GameOpponentInfo {
  name: string;
  avatarId: AvatarId | string | null;
  isAI: boolean;
  elo?: number;
}

interface GameScreenProps {
  state: GameState;
  matchMode: MatchMode;
  myRole: PlayerId;
  enemyRole: PlayerId;
  profile: PlayerProfile;
  opponent: GameOpponentInfo;
  interactive: boolean;
  interactionMode: InteractionMode;
  onInteractionModeChange: (mode: InteractionMode) => void;
  themeId: string;
  flipBoard: boolean;
  showCoords: boolean;
  animations: boolean;
  soundOn: boolean;
  onToggleSound: () => void;
  onMove: (move: Move) => void;
  onInvalidAttempt: (reason?: string) => void;
  onRequestResign: () => void;
  onRequestExit: () => void;
  onOpenHowTo: () => void;
  onOpenBug: () => void;
  aiDifficulty: AIDifficulty;
  onlineWaiting: boolean;
  paused?: boolean;
}

interface PlayerHudProps {
  side: 'enemy' | 'you';
  role: PlayerId;
  name: string;
  tag: string;
  avatar: React.ReactNode;
  active: boolean;
  wallsLeft: number;
  maxWalls: number;
  clockMs: number;
  titleClass?: string;
  sublabel?: string;
  hasCrown?: boolean;
  thinking?: boolean;
  onExit?: () => void;
}

const PlayerHud: React.FC<PlayerHudProps> = ({
  side,
  role,
  name,
  tag,
  avatar,
  active,
  wallsLeft,
  maxWalls,
  clockMs,
  titleClass = '',
  sublabel,
  hasCrown = false,
  thinking = false,
  onExit,
}) => {
  const isYou = side === 'you';
  return (
    <div
      className={[
        'hud',
        `hud-${side}`,
        `role-p${role}`,
        active ? 'is-active' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {onExit && (
        <button
          type="button"
          className="hud-exit"
          onClick={onExit}
          aria-label="Salir de la partida"
          title="Salir / Rendirse"
        >
          <ArrowLeft size={18} />
        </button>
      )}
      <div className="hud-avatar" aria-hidden="true">
        {avatar}
      </div>
      <div className="hud-main">
        <div className="hud-name-row">
          <span className={`role-tag ${isYou ? 'you' : 'enemy'}`}>{tag}</span>
          <span className={`hud-name ${titleClass}`.trim()}>{name}</span>
          {hasCrown && (
            <span className="hud-crown" title="Tiene la corona">
              <Crown size={14} />
            </span>
          )}
          {active && (
            <span className="turn-chip">
              <span className="turn-dot" aria-hidden="true" />
              {thinking ? 'Pensando…' : isYou ? 'Tu turno' : 'Turno'}
            </span>
          )}
        </div>
        <div className="hud-sub">
          {sublabel && <span className="hud-sublabel">{sublabel}</span>}
          <div
            className="wall-pips"
            role="img"
            aria-label={`Muros restantes: ${wallsLeft} de ${maxWalls}`}
            title={`Muros restantes: ${wallsLeft} de ${maxWalls}`}
          >
            {Array.from({ length: maxWalls }).map((_, idx) => (
              <span key={idx} className={`wall-pip ${idx < wallsLeft ? 'filled' : ''}`} />
            ))}
          </div>
          <span className="walls-count">{wallsLeft} muros</span>
        </div>
      </div>
      <div className={`clock-badge ${clockMs < 30000 ? 'low' : ''}`} aria-label="Tiempo restante">
        {formatClock(clockMs)}
      </div>
    </div>
  );
};

const MODE_OPTIONS: Array<{
  id: InteractionMode;
  label: string;
  icon: React.ReactNode;
  title: string;
}> = [
  {
    id: 'auto',
    label: 'Auto',
    icon: <Sparkles size={14} />,
    title: 'Auto: toca un punto verde para mover o un hueco para colocar un muro',
  },
  {
    id: 'pawn',
    label: 'Peón',
    icon: <MoveIcon size={14} />,
    title: 'Peón: solo se mueve la ficha',
  },
  {
    id: 'wall-H',
    label: 'Muro H',
    icon: <Minus size={14} />,
    title: 'Muro horizontal: toca una casilla y se coloca en su borde superior',
  },
  {
    id: 'wall-V',
    label: 'Muro V',
    icon: <Columns2 size={14} />,
    title: 'Muro vertical: toca una casilla y se coloca en su borde izquierdo',
  },
];

export const GameScreen: React.FC<GameScreenProps> = ({
  state,
  matchMode,
  myRole,
  enemyRole,
  profile,
  opponent,
  interactive,
  interactionMode,
  onInteractionModeChange,
  themeId,
  flipBoard,
  showCoords,
  animations,
  soundOn,
  onToggleSound,
  onMove,
  onInvalidAttempt,
  onRequestResign,
  onRequestExit,
  onOpenHowTo,
  onOpenBug,
  aiDifficulty,
  onlineWaiting,
  paused = false,
}) => {
  const variantOption = getVariantOption(state.variant);
  const is2v2 = state.variant === 'teams-2v2';
  const maxWalls = is2v2 ? variantOption.walls * 2 : variantOption.walls;
  const activeTeam: PlayerId = is2v2 ? getTeamForSeat(state.activeSeat) : state.currentTurn;
  const youActive = state.winner === null && activeTeam === myRole;
  const enemyActive = state.winner === null && activeTeam === enemyRole;

  const myWalls = state.wallsRemaining[myRole];
  const enemyWalls = state.wallsRemaining[enemyRole];

  const enemyThinking = enemyActive && !interactive && matchMode === 'ai';

  // Texto de estado del turno
  let statusText: string;
  let statusTone: 'you' | 'enemy' | 'over' | 'neutral';
  if (state.winner !== null) {
    statusText = state.winner === 'draw' ? 'Empate' : 'Fin de la partida';
    statusTone = 'over';
  } else if (onlineWaiting) {
    statusText = 'Esperando rival…';
    statusTone = 'neutral';
  } else if (is2v2) {
    if (enemyActive && matchMode === 'ai') {
      statusText = `IA (J${state.activeSeat}) pensando…`;
      statusTone = 'enemy';
    } else {
      statusText = `Turno de J${state.activeSeat} · ${getTeamShortName(activeTeam)}`;
      statusTone = activeTeam === myRole ? 'you' : 'enemy';
    }
  } else if (youActive) {
    statusText = matchMode === 'local' ? 'Turno de Jugador 1' : 'Tu turno';
    statusTone = 'you';
  } else if (enemyActive) {
    statusText =
      matchMode === 'ai' ? 'IA pensando…' : matchMode === 'local' ? 'Turno de Jugador 2' : 'Turno del rival…';
    statusTone = 'enemy';
  } else {
    statusText = 'Esperando…';
    statusTone = 'neutral';
  }

  // Objetivo contextual según variante
  const objectiveDetail = (() => {
    switch (state.variant) {
      case 'crown-hunt':
        if (state.crownHolder === null) return 'Corona libre en E5';
        return state.crownHolder === myRole
          ? '¡Tienes la corona! Vuelve a tu base'
          : '¡El rival tiene la corona!';
      case 'king-of-hill':
        return `E5 · Zafiro ${state.hillTurns[1]}/3 · Carmesí ${state.hillTurns[2]}/3`;
      case 'center-race':
        return 'Sé el primero en pisar E5';
      case 'no-walls':
        return 'Sin muros: corre hasta la fila rival';
      case 'teams-2v2':
        return 'Un peón en la fila rival gana para su equipo';
      case 'classic':
      default:
        return 'Lleva tu peón a la fila del rival';
    }
  })();

  // Pista de acción en el dock
  const hintText = (() => {
    if (paused) return 'Partida en pausa';
    if (state.winner !== null) return 'Partida finalizada';
    if (onlineWaiting) return 'Esperando a que se una el rival…';
    if (!interactive) {
      if (matchMode === 'ai') return 'La IA está pensando…';
      return 'Turno del rival…';
    }
    switch (interactionMode) {
      case 'pawn':
        return 'Toca un punto verde para mover tu peón';
      case 'wall-H':
        return 'Toca una casilla: muro horizontal en su borde superior';
      case 'wall-V':
        return 'Toca una casilla: muro vertical en su borde izquierdo';
      default:
        return 'Toca un punto verde o un hueco para colocar un muro';
    }
  })();

  const subtitleFor = (role: PlayerId) =>
    is2v2 ? `${getTeamName(role)} · ${role === 1 ? 'J1/J3' : 'J2/J4'}` : undefined;

  const history = state.moveHistory;

  return (
    <main className="game-layout">
      <section className="arena" aria-label="Arena de juego">
        {/* HUD ENEMIGO (ARRIBA) */}
        <PlayerHud
          side="enemy"
          role={enemyRole}
          tag={matchMode === 'local' ? 'Rival' : 'Enemigo'}
          name={opponent.name}
          avatar={
            opponent.isAI ? (
              <Cpu size={19} />
            ) : opponent.avatarId ? (
              <AvatarIcon id={opponent.avatarId} size={19} />
            ) : (
              <Shield size={19} />
            )
          }
          active={enemyActive}
          thinking={enemyThinking}
          wallsLeft={enemyWalls}
          maxWalls={maxWalls}
          clockMs={state.clocksMs[enemyRole]}
          sublabel={subtitleFor(enemyRole)}
          hasCrown={state.variant === 'crown-hunt' && state.crownHolder === enemyRole}
          onExit={onRequestExit}
        />

        {/* OBJETIVO + ESTADO DEL TURNO */}
        <div className={`objective-strip tone-${statusTone}`}>
          <div className="objective-main">
            <span className="objective-variant" style={{ color: variantOption.accent }}>
              <VariantIcon variant={variantOption.icon} size={14} />
              <span>{variantOption.label}</span>
            </span>
            <span className="objective-detail">{objectiveDetail}</span>
          </div>
          <span className={`status-pill tone-${statusTone}`}>
            <span className="turn-dot" aria-hidden="true" />
            {statusText}
          </span>
        </div>

        {/* TABLERO */}
        <div className="board-stage">
          <Board
            state={state}
            interactive={interactive}
            interactionMode={interactionMode}
            themeId={themeId}
            flipBoard={flipBoard}
            showCoords={showCoords}
            reducedMotion={!animations}
            onMove={onMove}
            onInvalidAttempt={onInvalidAttempt}
          />
        </div>

        {/* HUD TÚ (ABAJO) */}
        <PlayerHud
          side="you"
          role={myRole}
          tag="Tú"
          name={profile.name}
          avatar={<AvatarIcon id={profile.avatar} size={19} />}
          active={youActive}
          thinking={false}
          wallsLeft={myWalls}
          maxWalls={maxWalls}
          clockMs={state.clocksMs[myRole]}
          titleClass={profile.equippedTitle}
          sublabel={subtitleFor(myRole)}
          hasCrown={state.variant === 'crown-hunt' && state.crownHolder === myRole}
        />

        {/* DOCK DE ACCIONES */}
        <div className="action-dock card">
          <div className="segmented mode-segment" role="group" aria-label="Modo de interacción">
            {MODE_OPTIONS.map((m) => (
              <button
                key={m.id}
                type="button"
                className={interactionMode === m.id ? 'active' : ''}
                onClick={() => onInteractionModeChange(m.id)}
                title={m.title}
                aria-pressed={interactionMode === m.id}
              >
                <span className="mode-icon">{m.icon}</span>
                <span>{m.label}</span>
              </button>
            ))}
          </div>
          <div className="dock-row">
            <span className="dock-hint" aria-live="polite">
              {hintText}
            </span>
            <div className="dock-actions">
              <button
                type="button"
                className={`icon-btn ${soundOn ? '' : 'is-off'}`}
                onClick={onToggleSound}
                aria-label={soundOn ? 'Silenciar sonido' : 'Activar sonido'}
                title={soundOn ? 'Sonido activado' : 'Sonido desactivado'}
              >
                {soundOn ? <Volume2 size={17} /> : <VolumeX size={17} />}
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={onOpenHowTo}
                aria-label="Cómo jugar"
                title="Cómo jugar (pausa la partida)"
              >
                <CircleHelp size={17} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={onOpenBug}
                aria-label="Reportar bug"
                title="Reportar bug (pausa la partida)"
              >
                <Bug size={17} />
              </button>
              <button
                type="button"
                className="icon-btn danger"
                onClick={onRequestResign}
                disabled={state.winner !== null}
                aria-label="Rendirse"
                title="Rendirse"
              >
                <Flag size={17} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* PANEL LATERAL (SOLO ESCRITORIO) */}
      <aside className="side-panel" aria-label="Información de la partida">
        <section className="card side-card">
          <div className="side-title-row">
            <h3 className="side-title" style={{ color: variantOption.accent }}>
              <VariantIcon variant={variantOption.icon} size={16} />
              <span>{variantOption.label}</span>
            </h3>
            <span className="meta-chip">{variantOption.tagline}</span>
          </div>
          <p className="side-desc">{variantOption.howTo}</p>

          {state.variant === 'king-of-hill' && (
            <div className="hill-bars">
              {([1, 2] as PlayerId[]).map((team) => (
                <div key={team} className="hill-row">
                  <span className={`hill-name p${team}`}>{getTeamShortName(team)}</span>
                  <div className="hill-track">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className={`hill-seg p${team} ${i < state.hillTurns[team] ? 'filled' : ''}`}
                      />
                    ))}
                  </div>
                  <span className="hill-score">{state.hillTurns[team]}/3</span>
                </div>
              ))}
            </div>
          )}

          {state.variant === 'crown-hunt' && (
            <div className="side-callout">
              <Crown size={15} />
              <span>
                {state.crownHolder === null
                  ? 'La corona espera en E5. ¡Llega primero!'
                  : `${state.crownHolder === 1 ? 'Zafiro' : 'Carmesí'} lleva la corona y debe volver a su base.`}
              </span>
            </div>
          )}
        </section>

        <section className="card side-card side-history">
          <div className="side-title-row">
            <h3 className="side-title">
              <ScrollText size={16} />
              <span>Historial</span>
            </h3>
            <span className="side-meta">Turno #{state.turnNumber}</span>
          </div>
          {history.length === 0 ? (
            <p className="side-empty">Aún no hay jugadas. ¡Mueve tu primer peón!</p>
          ) : (
            <ol className="move-list">
              {history
                .map((entry, idx) => ({ entry, idx }))
                .reverse()
                .slice(0, 24)
                .map(({ entry, idx }) => (
                  <li
                    key={`${entry.turn}-${idx}`}
                    className={`move-item ${idx === history.length - 1 ? 'latest' : ''}`}
                  >
                    <span className={`move-dot p${entry.player}`} aria-hidden="true" />
                    <span className="move-num">{entry.turn}</span>
                    <span className="move-player">
                      {is2v2 ? `J${entry.seat ?? entry.player}` : `J${entry.player}`}
                    </span>
                    <span className="move-text">{formatMoveNotation(entry.move)}</span>
                  </li>
                ))}
            </ol>
          )}
        </section>

        <div className="side-actions">
          <button type="button" className="btn-secondary" onClick={onOpenHowTo}>
            <CircleHelp size={16} /> Cómo jugar
          </button>
          <button type="button" className="btn-secondary" onClick={onOpenBug}>
            <Bug size={16} /> Reportar bug
          </button>
        </div>
        {matchMode === 'ai' && (
          <p className="side-footnote">Dificultad de la IA: {DIFFICULTY_LABELS[aiDifficulty]}</p>
        )}
      </aside>
    </main>
  );
};
