import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGradeOutcome,
  getRotaryTickProfile,
  playCaseTick,
  playCompileErrorTone,
  playFailureTone,
  playGradeOutcome,
  playGradeStart,
  playPartialScoreTone,
  playPerfectAcChime,
  playRotaryTick,
  playSoundPreview,
  playSwitchClick,
  synthesizeRotaryClickSamples,
} from './sound';

test('classifyGradeOutcome distinguishes perfect, partial, fail, and compile error', () => {
  assert.equal(classifyGradeOutcome({ compiled: true, score: 100 }), 'perfect');
  assert.equal(classifyGradeOutcome({ compiled: true, score: 70 }), 'partial');
  assert.equal(classifyGradeOutcome({ compiled: true, score: 1 }), 'partial');
  assert.equal(classifyGradeOutcome({ compiled: true, score: 0 }), 'fail');
  assert.equal(classifyGradeOutcome({ compiled: false, score: 0 }), 'compile_error');
  assert.equal(classifyGradeOutcome({ compiled: false, score: 100 }), 'compile_error');
});

test('getRotaryTickProfile uses identical gain with subtle directional playbackRate', () => {
  const prev = getRotaryTickProfile('prev');
  const select = getRotaryTickProfile('select');
  const next = getRotaryTickProfile('next');

  assert.equal(prev.gain, select.gain);
  assert.equal(select.gain, next.gain);
  assert.ok(select.gain >= 0.65 && select.gain <= 0.85);
  assert.ok(prev.playbackRate < select.playbackRate);
  assert.ok(select.playbackRate < next.playbackRate);
});

test('synthesizeRotaryClickSamples produces a zero-endpoint, normalized, clearly audible click', () => {
  const samples = synthesizeRotaryClickSamples(48000);
  assert.ok(samples.length >= 900 && samples.length <= 1500);
  assert.equal(samples[0], 0);
  assert.equal(samples[samples.length - 1], 0);

  let maxAbs = 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    assert.ok(Number.isFinite(v));
    const a = Math.abs(v);
    if (a > maxAbs) maxAbs = a;
    sumSq += v * v;
  }
  const rms = Math.sqrt(sumSq / samples.length);

  // Peak normalized cleanly below 1.0 (no clipping) and high enough RMS to be clearly audible
  assert.ok(maxAbs >= 0.95 && maxAbs <= 0.99, `expected peak ~0.98, got ${maxAbs}`);
  assert.ok(rms >= 0.14, `expected clearly audible RMS >= 0.14, got ${rms}`);

  // Deterministic across calls
  const second = synthesizeRotaryClickSamples(48000);
  assert.deepEqual(samples, second);
});

test('all Web Audio helpers no-op safely in non-browser environments', () => {
  assert.doesNotThrow(() => {
    playRotaryTick('prev');
    playRotaryTick('select');
    playRotaryTick('next');
    playSwitchClick(true);
    playSwitchClick(false);
    playGradeStart();
    playCaseTick(true);
    playCaseTick(false);
    playPerfectAcChime();
    playPartialScoreTone();
    playFailureTone();
    playCompileErrorTone();
    playGradeOutcome('perfect');
    playGradeOutcome('partial');
    playGradeOutcome('fail');
    playGradeOutcome('compile_error');
    playSoundPreview();
  });
});
