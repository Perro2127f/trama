/**
 * Sistema de Ranking / Clasificación real (Leaderboard) y Ligas ELO.
 * Solo muestra jugadores con cuenta real registrada (`isRegistered === true`).
 */

import { get, onValue, ref, remove } from 'firebase/database';
import { getFirebaseAuth, getRealtimeDb } from './firebase';
import { AvatarId, PlayerProfile } from './profile';

export interface RankingEntry {
  id: string;
  name: string;
  avatar: AvatarId;
  elo: number;
  countryCode?: string;
  wins: number;
  gamesPlayed: number;
  equippedTitle?: string;
  isCurrentUser?: boolean;
}

export interface LeagueInfo {
  name: string;
  color: string;
}

export function getLeagueForElo(elo: number): LeagueInfo {
  if (elo >= 1200) return { name: 'Gran Maestro', color: '#ffc94a' };
  if (elo >= 800) return { name: 'Diamante', color: '#60a5fa' };
  if (elo >= 500) return { name: 'Platino', color: '#2dd4bf' };
  if (elo >= 300) return { name: 'Oro', color: '#f5b942' };
  if (elo >= 150) return { name: 'Plata', color: '#cbd5e1' };
  return { name: 'Bronce', color: '#e08a5b' };
}

/** Obtiene la clasificación real ordenada por ELO descendente (sin bots ni anónimos). */
export async function fetchLeaderboard(currentProfile: PlayerProfile): Promise<RankingEntry[]> {
  const entries: RankingEntry[] = [];

  try {
    const db = getRealtimeDb();
    if (db) {
      const snap = await get(ref(db, 'players'));
      if (snap.exists()) {
        const data = snap.val() as Record<
          string,
          {
            name?: string;
            avatar?: AvatarId;
            elo?: number;
            countryCode?: string;
            wins?: number;
            gamesPlayed?: number;
            equippedTitle?: string;
            isRegistered?: boolean;
          }
        >;
        const authUser = getFirebaseAuth()?.currentUser;
        for (const [uid, p] of Object.entries(data)) {
          // Borrar automáticamente de la DB los datos genéricos anónimos antiguos
          if (p.isRegistered !== true) {
            if (authUser && !authUser.isAnonymous) {
              void remove(ref(db, `players/${uid}`)).catch(() => {});
            }
            continue;
          }
          // Estricto: solo cuentas reales registradas
          if (typeof p.elo === 'number' && p.name) {
            const isMe = uid === currentProfile.id;
            entries.push({
              id: uid,
              name: isMe ? currentProfile.name : p.name,
              avatar: isMe ? currentProfile.avatar : p.avatar ?? 'shield',
              elo: isMe ? currentProfile.elo : p.elo,
              countryCode: isMe ? currentProfile.countryCode : p.countryCode,
              wins: isMe ? currentProfile.wins : p.wins ?? 0,
              gamesPlayed: isMe ? currentProfile.gamesPlayed : p.gamesPlayed ?? 0,
              equippedTitle: isMe ? currentProfile.equippedTitle : p.equippedTitle,
              isCurrentUser: isMe,
            });
          }
        }
      }
    }
  } catch {
    // Sin conexión
  }

  // Solo incluir al jugador actual en la tabla si ya tiene cuenta registrada
  if (currentProfile.isRegistered && !entries.some((e) => e.id === currentProfile.id)) {
    entries.push({
      id: currentProfile.id,
      name: currentProfile.name,
      avatar: currentProfile.avatar,
      elo: currentProfile.elo,
      countryCode: currentProfile.countryCode,
      wins: currentProfile.wins,
      gamesPlayed: currentProfile.gamesPlayed,
      equippedTitle: currentProfile.equippedTitle,
      isCurrentUser: true,
    });
  }

  entries.sort((a, b) => b.elo - a.elo);
  return entries.slice(0, 50);
}

/**
 * Escucha el Ranking Mundial en tiempo real con `onValue` sobre `players/`.
 */
export function subscribeLeaderboard(
  currentProfile: PlayerProfile,
  onEntries: (entries: RankingEntry[]) => void
): () => void {
  const db = getRealtimeDb();
  if (!db) {
    void fetchLeaderboard(currentProfile).then(onEntries);
    return () => {};
  }

  const playersRef = ref(db, 'players');
  return onValue(playersRef, (snap) => {
    const entries: RankingEntry[] = [];
    if (snap.exists()) {
      const data = snap.val() as Record<
        string,
        {
          name?: string;
          avatar?: AvatarId;
          elo?: number;
          countryCode?: string;
          wins?: number;
          gamesPlayed?: number;
          equippedTitle?: string;
          isRegistered?: boolean;
        }
      >;
      for (const [uid, p] of Object.entries(data)) {
        if (p && p.isRegistered === true && typeof p.elo === 'number' && p.name) {
          const isMe = uid === currentProfile.id;
          entries.push({
            id: uid,
            name: isMe ? currentProfile.name : p.name,
            avatar: isMe ? currentProfile.avatar : p.avatar ?? 'shield',
            elo: isMe ? currentProfile.elo : p.elo,
            countryCode: isMe ? currentProfile.countryCode : p.countryCode,
            wins: isMe ? currentProfile.wins : p.wins ?? 0,
            gamesPlayed: isMe ? currentProfile.gamesPlayed : p.gamesPlayed ?? 0,
            equippedTitle: isMe ? currentProfile.equippedTitle : p.equippedTitle,
            isCurrentUser: isMe,
          });
        }
      }
    }

    if (currentProfile.isRegistered && !entries.some((e) => e.id === currentProfile.id)) {
      entries.push({
        id: currentProfile.id,
        name: currentProfile.name,
        avatar: currentProfile.avatar,
        elo: currentProfile.elo,
        countryCode: currentProfile.countryCode,
        wins: currentProfile.wins,
        gamesPlayed: currentProfile.gamesPlayed,
        equippedTitle: currentProfile.equippedTitle,
        isCurrentUser: true,
      });
    }

    entries.sort((a, b) => b.elo - a.elo);
    onEntries(entries.slice(0, 50));
  });
}
