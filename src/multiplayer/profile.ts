/**
 * Gestión de perfil de jugador (nombre, avatar vectorial, ELO, monedas, tienda e historial).
 */

import { get, onValue, ref, update } from 'firebase/database';
import { DEFAULT_ELO, calculateEloUpdate } from '../engine';
import { getFirebaseAuth, getRealtimeDb } from './firebase';
import {
  SeasonBadge,
  calculateSeasonResetElo,
  getCurrentSeason,
  getSeasonRewardCoins,
} from './season';
import { getShopItem } from './shop';

export interface MatchRecord {
  id: string;
  dateIso: string;
  mode: 'local' | 'ai' | 'online-private' | 'online-ranked';
  opponentName: string;
  opponentElo?: number;
  result: 'win' | 'loss' | 'draw';
  eloDelta?: number;
  turns: number;
}

export type AvatarId =
  | 'shield'
  | 'crown'
  | 'compass'
  | 'zap'
  | 'hexagon'
  | 'flame'
  | 'gem'
  | 'target'
  | 'swords'
  | 'star'
  | 'rocket'
  | 'trophy';

export const BASE_AVATARS: AvatarId[] = [
  'shield',
  'crown',
  'compass',
  'zap',
  'hexagon',
  'flame',
  'gem',
  'target',
];

export interface FriendEntry {
  uid: string;
  name: string;
  avatar: AvatarId;
  countryCode?: string;
  elo: number;
  addedAt: number;
}

export interface PlayerProfile {
  id: string;
  name: string;
  email?: string;
  isRegistered?: boolean;
  countryCode?: string;
  seasonId?: string;
  seasonBadges?: SeasonBadge[];
  avatar: AvatarId;
  elo: number;
  coins: number;
  winStreak: number;
  ownedItems: string[];
  equippedTitle: string;
  equippedTheme: string;
  equippedEffect: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  history: MatchRecord[];
  friends?: FriendEntry[];
  friendCode?: string;
}

const FRIEND_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateFriendCode(): string {
  let code = 'TRM-';
  for (let i = 0; i < 6; i++) {
    code += FRIEND_CODE_CHARS[Math.floor(Math.random() * FRIEND_CODE_CHARS.length)];
  }
  return code;
}

const STORAGE_KEY = 'trama_player_profile_v5';
const INITIAL_COINS = 100;

function generateLocalId(): string {
  return 'p_' + Math.random().toString(36).slice(2, 10);
}

/** Carga el perfil guardado o crea uno nuevo con 99999 monedas para pruebas. */
export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      if (parsed && parsed.name && typeof parsed.elo === 'number') {
        return {
          id: parsed.id ?? generateLocalId(),
          name: parsed.name,
          email: parsed.email,
          isRegistered: Boolean(parsed.isRegistered),
          countryCode: parsed.countryCode,
          seasonId: parsed.seasonId ?? getCurrentSeason().id,
          seasonBadges: Array.isArray(parsed.seasonBadges) ? parsed.seasonBadges : [],
          avatar: (parsed.avatar as AvatarId) ?? 'shield',
          elo: parsed.elo,
          coins: typeof parsed.coins === 'number' ? parsed.coins : INITIAL_COINS,
          winStreak: typeof parsed.winStreak === 'number' ? parsed.winStreak : 0,
          ownedItems: Array.isArray(parsed.ownedItems)
            ? parsed.ownedItems
            : ['title_default', 'theme_default', 'effect_classic'],
          equippedTitle: parsed.equippedTitle ?? 'title_default',
          equippedTheme: parsed.equippedTheme ?? 'theme_default',
          equippedEffect: parsed.equippedEffect ?? 'effect_classic',
          gamesPlayed: parsed.gamesPlayed ?? 0,
          wins: parsed.wins ?? 0,
          losses: parsed.losses ?? 0,
          draws: parsed.draws ?? 0,
          history: Array.isArray(parsed.history) ? parsed.history : [],
          friends: Array.isArray(parsed.friends) ? parsed.friends : [],
          friendCode: parsed.friendCode ?? generateFriendCode(),
        };
      }
    }
  } catch {
    // Ignorar errores de almacenamiento
  }

  const defaultProfile: PlayerProfile = {
    id: generateLocalId(),
    name: 'Estratega',
    seasonId: getCurrentSeason().id,
    seasonBadges: [],
    avatar: 'shield',
    elo: DEFAULT_ELO,
    coins: INITIAL_COINS,
    winStreak: 0,
    ownedItems: ['title_default', 'theme_default', 'effect_classic'],
    equippedTitle: 'title_default',
    equippedTheme: 'theme_default',
    equippedEffect: 'effect_classic',
    gamesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    history: [],
  };
  saveProfile(defaultProfile);
  return defaultProfile;
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignorar errores de cuota
  }
  void syncProfileToCloud(profile);
}

