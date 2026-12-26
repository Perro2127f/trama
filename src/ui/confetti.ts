/**
 * Animaciones de celebración en canvas para efectos de la Tienda TRAMA:
 * - effect_classic: Confeti multicolor
 * - effect_gold: Lluvia dorada brillante (monedas/lingotes/destellos)
 * - effect_neon: Onda índigo / neón eléctrica
 */

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  shape: 'rect' | 'circle' | 'diamond';
}

const PALETTES: Record<string, string[]> = {
  effect_classic: ['#f59e0b', '#10b981', '#6366f1', '#ec4899', '#38bdf8', '#fde047'],
  effect_gold: ['#fef08a', '#facc15', '#fbbf24', '#f59e0b', '#fffbeb', '#d97706'],
  effect_neon: ['#818cf8', '#22d3ee', '#e879f9', '#34d399', '#60a5fa'],
};

export function launchConfetti(effectId = 'effect_classic', durationMs = 3400): () => void {
  if (typeof document === 'undefined') return () => {};

  const colors = PALETTES[effectId] ?? PALETTES.effect_classic;
  const isGold = effectId === 'effect_gold';
  const isNeon = effectId === 'effect_neon';

  const canvas = document.createElement('canvas');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  canvas.style.display = 'block';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '99999';
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return () => {};
  }

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const count = isGold ? 180 : isNeon ? 160 : 130;
  const particles: Particle[] = Array.from({ length: count }, () => ({
    x: isNeon ? canvas.width / 2 + (Math.random() - 0.5) * 140 : Math.random() * canvas.width,
    y: isNeon ? canvas.height * 0.45 : -20 - Math.random() * canvas.height * 0.5,
    vx: isNeon ? (Math.random() - 0.5) * 16 : (Math.random() - 0.5) * 5.5,
    vy: isNeon ? -Math.random() * 14 - 2 : 3.2 + Math.random() * 6,
    size: isGold ? 8 + Math.random() * 8 : 6 + Math.random() * 6,
    color: colors[Math.floor(Math.random() * colors.length)],
    rotation: Math.random() * Math.PI * 2,
    vRot: (Math.random() - 0.5) * 0.25,
    shape: isGold ? (Math.random() > 0.45 ? 'circle' : 'diamond') : isNeon ? 'diamond' : 'rect',
  }));

  const start = performance.now();
  let rafId = 0;

  const frame = (now: number) => {
    const elapsed = now - start;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Destello suave inicial para lluvia dorada / onda índigo
    if (elapsed < 450 && (isGold || isNeon)) {
      const flashAlpha = (1 - elapsed / 450) * 0.22;
      ctx.fillStyle = isGold ? `rgba(250, 204, 21, ${flashAlpha})` : `rgba(99, 102, 241, ${flashAlpha})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    const alpha = elapsed > durationMs - 700 ? Math.max(0, (durationMs - elapsed) / 700) : 1;
    ctx.globalAlpha = alpha;

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += isNeon ? 0.22 : 0.09;
      p.rotation += p.vRot;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (isGold || isNeon) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
      }

      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size / 2);
        ctx.lineTo(p.size / 2, 0);
        ctx.lineTo(0, p.size / 2);
        ctx.lineTo(-p.size / 2, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      }

      ctx.restore();
    }

    if (elapsed < durationMs) {
      rafId = requestAnimationFrame(frame);
    } else {
      canvas.remove();
    }
  };

  rafId = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(rafId);
    canvas.remove();
  };
}

/** Efecto de lluvia fría/oscura cuando el jugador pierde la partida. */
export function launchLossRain(durationMs = 3000): () => void {
  if (typeof document === 'undefined') return () => {};

  const canvas = document.createElement('canvas');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  canvas.style.display = 'block';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '99998';
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return () => {};
  }

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const drops = Array.from({ length: 140 }, () => ({
    x: Math.random() * canvas.width,
    y: -Math.random() * canvas.height,
    len: 14 + Math.random() * 18,
    vy: 9 + Math.random() * 7,
    alpha: 0.35 + Math.random() * 0.45,
  }));

  const start = performance.now();
  let rafId = 0;

  const frame = (now: number) => {
    const elapsed = now - start;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const fade = elapsed > durationMs - 600 ? Math.max(0, (durationMs - elapsed) / 600) : 1;
    ctx.lineWidth = 2;

    for (const d of drops) {
      d.y += d.vy;
      if (d.y > canvas.height) {
        d.y = -20;
        d.x = Math.random() * canvas.width;
      }
      ctx.strokeStyle = `rgba(148, 163, 184, ${d.alpha * fade})`;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 2, d.y + d.len);
      ctx.stroke();
    }

    if (elapsed < durationMs) {
      rafId = requestAnimationFrame(frame);
    } else {
      canvas.remove();
    }
  };

  rafId = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(rafId);
    canvas.remove();
  };
}
