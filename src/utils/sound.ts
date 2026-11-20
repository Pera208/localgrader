let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0
): void {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playCaseTick(passed: boolean): void {
  playTone(passed ? 680 : 280, 0.045, 'triangle', 0.028);
}

export function playPerfectAcChime(): void {
  // Subtle warm C5 -> E5 -> G5 arpeggio
  playTone(523.25, 0.14, 'sine', 0.045, 0);
  playTone(659.25, 0.16, 'sine', 0.045, 0.07);
  playTone(783.99, 0.24, 'sine', 0.05, 0.14);
}

export function playFailureTone(): void {
  playTone(220, 0.12, 'triangle', 0.035, 0);
  playTone(185, 0.16, 'triangle', 0.03, 0.08);
}
