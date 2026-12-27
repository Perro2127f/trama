/**
 * Misiones diarias, calendario de 30 días, logros permanentes y reporte de bugs.
 */

import { onValue, push, ref, set } from 'firebase/database';
import { ensureAnonymousAuth, getFirebaseAuth, getRealtimeDb } from './firebase';
import { PlayerProfile } from './profile';

function syncProgressNode(node: 'quests' | 'dailyLogin' | 'achievements', value: unknown): void {
  try {
    const db = getRealtimeDb();
    const user = getFirebaseAuth()?.currentUser;
    if (!db || !user || user.isAnonymous) return;
    const sanitized = JSON.parse(JSON.stringify(value));
    void set(ref(db, `players/${user.uid}/progress/${node}`), sanitized).catch(() => {});
  } catch {
    // Sincronización silenciosa
  }
}

/**
 * Escucha en tiempo real las misiones diarias, el calendario de 30 días y los logros
 * guardados en Firebase para la cuenta autenticada.
 */
export function subscribeToCloudProgress(
  uid: string,
  callbacks: {
    onQuests: (quests: DailyQuest[]) => void;
    onDailyLogin: (state: DailyLoginState) => void;
    onAchievements: (list: Achievement[]) => void;
  }
): () => void {
  const db = getRealtimeDb();
  if (!db) return () => {};

  const progressRef = ref(db, `players/${uid}/progress`);
  return onValue(progressRef, (snap) => {
    if (!snap.exists()) {
      // Primera vez en la nube: subir el progreso local actual
      syncProgressNode('quests', { date: todayStamp(), quests: loadDailyQuests() });
      syncProgressNode('dailyLogin', loadDailyLoginState());
      syncProgressNode('achievements', loadAchievements());
      return;
    }

    const data = snap.val() as {
      quests?: StoredQuests;
      dailyLogin?: DailyLoginState;
      achievements?: Achievement[];
    };

    if (data.quests && data.quests.date === todayStamp() && Array.isArray(data.quests.quests)) {
      try {
        localStorage.setItem(QUESTS_KEY, JSON.stringify(data.quests));
      } catch {
        // Ignorar
      }
      callbacks.onQuests(data.quests.quests);
    }

    if (data.dailyLogin && typeof data.dailyLogin.claimedDays === 'number') {
      try {
        localStorage.setItem(LOGIN_30_KEY, JSON.stringify(data.dailyLogin));
      } catch {
        // Ignorar
      }
      callbacks.onDailyLogin(data.dailyLogin);
    }

    if (Array.isArray(data.achievements) && data.achievements.length > 0) {
      try {
        localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(data.achievements));
      } catch {
        // Ignorar
      }
      callbacks.onAchievements(data.achievements);
    }
  });
}

export interface DailyQuest {
  id: string;
  title: string;
  progress: number;
  target: number;
  rewardCoins: number;
  claimed: boolean;
}

export interface DailyLoginState {
  claimedDays: number; // 0..30
  lastClaimDate: string | null;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardCoins: number;
  claimed: boolean;
}

export interface BugReport {
  id: string;
  category: 'bug' | 'ui' | 'ai' | 'suggestion';
  message: string;
  createdAt: string;
}

const QUESTS_KEY = 'trama_daily_quests_v2';
const LOGIN_30_KEY = 'trama_daily_login_30_v1';
const ACHIEVEMENTS_KEY = 'trama_achievements_v1';
const BUGS_KEY = 'trama_bug_reports_v1';

/** Recompensas del cuadro de 30 días (cofres especiales cada 7 días y día 30). */
export const DAILY_REWARDS_30: number[] = Array.from({ length: 30 }, (_, idx) => {
  const day = idx + 1;
  if (day === 30) return 150;
  if (day === 21) return 85;
  if (day === 14) return 60;
  if (day === 7) return 40;
  return 8 + Math.floor(idx / 3) * 3;
});

function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

interface StoredQuests {
  date: string;
  quests: DailyQuest[];
}

