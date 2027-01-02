import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Bug,
  Check,
  Coins,
  Copy,
  Cpu,
  Crown,
  Flag,
  Flame,
  Gamepad2,
  Gift,
  Lock,
  LogIn,
  LogOut,
  Palette,
  Play,
  Settings as SettingsIcon,
  Shield,
  ShoppingBag,
  Smile,
  Sparkles,
  Swords,
  Target,
  Trophy,
  User,
  UserPlus,
  Users,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { chooseAIMove } from '../ai/ai';
import {
  GameConfig,
  GameState,
  Move,
  PlayerId,
  applyClockTick,
  applyMove,
  createInitialState,
  resignGame,
  resolveTimeout,
} from '../engine';
import type { WallOrientation } from '../engine/types';
import {
  COMMON_COUNTRIES,
  countryCodeToFlag,
  detectUserCountry,
} from '../multiplayer/country';
import {
  isFirebaseConfigured,
  loginWithEmail,
  logoutAccount,
  registerWithEmail,
  signInWithGoogle,
  subscribeAuthState,
} from '../multiplayer/firebase';
import {
  AvatarId,
  BASE_AVATARS,
  PlayerProfile,
  addFriendToProfile,
  applySeasonRolloverIfNeeded,
  buyOrEquipShopItem,
  loadProfile,
  lookupFriendByCode,
  recordMatchResult,
  removeFriendFromProfile,
  resetProfile,
  saveProfile,
  subscribeToCloudProfile,
  syncOrLoadCloudProfile,
} from '../multiplayer/profile';
import { getCurrentSeason } from '../multiplayer/season';
import {
  Achievement,
  BugReport,
  DAILY_REWARDS_30,
  DailyLoginState,
  DailyQuest,
  advanceQuestsAfterMatch,
  canClaimDailyLogin,
  claimAchievementReward,
  claimDailyLoginReward,
  claimQuestReward,
  evaluateAchievementsAfterMatch,
  loadAchievements,
  loadDailyLoginState,
  loadDailyQuests,
  submitBugReport,
  subscribeToCloudProgress,
} from '../multiplayer/quests';
import { RankingEntry, getLeagueForElo, subscribeLeaderboard } from '../multiplayer/ranking';
import {
  OnlineRoom,
  RoomEmote,
  cancelRankedSearch,
  createPrivateRoom,
  declinePrivateRematch,
  findOrCreateRankedMatch,
  joinPrivateRoom,
  pushRoomState,
  requestPrivateRematch,
  sendRoomEmote,
  subscribeOnlineCount,
  subscribeRoomPresence,
  subscribeToPublicRooms,
  subscribeToRoom,
  tryMergeWaitingRankedRoom,
} from '../multiplayer/roomService';
import { RARITY_META, SHOP_CATALOG, ShopCategory, getShopItem } from '../multiplayer/shop';
import { AvatarIcon } from './AvatarIcon';
import { Board, InteractionMode } from './Board';
import { CountryFlag } from './CountryFlag';
import { launchConfetti, launchLossRain } from './confetti';
import { Lang, TEXTS, loadLang, saveLang } from './i18n';
import {
  isSoundEnabled,
  playErrorSound,
  playLaughEmoteSound,
  playMoveSound,
  playWallSound,
  playWinSound,
  setSoundEnabled,
} from './sound';

type Screen = 'home' | 'shop' | 'ranking' | 'friends' | 'guide' | 'game' | 'result' | 'settings';
type MatchMode = 'local' | 'ai' | 'online-private' | 'online-ranked';

interface AppSettings {
  sound: boolean;
  variant: GameConfig['variant'];
  wallsPerPlayer: number;
  initialTimeMs: number;
  incrementMs: number;
}

const DEFAULT_SETTINGS: AppSettings = {
  sound: true,
  variant: 'classic',
  wallsPerPlayer: 10,
  initialTimeMs: 5 * 60 * 1000,
  incrementMs: 3 * 1000,
};

const COLS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];

const VARIANT_OPTIONS: Array<{
  id: GameConfig['variant'];
  label: string;
  shortDesc: string;
  walls: number;
  timeMs: number;
  incMs: number;
}> = [
  { id: 'classic', label: 'Clásico', shortDesc: '10 muros · 5m', walls: 10, timeMs: 300000, incMs: 3000 },
  { id: 'crown-hunt', label: 'Corona', shortDesc: 'Toma E5 y vuelve', walls: 8, timeMs: 300000, incMs: 3000 },
  { id: 'king-of-hill', label: 'Colina', shortDesc: '3 turnos en E5', walls: 8, timeMs: 300000, incMs: 3000 },
  { id: 'center-race', label: 'Centro', shortDesc: 'Primero en E5', walls: 6, timeMs: 180000, incMs: 2000 },
  { id: 'no-walls', label: 'Sin muros', shortDesc: 'Duelo de saltos', walls: 0, timeMs: 180000, incMs: 1000 },
  { id: 'teams-2v2', label: '2 vs 2', shortDesc: '4 peones · 5m', walls: 5, timeMs: 360000, incMs: 3000 },
];

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

function formatMoveShort(move: Move | null | undefined): string {
  if (!move) return '—';
  if (move.type === 'pawn' && move.to) {
    return `${COLS[move.to.col] ?? '?'}${move.to.row + 1}`;
  }
  if (move.type === 'wall' && move.wall) {
    return `M ${COLS[move.wall.col] ?? '?'}${move.wall.row + 1}${move.wall.orientation}`;
  }
  return '—';
}