/** Borra el progreso local y devuelve un perfil nuevo con los valores iniciales. */
export function resetProfile(): PlayerProfile {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignorar errores de almacenamiento
  }
  const fresh: PlayerProfile = {
    id: generateLocalId(),
    name: 'Estratega',
    avatar: 'shield',
    elo: DEFAULT_ELO,
    coins: INITIAL_COINS,
    winStreak: 0,
    ownedItems: ['title_default', 'theme_default', 'effect_classic'],
    equippedTitle: 'title_default',
    equippedTheme: 'theme_default',
    equippedEffect: 'effect_classic',
    gamesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    history: [],
  };
  saveProfile(fresh);
  return fresh;
}

async function syncProfileToCloud(profile: PlayerProfile): Promise<void> {
  try {
    const db = getRealtimeDb();
    const auth = getFirebaseAuth();
    const user = auth?.currentUser;
    if (!db || !user || user.isAnonymous) return;

    const payload = JSON.parse(
      JSON.stringify({
        name: profile.name,
        email: user.email ?? profile.email ?? '',
        isRegistered: true,
        countryCode: profile.countryCode ?? 'PE',
        seasonId: profile.seasonId ?? getCurrentSeason().id,
        seasonBadges: profile.seasonBadges ?? [],
        avatar: profile.avatar,
        elo: profile.elo,
        coins: profile.coins,
        winStreak: profile.winStreak ?? 0,
        ownedItems: profile.ownedItems,
        equippedTitle: profile.equippedTitle,
        equippedTheme: profile.equippedTheme,
        equippedEffect: profile.equippedEffect,
        gamesPlayed: profile.gamesPlayed,
        wins: profile.wins,
        losses: profile.losses,
        draws: profile.draws,
        history: profile.history.slice(0, 20),
        friends: profile.friends ?? [],
        friendCode: profile.friendCode ?? generateFriendCode(),
        updatedAt: Date.now(),
      })
    );

    // Usar update() para no sobrescribir nodos hijos como `progress`
    await update(ref(db, `players/${user.uid}`), payload);
    const codeKey = payload.friendCode as string;
    await update(ref(db, `friendCodes/${codeKey}`), {
      uid: user.uid,
      name: profile.name,
      avatar: profile.avatar,
      countryCode: profile.countryCode ?? 'PE',
      elo: profile.elo,
    });
  } catch {
    // Sincronización silenciosa
  }
}

