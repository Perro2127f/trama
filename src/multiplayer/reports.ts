/**
 * Reporte de bugs y sugerencias.
 * - Siempre se guarda una copia local (localStorage) para que funcione sin conexión.
 * - Si Firebase está configurado, se envía también a `reports/{id}` en Realtime Database.
 * - El jugador puede copiar o descargar el reporte para compartirlo manualmente.
 */

import { ref, set } from 'firebase/database';
import { APP_VERSION } from '../ui/gameMeta';
import { ensureAnonymousAuth, getRealtimeDb, isFirebaseConfigured } from './firebase';

export type ReportType = 'bug' | 'suggestion' | 'balance' | 'other';

export interface ReportTypeOption {
  id: ReportType;
  label: string;
  hint: string;
}

export const REPORT_TYPES: ReportTypeOption[] = [
  { id: 'bug', label: 'Bug', hint: 'Algo no funciona o se rompe' },
  { id: 'suggestion', label: 'Mejora', hint: 'Una idea para el juego o la interfaz' },
  { id: 'balance', label: 'Balance', hint: 'Algo se siente injusto o demasiado fuerte' },
  { id: 'other', label: 'Otro', hint: 'Cualquier otro comentario' },
];

export interface ReportContext {
  screen: string;
  variant?: string;
  turn?: number;
  viewport: string;
  userAgent: string;
  appVersion: string;
  createdAt: string;
}

export interface BugReportInput {
  type: ReportType;
  title: string;
  description: string;
  contact?: string;
  includeContext: boolean;
}

export interface BugReport {
  id: string;
  type: ReportType;
  title: string;
  description: string;
  contact?: string;
  createdAt: string;
  context: ReportContext | null;
  status: 'local' | 'cloud';
  appVersion: string;
}

const STORAGE_KEY = 'trama_bug_reports_v1';
const MAX_STORED_REPORTS = 20;

function generateReportId(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-6);
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `TR-${stamp}-${rand}`;
}

/** Construye el contexto técnico que acompaña al reporte. */
export function buildReportContext(partial: {
  screen: string;
  variant?: string;
  turn?: number;
}): ReportContext {
  const viewport =
    typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : 'desconocido';
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : 'desconocido';
  return {
    screen: partial.screen,
    variant: partial.variant,
    turn: partial.turn,
    viewport,
    userAgent,
    appVersion: APP_VERSION,
    createdAt: new Date().toISOString(),
  };
}

export function loadBugReports(): BugReport[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as BugReport[]).filter(
      (r) => r && typeof r.id === 'string' && typeof r.title === 'string'
    );
  } catch {
    return [];
  }
}

function writeReports(reports: BugReport[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reports.slice(0, MAX_STORED_REPORTS)));
  } catch {
    // Ignorar errores de almacenamiento.
  }
}

export function saveBugReportLocal(report: BugReport): void {
  const existing = loadBugReports().filter((r) => r.id !== report.id);
  writeReports([report, ...existing]);
}

/** Crea el reporte, lo guarda localmente y trata de enviarlo a Firebase si está disponible. */
export async function submitBugReport(
  input: BugReportInput,
  contextPartial: { screen: string; variant?: string; turn?: number }
): Promise<BugReport> {
  const context = input.includeContext ? buildReportContext(contextPartial) : null;
  const report: BugReport = {
    id: generateReportId(),
    type: input.type,
    title: input.title.trim(),
    description: input.description.trim(),
    contact: input.contact?.trim() || undefined,
    createdAt: new Date().toISOString(),
    context,
    status: 'local',
    appVersion: APP_VERSION,
  };

  saveBugReportLocal(report);

  if (isFirebaseConfigured()) {
    try {
      const db = getRealtimeDb();
      if (db) {
        const uid = await ensureAnonymousAuth();
        if (uid) {
          const cloudReport: BugReport = { ...report, status: 'cloud' };
          await set(ref(db, `reports/${report.id}`), {
            ...cloudReport,
            uid,
          });
          saveBugReportLocal(cloudReport);
          return cloudReport;
        }
      }
    } catch {
      // Sin conexión o sin permisos: el reporte local sigue siendo válido.
    }
  }

  return report;
}

/** Texto plano listo para copiar, descargar o enviar por correo. */
export function formatBugReportText(report: BugReport): string {
  const typeLabel = REPORT_TYPES.find((t) => t.id === report.type)?.label ?? report.type;
  const lines: string[] = [
    `TRAMA · Reporte ${report.id}`,
    `Tipo: ${typeLabel}`,
    `Fecha: ${report.createdAt}`,
    `Título: ${report.title}`,
    '',
    'Descripción:',
    report.description,
  ];

  if (report.contact) {
    lines.push('', `Contacto: ${report.contact}`);
  }

  if (report.context) {
    const c = report.context;
    lines.push(
      '',
      '--- Contexto técnico ---',
      `Pantalla: ${c.screen}`,
      `Variante: ${c.variant ?? 'n/d'}`,
      `Turno: ${typeof c.turn === 'number' ? c.turn : 'n/d'}`,
      `Ventana: ${c.viewport}`,
      `Versión: ${c.appVersion}`,
      `Navegador: ${c.userAgent}`
    );
  }

  return lines.join('\n');
}

export function reportTypeLabel(type: ReportType): string {
  return REPORT_TYPES.find((t) => t.id === type)?.label ?? type;
}
