let audioCtx: AudioContext | null = null;
let masterBus: DynamicsCompressorNode | null = null;

function getAudioEngine(): { ctx: AudioContext; destination: AudioNode } | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
    // Soft limiter prevents clipping when fast testcase ticks overlap
    masterBus = audioCtx.createDynamicsCompressor();
    masterBus.threshold.setValueAtTime(-10, audioCtx.currentTime);
    masterBus.knee.setValueAtTime(12, audioCtx.currentTime);
    masterBus.ratio.setValueAtTime(6, audioCtx.currentTime);
    masterBus.attack.setValueAtTime(0.003, audioCtx.currentTime);
    masterBus.release.setValueAtTime(0.12, audioCtx.currentTime);
    masterBus.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return { ctx: audioCtx, destination: masterBus ?? audioCtx.destination };
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0
): void {
  const engine = getAudioEngine();
  if (!engine) return;

  const { ctx, destination } = engine;
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playCaseTick(passed: boolean): void {
  if (passed) {
    playTone(740, 0.065, 'triangle', 0.24, 0);
    playTone(1480, 0.045, 'sine', 0.09, 0);
  } else {
    playTone(255, 0.08, 'triangle', 0.24, 0);
    playTone(190, 0.07, 'sine', 0.12, 0.015);
  }
}

export function playPerfectAcChime(): void {
  // Crisp, warm C5 -> E5 -> G5 -> C6 arpeggio
  playTone(523.25, 0.16, 'triangle', 0.26, 0);
  playTone(659.25, 0.18, 'triangle', 0.27, 0.075);
  playTone(783.99, 0.22, 'triangle', 0.28, 0.15);
  playTone(1046.5, 0.34, 'sine', 0.3, 0.225);
}

export function playFailureTone(): void {
  // Clear descending two-tone cadence
  playTone(261.63, 0.15, 'triangle', 0.26, 0);
  playTone(207.65, 0.22, 'triangle', 0.24, 0.1);
}

export function playSoundPreview(): void {
  // Short, pleasant preview chime used when testing/enabling sound in Settings
  playTone(587.33, 0.12, 'triangle', 0.24, 0);
  playTone(880, 0.2, 'sine', 0.24, 0.08);
}