/** Se suscribe en tiempo real al perfil guardado en Firebase Realtime Database. */
export function subscribeToCloudProfile(
  uid: string,
  localFallback: PlayerProfile,
  onProfile: (profile: PlayerProfile) => void
): () => void {
  const db = getRealtimeDb();
  if (!db) return () => {};

  const playerRef = ref(db, `players/${uid}`);
  return onValue(playerRef, (snap) => {
    if (!snap.exists()) return;
    const cloud = snap.val() as Partial<PlayerProfile> & { updatedAt?: number };
    const merged: PlayerProfile = {
      id: uid,
      name: cloud.name || localFallback.name,
      email: cloud.email ?? localFallback.email,
      isRegistered: true,
      countryCode: cloud.countryCode ?? localFallback.countryCode,
      seasonId: cloud.seasonId ?? getCurrentSeason().id,
      seasonBadges: Array.isArray(cloud.seasonBadges)
        ? cloud.seasonBadges
        : localFallback.seasonBadges ?? [],
      avatar: (cloud.avatar as AvatarId) ?? localFallback.avatar,
      elo: typeof cloud.elo === 'number' ? cloud.elo : DEFAULT_ELO,
      coins: typeof cloud.coins === 'number' ? cloud.coins : localFallback.coins,
      winStreak: typeof cloud.winStreak === 'number' ? cloud.winStreak : localFallback.winStreak ?? 0,
      ownedItems: Array.isArray(cloud.ownedItems)
        ? cloud.ownedItems
        : localFallback.ownedItems,
      equippedTitle: cloud.equippedTitle ?? localFallback.equippedTitle,
      equippedTheme: cloud.equippedTheme ?? localFallback.equippedTheme,
      equippedEffect: cloud.equippedEffect ?? localFallback.equippedEffect,
      gamesPlayed: cloud.gamesPlayed ?? 0,
      wins: cloud.wins ?? 0,
      losses: cloud.losses ?? 0,
      draws: cloud.draws ?? 0,
      history: Array.isArray(cloud.history) ? cloud.history : [],
      friends: Array.isArray(cloud.friends) ? cloud.friends : localFallback.friends ?? [],
      friendCode: cloud.friendCode ?? localFallback.friendCode ?? generateFriendCode(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignorar
    }
    onProfile(merged);
  });
}

/** Carga el progreso guardado en Firebase para una cuenta autenticada (o migra el actual). */
export async function syncOrLoadCloudProfile(
  uid: string,
  displayName: string | null,
  email: string | null,
  localFallback: PlayerProfile
): Promise<PlayerProfile> {
  const db = getRealtimeDb();
  const baseName = displayName?.trim() || email?.split('@')[0] || localFallback.name;

  if (!db) {
    const next: PlayerProfile = {
      ...localFallback,
      id: uid,
      name: baseName,
      email: email ?? undefined,
      isRegistered: true,
    };
    saveProfile(next);
    return next;
  }

  try {
    const snap = await get(ref(db, `players/${uid}`));
    if (snap.exists()) {
      const cloud = snap.val() as Partial<PlayerProfile>;
      const merged: PlayerProfile = {
        id: uid,
        name: cloud.name || baseName,
        email: email ?? cloud.email,
        isRegistered: true,
        countryCode: cloud.countryCode ?? localFallback.countryCode,
        seasonId: cloud.seasonId ?? getCurrentSeason().id,
        seasonBadges: Array.isArray(cloud.seasonBadges)
          ? cloud.seasonBadges
          : localFallback.seasonBadges ?? [],
        avatar: (cloud.avatar as AvatarId) ?? localFallback.avatar,
        elo: typeof cloud.elo === 'number' ? cloud.elo : DEFAULT_ELO,
        coins: typeof cloud.coins === 'number' ? cloud.coins : localFallback.coins,
        winStreak: typeof cloud.winStreak === 'number' ? cloud.winStreak : localFallback.winStreak ?? 0,
        ownedItems: Array.isArray(cloud.ownedItems)
          ? cloud.ownedItems
          : localFallback.ownedItems,
        equippedTitle: cloud.equippedTitle ?? localFallback.equippedTitle,
        equippedTheme: cloud.equippedTheme ?? localFallback.equippedTheme,
        equippedEffect: cloud.equippedEffect ?? localFallback.equippedEffect,
        gamesPlayed: cloud.gamesPlayed ?? 0,
        wins: cloud.wins ?? 0,
        losses: cloud.losses ?? 0,
        draws: cloud.draws ?? 0,
        history: Array.isArray(cloud.history) ? cloud.history : [],
        friends: Array.isArray(cloud.friends) ? cloud.friends : localFallback.friends ?? [],
        friendCode: cloud.friendCode ?? localFallback.friendCode ?? generateFriendCode(),
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // Ignorar
      }
      return merged;
    }
  } catch {
    // Si falla lectura, guardar el perfil inicial
  }

  const created: PlayerProfile = {
    ...localFallback,
    id: uid,
    name: baseName,
    email: email ?? undefined,
    isRegistered: true,
  };
  saveProfile(created);
  return created;
}

/** Compra y equipa un artículo (título con luz, icono, tema o efecto). */
export function buyOrEquipShopItem(profile: PlayerProfile, itemId: string): PlayerProfile {
  const item = getShopItem(itemId);
  if (!item) return profile;

  const alreadyOwned = profile.ownedItems.includes(itemId);
  let nextCoins = profile.coins;
  let nextOwned = profile.ownedItems;

  if (!alreadyOwned) {
    if (profile.coins < item.price) {
      return profile;
    }
    nextCoins = profile.coins - item.price;
    nextOwned = [...profile.ownedItems, itemId];
  }

  const updated: PlayerProfile = {
    ...profile,
    coins: nextCoins,
    ownedItems: nextOwned,
    equippedTitle: item.category === 'title' ? item.id : profile.equippedTitle,
    equippedTheme: item.category === 'theme' ? item.id : profile.equippedTheme,
    equippedEffect: item.category === 'effect' ? item.id : profile.equippedEffect,
    avatar: item.category === 'icon' && item.iconId ? (item.iconId as AvatarId) : profile.avatar,
  };

  saveProfile(updated);
  return updated;
}

/**
 * Si cambió la temporada bimestral (cada 2 meses), otorga la insignia identificadora
 * de la temporada anterior, monedas de premio y aplica soft-reset de ELO.
 */
export function applySeasonRolloverIfNeeded(
  profile: PlayerProfile,
  getLeagueName: (elo: number) => { name: string; color: string }
): { profile: PlayerProfile; rewardedBadge: SeasonBadge | null; coinsBonus: number } {
  const current = getCurrentSeason();
  if (!profile.seasonId || profile.seasonId === current.id) {
    return {
      profile: profile.seasonId ? profile : { ...profile, seasonId: current.id },
      rewardedBadge: null,
      coinsBonus: 0,
    };
  }

  const prevLeague = getLeagueName(profile.elo);
  const coinsBonus = getSeasonRewardCoins(prevLeague.name);
  const badge: SeasonBadge = {
    seasonId: profile.seasonId,
    label: `${prevLeague.name} ${profile.seasonId}`,
    league: prevLeague.name,
    elo: profile.elo,
    color: prevLeague.color,
  };

  const updated: PlayerProfile = {
    ...profile,
    seasonId: current.id,
    elo: calculateSeasonResetElo(profile.elo),
    coins: profile.coins + coinsBonus,
    seasonBadges: [badge, ...(profile.seasonBadges ?? [])].slice(0, 12),
  };

  saveProfile(updated);
  return { profile: updated, rewardedBadge: badge, coinsBonus };
}

/** Calcula las monedas ganadas según la racha de victorias consecutivas (3 -> 5 -> 7 -> 10 -> 14). */
export function getCoinsForStreak(newStreak: number): number {
  if (newStreak <= 0) return 1; // Participación al perder
  if (newStreak === 1) return 3;
  if (newStreak === 2) return 5;
  if (newStreak === 3) return 7;
  if (newStreak === 4) return 10;
  return 14;
}

export function recordMatchResult(
  profile: PlayerProfile,
  params: {
    mode: MatchRecord['mode'];
    opponentName: string;
    opponentElo?: number;
    result: 'win' | 'loss' | 'draw';
    turns: number;
    ranked?: boolean;
  }
): { updatedProfile: PlayerProfile; eloDelta: number; coinsEarned: number; newStreak: number } {
  let eloDelta = 0;
  let nextElo = profile.elo;

  if (params.ranked && typeof params.opponentElo === 'number') {
    const score: 0 | 0.5 | 1 =
      params.result === 'win' ? 1 : params.result === 'draw' ? 0.5 : 0;
    const eloRes = calculateEloUpdate(
      profile.elo,
      params.opponentElo,
      score,
      profile.gamesPlayed
    );
    eloDelta = eloRes.delta;
    nextElo = eloRes.newRating;
  }

  const nextStreak =
    params.result === 'win'
      ? (profile.winStreak ?? 0) + 1
      : params.result === 'draw'
        ? profile.winStreak ?? 0
        : 0;

  const coinsEarned =
    params.result === 'draw' ? 2 : getCoinsForStreak(params.result === 'win' ? nextStreak : 0);

  const record: MatchRecord = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    dateIso: new Date().toISOString(),
    mode: params.mode,
    opponentName: params.opponentName,
    opponentElo: params.opponentElo,
    result: params.result,
    eloDelta: params.ranked ? eloDelta : undefined,
    turns: params.turns,
  };

  const isRanked = Boolean(params.ranked);
  const updatedProfile: PlayerProfile = {
    ...profile,
    elo: nextElo,
    coins: profile.coins + coinsEarned,
    winStreak: isRanked ? nextStreak : profile.winStreak ?? 0,
    // Guardar victorias, derrotas y partidas jugadas siempre en la DB
    gamesPlayed: profile.gamesPlayed + 1,
    wins: profile.wins + (params.result === 'win' ? 1 : 0),
    losses: profile.losses + (params.result === 'loss' ? 1 : 0),
    draws: profile.draws + (params.result === 'draw' ? 1 : 0),
    history: [record, ...profile.history].slice(0, 30),
  };

  saveProfile(updatedProfile);
  return { updatedProfile, eloDelta, coinsEarned, newStreak: nextStreak };
}

