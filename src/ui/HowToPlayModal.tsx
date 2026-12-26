import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Columns2,
  Crown,
  Lightbulb,
  Minus,
  MousePointerClick,
  Move as MoveIcon,
  RefreshCw,
  Shield,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { VARIANT_OPTIONS } from './gameMeta';
import { Modal } from './Modal';
import { VariantIcon } from './VariantIcon';

interface HowToPlayModalProps {
  onClose: () => void;
}

type GuideTab = 'basics' | 'walls' | 'variants' | 'controls';

const TABS: Array<{ id: GuideTab; label: string }> = [
  { id: 'basics', label: 'Básicos' },
  { id: 'walls', label: 'Muros' },
  { id: 'variants', label: 'Variantes' },
  { id: 'controls', label: 'Controles' },
];

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ onClose }) => {
  const [tab, setTab] = useState<GuideTab>('basics');

  return (
    <Modal
      title="Cómo jugar a TRAMA"
      subtitle="Reglas claras, partidas de 3 a 6 minutos"
      icon={<BookOpen size={20} />}
      onClose={onClose}
      size="lg"
      footer={
        <button type="button" className="btn-primary btn-block" onClick={onClose}>
          ¡Entendido, a jugar!
        </button>
      }
    >
      <div className="guide-tabs" role="tablist" aria-label="Secciones de la guía">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`guide-tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'basics' && (
        <div className="guide-pane">
          <div className="guide-hero">
            <Shield size={22} />
            <p>
              <strong>Objetivo:</strong> lleva tu peón desde tu base (abajo) hasta la fila del rival
              (arriba) antes que el otro jugador. Tú siempre juegas abajo y ves al rival arriba.
            </p>
          </div>

          <div className="guide-steps">
            <div className="guide-step">
              <span className="guide-step-num">1</span>
              <div>
                <strong>Mueve</strong>
                <p>
                  En tu turno toca un <span className="txt-legal">punto verde</span> para avanzar tu
                  peón una casilla en horizontal o vertical.
                </p>
              </div>
            </div>
            <div className="guide-step">
              <span className="guide-step-num">2</span>
              <div>
                <strong>Bloquea</strong>
                <p>
                  O coloca un <strong>muro</strong> de 2 casillas para desviar al rival. Cada turno
                  haces <em>una sola acción</em>: mover o poner muro.
                </p>
              </div>
            </div>
            <div className="guide-step">
              <span className="guide-step-num">3</span>
              <div>
                <strong>Llega</strong>
                <p>
                  Cruza el tablero y pisa cualquier casilla de la fila rival para ganar al instante.
                </p>
              </div>
            </div>
          </div>

          <h4 className="guide-h4">
            <MoveIcon size={16} /> Saltos sobre el rival
          </h4>
          <div className="guide-callout-grid">
            <div className="guide-callout">
              <strong>Salto recto</strong>
              <p>
                Si el peón rival está justo delante de ti y la casilla de atrás está libre, puedes
                saltarlo y caer detrás.
              </p>
            </div>
            <div className="guide-callout">
              <strong>Salto diagonal</strong>
              <p>
                Si hay un muro (o el borde del tablero) detrás del rival, puedes saltar en diagonal
                a cualquiera de las dos casillas libres.
              </p>
            </div>
          </div>

          <h4 className="guide-h4">
            <Lightbulb size={16} /> Consejos rápidos
          </h4>
          <ul className="guide-list">
            <li>No gastes todos tus muros al principio: guarda algunos para el final.</li>
            <li>Controlar la columna central (E) suele darte la ruta más corta.</li>
            <li>
              Si el rival está cerca de tu meta, un muro a tiempo vale más que avanzar un paso.
            </li>
            <li>El reloj corre en tu turno: piensa rápido, pero no regales tu tiempo.</li>
          </ul>
        </div>
      )}

      {tab === 'walls' && (
        <div className="guide-pane">
          <div className="guide-hero">
            <Shield size={22} />
            <p>
              Los muros son tu arma defensiva. Ocupan <strong>2 casillas</strong> y se colocan sobre
              las líneas entre casillas, en horizontal o en vertical.
            </p>
          </div>

          <ul className="guide-rules">
            <li>
              <span className="rule-ok">
                <Check size={15} />
              </span>
              <div>
                <strong>Muros limitados:</strong> en Clásico tienes 10. Los puntos del marcador
                muestran cuántos te quedan.
              </div>
            </li>
            <li>
              <span className="rule-no">
                <X size={15} />
              </span>
              <div>
                <strong>Sin solaparse ni cruzarse:</strong> dos muros no pueden compartir casilla ni
                cortarse en una esquina.
              </div>
            </li>
            <li>
              <span className="rule-no">
                <X size={15} />
              </span>
              <div>
                <strong>Regla anti-encierro:</strong> no puedes colocar un muro que deje a cualquier
                jugador sin camino posible hacia su meta.
              </div>
            </li>
            <li>
              <span className="rule-ok">
                <Check size={15} />
              </span>
              <div>
                <strong>Vista previa:</strong> si el muro es legal se verá en{' '}
                <span className="txt-legal">verde</span>; si es ilegal, en{' '}
                <span className="txt-illegal">rojo</span> con el motivo.
              </div>
            </li>
          </ul>

          <div className="guide-tip">
            <Lightbulb size={17} />
            <p>
              Los muros no bloquean los saltos: si encierras al rival contra un muro, puede saltar en
              diagonal por encima de ti. ¡Úsalos para canalizar, no solo para bloquear!
            </p>
          </div>
        </div>
      )}

      {tab === 'variants' && (
        <div className="guide-pane">
          <p className="guide-lead">
            Elige una variante en la pantalla de inicio. Todas usan el mismo tablero 9×9 y las
            mismas reglas de movimiento y muros.
          </p>
          <div className="guide-variants">
            {VARIANT_OPTIONS.map((v) => (
              <div key={v.id} className="guide-variant">
                <div className="guide-variant-icon" style={{ color: v.accent }}>
                  <VariantIcon variant={v.icon} size={18} />
                </div>
                <div>
                  <div className="guide-variant-head">
                    <strong>{v.label}</strong>
                    <span className="meta-chip">{v.tagline}</span>
                  </div>
                  <p>{v.howTo}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'controls' && (
        <div className="guide-pane">
          <div className="guide-control-grid">
            <div className="guide-control-card">
              <div className="guide-control-head">
                <Smartphone size={18} />
                <strong>En el móvil (táctil)</strong>
              </div>
              <ul className="guide-list">
                <li>
                  <strong>Mover:</strong> toca un punto verde y el peón se mueve al instante.
                </li>
                <li>
                  <strong>Muros:</strong> toca un hueco entre casillas (o cambia a{' '}
                  <span className="inline-chip">
                    <Minus size={11} /> Muro H
                  </span>{' '}
                  /{' '}
                  <span className="inline-chip">
                    <Columns2 size={11} /> Muro V
                  </span>{' '}
                  y toca cualquier casilla).
                </li>
                <li>
                  El muro aparece en <span className="txt-legal">vista previa</span>. Pulsa{' '}
                  <span className="inline-chip">
                    <RefreshCw size={11} /> Girar
                  </span>{' '}
                  para cambiarlo de orientación,{' '}
                  <span className="inline-chip">
                    <Check size={11} /> Colocar
                  </span>{' '}
                  para confirmar o <strong>Cancelar</strong>. Tocar dos veces el mismo hueco también
                  confirma.
                </li>
                <li>
                  <strong>Modo Auto</strong> sirve para todo; <strong>Peón</strong>,{' '}
                  <strong>Muro H</strong> y <strong>Muro V</strong> te dan control preciso.
                </li>
              </ul>
            </div>
            <div className="guide-control-card">
              <div className="guide-control-head">
                <MousePointerClick size={18} />
                <strong>En PC (ratón y teclado)</strong>
              </div>
              <ul className="guide-list">
                <li>
                  <strong>Mover:</strong> haz clic en un punto verde.
                </li>
                <li>
                  <strong>Muros:</strong> pasa el ratón para previsualizar y haz clic para colocar.
                </li>
                <li>
                  También puedes elegir <strong>Muro H</strong> o <strong>Muro V</strong> y hacer
                  clic en cualquier casilla de la columna o fila que quieras cortar.
                </li>
                <li>
                  <strong>Teclado:</strong> Tab para recorrer las casillas y Enter para moverte o
                  colocar muros en modo Muro.
                </li>
              </ul>
            </div>
          </div>

          <div className="guide-tip">
            <Sparkles size={17} />
            <p>
              Puedes cambiar de modo en cualquier momento desde la barra inferior de la partida. El
              botón <strong>?</strong> abre esta guía sin perder tu partida (el reloj se pausa).
            </p>
          </div>
          <div className="guide-tip">
            <Crown size={17} />
            <p>
              ¿Algo no funciona o tienes una idea? Usa el botón de <strong>bug</strong> en la barra
              inferior o el enlace «Reportar bug» del inicio.
            </p>
          </div>
        </div>
      )}
    </Modal>
  );
};
