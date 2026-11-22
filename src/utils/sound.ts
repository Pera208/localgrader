export type RotaryDirection = 'prev' | 'select' | 'next';
export type GradeAudioOutcome = 'perfect' | 'partial' | 'fail' | 'compile_error';

export interface RotaryTickProfile {
  clickFreqHz: number;
  q: number;
  durationSec: number;
  gainPeak: number;
}

/**
 * Single consistent tactile rotary-encoder detent click profile.
 * Subtle center-frequency nudge across prev < select < next keeps directionality
 * while maintaining identical loudness and crisp mechanical character.
 */
const ROTARY_PROFILES: Record<RotaryDirection, RotaryTickProfile> = {
  prev: { clickFreqHz: 2150, q: 1.7, durationSec: 0.02, gainPeak: 0.58 },
  select: { clickFreqHz: 2300, q: 1.7, durationSec: 0.02, gainPeak: 0.58 },
  next: { clickFreqHz: 2450, q: 1.7, durationSec: 0.02, gainPeak: 0.58 },
};

export function getRotaryTickProfile(direction: RotaryDirection = 'select'): RotaryTickProfile {
  return ROTARY_PROFILES[direction] ?? ROTARY_PROFILES.select;
}

export function classifyGradeOutcome(result: {
  compiled: boolean;
  score: number;
}): GradeAudioOutcome {
  if (!result.compiled) return 'compile_error';
  if (result.score >= 100) return 'perfect';
  if (result.score > 0) return 'partial';
  return 'fail';
}

let audioCtx: AudioContext | null = null;
let masterBus: DynamicsCompressorNode | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;

function getAudioEngine(): { ctx: AudioContext; destination: AudioNode } | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
    // Soft limiter prevents clipping when fast testcase ticks or UI clicks overlap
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

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.05));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Deterministic shaped noise for consistent, repeatable mechanical detent clicks
  let seed = 0x517cc1b7;
  for (let i = 0; i < length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const white = (seed / 0xffffffff) * 2 - 1;
    const env = Math.exp((-i / length) * 2.2);
    data[i] = white * env;
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0,
  endFreq?: number
): void {
  const engine = getAudioEngine();
  if (!engine) return;

  const { ctx, destination } = engine;
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined && endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
  }

  const attack = Math.min(0.008, durationSec * 0.25);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

function playFilteredNoiseClick(opts: {
  freqHz: number;
  q: number;
  durationSec: number;
  gainPeak: number;
  delaySec?: number;
}): void {
  const engine = getAudioEngine();
  if (!engine) return;

  const { ctx, destination } = engine;
  const now = ctx.currentTime + (opts.delaySec ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(opts.freqHz, now);
  filter.Q.setValueAtTime(opts.q, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(opts.gainPeak, now + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.durationSec);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(destination);

  src.start(now);
  src.stop(now + opts.durationSec + 0.01);
}

/**
 * Consistent, crisp, clearly audible rotary-encoder detent click for problem switching.
 * Uses only the clean filtered-click transient (no boomy secondary oscillator layer).
 */
export function playRotaryTick(direction: RotaryDirection = 'select'): void {
  const profile = getRotaryTickProfile(direction);
  playFilteredNoiseClick({
    freqHz: profile.clickFreqHz,
    q: profile.q,
    durationSec: profile.durationSec,
    gainPeak: profile.gainPeak,
  });
}

/**
 * Subtle mechanical micro-switch click for tabs, sidebar toggle, theme pick, and copy/save.
 */
export function playSwitchClick(active = true): void {
  playFilteredNoiseClick({
    freqHz: active ? 2750 : 2150,
    q: 2.0,
    durationSec: 0.016,
    gainPeak: 0.4,
  });
}

/**
 * Subtle tactile key-press + low upward ignition pulse when starting a grade run.
 */
export function playGradeStart(): void {
  // Tactile key bottom-out transient
  playFilteredNoiseClick({
    freqHz: 2050,
    q: 1.9,
    durationSec: 0.018,
    gainPeak: 0.42,
  });
  // Warm damped switch thock
  playTone(215, 0.038, 'triangle', 0.16, 0, 130);
  // Minimal rising cue signaling execution engaged
  playTone(440, 0.055, 'sine', 0.13, 0.022, 587.33);
}

/**
 * Per-testcase streaming tick during grading.
 */
export function playCaseTick(passed: boolean): void {
  if (passed) {
    playTone(740, 0.065, 'triangle', 0.24, 0);
    playTone(1480, 0.045, 'sine', 0.09, 0);
  } else {
    playTone(255, 0.08, 'triangle', 0.24, 0);
    playTone(190, 0.07, 'sine', 0.12, 0.015);
  }
}

/**
 * Minimal crisp ascending resolution for a 100/100 full score (AC).
 */
export function playPerfectAcChime(delaySec = 0.11): void {
  playTone(523.25, 0.15, 'triangle', 0.26, delaySec);
  playTone(659.25, 0.17, 'triangle', 0.27, delaySec + 0.072);
  playTone(783.99, 0.21, 'triangle', 0.28, delaySec + 0.144);
  playTone(1046.5, 0.34, 'sine', 0.3, delaySec + 0.216);
  // Subtle harmonic air on the resolving octave
  playTone(2093.0, 0.22, 'sine', 0.07, delaySec + 0.22);
}

/**
 * Minimal two-note neutral-warm cadence for a partial score (1-99/100).
 */
export function playPartialScoreTone(delaySec = 0.11): void {
  playTone(587.33, 0.14, 'triangle', 0.24, delaySec);
  playTone(493.88, 0.22, 'triangle', 0.22, delaySec + 0.095);
  playTone(987.77, 0.16, 'sine', 0.06, delaySec + 0.095);
}

/**
 * Minimal descending minor cadence for a 0/100 failed submission.
 */
export function playFailureTone(delaySec = 0.11): void {
  playTone(261.63, 0.15, 'triangle', 0.26, delaySec);
  playTone(207.65, 0.24, 'triangle', 0.25, delaySec + 0.105);
}

/**
 * Minimal muted double-knock for a compiler error (CE).
 */
export function playCompileErrorTone(delaySec = 0.04): void {
  playFilteredNoiseClick({
    freqHz: 950,
    q: 2.0,
    durationSec: 0.022,
    gainPeak: 0.26,
    delaySec,
  });
  playTone(180, 0.075, 'triangle', 0.24, delaySec, 125);
  playTone(155, 0.11, 'triangle', 0.22, delaySec + 0.095, 110);
}

/**
 * Dispatches the right minimal completion cue for any final grading outcome.
 */
export function playGradeOutcome(outcome: GradeAudioOutcome): void {
  switch (outcome) {
    case 'perfect':
      playPerfectAcChime();
      break;
    case 'partial':
      playPartialScoreTone();
      break;
    case 'compile_error':
      playCompileErrorTone();
      break;
    case 'fail':
    default:
      playFailureTone();
      break;
  }
}

/**
 * Short confirmation chime when enabling sound or clicking Test in Settings.
 */
export function playSoundPreview(): void {
  playTone(587.33, 0.12, 'triangle', 0.24, 0);
  playTone(880, 0.2, 'sine', 0.24, 0.08);
}
