/**
 * Sintetizador de efectos de sonido con Web Audio API (sin archivos externos).
 */

let audioCtx: AudioContext | null = null;
let soundEnabled = true;

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

function getContext(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, type: OscillatorType, gainVal: number, delay = 0): void {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Sonido suave al mover un peón. */
export function playMoveSound(): void {
  playTone(420, 0.09, 'sine', 0.14);
  playTone(560, 0.08, 'triangle', 0.08, 0.03);
}

/** Sonido seco de madera/piedra al colocar un muro. */
export function playWallSound(): void {
  playTone(190, 0.11, 'triangle', 0.22);
  playTone(130, 0.12, 'sine', 0.15, 0.02);
}

/** Sonido breve de jugada inválida. */
export function playErrorSound(): void {
  playTone(160, 0.12, 'sawtooth', 0.08);
}

/** Fanfarria ascendente al ganar la partida. */
export function playWinSound(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n, 0.24, 'triangle', 0.14, idx * 0.09);
  });
}

/** Emote rítmico propio estilo "¡Je, je, je, ja!" en 4 golpes. */
export function playLaughEmoteSound(): void {
  const laughNotes = [
    { freq: 520, delay: 0, dur: 0.09 },
    { freq: 580, delay: 0.11, dur: 0.09 },
    { freq: 520, delay: 0.22, dur: 0.09 },
    { freq: 680, delay: 0.33, dur: 0.22 },
  ];
  laughNotes.forEach((n) => {
    playTone(n.freq, n.dur, 'triangle', 0.16, n.delay);
  });
}
