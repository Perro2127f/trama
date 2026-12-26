import React, { useEffect, useRef, useState } from 'react';
import {
  Bug,
  CheckCircle2,
  Clipboard,
  ClipboardCheck,
  CloudUpload,
  Download,
  Lightbulb,
  MessageCircle,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BugReport,
  REPORT_TYPES,
  ReportType,
  formatBugReportText,
  loadBugReports,
  reportTypeLabel,
  submitBugReport,
} from '../multiplayer/reports';
import { formatDateTime } from './gameMeta';
import { Modal } from './Modal';

interface BugReportModalProps {
  onClose: () => void;
  screen: string;
  variant?: string;
  turn?: number;
  onToast?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const TYPE_ICONS: Record<ReportType, React.ReactNode> = {
  bug: <Bug size={15} />,
  suggestion: <Lightbulb size={15} />,
  balance: <Sparkles size={15} />,
  other: <MessageCircle size={15} />,
};

export const BugReportModal: React.FC<BugReportModalProps> = ({
  onClose,
  screen,
  variant,
  turn,
  onToast,
}) => {
  const [reports, setReports] = useState<BugReport[]>(() => loadBugReports());
  const [type, setType] = useState<ReportType>('bug');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contact, setContact] = useState('');
  const [includeContext, setIncludeContext] = useState(true);
  const [errors, setErrors] = useState<{ title?: string; description?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState<BugReport | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    },
    []
  );

  const resetForm = () => {
    setSent(null);
    setTitle('');
    setDescription('');
    setContact('');
    setErrors({});
    setType('bug');
    setCopied(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { title?: string; description?: string } = {};
    if (title.trim().length < 3) nextErrors.title = 'Escribe un título breve (mínimo 3 caracteres).';
    if (description.trim().length < 10)
      nextErrors.description = 'Cuéntanos un poco más (mínimo 10 caracteres).';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const report = await submitBugReport(
        { type, title, description, contact, includeContext },
        { screen, variant, turn }
      );
      setSent(report);
      setReports(loadBugReports());
      onToast?.(
        report.status === 'cloud' ? 'Reporte enviado a la nube. ¡Gracias!' : 'Reporte guardado. ¡Gracias!',
        'success'
      );
    } catch {
      onToast?.('No se pudo guardar el reporte. Inténtalo de nuevo.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const copyReport = async (report: BugReport) => {
    const text = formatBugReportText(report);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('clipboard no disponible');
      }
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
      } catch {
        // Sin copia disponible
      }
      area.remove();
    }
    setCopied(true);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
  };

  const downloadReport = (report: BugReport) => {
    try {
      const blob = new Blob([formatBugReportText(report)], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${report.id}.txt`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      onToast?.('No se pudo descargar el reporte.', 'error');
    }
  };

  return (
    <Modal
      title={sent ? '¡Reporte registrado!' : 'Reportar un bug'}
      subtitle={
        sent
          ? 'Gracias por ayudar a mejorar TRAMA'
          : 'Cuéntanos qué falla o qué mejorarías. Leemos todos los reportes.'
      }
      icon={sent ? <CheckCircle2 size={20} /> : <Bug size={20} />}
      onClose={onClose}
      size="md"
    >
      {sent ? (
        <div className="report-sent">
          <div className="report-sent-badge">
            <CheckCircle2 size={34} />
          </div>
          <div className="report-sent-id">{sent.id}</div>
          <p className="report-sent-text">
            {sent.status === 'cloud' ? (
              <>
                <CloudUpload size={15} /> Enviado a la nube y guardado en este dispositivo.
              </>
            ) : (
              <>
                Guardado en este dispositivo. Copia o descarga el texto del reporte para compartirlo
                con el equipo.
              </>
            )}
          </p>
          <div className="report-sent-actions">
            <button type="button" className="btn-primary" onClick={() => void copyReport(sent)}>
              {copied ? <ClipboardCheck size={16} /> : <Clipboard size={16} />}
              {copied ? '¡Copiado!' : 'Copiar reporte'}
            </button>
            <button type="button" className="btn-secondary" onClick={() => downloadReport(sent)}>
              <Download size={16} /> Descargar .txt
            </button>
          </div>
          <button type="button" className="btn-ghost" onClick={resetForm}>
            <Send size={14} /> Enviar otro reporte
          </button>
        </div>
      ) : (
        <form className="report-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
          <div className="field">
            <span className="field-label">¿Qué quieres reportar?</span>
            <div className="report-type-grid" role="radiogroup" aria-label="Tipo de reporte">
              {REPORT_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={type === t.id}
                  className={`report-type ${type === t.id ? 'active' : ''}`}
                  onClick={() => setType(t.id)}
                  title={t.hint}
                >
                  {TYPE_ICONS[t.id]}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          <label className="field">
            <span className="field-label">Título *</span>
            <input
              className={`input-field ${errors.title ? 'has-error' : ''}`}
              type="text"
              value={title}
              maxLength={70}
              placeholder="Ej.: El muro no se coloca en el móvil"
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
              }}
              aria-invalid={Boolean(errors.title)}
            />
            {errors.title && <span className="field-error">{errors.title}</span>}
          </label>

          <label className="field">
            <span className="field-label">Descripción *</span>
            <textarea
              className={`input-field textarea ${errors.description ? 'has-error' : ''}`}
              value={description}
              maxLength={1200}
              rows={5}
              placeholder="¿Qué pasó? ¿Qué esperabas que pasara? ¿En qué variante o modo?"
              onChange={(e) => {
                setDescription(e.target.value);
                if (errors.description) setErrors((prev) => ({ ...prev, description: undefined }));
              }}
              aria-invalid={Boolean(errors.description)}
            />
            <span className="field-hint-row">
              {errors.description ? (
                <span className="field-error">{errors.description}</span>
              ) : (
                <span className="field-hint">Cuanto más detalle, más fácil es reproducirlo.</span>
              )}
              <span className="field-count">{description.length}/1200</span>
            </span>
          </label>

          <label className="field">
            <span className="field-label">Contacto (opcional)</span>
            <input
              className="input-field"
              type="text"
              value={contact}
              maxLength={80}
              placeholder="Tu nombre, Discord o correo"
              onChange={(e) => setContact(e.target.value)}
            />
          </label>

          <label className="check-row">
            <input
              type="checkbox"
              checked={includeContext}
              onChange={(e) => setIncludeContext(e.target.checked)}
            />
            <span>
              Adjuntar contexto técnico (pantalla, variante, turno, tamaño de ventana y navegador)
            </span>
          </label>

          <button type="submit" className="btn-primary btn-block" disabled={submitting}>
            <Send size={16} /> {submitting ? 'Enviando…' : 'Enviar reporte'}
          </button>
        </form>
      )}

      {reports.length > 0 && (
        <div className="report-history">
          <div className="report-history-head">
            <strong>Tus reportes recientes</strong>
            <span>{reports.length}</span>
          </div>
          <div className="report-history-list">
            {reports.slice(0, 4).map((r) => (
              <div key={r.id} className="report-history-item">
                <span className={`report-type-dot type-${r.type}`} aria-hidden="true" />
                <div className="report-history-info">
                  <div className="report-history-title">{r.title}</div>
                  <div className="report-history-meta">
                    {reportTypeLabel(r.type)} · {formatDateTime(r.createdAt)} ·{' '}
                    {r.status === 'cloud' ? 'Enviado' : 'Local'}
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn small"
                  onClick={() => void copyReport(r)}
                  title="Copiar reporte"
                  aria-label={`Copiar reporte ${r.title}`}
                >
                  <Clipboard size={14} />
                </button>
              </div>
            ))}
          </div>
          <p className="report-history-note">
            <Trash2 size={12} /> Los reportes locales se guardan solo en este navegador.
          </p>
        </div>
      )}
    </Modal>
  );
};