/** Agrega un amigo al perfil local y en la nube. */
export function addFriendToProfile(profile: PlayerProfile, friend: FriendEntry): PlayerProfile {
  const existing = profile.friends ?? [];
  if (existing.some((f) => f.uid === friend.uid || f.name.toLowerCase() === friend.name.toLowerCase())) {
    return profile;
  }
  const updated: PlayerProfile = {
    ...profile,
    friends: [friend, ...existing].slice(0, 40),
  };
  saveProfile(updated);
  return updated;
}

/** Elimina un amigo del perfil local y en la nube. */
export function removeFriendFromProfile(profile: PlayerProfile, uid: string): PlayerProfile {
  const updated: PlayerProfile = {
    ...profile,
    friends: (profile.friends ?? []).filter((f) => f.uid !== uid),
  };
  saveProfile(updated);
  return updated;
}

/** Busca un jugador en Firebase por su código personal permanente (ej. TRM-ABC123). */
export async function lookupFriendByCode(rawCode: string): Promise<FriendEntry | null> {
  const db = getRealtimeDb();
  if (!db) return null;
  const cleaned = rawCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleaned) return null;
  const normalized = cleaned.startsWith('TRM-') ? cleaned : `TRM-${cleaned}`;

  try {
    const snap = await get(ref(db, `friendCodes/${normalized}`));
    if (!snap.exists()) return null;
    const data = snap.val() as {
      uid: string;
      name: string;
      avatar?: AvatarId;
      countryCode?: string;
      elo?: number;
    };
    if (!data?.uid || !data?.name) return null;

    // Intentar leer estadísticas actualizadas del jugador
    let live = data;
    try {
      const playerSnap = await get(ref(db, `players/${data.uid}`));
      if (playerSnap.exists()) {
        const p = playerSnap.val() as Partial<PlayerProfile>;
        live = {
          uid: data.uid,
          name: p.name ?? data.name,
          avatar: p.avatar ?? data.avatar ?? 'shield',
          countryCode: p.countryCode ?? data.countryCode,
          elo: typeof p.elo === 'number' ? p.elo : data.elo ?? 0,
        };
      }
    } catch {
      // Usar fallback de friendCodes
    }

    return {
      uid: live.uid,
      name: live.name,
      avatar: (live.avatar as AvatarId) ?? 'shield',
      countryCode: live.countryCode,
      elo: live.elo ?? 0,
      addedAt: Date.now(),
    };
  } catch {
    return null;
  }
}
