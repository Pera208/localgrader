import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTerminalStampFrames } from './terminalStamp';

test('buildTerminalStampFrames scrambles through 3-4 glyphs before locking to target', () => {
  const target = '10/10 passed';
  const frames = buildTerminalStampFrames(target, 4, 42);

  // First frame is fully unlocked and scrambled (length preserved)
  assert.equal(frames[0].locked, false);
  assert.equal(frames[0].lockedCount, 0);
  assert.equal(frames[0].text.length, target.length);
  assert.notEqual(frames[0].text, target);

  // Spaces are always preserved so layout width never shifts
  for (const frame of frames) {
    assert.equal(frame.text.length, target.length);
    assert.equal(frame.text[5], ' ');
  }

  // Final frame is locked cleanly into exact target string
  const last = frames[frames.length - 1];
  assert.equal(last.locked, true);
  assert.equal(last.lockedCount, target.length);
  assert.equal(last.text, target);

  // Locked prefix grows monotonically across frames
  for (let i = 1; i < frames.length; i++) {
    assert.ok(frames[i].lockedCount >= frames[i - 1].lockedCount);
  }
});

test('buildTerminalStampFrames handles empty target safely', () => {
  const frames = buildTerminalStampFrames('');
  assert.equal(frames.length, 1);
  assert.equal(frames[0].locked, true);
  assert.equal(frames[0].text, '');
});
