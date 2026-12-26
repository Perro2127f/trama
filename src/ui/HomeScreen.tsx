import React from 'react';
import {
  Award,
  BookOpen,
  Bug,
  Check,
  ChevronRight,
  Coins,
  Cpu,
  Globe,
  Settings as SettingsIcon,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AIDifficulty } from '../ai/ai';
import { PlayerProfile } from '../multiplayer/profile';
import { getLeagueForElo } from '../multiplayer/ranking';
import { AvatarIcon } from './AvatarIcon';
import {
  APP_VERSION,
  DIFFICULTY_LABELS,
  VARIANT_OPTIONS,
  VariantOption,
  formatClock,
} from './gameMeta';
import { AppSettings } from './settings';
import { VariantIcon } from './VariantIcon';

interface HomeScreenProps {
  profile: PlayerProfile;
  settings: AppSettings;
  aiDifficulty: AIDifficulty;
  firebaseReady: boolean;
  onDifficultyChange: (difficulty: AIDifficulty) => void;
  onSelectVariant: (variant: VariantOption) => void;
  onStartLocal: () => void;
  onStartAI: () => void;
  onOpenLobby: () => void;
  onOpenHowTo: () => void;
  onOpenBug: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onOpenRanking: () => void;
  onOpenShop: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  settings,
  aiDifficulty,
  firebaseReady,
  onDifficultyChange,
  onSelectVariant,
  onStartLocal,
  onStartAI,
  onOpenLobby,
  onOpenHowTo,
  onOpenBug,
  onOpenSettings,
  onOpenProfile,
  onOpenRanking,
  onOpenShop,
}) => {
  const selectedVariant = VARIANT_OPTIONS.find((v) => v.id === settings.variant) ?? VARIANT_OPTIONS[0];
  const league = getLeagueForElo(profile.elo);
  const winRate =
    profile.gamesPlayed > 0 ? Math.round((profile.wins / profile.gamesPlayed) * 100) : 0;

  const scrollToModes = () => {
    document.getElementById('modes')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <main className="home-main">
      {/* HERO */}
      <section className="home-hero">
        <div className="hero-glow" aria-hidden="true" />
        <div className="hero-badge">
          <Sparkles size={13} /> Duelo de estrategia 1v1 · 3–6 min
        </div>
        <h1 className="hero-title">TRAMA</h1>
        <p className="hero-lead">
          Traza tu camino, levanta muros y llega antes que tu rival. Tú juegas abajo, el enemigo
          espera arriba.
        </p>
        <div className="hero-actions">
          <button type="button" className="btn-primary btn-lg" onClick={scrollToModes}>
            Jugar ahora <ChevronRight size={18} />
          </button>
          <button type="button" className="btn-secondary btn-lg" onClick={onOpenHowTo}>
            <BookOpen size={17} /> Cómo jugar
          </button>
        </div>
      </section>

      {/* RESUMEN DEL JUGADOR */}
      <section className="card player-ribbon" aria-label="Tu perfil">
        <button type="button" className="ribbon-identity" onClick={onOpenProfile}>
          <span className="ribbon-avatar" style={{ color: league.color }}>
            <AvatarIcon id={profile.avatar} size={24} />
          </span>
          <span className="ribbon-info">
            <span className={`ribbon-name ${profile.equippedTitle}`}>{profile.name || 'Estratega'}</span>
            <span className="ribbon-league">
              <Award size={13} style={{ color: league.color }} />
              {league.name} · {profile.elo} ELO
            </span>
          </span>
        </button>
        <div className="ribbon-stats">
          <div className="stat">
            <span className="stat-value">{profile.gamesPlayed}</span>
            <span className="stat-label">Partidas</span>
          </div>
          <div className="stat">
            <span className="stat-value win">{profile.wins}</span>
            <span className="stat-label">Victorias</span>
          </div>
          <div className="stat">
            <span className="stat-value">{winRate}%</span>
            <span className="stat-label">Éxito</span>
          </div>
          <button type="button" className="stat stat-btn" onClick={onOpenShop}>
            <span className="stat-value coins">
              <Coins size={14} /> {profile.coins}
            </span>
            <span className="stat-label">Tienda</span>
          </button>
        </div>
      </section>

      {/* PASO 1: VARIANTE */}
      <section className="home-section" aria-labelledby="variants-title">
        <div className="section-head">
          <span className="section-step">Paso 1</span>
          <div>
            <h2 id="variants-title" className="section-title">
              Elige tu variante
            </h2>
            <p className="section-sub">
              Todas usan el mismo tablero 9×9. Cambia el objetivo, los muros y el ritmo.
            </p>
          </div>
        </div>

        <div className="variant-grid" role="radiogroup" aria-label="Variantes de juego">
          {VARIANT_OPTIONS.map((v) => {
            const active = settings.variant === v.id;
            return (
              <button
                key={v.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`variant-card ${active ? 'active' : ''}`}
                onClick={() => onSelectVariant(v)}
              >
                <span
                  className="variant-icon"
                  style={{
                    color: v.accent,
                    background: `color-mix(in srgb, ${v.accent} 16%, transparent)`,
                    borderColor: `color-mix(in srgb, ${v.accent} 42%, transparent)`,
                  }}
                >
                  <VariantIcon variant={v.icon} size={20} />
                </span>
                <span className="variant-info">
                  <span className="variant-name">{v.label}</span>
                  <span className="variant-tagline">{v.objective}</span>
                  <span className="variant-meta">
                    <span className="meta-chip">▬ {v.walls} muros</span>
                    <span className="meta-chip">⏱ {formatClock(v.timeMs)} + {Math.round(v.incMs / 1000)}s</span>
                  </span>
                </span>
                {active && (
                  <span className="variant-check" aria-hidden="true">
                    <Check size={13} strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* PASO 2: MODO */}
      <section className="home-section" id="modes" aria-labelledby="modes-title">
        <div className="section-head">
          <span className="section-step">Paso 2</span>
          <div>
            <h2 id="modes-title" className="section-title">
              Elige cómo jugar
            </h2>
            <p className="section-sub">
              Variante seleccionada: <strong style={{ color: selectedVariant.accent }}>{selectedVariant.label}</strong>
            </p>
          </div>
        </div>

        <div className="mode-grid">
          {/* LOCAL */}
          <article className="card mode-card">
            <div className="mode-top">
              <span className="mode-icon" style={{ color: '#60a5fa' }}>
                <Users size={22} />
              </span>
              <div>
                <h3 className="mode-title">Local · Hotseat</h3>
                <p className="mode-desc">
                  {settings.variant === 'teams-2v2'
                    ? '4 jugadores por turnos en el mismo dispositivo: Equipo Zafiro (J1 y J3) contra Equipo Carmesí (J2 y J4).'
                    : 'Dos jugadores en el mismo dispositivo. Tú abajo en azul, el rival arriba en rojo.'}
                </p>
              </div>
            </div>
            <ul className="mode-features">
              <li>
                <Check size={14} /> Sin conexión ni registro
              </li>
              <li>
                <Check size={14} /> Ideal para jugar cara a cara
              </li>
            </ul>
            <button type="button" className="btn-primary btn-block" onClick={onStartLocal}>
              Jugar local
            </button>
          </article>

          {/* IA */}
          <article className="card mode-card mode-card-ai">
            <div className="mode-top">
              <span className="mode-icon" style={{ color: '#a78bfa' }}>
                <Cpu size={22} />
              </span>
              <div>
                <h3 className="mode-title">Práctica vs IA</h3>
                <p className="mode-desc">
                  {settings.variant === 'teams-2v2'
                    ? 'Tú (J1) y un aliado IA (J3) contra dos rivales IA (J2 y J4).'
                    : 'Entrena contra la máquina: desde jugadas suaves hasta búsqueda con poda alfa-beta.'}
                </p>
              </div>
            </div>
            <div className="difficulty-block">
              <span className="difficulty-label">Dificultad</span>
              <div className="segmented" role="group" aria-label="Dificultad de la IA">
                {(['easy', 'medium', 'hard'] as AIDifficulty[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    className={aiDifficulty === lvl ? 'active' : ''}
                    onClick={() => onDifficultyChange(lvl)}
                    aria-pressed={aiDifficulty === lvl}
                  >
                    {DIFFICULTY_LABELS[lvl]}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" className="btn-primary btn-block" onClick={onStartAI}>
              Desafiar a la IA
            </button>
          </article>

          {/* ONLINE */}
          <article className="card mode-card mode-card-online">
            <div className="mode-top">
              <span className="mode-icon" style={{ color: '#34d399' }}>
                <Globe size={22} />
              </span>
              <div>
                <h3 className="mode-title">Multijugador online</h3>
                <p className="mode-desc">
                  Crea una sala privada con código de 5 letras o juega partidas rankeadas con ELO.
                </p>
              </div>
            </div>
            <ul className="mode-features">
              <li className={firebaseReady ? 'ok' : 'warn'}>
                {firebaseReady ? <Wifi size={14} /> : <WifiOff size={14} />}
                {firebaseReady ? 'Servidor conectado' : 'Firebase sin configurar (modo local)'}
              </li>
              <li>
                <Check size={14} /> Salas privadas y ranking global
              </li>
            </ul>
            <button type="button" className="btn-secondary btn-block" onClick={onOpenLobby}>
              Entrar al lobby online
            </button>
          </article>
        </div>
      </section>

      {/* ACCESOS RÁPIDOS */}
      <section className="quick-grid" aria-label="Accesos rápidos">
        <button type="button" className="quick-card" onClick={onOpenRanking}>
          <span className="quick-icon" style={{ color: '#ffc94a' }}>
            <Trophy size={19} />
          </span>
          <span>
            <strong>Ranking</strong>
            <small>Clasificación y ligas</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <button type="button" className="quick-card" onClick={onOpenHowTo}>
          <span className="quick-icon" style={{ color: '#60a5fa' }}>
            <BookOpen size={19} />
          </span>
          <span>
            <strong>Cómo jugar</strong>
            <small>Reglas, variantes y controles</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <button type="button" className="quick-card" onClick={onOpenBug}>
          <span className="quick-icon" style={{ color: '#ff7d92' }}>
            <Bug size={19} />
          </span>
          <span>
            <strong>Reportar un bug</strong>
            <small>Cuéntanos fallos o ideas</small>
          </span>
          <ChevronRight size={16} />
        </button>
      </section>

      <footer className="home-footer">
        <div className="footer-links">
          <button type="button" className="footer-link" onClick={onOpenHowTo}>
            <BookOpen size={14} /> Cómo jugar
          </button>
          <button type="button" className="footer-link" onClick={onOpenBug}>
            <Bug size={14} /> Reportar bug
          </button>
          <button type="button" className="footer-link" onClick={onOpenSettings}>
            <SettingsIcon size={14} /> Ajustes
          </button>
          <button type="button" className="footer-link" onClick={onOpenRanking}>
            <Trophy size={14} /> Ranking
          </button>
        </div>
        <p className="footer-note">TRAMA v{APP_VERSION} · Estrategia abstracta para móvil y escritorio</p>
      </footer>
    </main>
  );
};