function defaultQuests(): DailyQuest[] {
  return [
    {
      id: 'q_play_1',
      title: 'Completa 1 partida hoy',
      progress: 0,
      target: 1,
      rewardCoins: 8,
      claimed: false,
    },
    {
      id: 'q_win_walls',
      title: 'Gana conservando muros',
      progress: 0,
      target: 1,
      rewardCoins: 14,
      claimed: false,
    },
    {
      id: 'q_play_3',
      title: 'Juega 3 partidas hoy',
      progress: 0,
      target: 3,
      rewardCoins: 22,
      claimed: false,
    },
  ];
}

export function loadDailyQuests(): DailyQuest[] {
  try {
    const raw = localStorage.getItem(QUESTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredQuests;
      if (parsed && parsed.date === todayStamp() && Array.isArray(parsed.quests)) {
        return parsed.quests;
      }
    }
  } catch {
    // Ignorar errores
  }
  const fresh = defaultQuests();
  saveDailyQuests(fresh);
  return fresh;
}

export function saveDailyQuests(quests: DailyQuest[]): void {
  const payload: StoredQuests = { date: todayStamp(), quests };
  try {
    localStorage.setItem(QUESTS_KEY, JSON.stringify(payload));
  } catch {
    // Ignorar
  }
  syncProgressNode('quests', payload);
}

export function advanceQuestsAfterMatch(
  current: DailyQuest[],
  won: boolean,
  wallsLeft: number
): DailyQuest[] {
  const updated = current.map((q) => {
    if (q.id === 'q_play_1' || q.id === 'q_play_3') {
      return { ...q, progress: Math.min(q.target, q.progress + 1) };
    }
    if (q.id === 'q_win_walls' && won && wallsLeft >= 1) {
      return { ...q, progress: Math.min(q.target, q.progress + 1) };
    }
    return q;
  });
  saveDailyQuests(updated);
  return updated;
}

export function claimQuestReward(
  quests: DailyQuest[],
  questId: string,
  profile: PlayerProfile
): { quests: DailyQuest[]; coinsAdded: number } {
  let coinsAdded = 0;
  const next = quests.map((q) => {
    if (q.id === questId && !q.claimed && q.progress >= q.target) {
      coinsAdded = q.rewardCoins;
      return { ...q, claimed: true };
    }
    return q;
  });
  if (coinsAdded > 0) {
    saveDailyQuests(next);
    profile.coins += coinsAdded;
  }
  return { quests: next, coinsAdded };
}

/* ==================== CALENDARIO 30 DÍAS ==================== */

export function loadDailyLoginState(): DailyLoginState {
  try {
    const raw = localStorage.getItem(LOGIN_30_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyLoginState;
      if (typeof parsed.claimedDays === 'number') {
        return parsed;
      }
    }
  } catch {
    // Ignorar
  }
  return { claimedDays: 0, lastClaimDate: null };
}

export function canClaimDailyLogin(state: DailyLoginState): boolean {
  if (state.claimedDays >= 30) return false;
  return state.lastClaimDate !== todayStamp();
}

export function claimDailyLoginReward(
  state: DailyLoginState,
  profile: PlayerProfile
): { state: DailyLoginState; coinsAdded: number; dayClaimed: number } {
  if (!canClaimDailyLogin(state)) {
    return { state, coinsAdded: 0, dayClaimed: state.claimedDays };
  }
  const nextDayIndex = state.claimedDays; // 0..29
  const coinsAdded = DAILY_REWARDS_30[nextDayIndex] ?? 10;
  const nextState: DailyLoginState = {
    claimedDays: nextDayIndex + 1,
    lastClaimDate: todayStamp(),
  };
  try {
    localStorage.setItem(LOGIN_30_KEY, JSON.stringify(nextState));
  } catch {
    // Ignorar
  }
  syncProgressNode('dailyLogin', nextState);
  profile.coins += coinsAdded;
  return { state: nextState, coinsAdded, dayClaimed: nextState.claimedDays };
}

/* ==================== LOGROS PERMANENTES ==================== */