export const App: React.FC = () => {
  const [screen, setScreen] = useState<Screen>('home');
  const [lang, setLang] = useState<Lang>(() => loadLang());
  const t = TEXTS[lang];
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [quests, setQuests] = useState<DailyQuest[]>(() => loadDailyQuests());
  const [dailyLogin, setDailyLogin] = useState<DailyLoginState>(() => loadDailyLoginState());
  const [achievements, setAchievements] = useState<Achievement[]>(() => loadAchievements());
  const [showRewardsModal, setShowRewardsModal] = useState(false);
  const [rewardsTab, setRewardsTab] = useState<'calendar' | 'achievements'>('calendar');
  const [rankingEntries, setRankingEntries] = useState<RankingEntry[]>([]);
  const [friendQuery, setFriendQuery] = useState('');

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showCreateRoomModal, setShowCreateRoomModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [showBugModal, setShowBugModal] = useState(false);
  const [bugCategory, setBugCategory] = useState<BugReport['category']>('bug');
  const [bugMessage, setBugMessage] = useState('');
  const [legalModal, setLegalModal] = useState<'privacy' | 'cookies' | 'terms' | null>(null);
  const [cookieAccepted, setCookieAccepted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('trama_cookies_accepted') === '1';
    } catch {
      return false;
    }
  });
  const [toast, setToast] = useState<string | null>(null);

  const [shopCategory, setShopCategory] = useState<ShopCategory>('title');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [matchMode, setMatchMode] = useState<MatchMode>('local');
  const [gameState, setGameState] = useState<GameState>(() => createInitialState());
  const [interactionMode, setInteractionMode] = useState<InteractionMode>('pawn');
  const [externalDragWall, setExternalDragWall] = useState<WallOrientation | null>(null);
  const [versusCountdown, setVersusCountdown] = useState<number>(0);
  const [lastEloDelta, setLastEloDelta] = useState<number | null>(null);
  const [lastCoinsEarned, setLastCoinsEarned] = useState<number>(0);

  const [onlineRoom, setOnlineRoom] = useState<OnlineRoom | null>(null);
  const [publicRooms, setPublicRooms] = useState<OnlineRoom[]>([]);
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [createRoomPublic, setCreateRoomPublic] = useState(true);
  const [myOnlineRole, setMyOnlineRole] = useState<PlayerId>(1);
  const [activeEmote, setActiveEmote] = useState<RoomEmote | null>(null);
  const lastEmoteTsRef = useRef<number>(0);
  const [joinCode, setJoinCode] = useState('');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [lobbyBusy, setLobbyBusy] = useState(false);
  const [enemyConnected, setEnemyConnected] = useState(true);
  const [disconnectSecondsLeft, setDisconnectSecondsLeft] = useState<number | null>(null);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number>(30);

  const resultRecordedRef = useRef(false);
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  };

  const toggleLang = (next?: Lang) => {
    const target = next ?? (lang === 'es' ? 'en' : 'es');
    setLang(target);
    saveLang(target);
  };

  useEffect(() => {
    setSoundEnabled(settings.sound);
  }, [settings.sound]);

  // Detección automática de país y reinicio bimestral de temporada
  useEffect(() => {
    const rollover = applySeasonRolloverIfNeeded(profile, getLeagueForElo);
    if (rollover.rewardedBadge) {
      setProfile(rollover.profile);
      showToast(
        `¡Nueva temporada! Premio ${rollover.rewardedBadge.label} (+${rollover.coinsBonus} monedas)`
      );
    }

    if (!profile.countryCode) {
      void detectUserCountry().then((code) => {
        setProfile((prev) => {
          if (prev.countryCode) return prev;
          const updated = { ...prev, countryCode: code };
          saveProfile(updated);
          return updated;
        });
      });
    }
  }, []);

  // Sincronización en tiempo real de cuenta Firebase (perfil, monedas, ELO, misiones, 30d y logros)
  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubProgress: (() => void) | null = null;

    const unsubAuth = subscribeAuthState((user) => {
      unsubProfile?.();
      unsubProgress?.();
      unsubProfile = null;
      unsubProgress = null;

      if (user && !user.isAnonymous) {
        void syncOrLoadCloudProfile(user.uid, user.displayName, user.email, profile).then(
          (cloudProfile) => {
            setProfile(cloudProfile);
          }
        );

        unsubProfile = subscribeToCloudProfile(user.uid, profile, (liveProfile) => {
          setProfile(liveProfile);
        });

        unsubProgress = subscribeToCloudProgress(user.uid, {
          onQuests: setQuests,
          onDailyLogin: setDailyLogin,
          onAchievements: setAchievements,
        });
      }
    });

    return () => {
      unsubAuth();
      unsubProfile?.();
      unsubProgress?.();
    };
  }, []);

  // Ranking Mundial en tiempo real
  useEffect(() => {
    const unsub = subscribeLeaderboard(profile, setRankingEntries);
    return () => unsub();
  }, [profile.id, profile.isRegistered, profile.elo, profile.wins, profile.gamesPlayed]);

  // Lista de salas públicas en tiempo real
  useEffect(() => {
    const unsub = subscribeToPublicRooms(setPublicRooms);
    return () => unsub();
  }, []);

  // Contador real de personas en línea
  useEffect(() => {
    const unsub = subscribeOnlineCount(setOnlineCount);
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!onlineRoom) return;
    const unsub = subscribeToRoom(onlineRoom.code, (updated) => {
      if (!updated) return;
      setOnlineRoom(updated);
      setGameState(updated.state);
      if (updated.emote && updated.emote.timestamp > lastEmoteTsRef.current) {
        lastEmoteTsRef.current = updated.emote.timestamp;
        setActiveEmote(updated.emote);
        playLaughEmoteSound();
        window.setTimeout(() => {
          setActiveEmote((cur) => (cur?.timestamp === updated.emote?.timestamp ? null : cur));
        }, 2200);
      }
      if (updated.status === 'playing' && updated.guest && updated.state.winner === null && screen !== 'game') {
        resultRecordedRef.current = false;
        setLastEloDelta(null);
        setLastCoinsEarned(0);
        setInteractionMode('pawn');
        setEnemyConnected(true);
        setDisconnectSecondsLeft(null);
        setVersusCountdown(3);
        setScreen('game');
      }
    });
    return () => unsub();
  }, [onlineRoom?.code, screen]);

  // Re-emparejamiento automático cada 2s si dos jugadores pulsaron "Buscar Ranked" al mismo tiempo
  useEffect(() => {
    if (!onlineRoom || !onlineRoom.ranked || onlineRoom.status !== 'waiting') return;

    const interval = window.setInterval(() => {
      void tryMergeWaitingRankedRoom(onlineRoom.code, profile).then((merged) => {
        if (!merged) return;
        resultRecordedRef.current = false;
        setMatchMode('online-ranked');
        setOnlineRoom(merged.room);
        setMyOnlineRole(merged.myRole);
        setGameState(merged.room.state);
        setInteractionMode('pawn');
        setEnemyConnected(true);
        setDisconnectSecondsLeft(null);
        setVersusCountdown(3);
        setScreen('game');
      });
    }, 2000);

    return () => window.clearInterval(interval);
  }, [onlineRoom?.code, onlineRoom?.ranked, onlineRoom?.status, profile]);

  // Presencia en tiempo real dentro de la sala (rival conectado / desconectado)
  useEffect(() => {
    const isOnlineMatch = matchMode === 'online-private' || matchMode === 'online-ranked';
    if (!onlineRoom || !isOnlineMatch || onlineRoom.status !== 'playing') {
      setEnemyConnected(true);
      setDisconnectSecondsLeft(null);
      return;
    }

    const unsub = subscribeRoomPresence(onlineRoom.code, myOnlineRole, (connected) => {
      setEnemyConnected(connected);
      if (connected) {
        setDisconnectSecondsLeft(null);
      } else {
        setDisconnectSecondsLeft((cur) => (cur === null ? 5 : cur));
      }
    });
    return () => unsub();
  }, [onlineRoom?.code, onlineRoom?.status, matchMode, myOnlineRole]);

  // Cuenta regresiva de 30s si el rival se desconecta -> victoria automática
  useEffect(() => {
    if (screen !== 'game' || gameState.winner !== null) return;
    if (disconnectSecondsLeft === null) return;
    const isOnlineMatch = matchMode === 'online-private' || matchMode === 'online-ranked';
    if (!isOnlineMatch || !onlineRoom) return;

    if (disconnectSecondsLeft <= 0) {
      const timedOutEnemy: PlayerId = myOnlineRole === 1 ? 2 : 1;
      const next = resolveTimeout(gameStateRef.current, timedOutEnemy);
      setGameState(next);
      void pushRoomState(onlineRoom.code, next);
      setDisconnectSecondsLeft(null);
      return;
    }

    const t = window.setTimeout(() => {
      setDisconnectSecondsLeft((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [disconnectSecondsLeft, screen, gameState.winner, matchMode, onlineRoom, myOnlineRole]);

  // Reiniciar contador de 30 segundos en cada turno
  useEffect(() => {
    if (screen === 'game' && gameState.winner === null) {
      setTurnSecondsLeft(30);
    }
  }, [screen, gameState.turnNumber, gameState.winner]);

  // Descontar límite de 30 segundos por turno
  useEffect(() => {
    if (screen !== 'game' || versusCountdown > 0 || gameState.winner !== null) return;
    const isOnlineMatch = matchMode === 'online-private' || matchMode === 'online-ranked';
    if (isOnlineMatch && onlineRoom?.status !== 'playing') return;

    if (turnSecondsLeft <= 0) {
      const latest = gameStateRef.current;
      if (latest.winner !== null) return;
      const next = resolveTimeout(latest, latest.currentTurn);
      setGameState(next);
      if (isOnlineMatch && onlineRoom) {
        void pushRoomState(onlineRoom.code, next);
      }
      return;
    }

    const t = window.setTimeout(() => {
      setTurnSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [turnSecondsLeft, screen, versusCountdown, gameState.winner, matchMode, onlineRoom]);

  // Cuenta regresiva del Versus Intro (3 -> 2 -> 1 -> 0)
  useEffect(() => {
    if (versusCountdown <= 0) return;
    const t = window.setTimeout(() => setVersusCountdown((c) => c - 1), 650);
    return () => window.clearTimeout(t);
  }, [versusCountdown]);

  // Reloj de partida
  useEffect(() => {
    if (screen !== 'game' || versusCountdown > 0 || gameState.winner !== null) return;
    if ((matchMode === 'online-private' || matchMode === 'online-ranked') && onlineRoom?.status !== 'playing') {
      return;
    }

    const timer = window.setInterval(() => {
      setGameState((prev) => applyClockTick(prev, 250));
    }, 250);

    return () => window.clearInterval(timer);
  }, [screen, versusCountdown, gameState.winner, matchMode, onlineRoom?.status]);

  // Turno de la IA
  useEffect(() => {
    if (screen !== 'game' || versusCountdown > 0 || matchMode !== 'ai') return;
    if (gameState.winner !== null) return;

    const isAITurn =
      gameState.variant === 'teams-2v2'
        ? gameState.activeSeat !== 1
        : gameState.currentTurn === 2;
    if (!isAITurn) return;

    const timeout = window.setTimeout(() => {
      const latest = gameStateRef.current;
      if (latest.winner !== null) return;
      const stillAITurn =
        latest.variant === 'teams-2v2' ? latest.activeSeat !== 1 : latest.currentTurn === 2;
      if (!stillAITurn) return;

      const aiMove = chooseAIMove(latest, 'hard');
      const next = applyMove(latest, aiMove);
      if (aiMove.type === 'pawn') playMoveSound();
      else playWallSound();
      setGameState(next);
    }, 240);

    return () => window.clearTimeout(timeout);
  }, [
    screen,
    versusCountdown,
    matchMode,
    gameState.currentTurn,
    gameState.activeSeat,
    gameState.turnNumber,
    gameState.winner,
  ]);

  // Fin de partida
  useEffect(() => {
    if (screen !== 'game' || gameState.winner === null || resultRecordedRef.current) return;
    resultRecordedRef.current = true;

    const isOnline = matchMode === 'online-private' || matchMode === 'online-ranked';
    const localPlayer: PlayerId = isOnline ? myOnlineRole : 1;

    const result: 'win' | 'loss' | 'draw' =
      gameState.winner === 'draw'
        ? 'draw'
        : gameState.winner === localPlayer
          ? 'win'
          : 'loss';

    if (gameState.winner !== 'draw') {
      // El ganador muestra su efecto comprado (el rival también lo ve en online)
      const winnerEffect = isOnline
        ? gameState.winner === 1
          ? onlineRoom?.host.equippedEffect ?? 'effect_classic'
          : onlineRoom?.guest?.equippedEffect ?? 'effect_classic'
        : gameState.winner === 1
          ? profile.equippedEffect
          : 'effect_classic';

      if (result === 'win') {
        playWinSound();
        launchConfetti(winnerEffect);
      } else {
        // Si pierdes: ves lluvia de derrota + el efecto que compró el ganador si es especial
        launchLossRain();
        if (winnerEffect !== 'effect_classic') {
          launchConfetti(winnerEffect, 2800);
        }
      }
    }

    const opponentName =
      matchMode === 'local'
        ? gameState.variant === 'teams-2v2'
          ? 'Equipo Rival (Local)'
          : 'Jugador 2'
        : matchMode === 'ai'
          ? gameState.variant === 'teams-2v2'
            ? '2v2 IA'
            : 'IA TRAMA'
          : localPlayer === 1
            ? onlineRoom?.guest?.name ?? 'Rival'
            : onlineRoom?.host.name ?? 'Rival';

    const opponentElo =
      matchMode === 'online-ranked'
        ? localPlayer === 1
          ? onlineRoom?.guest?.elo ?? 1200
          : onlineRoom?.host.elo ?? 1200
        : undefined;

    const isRankedMatch = matchMode === 'online-ranked' || Boolean(onlineRoom?.ranked);

    const { updatedProfile, eloDelta, coinsEarned } = recordMatchResult(profile, {
      mode: isRankedMatch ? 'online-ranked' : matchMode,
      opponentName,
      opponentElo,
      result,
      turns: gameState.moveHistory.length,
      ranked: isRankedMatch,
    });

    setProfile(updatedProfile);
    setQuests((prev) =>
      advanceQuestsAfterMatch(prev, result === 'win', gameState.wallsRemaining[localPlayer])
    );
    setAchievements((prev) =>
      evaluateAchievementsAfterMatch(
        prev,
        updatedProfile,
        result === 'win',
        gameState.wallsRemaining[localPlayer]
      )
    );
    setLastEloDelta(isRankedMatch ? eloDelta : null);
    setLastCoinsEarned(coinsEarned);

    const navTimer = window.setTimeout(() => setScreen('result'), 900);
    return () => window.clearTimeout(navTimer);
  }, [gameState.winner, screen]);

  const startLocalOrAI = (mode: 'local' | 'ai', variantOverride?: GameConfig['variant']) => {
    const targetVariant = variantOverride ?? 'classic';
    const preset = VARIANT_OPTIONS.find((v) => v.id === targetVariant) ?? VARIANT_OPTIONS[0];
    const initial = createInitialState({
      variant: preset.id,
      wallsPerPlayer: preset.walls,
      initialTimeMs: preset.timeMs,
      incrementMs: preset.incMs,
    });

    resultRecordedRef.current = false;
    setLastEloDelta(null);
    setLastCoinsEarned(0);
    setOnlineRoom(null);
    setShowCreateRoomModal(false);
    setMatchMode(mode);
    setGameState(initial);
    setInteractionMode('pawn');
    setVersusCountdown(3);
    setScreen('game');
  };

  const handlePlayerMove = (move: Move) => {
    try {
      const next = applyMove(gameState, move);
      if (move.type === 'pawn') playMoveSound();
      else playWallSound();
      setGameState(next);

      if ((matchMode === 'online-private' || matchMode === 'online-ranked') && onlineRoom) {
        void pushRoomState(onlineRoom.code, next);
      }
    } catch {
      playErrorSound();
    }
  };

  const handleResign = () => {
    const isOnline = matchMode === 'online-private' || matchMode === 'online-ranked';
    const resigningPlayer: PlayerId = isOnline ? myOnlineRole : gameState.currentTurn;
    const next = resignGame(gameState, resigningPlayer);
    setGameState(next);
    if (isOnline && onlineRoom) {
      void pushRoomState(onlineRoom.code, next);
    }
  };

  const handleSendEmote = () => {
    const text = '¡Je, je, je, ja!';
    const emote: RoomEmote = { sender: myRole, text, timestamp: Date.now() };
    lastEmoteTsRef.current = emote.timestamp;
    setActiveEmote(emote);
    playLaughEmoteSound();
    window.setTimeout(() => {
      setActiveEmote((cur) => (cur?.timestamp === emote.timestamp ? null : cur));
    }, 2200);

    if (isOnline && onlineRoom) {
      void sendRoomEmote(onlineRoom.code, myRole, text);
    }
  };

  const requireAccountForOnline = (): boolean => {
    if (!profile.isRegistered) {
      setAuthError('Necesitas iniciar sesión con Google o crear una cuenta para buscar partida online.');
      setShowAuthModal(true);
      showToast('Inicia sesión o crea una cuenta para jugar online');
      return false;
    }
    return true;
  };

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const user = await signInWithGoogle();
      const cloud = await syncOrLoadCloudProfile(user.uid, user.displayName, user.email, profile);
      setProfile(cloud);
      setShowAuthModal(false);
      showToast(`Sesión iniciada como ${cloud.name}`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async () => {
    if (!authEmail.trim() || authPassword.length < 6) {
      setAuthError('Ingresa un correo válido y contraseña de al menos 6 caracteres.');
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      const user =
        authTab === 'register'
          ? await registerWithEmail(authEmail, authPassword)
          : await loginWithEmail(authEmail, authPassword);
      const cloud = await syncOrLoadCloudProfile(user.uid, user.displayName, user.email, profile);
      setProfile(cloud);
      setShowAuthModal(false);
      setAuthPassword('');
      showToast(authTab === 'register' ? '¡Cuenta creada y guardada!' : `Bienvenido, ${cloud.name}`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Error de autenticación');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await logoutAccount();
    const fresh = resetProfile();
    setProfile(fresh);
    setShowProfileModal(false);
    showToast('Sesión cerrada');
  };

  const handleCreatePrivate = async () => {
    if (!requireAccountForOnline()) return;
    setLobbyBusy(true);
    setLobbyError(null);
    try {
      const preset = VARIANT_OPTIONS.find((v) => v.id === settings.variant) ?? VARIANT_OPTIONS[0];
      const { room, myRole } = await createPrivateRoom(
        profile,
        {
          variant: preset.id,
          wallsPerPlayer: preset.walls,
          initialTimeMs: preset.timeMs,
          incrementMs: preset.incMs,
        },
        createRoomPublic
      );
      resultRecordedRef.current = false;
      setMatchMode('online-private');
      setOnlineRoom(room);
      setMyOnlineRole(myRole);
      setGameState(room.state);
      showToast(`Sala creada: ${room.code}`);
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Error al crear sala');
    } finally {
      setLobbyBusy(false);
    }
  };

  const handleJoinPrivate = async (codeOverride?: string) => {
    if (!requireAccountForOnline()) return;
    setLobbyBusy(true);
    setLobbyError(null);
    try {
      const { room, myRole } = await joinPrivateRoom(codeOverride ?? joinCode, profile);
      resultRecordedRef.current = false;
      setMatchMode('online-private');
      setOnlineRoom(room);
      setMyOnlineRole(myRole);
      setGameState(room.state);
      setVersusCountdown(3);
      setScreen('game');
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'No se pudo unir a la sala');
    } finally {
      setLobbyBusy(false);
    }
  };

  const handleFindRanked = async () => {
    if (!requireAccountForOnline()) return;
    setLobbyBusy(true);
    setLobbyError(null);
    try {
      const { room, myRole } = await findOrCreateRankedMatch(profile, {
        variant: 'classic',
        wallsPerPlayer: 10,
        initialTimeMs: 5 * 60 * 1000,
        incrementMs: 3 * 1000,
      });
      resultRecordedRef.current = false;
      setMatchMode('online-ranked');
      setOnlineRoom(room);
      setMyOnlineRole(myRole);
      setGameState(room.state);
      setInteractionMode('pawn');
      if (room.status === 'playing') {
        setVersusCountdown(3);
        setScreen('game');
      } else {
        showToast(`Buscando rival (sala ${room.code})...`);
      }
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Configura .env para jugar online');
    } finally {
      setLobbyBusy(false);
    }
  };

  const handleClaimQuest = (questId: string) => {
    const draftProfile = { ...profile };
    const { quests: nextQuests, coinsAdded } = claimQuestReward(quests, questId, draftProfile);
    if (coinsAdded > 0) {
      setQuests(nextQuests);
      setProfile(draftProfile);
      saveProfile(draftProfile);
      showToast(`+${coinsAdded} monedas reclamadas`);
    }
  };

  const handleClaimDaily30 = () => {
    const draftProfile = { ...profile };
    const { state: nextLogin, coinsAdded, dayClaimed } = claimDailyLoginReward(dailyLogin, draftProfile);
    if (coinsAdded > 0) {
      setDailyLogin(nextLogin);
      setProfile(draftProfile);
      saveProfile(draftProfile);
      showToast(`Día ${dayClaimed}/30 reclamado: +${coinsAdded} monedas`);
    }
  };

  const handleClaimAchievement = (achId: string) => {
    const draftProfile = { ...profile };
    const { achievements: nextAch, coinsAdded } = claimAchievementReward(achievements, achId, draftProfile);
    if (coinsAdded > 0) {
      setAchievements(nextAch);
      setProfile(draftProfile);
      saveProfile(draftProfile);
      showToast(`Logro reclamado: +${coinsAdded} monedas`);
    }
  };

  const handleSubmitBug = () => {
    if (!bugMessage.trim()) return;
    submitBugReport(bugCategory, bugMessage);
    setBugMessage('');
    setShowBugModal(false);
    showToast('¡Gracias! Reporte enviado correctamente');
  };

  const isOnline = matchMode === 'online-private' || matchMode === 'online-ranked';
  const myRole: PlayerId = isOnline ? myOnlineRole : 1;
  const enemyRole: PlayerId = myRole === 1 ? 2 : 1;

  const isBoardInteractive = (() => {
    if (gameState.winner !== null || versusCountdown > 0) return false;
    if (matchMode === 'local') return true;
    if (matchMode === 'ai') {
      return gameState.variant === 'teams-2v2'
        ? gameState.activeSeat === 1
        : gameState.currentTurn === 1;
    }
    return onlineRoom?.status === 'playing' && gameState.currentTurn === myOnlineRole;
  })();

  const myDisplayName =
    gameState.variant === 'teams-2v2'
      ? `${profile.name}`
      : isOnline
        ? myRole === 1
          ? onlineRoom?.host.name ?? profile.name
          : onlineRoom?.guest?.name ?? profile.name
        : profile.name;

  const enemyDisplayName =
    gameState.variant === 'teams-2v2'
      ? matchMode === 'ai'
        ? 'Equipo Rival (IA)'
        : 'Equipo Rival'
      : isOnline
        ? enemyRole === 1
          ? onlineRoom?.host.name ?? 'Rival'
          : onlineRoom?.guest?.name ?? 'Esperando rival...'
        : matchMode === 'ai'
          ? 'IA TRAMA'
          : 'Jugador 2';

  const enemyEquippedEffect = isOnline
    ? enemyRole === 1
      ? onlineRoom?.host.equippedEffect ?? 'effect_classic'
      : onlineRoom?.guest?.equippedEffect ?? 'effect_classic'
    : 'effect_classic';

  const enemyEquippedTitle = isOnline
    ? enemyRole === 1
      ? onlineRoom?.host.equippedTitle ?? 'title_default'
      : onlineRoom?.guest?.equippedTitle ?? 'title_default'
    : 'title_default';

  const enemyElo = isOnline
    ? enemyRole === 1
      ? onlineRoom?.host.elo ?? 0
      : onlineRoom?.guest?.elo ?? 0
    : 0;

  const enemyCountryCode = isOnline
    ? enemyRole === 1
      ? onlineRoom?.host.countryCode
      : onlineRoom?.guest?.countryCode
    : undefined;

  const currentSeason = getCurrentSeason();

  const enemyTitleItem = getShopItem(enemyEquippedTitle);

  const equippedTitleItem = getShopItem(profile.equippedTitle);
  const equippedThemeItem = getShopItem(profile.equippedTheme);
  const myLeague = getLeagueForElo(profile.elo);
  const myRank = Math.max(1, rankingEntries.findIndex((e) => e.isCurrentUser) + 1);
  const winRate =
    profile.gamesPlayed > 0
      ? Math.round((profile.wins / profile.gamesPlayed) * 100)
      : 0;
  const activePreset = VARIANT_OPTIONS.find((v) => v.id === settings.variant) ?? VARIANT_OPTIONS[0];
  const maxWallsForPips = gameState.variant === 'teams-2v2' ? 10 : Math.max(1, activePreset.walls);

  const unlockedShopIcons = SHOP_CATALOG.filter(
    (item) => item.category === 'icon' && profile.ownedItems.includes(item.id) && item.iconId
  ).map((item) => item.iconId as AvatarId);
  const selectableAvatars: AvatarId[] = [...BASE_AVATARS, ...unlockedShopIcons];

  return (
    <div className={`app-shell ${profile.equippedTheme} ${screen === 'game' ? 'in-game' : ''}`}>
      {/* Barra superior */}
      <header className="top-nav">
        <div className="nav-left">
          <button type="button" className="brand" onClick={() => setScreen('home')}>
            <svg width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="tramaGrad" x1="0" y1="0" x2="32" y2="32">
                  <stop offset="0%" stopColor="#059669" />
                  <stop offset="100%" stopColor="#6ee7b7" />
                </linearGradient>
              </defs>
              <rect x="2" y="2" width="28" height="28" rx="8" fill="url(#tramaGrad)" />
              <circle cx="11" cy="11" r="3" fill="#032016" />
              <circle cx="21" cy="21" r="3" fill="#ecfdf5" />
              <rect x="7" y="15" width="18" height="2.6" rx="1.3" fill="#032016" />
            </svg>
            <span>TRAMA</span>
          </button>
          <span className="online-badge">
            <span className="online-dot" />
            {isFirebaseConfigured()
              ? `${onlineCount} ${lang === 'en' ? 'online' : 'en línea'}`
              : t.localMode}
          </span>
        </div>

        <nav className="nav-tabs" aria-label="Navegación principal">
          <button
            type="button"
            className={`nav-tab ${screen === 'home' ? 'active' : ''}`}
            onClick={() => setScreen('home')}
          >
            <Gamepad2 size={15} /> {t.navPlay}
          </button>
          <button
            type="button"
            className={`nav-tab ${screen === 'ranking' ? 'active' : ''}`}
            onClick={() => setScreen('ranking')}
          >
            <Trophy size={15} /> {t.navRank}
          </button>
          <button
            type="button"
            className={`nav-tab ${screen === 'shop' ? 'active' : ''}`}
            onClick={() => setScreen('shop')}
          >
            <ShoppingBag size={15} /> {t.navShop}
          </button>
          <button
            type="button"
            className={`nav-tab ${screen === 'friends' ? 'active' : ''}`}
            onClick={() => setScreen('friends')}
          >
            <Users size={15} /> {lang === 'es' ? 'Amigos' : 'Friends'}
          </button>
          <button
            type="button"
            className="nav-tab"
            onClick={() => setShowProfileModal(true)}
          >
            <User size={15} /> {t.navProfile}
          </button>
        </nav>

        <div className="nav-right">
          <button
            type="button"
            className="icon-btn"
            style={{ width: 'auto', padding: '0 8px', fontSize: '0.72rem', fontWeight: 800 }}
            onClick={() => toggleLang()}
            title={t.languageLabel}
          >
            {lang.toUpperCase()}
          </button>
          <button type="button" className="coins-pill" onClick={() => setScreen('shop')}>
            <Coins size={13} /> {profile.coins}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setShowBugModal(true)}
            title={t.reportBug}
            aria-label={t.reportBug}
          >
            <Bug size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setScreen(screen === 'settings' ? 'home' : 'settings')}
            aria-label={t.settingsTitle}
          >
            <SettingsIcon size={15} />
          </button>
          {!profile.isRegistered && (
            <button
              type="button"
              className="coins-pill desktop-only"
              style={{ borderColor: 'rgba(52, 211, 153, 0.5)', color: '#a7f3d0' }}
              onClick={() => {
                setAuthError(null);
                setShowAuthModal(true);
              }}
            >
              <LogIn size={13} /> {t.signInGoogle}
            </button>
          )}
          <button type="button" className="profile-pill desktop-only" onClick={() => setShowProfileModal(true)}>
            <span className="avatar-circle">
              <AvatarIcon id={profile.avatar} size={14} />
            </span>
            <span className={profile.equippedTitle} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <CountryFlag code={profile.countryCode} size={15} /> {profile.name}
            </span>
          </button>
        </div>
      </header>

      {/* HUB DE INICIO */}
      {screen === 'home' && (
        <main className="main-container">
          {!profile.isRegistered && (
            <div
              className="card"
              style={{
                marginBottom: 14,
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
                borderColor: 'rgba(52, 211, 153, 0.4)',
                background: 'linear-gradient(90deg, rgba(16, 185, 129, 0.14), var(--surface))',
              }}
            >
              <span style={{ fontSize: '0.82rem', color: '#d1fae5' }}>{t.guestBanner}</span>
              <button
                type="button"
                className="btn-cta"
                style={{ width: 'auto', padding: '7px 14px', fontSize: '0.8rem' }}
                onClick={() => {
                  setAuthError(null);
                  setShowAuthModal(true);
                }}
              >
                <LogIn size={14} /> {t.signInGoogle}
              </button>
            </div>
          )}

          <div className="hub-grid">
            {/* Columna Izquierda */}
            <div className="hub-col">
              <section className="card">
                <div className="arena-header">
                  <div>
                    <h1>{t.arenaTitle}</h1>
                    <p>{t.arenaSub}</p>
                  </div>
                  <span className="elo-badge">
                    <Trophy size={13} />{' '}
                    {profile.isRegistered ? `${profile.elo} Trofeos · Top ${myRank}` : t.guestLabel}
                  </span>
                </div>

                {onlineRoom && onlineRoom.ranked && onlineRoom.status === 'waiting' ? (
                  <button
                    type="button"
                    className="btn-dark"
                    style={{ width: '100%', padding: '13px 18px', borderColor: 'rgba(251, 191, 36, 0.55)', color: '#fde68a', fontWeight: 700 }}
                    onClick={() => {
                      void cancelRankedSearch(onlineRoom.code);
                      setOnlineRoom(null);
                    }}
                  >
                    <span className="online-dot" style={{ background: '#fbbf24', boxShadow: '0 0 8px #fbbf24' }} />
                    {lang === 'en' ? 'Searching opponent... (Cancel)' : 'Buscando rival... (Cancelar)'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-cta"
                    disabled={lobbyBusy}
                    onClick={() => void handleFindRanked()}
                  >
                    <Play size={16} fill="currentColor" /> {t.findRanked}
                  </button>
                )}

                <div className="quick-actions-row">
                  <button type="button" className="quick-card-btn" onClick={() => startLocalOrAI('ai', 'classic')}>
                    <Cpu size={20} color="#34d399" />
                    <div>
                      <strong>{t.vsAI}</strong>
                      <small>{t.aiPractice}</small>
                    </div>
                  </button>
                  <button type="button" className="quick-card-btn" onClick={() => startLocalOrAI('local', 'classic')}>
                    <Users size={20} color="#6ee7b7" />
                    <div>
                      <strong>{t.passAndPlay}</strong>
                      <small>{t.local2P}</small>
                    </div>
                  </button>
                </div>
              </section>

              {/* Salas Privadas */}
              <section className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h2 style={{ fontSize: '1rem' }}>
                    {t.privateRooms}{' '}
                    {onlineRoom && <span style={{ color: 'var(--success)' }}>●</span>}
                  </h2>
                  <button
                    type="button"
                    className="btn-dark"
                    style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                    disabled={lobbyBusy}
                    onClick={() => setShowCreateRoomModal(true)}
                  >
                    {t.createRoom}
                  </button>
                </div>

                {lobbyError && (
                  <div style={{ fontSize: '0.82rem', color: '#fca5a5', marginBottom: 10 }}>
                    {lobbyError}
                  </div>
                )}

                {onlineRoom && onlineRoom.status === 'waiting' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, borderRadius: 10, background: 'var(--surface-2)', border: '1px solid rgba(52, 211, 153, 0.35)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <div>
                        <small style={{ color: 'var(--text-muted)' }}>
                          {onlineRoom.ranked
                            ? 'Buscando jugador real en Ranked...'
                            : onlineRoom.isPublic !== false
                              ? 'Sala Pública · Esperando jugador real...'
                              : 'Sala Privada · Comparte el código:'}
                        </small>
                        <div style={{ fontSize: '1.35rem', fontWeight: 800, letterSpacing: '0.16em', color: '#fbbf24' }}>
                          {onlineRoom.code}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn-dark"
                        onClick={() => {
                          void cancelRankedSearch(onlineRoom.code);
                          setOnlineRoom(null);
                        }}
                      >
                        {t.cancelBtn}
                      </button>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      <span>{t.waitingReal}</span>
                      {!onlineRoom.ranked && (
                        <button
                          type="button"
                          className="btn-dark"
                          style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                          onClick={() => {
                            void cancelRankedSearch(onlineRoom.code);
                            startLocalOrAI('ai', onlineRoom.state.variant);
                          }}
                        >
                          <Cpu size={12} /> {t.switchToBot}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="input-field"
                      placeholder={t.enterCode}
                      maxLength={5}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    />
                    <button
                      type="button"
                      className="btn-dark"
                      disabled={lobbyBusy || joinCode.trim().length !== 5}
                      onClick={() => void handleJoinPrivate()}
                    >
                      {t.joinBtn}
                    </button>
                  </div>
                )}
              </section>

              {/* Salas Públicas en tiempo real */}
              <section className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h2 style={{ fontSize: '1rem', display: 'flex', alignItems: 'center', gap: 7 }}>
                    {t.publicRooms} ({publicRooms.length})
                    <span className="online-dot" title={t.realtime} />
                  </h2>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{t.realtime}</span>
                </div>

                {publicRooms.length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', padding: '6px 0' }}>
                    {t.noPublicRooms}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {publicRooms.map((r) => {
                      const modeLabel =
                        VARIANT_OPTIONS.find((v) => v.id === r.state.variant)?.label ?? 'Clásico';
                      const isOwn = onlineRoom?.code === r.code;
                      return (
                        <div
                          key={r.code}
                          className="shop-row"
                          style={{ padding: '9px 12px', borderRadius: 10 }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <span className="avatar-circle" style={{ width: 28, height: 28 }}>
                              <AvatarIcon id={r.host.avatar} size={14} />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div className={r.host.equippedTitle ?? ''} style={{ fontWeight: 700, fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <CountryFlag code={r.host.countryCode} size={15} /> {r.host.name}
                              </div>
                              <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                                {modeLabel} · {r.host.elo} Trofeos · #{r.code}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            className="btn-cta"
                            style={{ width: 'auto', padding: '6px 14px', fontSize: '0.8rem' }}
                            disabled={lobbyBusy || isOwn}
                            onClick={() => void handleJoinPrivate(r.code)}
                          >
                            {isOwn ? 'Esperando...' : 'Join'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Columna Derecha */}
            <div className="hub-col">
              {/* Tu Equipamiento */}
              <section className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 style={{ fontSize: '1rem' }}>Tu Equipamiento</h2>
                  <span className="elo-badge" style={{ fontSize: '0.72rem' }}>
                    {myLeague.name}
                  </span>
                </div>

                <div className="loadout-grid">
                  <div className="loadout-slot">
                    <span className="loadout-slot-label">Peón</span>
                    <span className="loadout-pawn-preview" />
                    <strong style={{ fontSize: '0.76rem' }}>{equippedThemeItem?.name.split(' ')[0] ?? 'Clásico'}</strong>
                  </div>
                  <div className="loadout-slot">
                    <span className="loadout-slot-label">Avatar</span>
                    <span className="avatar-circle" style={{ width: 34, height: 34 }}>
                      <AvatarIcon id={profile.avatar} size={17} />
                    </span>
                    <strong style={{ fontSize: '0.76rem' }}>{profile.name}</strong>
                  </div>
                  <div className="loadout-slot">
                    <span className="loadout-slot-label">Título</span>
                    {equippedTitleItem?.tag ? (
                      <span
                        className="tag-pill"
                        style={{ background: equippedTitleItem.previewColor ?? '#6366f1', fontSize: '0.72rem', padding: '4px 8px' }}
                      >
                        {equippedTitleItem.tag}
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', padding: '5px 0' }}>Ninguno</span>
                    )}
                    <strong style={{ fontSize: '0.72rem' }} className={profile.equippedTitle}>
                      {equippedTitleItem?.name ?? 'Estándar'}
                    </strong>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {profile.wins}V / {profile.losses}D · {profile.gamesPlayed} partidas
                  </span>
                  <button
                    type="button"
                    className="btn-dark"
                    style={{ padding: '6px 11px', fontSize: '0.78rem' }}
                    onClick={() => setScreen('shop')}
                  >
                    Personalizar <ArrowRight size={13} />
                  </button>
                </div>
              </section>

              {/* Misiones Diarias + Calendario 30 días + Logros */}
              <section className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', marginBottom: 8, gap: 8 }}>
                  <h2 style={{ fontSize: '1rem', display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Target size={17} color="#34d399" />
                    {t.quests} ({quests.filter((q) => q.progress >= q.target).length}/{quests.length})
                  </h2>
                  <button
                    type="button"
                    className="coins-pill"
                    style={{ fontSize: '0.72rem', padding: '4px 10px' }}
                    onClick={() => setShowRewardsModal(true)}
                  >
                    <Gift size={13} />
                    {canClaimDailyLogin(dailyLogin)
                      ? (lang === 'en' ? 'Daily ready! 30d' : '¡Día listo! 30d')
                      : `${lang === 'en' ? 'Day' : 'Día'} ${dailyLogin.claimedDays}/30`}
                    {achievements.some((a) => !a.claimed && a.progress >= a.target) && (
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          background: '#4ade80',
                          boxShadow: '0 0 6px #4ade80',
                        }}
                      />
                    )}
                  </button>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Flame size={14} color="#fbbf24" />
                  <span>
                    {t.streakLabel}: <strong style={{ color: '#fbbf24' }}>{profile.winStreak ?? 0} {t.winsWord}</strong> (3 → 5 → 7 → 10 → 14)
                  </span>
                </div>
                {quests.map((q) => {
                  const done = q.progress >= q.target;
                  const pct = Math.min(100, (q.progress / q.target) * 100);
                  const QuestIcon = q.id === 'q_win_walls' ? Shield : q.id === 'q_play_3' ? Flame : Swords;
                  return (
                    <div key={q.id} className="quest-item">
                      <div className="quest-top" style={{ flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                          <span className={`quest-row-icon ${q.claimed ? 'done' : done ? 'gold' : ''}`}>
                            <QuestIcon size={14} />
                          </span>
                          <span style={{ fontWeight: done && !q.claimed ? 700 : 500 }}>{q.title}</span>
                        </div>
                        {q.claimed ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', color: '#4ade80', fontWeight: 700 }}>
                            <Check size={14} /> {t.claimedBtn}
                          </span>
                        ) : done ? (
                          <button
                            type="button"
                            className="claim-btn"
                            onClick={() => handleClaimQuest(q.id)}
                          >
                            <Coins size={12} /> {t.claimBtn} +{q.rewardCoins}
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                            {q.progress}/{q.target} · +{q.rewardCoins}
                          </span>
                        )}
                      </div>
                      <div className="quest-bar">
                        <div className="quest-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </section>

              {/* Top Jugadores */}
              <section className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h2 style={{ fontSize: '1rem' }}>Top Jugadores</h2>
                  <button
                    type="button"
                    style={{ fontSize: '0.78rem', color: 'var(--accent-hover)', fontWeight: 600 }}
                    onClick={() => setScreen('ranking')}
                  >
                    Ver todo →
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {rankingEntries.length === 0 ? (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Sin jugadores registrados aún. Inicia sesión con Google para aparecer aquí.
                    </div>
                  ) : (
                    rankingEntries.slice(0, 4).map((entry, i) => (
                      <div
                        key={entry.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '0.84rem',
                          padding: '5px 8px',
                          borderRadius: 7,
                          background: entry.isCurrentUser ? 'rgba(16, 185, 129, 0.16)' : 'var(--surface-2)',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <strong style={{ color: i === 0 ? '#fbbf24' : 'var(--text-muted)', marginRight: 4 }}>
                            #{i + 1}
                          </strong>
                          <CountryFlag code={entry.countryCode} size={15} />
                          <span>{entry.name}</span>
                        </span>
                        <strong>{entry.elo}</strong>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          </div>
        </main>
      )}

      {/* TIENDA (estilo filas limpias con preview) */}
      {screen === 'shop' && (
        <main className="main-container shop-page">
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ fontSize: '1.35rem' }}>Tienda</h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Títulos con luz, skins de peón, avatares y efectos de Versus
                </p>
              </div>
              <span className="coins-pill">
                <Coins size={14} /> {profile.coins}
              </span>
            </div>

            <div className="shop-tabs">
              {(
                [
                  { id: 'title', label: 'Títulos y Luz', icon: <Crown size={15} /> },
                  { id: 'theme', label: 'Skins de Peón', icon: <Palette size={15} /> },
                  { id: 'icon', label: 'Avatares', icon: <User size={15} /> },
                  { id: 'effect', label: 'Efectos', icon: <Sparkles size={15} /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`shop-tab ${shopCategory === tab.id ? 'active' : ''}`}
                  onClick={() => setShopCategory(tab.id)}
                >
                  {tab.icon} {tab.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {SHOP_CATALOG.filter((item) => item.category === shopCategory).map((item) => {
                const owned = profile.ownedItems.includes(item.id);
                const equipped =
                  profile.equippedTitle === item.id ||
                  profile.equippedTheme === item.id ||
                  profile.equippedEffect === item.id ||
                  (item.category === 'icon' && profile.avatar === item.iconId);
                const canAfford = profile.coins >= item.price;
                const rarity = RARITY_META[item.rarity];

                return (
                  <div key={item.id} className="shop-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', flex: 1 }}>
                      <div className="shop-preview-box">
                        <span className="avatar-circle" style={{ width: 22, height: 22, background: item.previewColor ?? '#6366f1' }}>
                          {item.iconId ? <AvatarIcon id={item.iconId} size={13} /> : profile.name.slice(0, 1).toUpperCase()}
                        </span>
                        <span className={item.category === 'title' ? item.id : ''}>{profile.name}</span>
                        {item.tag && (
                          <span className="tag-pill" style={{ background: item.previewColor ?? '#6366f1' }}>
                            {item.tag}
                          </span>
                        )}
                      </div>

                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '0.92rem' }}>{item.name}</strong>
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, color: rarity.color }}>
                            • {rarity.label}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {item.description}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {item.category === 'effect' && (
                        <button
                          type="button"
                          className="btn-dark"
                          style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                          onClick={() => launchConfetti(item.id)}
                        >
                          <Sparkles size={13} /> Probar
                        </button>
                      )}

                      {equipped ? (
                        <span className="btn-dark" style={{ color: 'var(--success)', padding: '6px 12px', fontSize: '0.8rem', cursor: 'default' }}>
                          <Check size={14} /> Equipado
                        </span>
                      ) : owned ? (
                        <button
                          type="button"
                          className="btn-dark"
                          style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                          onClick={() => {
                            setProfile((p) => buyOrEquipShopItem(p, item.id));
                            if (item.category === 'effect') launchConfetti(item.id);
                          }}
                        >
                          Equipar
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-dark"
                          style={{ padding: '6px 12px', fontSize: '0.8rem', opacity: canAfford ? 1 : 0.55 }}
                          disabled={!canAfford}
                          onClick={() => {
                            setProfile((p) => buyOrEquipShopItem(p, item.id));
                            if (item.category === 'effect') launchConfetti(item.id);
                            showToast(`Comprado y equipado: ${item.name}`);
                          }}
                        >
                          {!canAfford && <Lock size={12} />}
                          <Coins size={12} color="#fbbf24" /> {item.price}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </main>
      )}

      {/* RANKING */}
      {screen === 'ranking' && (
        <main className="main-container" style={{ maxWidth: 680 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Trophy size={20} color="#fbbf24" />
                <h2>Ranking Mundial</h2>
              </div>
              <span className="elo-badge">
                <Award size={13} /> Liga {myLeague.name}
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
                padding: '9px 12px',
                borderRadius: 10,
                background: 'linear-gradient(90deg, rgba(16, 185, 129, 0.16), var(--surface-2))',
                border: '1px solid rgba(52, 211, 153, 0.3)',
                fontSize: '0.8rem',
              }}
            >
              <span style={{ fontWeight: 700, color: '#a7f3d0' }}>
                {currentSeason.label}
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                Se restablece el <strong style={{ color: '#fbbf24' }}>{currentSeason.resetDateLabel}</strong> (faltan {currentSeason.daysLeft}d)
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {rankingEntries.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  No hay jugadores registrados todavía. Inicia sesión con Google o crea tu cuenta para entrar en la clasificación real.
                </div>
              ) : (
                rankingEntries.map((entry, idx) => {
                  const league = getLeagueForElo(entry.elo);
                  return (
                    <div key={entry.id} className={`ranking-row ${entry.isCurrentUser ? 'me' : ''}`}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <strong style={{ width: 24, textAlign: 'center', color: idx < 3 ? '#fbbf24' : 'var(--text-muted)' }}>
                          #{idx + 1}
                        </strong>
                        <span className="avatar-circle" style={{ width: 28, height: 28 }}>
                          <AvatarIcon id={entry.avatar} size={14} />
                        </span>
                        <div>
                          <div className={entry.isCurrentUser ? profile.equippedTitle : entry.equippedTitle ?? ''} style={{ fontWeight: 700, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <CountryFlag code={entry.countryCode} size={16} />
                            <span>{entry.name} {entry.isCurrentUser ? '(Tú)' : ''}</span>
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            {league.name} · {entry.wins}V / {entry.gamesPlayed}J
                          </div>
                        </div>
                      </div>
                      <span className="elo-badge">{entry.elo}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </main>
      )}

      {/* AMIGOS */}
      {screen === 'friends' && (
        <main className="main-container" style={{ maxWidth: 680 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
                <Users size={20} color="#34d399" /> Amigos ({(profile.friends ?? []).length})
              </h2>
              <button
                type="button"
                className="btn-cta"
                style={{ width: 'auto', padding: '8px 14px', fontSize: '0.84rem' }}
                onClick={() => {
                  setCreateRoomPublic(false);
                  setShowCreateRoomModal(true);
                }}
              >
                <Swords size={14} /> Crear Sala para Amigos
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
                padding: '10px 12px',
                borderRadius: 10,
                background: '#071b14',
                border: '1px solid var(--border)',
              }}
            >
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  Tu código personal de amigo (permanente)
                </div>
                <div style={{ fontWeight: 800, fontSize: '1rem', letterSpacing: '0.08em', color: '#6ee7b7' }}>
                  {profile.friendCode ?? 'Inicia sesión para activar'}
                </div>
              </div>
              {profile.friendCode && (
                <button
                  type="button"
                  className="btn-dark"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                  onClick={() => {
                    void navigator.clipboard?.writeText(profile.friendCode!);
                    showToast(`Código ${profile.friendCode} copiado.`);
                  }}
                >
                  <Copy size={13} /> Copiar
                </button>
              )}
            </div>

            <form
              style={{ display: 'flex', gap: 8 }}
              onSubmit={(e) => {
                e.preventDefault();
                const q = friendQuery.trim();
                if (!q) return;
                if (profile.friendCode && q.toUpperCase() === profile.friendCode.toUpperCase()) {
                  showToast('Ese es tu propio código.');
                  return;
                }
                void lookupFriendByCode(q).then((found) => {
                  if (!found || found.uid === profile.id) {
                    showToast('Código de amigo no encontrado.');
                    return;
                  }
                  const next = addFriendToProfile(profile, found);
                  setProfile(next);
                  setFriendQuery('');
                  showToast(`${found.name} agregado a Amigos.`);
                });
              }}
            >
              <input
                className="input-field"
                style={{ flex: 1, textTransform: 'uppercase' }}
                placeholder="Ingresa código de amigo (ej. TRM-A7K9P2)"
                value={friendQuery}
                onChange={(e) => setFriendQuery(e.target.value)}
              />
              <button type="submit" className="btn-dark" style={{ padding: '8px 14px' }}>
                <UserPlus size={14} /> Agregar
              </button>
            </form>

            {(profile.friends ?? []).length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                Aún no tienes amigos agregados. Agrega jugadores desde el Ranking o por su nombre arriba y desafíalos en una sala privada con revancha.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(profile.friends ?? []).map((f) => {
                  const live = rankingEntries.find((r) => r.id === f.uid);
                  const currentElo = live?.elo ?? f.elo;
                  return (
                    <div key={f.uid} className="ranking-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="avatar-circle" style={{ width: 32, height: 32 }}>
                          <AvatarIcon id={live?.avatar ?? f.avatar} size={15} />
                        </span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <CountryFlag code={live?.countryCode ?? f.countryCode} size={15} />
                            <span>{live?.name ?? f.name}</span>
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            {currentElo} Trofeos · {getLeagueForElo(currentElo).name}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className="btn-cta"
                          style={{ width: 'auto', padding: '6px 10px', fontSize: '0.76rem' }}
                          onClick={() => {
                            setCreateRoomPublic(false);
                            setShowCreateRoomModal(true);
                          }}
                        >
                          <Swords size={13} /> Retar
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Eliminar amigo"
                          onClick={() => setProfile(removeFriendFromProfile(profile, f.uid))}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      )}

      {/* CÓMO JUGAR */}
      {screen === 'guide' && (
        <main className="main-container" style={{ maxWidth: 720 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>Cómo jugar TRAMA</h2>
              <button type="button" className="btn-cta" style={{ width: 'auto', padding: '8px 14px', fontSize: '0.84rem' }} onClick={() => setScreen('home')}>
                Entendido
              </button>
            </div>

            <div style={{ display: 'grid', gap: 12, fontSize: '0.9rem', lineHeight: 1.55, color: 'var(--text-muted)' }}>
              <div>
                <strong style={{ color: 'var(--text)' }}>1. Objetivo principal</strong>
                <p>Lleva tu peón desde tu fila base (abajo) hasta cualquier casilla de la fila opuesta (arriba, marcada con coronas) antes que tu rival.</p>
              </div>
              <div>
                <strong style={{ color: 'var(--text)' }}>2. Tu turno: Mueve o Bloquea</strong>
                <p>En cada turno eliges una sola acción: mover tu peón 1 casilla ortogonal (arriba, abajo, izquierda, derecha) o colocar un muro de 2 casillas (horizontal o vertical).</p>
              </div>
              <div>
                <strong style={{ color: 'var(--text)' }}>3. Regla anti-encierro</strong>
                <p>Ningún muro puede solaparse ni cruzarse con otro, y está prohibido dejar a cualquier jugador sin al menos un camino libre hacia su meta. La vista previa se pone verde si es legal o roja si no.</p>
              </div>
              <div>
                <strong style={{ color: 'var(--text)' }}>4. Saltos rectos y diagonales</strong>
                <p>Si ambos peones quedan frente a frente sin muro entre ellos, puedes saltar sobre tu rival. Si hay un muro justo detrás de él, podrás saltar en diagonal.</p>
              </div>
              <div>
                <strong style={{ color: 'var(--text)' }}>5. Modos de juego</strong>
                <p>
                  <strong>Clásico:</strong> máximo 10 muros. <strong>Caza de Corona:</strong> recoge la corona en <code>E5</code> y regresa a tu base. <strong>Rey de la Colina:</strong> mantente en <code>E5</code> durante 3 turnos. <strong>2 vs 2:</strong> 4 peones por equipos.
                </p>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* PARTIDA: Enemigo ARRIBA -> Tablero MEDIO -> Tú ABAJO (PC y Móvil!) */}
      {screen === 'game' && (
        <main className="game-view">
          <div className="board-column">
            {/* Aviso de desconexión del rival (30s -> victoria automática) */}
            {disconnectSecondsLeft !== null && isOnline && (
              <div
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  borderRadius: 9,
                  background: 'rgba(239, 68, 68, 0.2)',
                  border: '1px solid rgba(239, 68, 68, 0.5)',
                  color: '#fecaca',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  textAlign: 'center',
                }}
              >
                Rival desconectado · Victoria automática en {disconnectSecondsLeft}s
              </div>
            )}

            {/* HUD ENEMIGO (SIEMPRE ARRIBA) */}
            <div className={`player-bar enemy ${enemyEquippedEffect} ${gameState.currentTurn === enemyRole ? 'active-turn' : ''}`} style={{ position: 'relative' }}>
              {activeEmote && activeEmote.sender === enemyRole && (
                <div className="emote-bubble">{activeEmote.text}</div>
              )}
              <div className="player-bar-left">
                <span className="avatar-circle enemy" style={{ position: 'relative' }}>
                  {matchMode === 'ai' ? <Cpu size={14} /> : enemyDisplayName.slice(0, 1).toUpperCase()}
                  {isOnline && (
                    <span
                      title={enemyConnected ? 'Conectado' : 'Desconectado'}
                      style={{
                        position: 'absolute',
                        right: -2,
                        bottom: -2,
                        width: 9,
                        height: 9,
                        borderRadius: '50%',
                        border: '1.5px solid var(--surface)',
                        background: enemyConnected ? '#22c55e' : '#ef4444',
                      }}
                    />
                  )}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="player-bar-name">
                    <span className="role-chip enemy">Enemigo</span>
                    {enemyCountryCode && <CountryFlag code={enemyCountryCode} size={15} />}
                    <span className={enemyEquippedTitle}>
                      {enemyDisplayName}
                    </span>
                    {enemyTitleItem?.tag && (
                      <span className="tag-pill" style={{ background: enemyTitleItem.previewColor ?? '#6366f1' }}>
                        {enemyTitleItem.tag}
                      </span>
                    )}
                  </div>
                  <div className="wall-bar" title={`Muros restantes: ${gameState.wallsRemaining[enemyRole]}`}>
                    {Array.from({ length: maxWallsForPips }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`wall-seg ${idx < gameState.wallsRemaining[enemyRole] ? 'filled-2' : ''}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span className="hud-elo-pill" title="Trofeos Ranked">
                  <Trophy size={11} style={{ color: '#fbbf24' }} /> {enemyElo}
                </span>
                {gameState.currentTurn === enemyRole && (
                  <span
                    className={`clock-box ${turnSecondsLeft <= 8 ? 'low' : ''}`}
                    style={{ fontSize: '0.78rem', padding: '4px 7px' }}
                    title="Límite de 30s por turno"
                  >
                    {turnSecondsLeft}s
                  </span>
                )}
                <div className={`clock-box ${gameState.clocksMs[enemyRole] < 30000 ? 'low' : ''}`}>
                  {formatClock(gameState.clocksMs[enemyRole])}
                </div>
              </div>
            </div>

            {/* TABLERO EN EL CENTRO */}
            <Board
              state={gameState}
              interactive={isBoardInteractive}
              interactionMode={interactionMode}
              themeId={profile.equippedTheme}
              flipBoard={myRole === 1}
              externalDragWall={externalDragWall}
              onExternalDragEnd={() => setExternalDragWall(null)}
              onMove={handlePlayerMove}
              onInvalidAttempt={playErrorSound}
            />

            {/* HUD TÚ (SIEMPRE ABAJO) */}
            <div className={`player-bar you ${profile.equippedEffect} ${gameState.currentTurn === myRole ? 'active-turn' : ''}`} style={{ position: 'relative' }}>
              {activeEmote && activeEmote.sender === myRole && (
                <div className="emote-bubble">{activeEmote.text}</div>
              )}
              <div className="player-bar-left">
                <span className="avatar-circle">
                  <AvatarIcon id={profile.avatar} size={14} />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="player-bar-name">
                    <span className="role-chip you">Tú</span>
                    <CountryFlag code={profile.countryCode} size={15} />
                    <span className={profile.equippedTitle}>
                      {myDisplayName}
                    </span>
                    {equippedTitleItem?.tag && (
                      <span className="tag-pill" style={{ background: equippedTitleItem.previewColor ?? '#6366f1' }}>
                        {equippedTitleItem.tag}
                      </span>
                    )}
                  </div>
                  <div className="wall-bar" title={`Muros restantes: ${gameState.wallsRemaining[myRole]}`}>
                    {Array.from({ length: maxWallsForPips }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`wall-seg ${idx < gameState.wallsRemaining[myRole] ? 'filled-1' : ''}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span className="hud-elo-pill" title="Tus Trofeos Ranked">
                  <Trophy size={11} style={{ color: '#fbbf24' }} /> {profile.elo}
                </span>
                {gameState.currentTurn === myRole && (
                  <span
                    className={`clock-box ${turnSecondsLeft <= 8 ? 'low' : ''}`}
                    style={{ fontSize: '0.78rem', padding: '4px 7px' }}
                    title="Límite de 30s por turno"
                  >
                    {turnSecondsLeft}s
                  </span>
                )}
                <div className={`clock-box ${gameState.clocksMs[myRole] < 30000 ? 'low' : ''}`}>
                  {formatClock(gameState.clocksMs[myRole])}
                </div>
              </div>
            </div>
          </div>

          {/* Panel lateral (controles de muro + rendirse + registro de jugadas) */}
          <aside className="game-sidebar">
            <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="wall-toggle-grid">
                <button
                  type="button"
                  className={`wall-toggle-btn ${interactionMode === 'wall-H' ? 'active' : ''}`}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'touch') {
                      setInteractionMode('wall-H');
                      setExternalDragWall('H');
                    }
                  }}
                  onClick={() => setInteractionMode((m) => (m === 'wall-H' ? 'pawn' : 'wall-H'))}
                >
                  <span className="wall-bar-icon-h" />
                  <span>Horizontal</span>
                </button>
                <button
                  type="button"
                  className={`wall-toggle-btn ${interactionMode === 'wall-V' ? 'active' : ''}`}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'touch') {
                      setInteractionMode('wall-V');
                      setExternalDragWall('V');
                    }
                  }}
                  onClick={() => setInteractionMode((m) => (m === 'wall-V' ? 'pawn' : 'wall-V'))}
                >
                  <span className="wall-bar-icon-v" />
                  <span>Vertical</span>
                </button>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`mode-chip ${interactionMode === 'auto' ? 'active' : ''}`}
                  style={{ flex: 1, textAlign: 'center' }}
                  onClick={() => setInteractionMode('auto')}
                >
                  Auto
                </button>
                <button
                  type="button"
                  className={`mode-chip ${interactionMode === 'pawn' ? 'active' : ''}`}
                  style={{ flex: 1, textAlign: 'center' }}
                  onClick={() => setInteractionMode('pawn')}
                >
                  Peón
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={handleSendEmote}
                  title="Enviar emote ¡Je, je, je, ja!"
                >
                  <Smile size={15} color="#fbbf24" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setSettings((s) => ({ ...s, sound: !s.sound }))}
                  title="Activar / silenciar sonido"
                >
                  {isSoundEnabled() ? <Volume2 size={15} /> : <VolumeX size={15} />}
                </button>
              </div>

              <button type="button" className="btn-resign" onClick={handleResign}>
                <Flag size={14} /> Rendirse
              </button>
            </div>

            <div className="card match-log-card" style={{ padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                <span>Registro</span>
                <span>Turno #{gameState.turnNumber}</span>
              </div>
              {gameState.variant === 'crown-hunt' && (
                <div style={{ fontSize: '0.78rem', color: '#fbbf24', marginTop: 6 }}>
                  {gameState.crownHolder === null
                    ? 'Corona libre en E5'
                    : gameState.crownHolder === myRole
                      ? '¡Lleva la corona a tu base!'
                      : '¡El enemigo tiene la corona!'}
                </div>
              )}
              {gameState.variant === 'king-of-hill' && (
                <div style={{ fontSize: '0.78rem', color: '#fbbf24', marginTop: 6 }}>
                  Colina E5: Tú {gameState.hillTurns[myRole]}/3 · Rival {gameState.hillTurns[enemyRole]}/3
                </div>
              )}
              <div className="match-log">
                {gameState.moveHistory.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                    Esperando primera jugada...
                  </div>
                ) : (
                  [...gameState.moveHistory]
                    .reverse()
                    .slice(0, 12)
                    .map((entry) => (
                      <div key={entry.turn} className="match-log-row">
                        <span>
                          {entry.turn}. {entry.player === myRole ? 'Tú' : 'Rival'}
                        </span>
                        <strong style={{ color: entry.player === myRole ? '#a5b4fc' : '#e5e7eb' }}>
                          {formatMoveShort(entry.move)}
                        </strong>
                      </div>
                    ))
                )}
              </div>
            </div>
          </aside>
        </main>
      )}

      {/* VERSUS INTRO (estilo screenshot 3) */}
      {versusCountdown > 0 && screen === 'game' && (
        <div className="versus-overlay" onClick={() => setVersusCountdown(0)}>
          <span className="versus-top-pill">
            <Swords size={14} /> {activePreset.label} · {Math.round(activePreset.timeMs / 60000)} Min
          </span>

          <div className="versus-cards">
            <div className={`versus-card you ${profile.equippedEffect}`}>
              <div className="versus-avatar-lg">
                <AvatarIcon id={profile.avatar} size={28} />
              </div>
              <div className={profile.equippedTitle} style={{ fontSize: '1.2rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 7 }}>
                <CountryFlag code={profile.countryCode} size={20} /> {myDisplayName}
              </div>
              {equippedTitleItem?.tag && (
                <span className="tag-pill" style={{ background: equippedTitleItem.previewColor ?? '#10b981' }}>
                  {equippedTitleItem.tag}
                </span>
              )}
              <span className="elo-badge">
                <Crown size={12} /> {profile.elo}
              </span>
            </div>

            <div className="versus-vs-circle">VS</div>

            <div className={`versus-card ${enemyEquippedEffect}`}>
              <div className="versus-avatar-lg enemy">
                {matchMode === 'ai' ? <Cpu size={28} /> : enemyDisplayName.slice(0, 1).toUpperCase()}
              </div>
              <div className={enemyEquippedTitle} style={{ fontSize: '1.2rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 7 }}>
                {enemyCountryCode && <CountryFlag code={enemyCountryCode} size={20} />} {enemyDisplayName}
              </div>
              {enemyTitleItem?.tag && (
                <span className="tag-pill" style={{ background: enemyTitleItem.previewColor ?? '#6366f1' }}>
                  {enemyTitleItem.tag}
                </span>
              )}
              <span className="elo-badge">
                <Shield size={12} /> RIVAL
              </span>
            </div>
          </div>

          <span className="btn-dark" style={{ borderRadius: 999, padding: '8px 18px', fontSize: '0.82rem' }}>
            <Zap size={14} color="#fbbf24" /> LA PARTIDA INICIA EN {versusCountdown}...
          </span>
          <small style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
            Toca en cualquier lugar para omitir
          </small>
        </div>
      )}

      {/* RESULTADO */}
      {screen === 'result' && (
        <main className="main-container" style={{ maxWidth: 440 }}>
          <div className="card" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 12, padding: 24 }}>
            <div className="result-trophy-box">
              <Trophy size={28} />
            </div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: gameState.winner === myRole ? '#60a5fa' : '#f87171' }}>
              {gameState.winner === 'draw'
                ? 'EMPATE'
                : gameState.winner === myRole
                  ? 'VICTORIA LOGRADA'
                  : 'DERROTA'}
            </div>
            <h2 style={{ fontSize: '1.4rem', margin: 0 }}>
              {gameState.winner === 'draw'
                ? 'Empate por tiempo'
                : gameState.winner === myRole
                  ? `${myDisplayName} ganó`
                  : `${enemyDisplayName} ganó`}
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', margin: 0 }}>
              {gameState.moveHistory.length} jugadas ·{' '}
              {gameState.winReason === 'goal'
                ? 'Meta alcanzada'
                : gameState.winReason === 'crown'
                  ? 'Corona entregada'
                  : gameState.winReason === 'hill'
                    ? 'Control de la colina'
                    : gameState.winReason === 'timeout'
                      ? 'Tiempo agotado'
                      : gameState.winReason === 'timeout-draw'
                        ? 'Doble tiempo agotado'
                        : 'Rendición'}
            </p>
            {lastEloDelta !== null && (
              <div className={`result-rating-card ${lastEloDelta >= 0 ? '' : 'loss'}`}>
                <div style={{ fontSize: '0.7rem', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>
                  ACTUALIZACIÓN DE TROFEOS
                </div>
                <div style={{ fontSize: '2rem', fontWeight: 900, lineHeight: 1.1, color: lastEloDelta >= 0 ? '#4ade80' : '#f87171' }}>
                  {lastEloDelta >= 0 ? `+${lastEloDelta}` : lastEloDelta}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 6 }}>
                  {lastEloDelta >= 0 ? 'Trofeos Ranked aumentados' : 'Trofeos Ranked reducidos'} · Total: {profile.elo} · Top {myRank}
                </div>
              </div>
            )}
            {lastCoinsEarned > 0 && (
              <div className="coins-pill" style={{ justifyContent: 'center' }}>
                <Coins size={15} /> +{lastCoinsEarned} monedas
                {profile.winStreak > 0 ? ` · Racha x${profile.winStreak}` : ''}
              </div>
            )}
            {matchMode === 'online-private' && onlineRoom && (
              <>
                {onlineRoom.rematchDeclinedBy ? (
                  <div style={{ fontSize: '0.8rem', color: '#f87171', fontWeight: 600 }}>
                    Tu rival volvió al inicio (no se puede jugar revancha).
                  </div>
                ) : onlineRoom.rematchVotes?.[myOnlineRole === 1 ? 2 : 1] ? (
                  <div style={{ fontSize: '0.82rem', color: '#6ee7b7', fontWeight: 700 }}>
                    ¡Tu rival solicita revancha! Pulsa Aceptar Revancha para jugar.
                  </div>
                ) : null}
              </>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              {(matchMode === 'local' || matchMode === 'ai') && (
                <button type="button" className="btn-cta" style={{ flex: 1 }} onClick={() => startLocalOrAI(matchMode, gameState.variant)}>
                  Revancha
                </button>
              )}
              {matchMode === 'online-private' && onlineRoom && (
                <button
                  type="button"
                  className="btn-cta"
                  style={{ flex: 1 }}
                  disabled={
                    Boolean(onlineRoom.rematchDeclinedBy) ||
                    Boolean(onlineRoom.rematchVotes?.[myOnlineRole])
                  }
                  onClick={() => {
                    void requestPrivateRematch(onlineRoom, myOnlineRole)
                      .then((started) => {
                        if (!started) showToast('Solicitud de revancha enviada al rival.');
                      })
                      .catch((err) =>
                        showToast(err instanceof Error ? err.message : 'No se pudo iniciar la revancha.')
                      );
                  }}
                >
                  {onlineRoom.rematchDeclinedBy
                    ? 'Rival salió'
                    : onlineRoom.rematchVotes?.[myOnlineRole]
                      ? 'Esperando rival...'
                      : onlineRoom.rematchVotes?.[myOnlineRole === 1 ? 2 : 1]
                        ? 'Aceptar Revancha'
                        : 'Revancha'}
                </button>
              )}
              <button
                type="button"
                className="btn-dark"
                style={{ flex: 1 }}
                onClick={() => {
                  if (matchMode === 'online-private' && onlineRoom) {
                    void declinePrivateRematch(onlineRoom.code, myOnlineRole);
                  }
                  setOnlineRoom(null);
                  setScreen('home');
                }}
              >
                Volver al Inicio
              </button>
            </div>
          </div>
        </main>
      )}

      {/* AJUSTES */}
      {screen === 'settings' && (
        <main className="main-container" style={{ maxWidth: 480 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2>{t.settingsTitle}</h2>
            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>{t.soundEffects}</span>
              <input
                type="checkbox"
                checked={settings.sound}
                onChange={(e) => setSettings((s) => ({ ...s, sound: e.target.checked }))}
              />
            </label>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <span>{t.languageLabel}</span>
              <div className="mode-chips" style={{ marginBottom: 0 }}>
                <button
                  type="button"
                  className={`mode-chip ${lang === 'es' ? 'active' : ''}`}
                  onClick={() => toggleLang('es')}
                >
                  Español
                </button>
                <button
                  type="button"
                  className={`mode-chip ${lang === 'en' ? 'active' : ''}`}
                  onClick={() => toggleLang('en')}
                >
                  English
                </button>
              </div>
            </div>
            <button type="button" className="btn-dark" onClick={() => setShowBugModal(true)}>
              <Bug size={15} /> {t.reportBug}
            </button>
            <button type="button" className="btn-cta" onClick={() => setScreen('home')}>
              {t.backHome}
            </button>
          </div>
        </main>
      )}

      {/* MODAL DE PERFIL */}
      {showProfileModal && (
        <div className="modal-backdrop" onClick={() => setShowProfileModal(false)}>
          <div className="card modal-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>Perfil de Jugador</h3>
              <button type="button" className="icon-btn" onClick={() => setShowProfileModal(false)}>
                <X size={15} />
              </button>
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Nombre</label>
              <input
                className="input-field"
                value={profile.name}
                maxLength={18}
                onChange={(e) => {
                  const updated = { ...profile, name: e.target.value };
                  setProfile(updated);
                  saveProfile(updated);
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>País (bandera visible al rival)</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <CountryFlag code={profile.countryCode ?? 'PE'} size={24} />
                <select
                  className="input-field"
                  value={profile.countryCode ?? 'PE'}
                  onChange={(e) => {
                    const updated = { ...profile, countryCode: e.target.value };
                    setProfile(updated);
                    saveProfile(updated);
                  }}
                >
                  {COMMON_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {countryCodeToFlag(c.code)} {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {profile.seasonBadges && profile.seasonBadges.length > 0 && (
              <div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                  Insignias de Temporada
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {profile.seasonBadges.map((b) => (
                    <span
                      key={b.seasonId}
                      className="elo-badge"
                      style={{ borderColor: b.color, color: b.color }}
                    >
                      <Award size={12} /> {b.label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Insignia</div>
              <div className="avatar-grid">
                {selectableAvatars.map((av) => (
                  <button
                    key={av}
                    type="button"
                    className={`avatar-option ${profile.avatar === av ? 'selected' : ''}`}
                    onClick={() => {
                      const updated = { ...profile, avatar: av };
                      setProfile(updated);
                      saveProfile(updated);
                    }}
                  >
                    <AvatarIcon id={av} size={18} />
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, textAlign: 'center', background: '#071b14', padding: 10, borderRadius: 10, border: '1px solid var(--border)' }}>
              <div><strong style={{ color: '#fbbf24' }}>{profile.elo}</strong><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Trofeos</div></div>
              <div><strong style={{ color: '#4ade80' }}>{profile.wins}</strong><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Victorias</div></div>
              <div><strong style={{ color: '#f87171' }}>{profile.losses}</strong><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Derrotas</div></div>
              <div><strong style={{ color: '#34d399' }}>{winRate}%</strong><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Win Rate</div></div>
            </div>

            {profile.isRegistered ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Cuenta: {profile.email ?? 'Google'}
                </span>
                <button type="button" className="btn-dark" style={{ padding: '6px 12px', fontSize: '0.8rem' }} onClick={() => void handleLogout()}>
                  <LogOut size={14} /> Cerrar sesión
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-cta"
                onClick={() => {
                  setShowProfileModal(false);
                  setShowAuthModal(true);
                }}
              >
                <LogIn size={15} /> Iniciar sesión / Crear cuenta (Google)
              </button>
            )}
          </div>
        </div>
      )}

      {/* MODAL DE CUENTA (GOOGLE Y CORREO) */}
      {showAuthModal && (
        <div className="modal-backdrop" onClick={() => setShowAuthModal(false)}>
          <div className="card modal-card" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>Tu Cuenta TRAMA</h3>
              <button type="button" className="icon-btn" onClick={() => setShowAuthModal(false)}>
                <X size={15} />
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Guarda tu progreso, monedas, Trofeos y cosméticos en la nube. Es obligatorio tener cuenta para buscar partidas online.
            </p>

            {authError && (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(239, 68, 68, 0.14)', color: '#fca5a5', fontSize: '0.82rem' }}>
                {authError}
              </div>
            )}

            <button
              type="button"
              className="btn-cta"
              disabled={authBusy}
              onClick={() => void handleGoogleLogin()}
            >
              <LogIn size={16} /> Continuar con Google
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', fontSize: '0.75rem' }}>
              <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
              <span>o con correo</span>
              <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
            </div>

            <div className="mode-chips" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`mode-chip ${authTab === 'login' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setAuthTab('login')}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                className={`mode-chip ${authTab === 'register' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setAuthTab('register')}
              >
                Crear cuenta
              </button>
            </div>

            <input
              type="email"
              className="input-field"
              placeholder="Correo electrónico"
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
            />
            <input
              type="password"
              className="input-field"
              placeholder="Contraseña (mín. 6 caracteres)"
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
            />

            <button
              type="button"
              className="btn-dark"
              disabled={authBusy}
              onClick={() => void handleEmailAuth()}
            >
              {authTab === 'register' ? 'Crear cuenta y guardar progreso' : 'Entrar con correo'}
            </button>
          </div>
        </div>
      )}

      {/* MODAL DE CREAR SALA (crea sala real esperando a que alguien pulse Join) */}
      {showCreateRoomModal && (
        <div className="modal-backdrop" onClick={() => setShowCreateRoomModal(false)}>
          <div className="card modal-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3>{t.createRoomTitle}</h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {t.createRoomSub}
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowCreateRoomModal(false)}>
                <X size={15} />
              </button>
            </div>

            <div className="mode-chips" style={{ marginBottom: 0 }}>
              {VARIANT_OPTIONS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={`mode-chip ${settings.variant === v.id ? 'active' : ''}`}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      variant: v.id,
                      wallsPerPlayer: v.walls,
                      initialTimeMs: v.timeMs,
                      incrementMs: v.incMs,
                    }))
                  }
                >
                  {v.label} · {v.shortDesc}
                </button>
              ))}
            </div>

            <div className="mode-chips" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`mode-chip ${createRoomPublic ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setCreateRoomPublic(true)}
              >
                {t.publicRoomOpt}
              </button>
              <button
                type="button"
                className={`mode-chip ${!createRoomPublic ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setCreateRoomPublic(false)}
              >
                {t.privateRoomOpt}
              </button>
            </div>

            <button
              type="button"
              className="btn-cta"
              disabled={lobbyBusy}
              onClick={() => {
                setShowCreateRoomModal(false);
                void handleCreatePrivate();
              }}
            >
              <Play size={15} fill="currentColor" /> {t.createRoomNow}
            </button>

            <button
              type="button"
              className="btn-dark"
              onClick={() => startLocalOrAI('ai', settings.variant)}
            >
              <Cpu size={15} /> {t.playBotInstead} ({activePreset.label})
            </button>
          </div>
        </div>
      )}

      {/* MODAL DE CUADRO DE 30 DÍAS Y LOGROS */}
      {showRewardsModal && (
        <div className="modal-backdrop" onClick={() => setShowRewardsModal(false)}>
          <div className="card modal-card" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>Recompensas y Logros</h3>
              <button type="button" className="icon-btn" onClick={() => setShowRewardsModal(false)}>
                <X size={15} />
              </button>
            </div>

            <div className="mode-chips" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`mode-chip ${rewardsTab === 'calendar' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setRewardsTab('calendar')}
              >
                Calendario 30 Días ({dailyLogin.claimedDays}/30)
              </button>
              <button
                type="button"
                className={`mode-chip ${rewardsTab === 'achievements' ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setRewardsTab('achievements')}
              >
                Logros ({achievements.filter((a) => a.claimed).length}/{achievements.length})
              </button>
            </div>

            {rewardsTab === 'calendar' ? (
              <>
                <div className="calendar-30-grid">
                  {DAILY_REWARDS_30.map((reward, idx) => {
                    const dayNum = idx + 1;
                    const claimed = idx < dailyLogin.claimedDays;
                    const isNextToday = idx === dailyLogin.claimedDays && canClaimDailyLogin(dailyLogin);
                    const isMilestone = dayNum === 7 || dayNum === 14 || dayNum === 21 || dayNum === 30;
                    return (
                      <div
                        key={dayNum}
                        className={[
                          'day-tile',
                          claimed ? 'claimed' : '',
                          isNextToday ? 'available' : '',
                          isMilestone ? 'milestone' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        <strong style={{ color: isMilestone ? '#fbbf24' : 'var(--text-muted)' }}>
                          D{dayNum}
                        </strong>
                        {claimed ? (
                          <Check size={14} color="#4ade80" />
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontWeight: 700, color: '#fbbf24' }}>
                            +{reward}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="btn-cta"
                  disabled={!canClaimDailyLogin(dailyLogin)}
                  onClick={handleClaimDaily30}
                >
                  {canClaimDailyLogin(dailyLogin)
                    ? `Reclamar Día ${dailyLogin.claimedDays + 1} (+${DAILY_REWARDS_30[dailyLogin.claimedDays]} monedas)`
                    : 'Ya reclamaste hoy · Vuelve mañana'}
                </button>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {achievements.map((ach) => {
                  const ready = !ach.claimed && ach.progress >= ach.target;
                  const pct = Math.min(100, (ach.progress / ach.target) * 100);
                  const AchIcon =
                    ach.id === 'ach_streak_3' || ach.id === 'ach_streak_5'
                      ? Flame
                      : ach.id === 'ach_wall_master'
                        ? Shield
                        : ach.id === 'ach_elo_1300'
                          ? Crown
                          : ach.id === 'ach_veteran_10'
                            ? Award
                            : Trophy;
                  return (
                    <div key={ach.id} className={`ach-card ${ready ? 'ready' : ''}`}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                        <span className={`quest-row-icon ${ach.claimed ? 'done' : ready ? 'gold' : ''}`} style={{ width: 34, height: 34 }}>
                          <AchIcon size={17} />
                        </span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <strong style={{ fontSize: '0.9rem' }}>{ach.title}</strong>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                            {ach.description} ({ach.progress}/{ach.target})
                          </div>
                          <div className="quest-bar">
                            <div className="quest-fill" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      </div>
                      {ach.claimed ? (
                        <span className="btn-dark" style={{ color: '#4ade80', padding: '5px 10px', fontSize: '0.76rem' }}>
                          <Check size={13} /> {t.claimedBtn}
                        </span>
                      ) : ready ? (
                        <button
                          type="button"
                          className="claim-btn"
                          onClick={() => handleClaimAchievement(ach.id)}
                        >
                          <Coins size={12} /> {t.claimBtn} +{ach.rewardCoins}
                        </button>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.78rem', color: '#fbbf24', fontWeight: 700 }}>
                          <Coins size={12} /> +{ach.rewardCoins}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL DE REPORTAR BUG */}
      {showBugModal && (
        <div className="modal-backdrop" onClick={() => setShowBugModal(false)}>
          <div className="card modal-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bug size={18} color="#f97316" />
                <h3>Reportar bug o sugerencia</h3>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowBugModal(false)}>
                <X size={15} />
              </button>
            </div>

            <div className="mode-chips" style={{ marginBottom: 0 }}>
              {(
                [
                  { id: 'bug', label: 'Error / Bug' },
                  { id: 'ui', label: 'Diseño / Móvil' },
                  { id: 'ai', label: 'Inteligencia IA' },
                  { id: 'suggestion', label: 'Sugerencia' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`mode-chip ${bugCategory === c.id ? 'active' : ''}`}
                  onClick={() => setBugCategory(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <textarea
              className="input-field"
              rows={4}
              placeholder="Cuéntanos qué pasó o qué te gustaría mejorar..."
              value={bugMessage}
              onChange={(e) => setBugMessage(e.target.value)}
            />

            <button
              type="button"
              className="btn-cta"
              disabled={!bugMessage.trim()}
              onClick={handleSubmitBug}
            >
              Enviar reporte
            </button>
          </div>
        </div>
      )}

      {screen !== 'game' && (
        <footer className="app-footer">
          <span>TRAMA · Quoridor Estratégico 9×9</span>
          <div className="app-footer-links">
            <button type="button" className="app-footer-link" onClick={() => setScreen('guide')}>
              <BookOpen size={14} /> {t.navGuide}
            </button>
            <button type="button" className="app-footer-link" onClick={() => setScreen('friends')}>
              <Users size={14} /> {lang === 'es' ? 'Amigos' : 'Friends'}
            </button>
            <button type="button" className="app-footer-link" onClick={() => setLegalModal('privacy')}>
              <Shield size={14} /> {lang === 'es' ? 'Privacidad' : 'Privacy'}
            </button>
            <button type="button" className="app-footer-link" onClick={() => setLegalModal('cookies')}>
              Cookies
            </button>
            <button type="button" className="app-footer-link" onClick={() => setLegalModal('terms')}>
              {lang === 'es' ? 'Términos' : 'Terms'}
            </button>
            <button type="button" className="app-footer-link" onClick={() => setShowBugModal(true)}>
              <Bug size={14} /> {t.reportBug}
            </button>
          </div>
        </footer>
      )}

      {legalModal && (
        <div className="modal-backdrop" onClick={() => setLegalModal(null)}>
          <div className="card modal-card" style={{ maxWidth: 480, display: 'flex', flexDirection: 'column', gap: 12 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>
                {legalModal === 'privacy'
                  ? 'Política de Privacidad'
                  : legalModal === 'cookies'
                    ? 'Uso de Cookies y Sesión Google'
                    : 'Términos de Uso'}
              </h3>
              <button type="button" className="icon-btn" onClick={() => setLegalModal(null)}>
                <X size={15} />
              </button>
            </div>
            {legalModal === 'privacy' && (
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.55 }}>
                <p>En <strong>TRAMA</strong> respetamos tu privacidad. Cuando inicias sesión con Google o correo electrónico, únicamente guardamos tu nombre visible, correo de autenticación, avatar, código de país aproximado, lista de amigos y estadísticas de juego (Trofeos, victorias, derrotas y monedas) en Firebase.</p>
                <p>No vendemos ni compartimos tus datos con terceros con fines publicitarios.</p>
              </div>
            )}
            {legalModal === 'cookies' && (
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.55 }}>
                <p>TRAMA utiliza cookies técnicas esenciales y almacenamiento local (<code>localStorage</code> / IndexedDB) exclusivamente para:</p>
                <p>• Mantener activa tu sesión de <strong>Google Sign-In / Firebase Authentication</strong>.</p>
                <p>• Guardar tu perfil, cosméticos, idioma y estado de partidas en tiempo real.</p>
              </div>
            )}
            {legalModal === 'terms' && (
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.55 }}>
                <p>TRAMA es un juego web gratuito de estrategia abstracta 9×9. Al jugar aceptas competir de forma justa en salas públicas, privadas y Ranked.</p>
                <p>Nos reservamos el derecho de moderar nombres ofensivos o cuentas que manipulen el Ranking.</p>
              </div>
            )}
            <button type="button" className="btn-cta" onClick={() => setLegalModal(null)}>
              Entendido
            </button>
          </div>
        </div>
      )}

      {!cookieAccepted && screen !== 'game' && (
        <div className="cookie-banner" role="dialog" aria-label="Consentimiento de cookies">
          <div style={{ flex: 1, minWidth: 220, lineHeight: 1.45 }}>
            Usamos cookies esenciales para mantener tu sesión de <strong>Google</strong> y guardar tu progreso.{' '}
            <button
              type="button"
              style={{ color: '#6ee7b7', textDecoration: 'underline', fontWeight: 600 }}
              onClick={() => setLegalModal('cookies')}
            >
              Ver Cookies y Privacidad
            </button>
          </div>
          <button
            type="button"
            className="btn-cta"
            style={{ width: 'auto', padding: '7px 14px', fontSize: '0.8rem' }}
            onClick={() => {
              setCookieAccepted(true);
              try {
                localStorage.setItem('trama_cookies_accepted', '1');
              } catch {
                // Ignorar
              }
            }}
          >
            Aceptar
          </button>
        </div>
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
};
