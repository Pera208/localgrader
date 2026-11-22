export type RotaryDirection = 'prev' | 'select' | 'next';
export type GradeAudioOutcome = 'perfect' | 'partial' | 'fail' | 'compile_error';

export interface RotaryTickProfile {
  playbackRate: number;
  gain: number;
}

/**
 * Single consistent tactile rotary-encoder detent click profile.
 * Uses one pre-baked, peak-normalized PCM click impulse with identical gain
 * and a tiny playback-rate nuance across prev < select < next.
 */
const ROTARY_PROFILES: Record<RotaryDirection, RotaryTickProfile> = {
  prev: { playbackRate: 0.96, gain: 0.72 },
  select: { playbackRate: 1.0, gain: 0.72 },
  next: { playbackRate: 1.04, gain: 0.72 },
};

// Small lookahead prevents Web Audio render-quantum races (which otherwise cause
// inconsistent loud step-pops vs quiet attenuated ramps when scheduling at t=0).
const SAFE_LOOKAHEAD_SEC = 0.008;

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

/**
 * Synthesizes a deterministic, peak-normalized 24ms soft rotary-encoder detent click.
 * Pre-baking the filtered click + gentle damped woody transient directly into PCM
 * guarantees 100% identical volume and texture on every single click with zero DC pops.
 */
export function synthesizeRotaryClickSamples(sampleRate: number): Float32Array {
  const durationSec = 0.024;
  const length = Math.max(32, Math.floor(sampleRate * durationSec));
  const raw = new Float32Array(length);

  // Offline 2-pole bandpass filter (fc = 1850 Hz, Q = 1.55) over deterministic noise
  const fc = 1850;
  const q = 1.55;
  const w0 = (2 * Math.PI * fc) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const b0 = alpha;
  const b2 = -alpha;
  const a0 = 1 + alpha;
  const a1 = -2 * Math.cos(w0);
  const a2 = 1 - alpha;

  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  let seed = 0x517cc1b7;
  let phase = 0;

  const attackSamples = Math.max(4, Math.floor(sampleRate * 0.0014));
  const releaseTailSamples = Math.max(8, Math.floor(sampleRate * 0.003));

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;

    // Deterministic white noise input
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x0 = (seed / 0xffffffff) * 2 - 1;

    // Bandpass-filtered tactile click texture
    const y0 = (b0 * x0 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;

    // Subtle damped mechanical-housing resonance (starts at phase 0, decays in ~8ms)
    const instFreq = 1120 * Math.exp(-t * 95) + 420;
    phase += (2 * Math.PI * instFreq) / sampleRate;
    const body = Math.sin(phase) * Math.exp(-t * 210);

    // Overall crisp detent envelope: smooth 1.4ms raised-cosine attack + clean decay
    const attack =
      i < attackSamples ? 0.5 - 0.5 * Math.cos((Math.PI * i) / attackSamples) : 1;
    const decay = Math.exp(-t * 145);
    const tailFade =
      i >= length - releaseTailSamples
        ? Math.max(0, (length - 1 - i) / releaseTailSamples)
        : 1;

    raw[i] = (y0 * 1.45 + body * 0.32) * attack * decay * tailFade;
  }

  // Exact zero endpoints prevent any sample discontinuity click
  raw[0] = 0;
  raw[length - 1] = 0;

  // Normalize to peak = 0.98 for consistent, clearly audible playback without clipping
  let maxAbs = 0;
  for (let i = 0; i < length; i++) {
    const a = Math.abs(raw[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs > 0) {
    const scale = 0.98 / maxAbs;
    for (let i = 0; i < length; i++) {
      raw[i] *= scale;
    }
  }

  return raw;
}

let audioCtx: AudioContext | null = null;
let masterBus: DynamicsCompressorNode | null = null;
let cachedRotaryBuffer: AudioBuffer | null = null;

function getAudioEngine(): { ctx: AudioContext; destination: AudioNode } | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
    // Soft limiter prevents clipping when fast testcase ticks or chords overlap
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

function getRotaryClickBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedRotaryBuffer && cachedRotaryBuffer.sampleRate === ctx.sampleRate) {
    return cachedRotaryBuffer;
  }
  const samples = synthesizeRotaryClickSamples(ctx.sampleRate);
  const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
  buffer.getChannelData(0).set(samples);
  cachedRotaryBuffer = buffer;
  return buffer;
}

function playPrebakedClick(gainValue: number, playbackRate: number, delaySec = 0): void {
  const engine = getAudioEngine();
  if (!engine) return;

  const { ctx } = engine;
  const startAt = ctx.currentTime + SAFE_LOOKAHEAD_SEC + delaySec;

  const src = ctx.createBufferSource();
  src.buffer = getRotaryClickBuffer(ctx);
  src.playbackRate.setValueAtTime(playbackRate, startAt);

  // Bypass the dynamics compressor for pre-normalized clicks (< 0.75 peak) so
  // compressor attack/release state never causes inconsistent loudness between clicks.
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, startAt);

  src.connect(gain);
  gain.connect(ctx.destination);

  src.start(startAt);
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
  const now = ctx.currentTime + SAFE_LOOKAHEAD_SEC + delaySec;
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

/**
 * Consistent, crisp, clearly audible soft rotary-encoder detent click for problem switching.
 */
export function playRotaryTick(direction: RotaryDirection = 'select'): void {
  const profile = getRotaryTickProfile(direction);
  playPrebakedClick(profile.gain, profile.playbackRate, 0);
}

/**
 * Subtle mechanical micro-switch click for tabs, sidebar toggle, theme pick, and copy/save.
 */
export function playSwitchClick(active = true): void {
  playPrebakedClick(0.48, active ? 1.08 : 0.94, 0);
}

/**
 * Subtle tactile key-press + low upward ignition pulse when starting a grade run.
 */
export function playGradeStart(): void {
  playPrebakedClick(0.55, 0.9, 0);
  playTone(215, 0.038, 'triangle', 0.16, 0, 130);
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
  playPrebakedClick(0.45, 0.65, delaySec);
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
