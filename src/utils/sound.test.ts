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
} from './sound';

test('classifyGradeOutcome distinguishes perfect, partial, fail, and compile error', () => {
  assert.equal(classifyGradeOutcome({ compiled: true, score: 100 }), 'perfect');
  assert.equal(classifyGradeOutcome({ compiled: true, score: 70 }), 'partial');
  assert.equal(classifyGradeOutcome({ compiled: true, score: 1 }), 'partial');
  assert.equal(classifyGradeOutcome({ compiled: true, score: 0 }), 'fail');
  assert.equal(classifyGradeOutcome({ compiled: false, score: 0 }), 'compile_error');
  assert.equal(classifyGradeOutcome({ compiled: false, score: 100 }), 'compile_error');
});

test('getRotaryTickProfile maintains consistent gain/duration with gentle directional pitch', () => {
  const prev = getRotaryTickProfile('prev');
  const select = getRotaryTickProfile('select');
  const next = getRotaryTickProfile('next');

  assert.ok(prev.clickFreqHz < select.clickFreqHz);
  assert.ok(select.clickFreqHz < next.clickFreqHz);
  assert.equal(prev.gainPeak, select.gainPeak);
  assert.equal(select.gainPeak, next.gainPeak);
  assert.ok(select.gainPeak >= 0.45);
  assert.equal(prev.durationSec, next.durationSec);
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