function defaultAchievements(): Achievement[] {
  return [
    {
      id: 'ach_first_win',
      title: 'Primera Victoria',
      description: 'Gana tu primera partida.',
      progress: 0,
      target: 1,
      rewardCoins: 25,
      claimed: false,
    },
    {
      id: 'ach_streak_3',
      title: 'En Racha (x3)',
      description: 'Gana 3 partidas seguidas sin perder.',
      progress: 0,
      target: 3,
      rewardCoins: 50,
      claimed: false,
    },
    {
      id: 'ach_streak_5',
      title: 'Imparable (x5)',
      description: 'Gana 5 partidas seguidas sin perder.',
      progress: 0,
      target: 5,
      rewardCoins: 90,
      claimed: false,
    },
    {
      id: 'ach_wall_master',
      title: 'Mente Económica',
      description: 'Gana conservando 5 o más muros.',
      progress: 0,
      target: 1,
      rewardCoins: 35,
      claimed: false,
    },
    {
      id: 'ach_veteran_10',
      title: 'Veterano del Tablero',
      description: 'Completa 10 partidas en cualquier modo.',
      progress: 0,
      target: 10,
      rewardCoins: 60,
      claimed: false,
    },
    {
      id: 'ach_elo_1300',
      title: 'Ascenso a Oro',
      description: 'Alcanza 1300 Hilos.',
      progress: 0,
      target: 1300,
      rewardCoins: 120,
      claimed: false,
    },
  ];
}

export function loadAchievements(): Achievement[] {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Achievement[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignorar
  }
  const fresh = defaultAchievements();
  saveAchievements(fresh);
  return fresh;
}

export function saveAchievements(list: Achievement[]): void {
  try {
    localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(list));
  } catch {
    // Ignorar
  }
  syncProgressNode('achievements', list);
}

export function evaluateAchievementsAfterMatch(
  current: Achievement[],
  profile: PlayerProfile,
  won: boolean,
  wallsLeft: number
): Achievement[] {
  const next = current.map((ach) => {
    if (ach.id === 'ach_first_win') {
      return { ...ach, progress: Math.min(ach.target, profile.wins) };
    }
    if (ach.id === 'ach_streak_3' || ach.id === 'ach_streak_5') {
      return { ...ach, progress: Math.min(ach.target, Math.max(ach.progress, profile.winStreak)) };
    }
    if (ach.id === 'ach_wall_master' && won && wallsLeft >= 5) {
      return { ...ach, progress: 1 };
    }
    if (ach.id === 'ach_veteran_10') {
      return { ...ach, progress: Math.min(ach.target, profile.gamesPlayed) };
    }
    if (ach.id === 'ach_elo_1300') {
      return { ...ach, progress: Math.min(ach.target, Math.max(ach.progress, profile.elo)) };
    }
    return ach;
  });
  saveAchievements(next);
  return next;
}

export function claimAchievementReward(
  list: Achievement[],
  achId: string,
  profile: PlayerProfile
): { achievements: Achievement[]; coinsAdded: number } {
  let coinsAdded = 0;
  const next = list.map((a) => {
    if (a.id === achId && !a.claimed && a.progress >= a.target) {
      coinsAdded = a.rewardCoins;
      return { ...a, claimed: true };
    }
    return a;
  });
  if (coinsAdded > 0) {
    saveAchievements(next);
    profile.coins += coinsAdded;
  }
  return { achievements: next, coinsAdded };
}

/* ==================== BUG REPORTS ==================== */

export function loadBugReports(): BugReport[] {
  try {
    const raw = localStorage.getItem(BUGS_KEY);
    if (raw) {
      return JSON.parse(raw) as BugReport[];
    }
  } catch {
    // Ignorar
  }
  return [];
}

export function submitBugReport(
  category: BugReport['category'],
  message: string
): BugReport {
  const report: BugReport = {
    id: `bug_${Date.now()}`,
    category,
    message: message.trim(),
    createdAt: new Date().toISOString(),
  };
  const prev = loadBugReports();
  try {
    localStorage.setItem(BUGS_KEY, JSON.stringify([report, ...prev].slice(0, 20)));
  } catch {
    // Ignorar
  }
  void syncBugReportToFirebase(report);
  return report;
}

async function syncBugReportToFirebase(report: BugReport): Promise<void> {
  try {
    const db = getRealtimeDb();
    if (!db) return;
    const uid = await ensureAnonymousAuth();
    await push(ref(db, 'bugReports'), {
      ...report,
      uid: uid ?? 'anon',
    });
  } catch {
    // Sincronización silenciosa
  }
}
