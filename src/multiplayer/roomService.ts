/**
 * Servicio de salas privadas (código de 5 caracteres) y matchmaking rankeado
 * sobre Firebase Realtime Database.
 */

import {
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';
import { GameConfig, GameState, PlayerId, createInitialState } from '../engine';
import { ensureAnonymousAuth, getRealtimeDb, isFirebaseConfigured } from './firebase';
import { PlayerProfile } from './profile';

export interface OnlinePlayerInfo {
  uid: string;
  name: string;
  avatar: string;
  elo: number;
  countryCode?: string;
  equippedEffect?: string;
  equippedTitle?: string;
}

export interface RoomEmote {
  sender: PlayerId;
  text: string;
  timestamp: number;
}

export interface OnlineRoom {
  code: string;
  ranked: boolean;
  isPublic?: boolean;
  status: 'waiting' | 'playing' | 'finished';
  host: OnlinePlayerInfo;
  guest: OnlinePlayerInfo | null;
  state: GameState;
  emote?: RoomEmote;
  rematchVotes?: { 1?: boolean; 2?: boolean } | null;
  rematchDeclinedBy?: PlayerId | null;
  updatedAt: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Genera un código aleatorio de 5 caracteres legible. */
export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

function assertDbReady() {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase no está configurado. Revisa el archivo .env para activar el modo online.');
  }
  const db = getRealtimeDb();
  if (!db) {
    throw new Error('No se pudo inicializar Firebase Realtime Database.');
  }
  return db;
}

/** Elimina propiedades con valor `undefined` (Firebase Realtime Database las rechaza). */
function sanitizeForFirebase<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Normaliza un GameState leído desde Firebase Realtime Database.
 * Firebase omite null/undefined/arrays vacíos y puede devolver mapas {1,2} como arrays.
 */
function normalizeStateFromFirebase(raw: Partial<GameState> | null | undefined): GameState {
  const fallback = createInitialState();
  if (!raw || typeof raw !== 'object') return fallback;

  const toArray = <T>(val: unknown): T[] => {
    if (Array.isArray(val)) return val.filter((item) => item != null) as T[];
    if (val && typeof val === 'object') return Object.values(val) as T[];
    return [];
  };

  const pawnsMap = raw.pawns as Record<number, { row: number; col: number }> | undefined;
  const wallsRemMap = raw.wallsRemaining as Record<number, number> | undefined;
  const clocksMap = raw.clocksMs as Record<number, number> | undefined;
  const hillMap = raw.hillTurns as Record<number, number> | undefined;

  const normalized: GameState = {
    boardSize: raw.boardSize ?? fallback.boardSize,
    variant: raw.variant ?? fallback.variant,
    currentTurn: raw.currentTurn === 2 ? 2 : 1,
    activeSeat: (raw.activeSeat ?? (raw.currentTurn === 2 ? 2 : 1)) as GameState['activeSeat'],
    pawns: {
      1: pawnsMap?.[1] ? { row: pawnsMap[1].row, col: pawnsMap[1].col } : fallback.pawns[1],
      2: pawnsMap?.[2] ? { row: pawnsMap[2].row, col: pawnsMap[2].col } : fallback.pawns[2],
    },
    wallsRemaining: {
      1: typeof wallsRemMap?.[1] === 'number' ? wallsRemMap[1] : fallback.wallsRemaining[1],
      2: typeof wallsRemMap?.[2] === 'number' ? wallsRemMap[2] : fallback.wallsRemaining[2],
    },
    walls: toArray(raw.walls),
    turnNumber: typeof raw.turnNumber === 'number' ? raw.turnNumber : 1,
    clocksMs: {
      1: typeof clocksMap?.[1] === 'number' ? clocksMap[1] : fallback.clocksMs[1],
      2: typeof clocksMap?.[2] === 'number' ? clocksMap[2] : fallback.clocksMs[2],
    },
    incrementMs: typeof raw.incrementMs === 'number' ? raw.incrementMs : fallback.incrementMs,
    crownHolder: raw.crownHolder ?? null,
    hillTurns: {
      1: typeof hillMap?.[1] === 'number' ? hillMap[1] : 0,
      2: typeof hillMap?.[2] === 'number' ? hillMap[2] : 0,
    },
    winner: raw.winner ?? null,
    winReason: raw.winReason ?? null,
    lastMove: raw.lastMove ?? null,
    moveHistory: toArray(raw.moveHistory),
  };

  if (raw.teamPawns && typeof raw.teamPawns === 'object') {
    const tp = raw.teamPawns as Record<number, { row: number; col: number }>;
    normalized.teamPawns = {
      1: tp[1] ?? { row: 0, col: 2 },
      2: tp[2] ?? { row: 8, col: 2 },
      3: tp[3] ?? { row: 0, col: 6 },
      4: tp[4] ?? { row: 8, col: 6 },
    };
  }
  if (raw.seatWallsRemaining && typeof raw.seatWallsRemaining === 'object') {
    const sw = raw.seatWallsRemaining as Record<number, number>;
    normalized.seatWallsRemaining = {
      1: sw[1] ?? 5,
      2: sw[2] ?? 5,
      3: sw[3] ?? 5,
      4: sw[4] ?? 5,
    };
  }

  return normalized;
}

function normalizeRoomFromFirebase(val: OnlineRoom): OnlineRoom {
  return {
    ...val,
    host: val.host ?? { uid: '', name: 'Jugador 1', avatar: 'shield', elo: 1200 },
    guest: val.guest ?? null,
    state: normalizeStateFromFirebase(val.state),
  };
}

/** Crea un estado inicial con primer turno aleatorio (50/50) para partidas online justas. */
function createRandomStartState(config: Partial<GameConfig>): GameState {
  const initial = createInitialState(config);
  const starter: PlayerId = Math.random() < 0.5 ? 1 : 2;
  return {
    ...initial,
    currentTurn: starter,
    activeSeat: starter,
  };
}

/** Crea una sala (pública o privada) con código de 5 caracteres y devuelve la sala y el rol local (1). */
export async function createPrivateRoom(
  profile: PlayerProfile,
  config: Partial<GameConfig>,
  isPublic = true
): Promise<{ room: OnlineRoom; myRole: PlayerId; uid: string }> {
  const db = assertDbReady();
  const uid = await ensureAnonymousAuth();
  if (!uid) throw new Error('No se pudo autenticar de forma anónima en Firebase.');

  const code = generateRoomCode();
  const initialState = createRandomStartState(config);
  const room: OnlineRoom = {
    code,
    ranked: false,
    isPublic,
    status: 'waiting',
    host: {
      uid,
      name: profile.name,
      avatar: profile.avatar,
      elo: profile.elo,
      countryCode: profile.countryCode ?? 'PE',
      equippedEffect: profile.equippedEffect,
      equippedTitle: profile.equippedTitle,
    },
    guest: null,
    state: initialState,
    updatedAt: Date.now(),
  };

  await set(ref(db, `rooms/${code}`), sanitizeForFirebase(room));
  return { room, myRole: 1, uid };
}

/** Se une a una sala privada existente por código de 5 caracteres. */
export async function joinPrivateRoom(
  codeRaw: string,
  profile: PlayerProfile
): Promise<{ room: OnlineRoom; myRole: PlayerId; uid: string }> {
  const db = assertDbReady();
  const uid = await ensureAnonymousAuth();
  if (!uid) throw new Error('No se pudo autenticar de forma anónima en Firebase.');

  const code = codeRaw.trim().toUpperCase();
  if (code.length !== 5) {
    throw new Error('El código de sala debe tener 5 caracteres.');
  }

  const roomRef = ref(db, `rooms/${code}`);
  const snap = await get(roomRef);
  if (!snap.exists()) {
    throw new Error(`No existe ninguna sala con el código "${code}".`);
  }

  const room = normalizeRoomFromFirebase(snap.val() as OnlineRoom);
  if (room.host.uid === uid) {
    return { room, myRole: 1, uid };
  }
  if (room.guest && room.guest.uid !== uid) {
    throw new Error('La sala ya está completa.');
  }

  const guest: OnlinePlayerInfo = {
    uid,
    name: profile.name,
    avatar: profile.avatar,
    elo: profile.elo,
    countryCode: profile.countryCode ?? 'PE',
    equippedEffect: profile.equippedEffect,
    equippedTitle: profile.equippedTitle,
  };

  const updatedRoom: OnlineRoom = {
    ...room,
    guest,
    status: 'playing',
    updatedAt: Date.now(),
  };

  await update(roomRef, {
    guest,
    status: 'playing',
    updatedAt: updatedRoom.updatedAt,
  });

  return { room: updatedRoom, myRole: 2, uid };
}

/** Busca una partida rankeada en la cola o crea una nueva esperando oponente. */
export async function findOrCreateRankedMatch(
  profile: PlayerProfile,
  config: Partial<GameConfig>
): Promise<{ room: OnlineRoom; myRole: PlayerId; uid: string }> {
  const db = assertDbReady();
  const uid = await ensureAnonymousAuth();
  if (!uid) throw new Error('No se pudo autenticar de forma anónima en Firebase.');

  const queueRef = ref(db, 'rankedQueue');
  const queueSnap = await get(queueRef);

  if (queueSnap.exists()) {
    const entries = queueSnap.val() as Record<
      string,
      { code: string; elo: number; uid: string; createdAt: number }
    >;

    // Buscar el primer rival real disponible (no expirado < 2 min) cercano en Hilos
    const now = Date.now();
    const candidates = Object.entries(entries)
      .filter(([, item]) => item.uid !== uid && now - item.createdAt < 2 * 60 * 1000)
      .sort((a, b) => Math.abs(a[1].elo - profile.elo) - Math.abs(b[1].elo - profile.elo));

    for (const [queueKey, match] of candidates) {
      const roomRef = ref(db, `rooms/${match.code}`);
      const roomSnap = await get(roomRef);

      if (!roomSnap.exists()) {
        await remove(ref(db, `rankedQueue/${queueKey}`)).catch(() => {});
        continue;
      }

      const room = normalizeRoomFromFirebase(roomSnap.val() as OnlineRoom);
      if (room.status !== 'waiting' || room.guest) {
        await remove(ref(db, `rankedQueue/${queueKey}`)).catch(() => {});
        continue;
      }

      // Reservar sala y quitar de la cola
      await remove(ref(db, `rankedQueue/${queueKey}`)).catch(() => {});
      const guest: OnlinePlayerInfo = {
        uid,
        name: profile.name,
        avatar: profile.avatar,
        elo: profile.elo,
        countryCode: profile.countryCode ?? 'PE',
        equippedEffect: profile.equippedEffect,
        equippedTitle: profile.equippedTitle,
      };
      const updated: OnlineRoom = {
        ...room,
        guest,
        status: 'playing',
        updatedAt: Date.now(),
      };
      await update(roomRef, sanitizeForFirebase({
        guest,
        status: 'playing',
        updatedAt: updated.updatedAt,
      }));
      return { room: updated, myRole: 2, uid };
    }
  }

  // No había rival disponible: crear sala rankeada con primer turno aleatorio y registrarla en cola
  const code = generateRoomCode();
  const room: OnlineRoom = {
    code,
    ranked: true,
    status: 'waiting',
    host: {
      uid,
      name: profile.name,
      avatar: profile.avatar,
      elo: profile.elo,
      countryCode: profile.countryCode ?? 'PE',
      equippedEffect: profile.equippedEffect,
      equippedTitle: profile.equippedTitle,
    },
    guest: null,
    state: createRandomStartState(config),
    updatedAt: Date.now(),
  };

  await set(ref(db, `rooms/${code}`), sanitizeForFirebase(room));
  await set(ref(db, `rankedQueue/${code}`), {
    code,
    uid,
    elo: profile.elo,
    createdAt: Date.now(),
  });

  return { room, myRole: 1, uid };
}

/**
 * Intenta emparejar una sala rankeada en espera contra otra sala más antigua en `rankedQueue`.
 * Evita que dos jugadores que pulsaron "Buscar" al mismo tiempo queden atrapados en salas distintas.
 */
export async function tryMergeWaitingRankedRoom(
  myRoomCode: string,
  profile: PlayerProfile
): Promise<{ room: OnlineRoom; myRole: PlayerId } | null> {
  const db = getRealtimeDb();
  const uid = await ensureAnonymousAuth();
  if (!db || !uid) return null;

  const queueSnap = await get(ref(db, 'rankedQueue'));
  if (!queueSnap.exists()) return null;

  const entries = queueSnap.val() as Record<
    string,
    { code: string; elo: number; uid: string; createdAt: number }
  >;

  const myEntry = entries[myRoomCode];
  if (!myEntry) return null;

  const now = Date.now();
  const olderOthers = Object.entries(entries)
    .filter(
      ([code, item]) =>
        code !== myRoomCode &&
        item &&
        item.uid !== uid &&
        now - item.createdAt < 2 * 60 * 1000 &&
        // Desempate determinístico: solo el que llegó DESPUÉS (o código mayor en empate) cede y se une
        (item.createdAt < myEntry.createdAt ||
          (item.createdAt === myEntry.createdAt && code < myRoomCode))
    )
    .sort((a, b) => a[1].createdAt - b[1].createdAt);

  for (const [targetKey, target] of olderOthers) {
    const targetRef = ref(db, `rooms/${target.code}`);
    const targetSnap = await get(targetRef);
    if (!targetSnap.exists()) {
      await remove(ref(db, `rankedQueue/${targetKey}`)).catch(() => {});
      continue;
    }
    const targetRoom = normalizeRoomFromFirebase(targetSnap.val() as OnlineRoom);
    if (targetRoom.status !== 'waiting' || targetRoom.guest) {
      await remove(ref(db, `rankedQueue/${targetKey}`)).catch(() => {});
      continue;
    }

    // Cancelar mi sala vacía y unirme como guest a la sala más antigua
    await remove(ref(db, `rankedQueue/${myRoomCode}`)).catch(() => {});
    await remove(ref(db, `rooms/${myRoomCode}`)).catch(() => {});
    await remove(ref(db, `rankedQueue/${targetKey}`)).catch(() => {});

    const guest: OnlinePlayerInfo = {
      uid,
      name: profile.name,
      avatar: profile.avatar,
      elo: profile.elo,
      countryCode: profile.countryCode ?? 'PE',
      equippedEffect: profile.equippedEffect,
      equippedTitle: profile.equippedTitle,
    };

    const updated: OnlineRoom = {
      ...targetRoom,
      guest,
      status: 'playing',
      updatedAt: Date.now(),
    };

    await update(
      targetRef,
      sanitizeForFirebase({
        guest,
        status: 'playing',
        updatedAt: updated.updatedAt,
      })
    );

    return { room: updated, myRole: 2 };
  }

  return null;
}

/** Publica un nuevo estado de partida en Firebase. */
export async function pushRoomState(code: string, state: GameState): Promise<void> {
  const db = assertDbReady();
  await update(ref(db, `rooms/${code}`), sanitizeForFirebase({
    state,
    status: state.winner !== null ? 'finished' : 'playing',
    updatedAt: Date.now(),
  }));
}

/** Se suscribe a los cambios en tiempo real de una sala. */
export function subscribeToRoom(
  code: string,
  onRoomChange: (room: OnlineRoom | null) => void
): () => void {
  const db = getRealtimeDb();
  if (!db) return () => {};
  const roomRef = ref(db, `rooms/${code}`);
  return onValue(roomRef, (snapshot) => {
    if (!snapshot.exists()) {
      onRoomChange(null);
      return;
    }
    const val = snapshot.val() as OnlineRoom;
    onRoomChange(normalizeRoomFromFirebase(val));
  });
}

/** Se suscribe en tiempo real a todas las salas públicas abiertas esperando jugador. */
export function subscribeToPublicRooms(
  onRooms: (rooms: OnlineRoom[]) => void
): () => void {
  const db = getRealtimeDb();
  if (!db) {
    onRooms([]);
    return () => {};
  }

  const roomsRef = ref(db, 'rooms');
  return onValue(roomsRef, (snapshot) => {
    if (!snapshot.exists()) {
      onRooms([]);
      return;
    }
    const rawMap = snapshot.val() as Record<string, OnlineRoom>;
    const now = Date.now();
    const list: OnlineRoom[] = [];

    for (const val of Object.values(rawMap)) {
      if (
        val &&
        !val.ranked &&
        val.isPublic !== false &&
        val.status === 'waiting' &&
        !val.guest &&
        now - (val.updatedAt ?? 0) < 30 * 60 * 1000
      ) {
        list.push(normalizeRoomFromFirebase(val));
      }
    }

    list.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    onRooms(list);
  });
}

/** Publica un emote en la sala para que el rival lo vea y escuche en tiempo real. */
export async function sendRoomEmote(code: string, sender: PlayerId, text: string): Promise<void> {
  const db = assertDbReady();
  await update(ref(db, `rooms/${code}`), {
    emote: {
      sender,
      text,
      timestamp: Date.now(),
    },
  });
}

/** Limpia la entrada de cola si el anfitrión cancela la búsqueda. */
export async function cancelRankedSearch(code: string): Promise<void> {
  const db = getRealtimeDb();
  if (!db) return;
  await remove(ref(db, `rankedQueue/${code}`));
  await remove(ref(db, `rooms/${code}`));
}

const TAB_SESSION_ID = (() => {
  try {
    const existing = sessionStorage.getItem('trama_tab_session_id');
    if (existing) return existing;
    const created = `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem('trama_tab_session_id', created);
    return created;
  } catch {
    return `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
})();

/**
 * Registra la presencia de la pestaña actual en Firebase con limpieza automática
 * (`onDisconnect`) y devuelve el número real de personas en línea en tiempo real.
 */
export function subscribeOnlineCount(onCount: (count: number) => void): () => void {
  const db = getRealtimeDb();
  if (!db) {
    onCount(1);
    return () => {};
  }

  let disposed = false;
  const myPresenceRef = ref(db, `presence/${TAB_SESSION_ID}`);
  const allPresenceRef = ref(db, 'presence');

  void ensureAnonymousAuth().then(() => {
    if (disposed) return;
    void onDisconnect(myPresenceRef).remove();
    void set(myPresenceRef, { onlineAt: Date.now() });
  });

  const unsub = onValue(allPresenceRef, (snap) => {
    if (!snap.exists()) {
      onCount(1);
      return;
    }
    const data = snap.val() as Record<string, { onlineAt?: number }>;
    const now = Date.now();
    // Contar sesiones activas recientes (< 2 horas)
    const active = Object.values(data).filter(
      (entry) => entry && now - (entry.onlineAt ?? now) < 2 * 60 * 60 * 1000
    ).length;
    onCount(Math.max(1, active));
  });

  return () => {
    disposed = true;
    unsub();
    void remove(myPresenceRef).catch(() => {});
  };
}

/**
 * Registra la conexión del jugador actual dentro de la sala (`rooms/{code}/connected/{role}`)
 * con `onDisconnect().set(false)` y escucha en tiempo real si el rival está conectado.
 */
export function subscribeRoomPresence(
  code: string,
  myRole: PlayerId,
  onEnemyConnected: (connected: boolean) => void
): () => void {
  const db = getRealtimeDb();
  if (!db) {
    onEnemyConnected(true);
    return () => {};
  }

  const enemyRole: PlayerId = myRole === 1 ? 2 : 1;
  const myConnRef = ref(db, `rooms/${code}/connected/${myRole}`);
  const enemyConnRef = ref(db, `rooms/${code}/connected/${enemyRole}`);

  void onDisconnect(myConnRef).set(false);
  void set(myConnRef, true);

  const unsub = onValue(enemyConnRef, (snap) => {
    // Si el nodo aún no se creó (primer instante al entrar), asumimos conectado hasta recibir false
    if (!snap.exists()) {
      onEnemyConnected(true);
      return;
    }
    onEnemyConnected(snap.val() !== false);
  });

  return () => {
    unsub();
    void set(myConnRef, false).catch(() => {});
  };
}

/** Solicita o acepta la revancha en una sala privada; inicia solo cuando ambos aceptan. */
export async function requestPrivateRematch(room: OnlineRoom, myRole: PlayerId): Promise<boolean> {
  const db = assertDbReady();
  const roomRef = ref(db, `rooms/${room.code}`);
  const snap = await get(roomRef);
  if (!snap.exists()) throw new Error('La sala ya no existe.');
  const latest = snap.val() as OnlineRoom;
  if (latest.rematchDeclinedBy) {
    throw new Error('Tu rival volvió al inicio.');
  }

  const enemyRole: PlayerId = myRole === 1 ? 2 : 1;
  const enemyAccepted = Boolean(latest.rematchVotes?.[enemyRole]);

  if (enemyAccepted) {
    const nextState = createRandomStartState({
      variant: latest.state.variant,
      wallsPerPlayer: latest.state.variant === 'no-walls' ? 0 : 10,
      initialTimeMs: 5 * 60 * 1000,
      incrementMs: latest.state.incrementMs ?? 3 * 1000,
    });
    const cleanState = JSON.parse(JSON.stringify(nextState));
    await update(roomRef, {
      status: 'playing',
      state: cleanState,
      rematchVotes: null,
      rematchDeclinedBy: null,
      updatedAt: Date.now(),
    });
    return true;
  }

  await update(ref(db, `rooms/${room.code}/rematchVotes`), {
    [myRole]: true,
  });
  return false;
}

/** Avisa al rival que saliste al inicio y ya no habrá revancha en esta sala. */
export async function declinePrivateRematch(code: string, myRole: PlayerId): Promise<void> {
  const db = getRealtimeDb();
  if (!db) return;
  await update(ref(db, `rooms/${code}`), {
    rematchDeclinedBy: myRole,
    updatedAt: Date.now(),
  }).catch(() => {});
}
