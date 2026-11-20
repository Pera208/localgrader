import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatMemory,
  formatTimeMs,
  formatTimeSec,
  highlightLineDiffSegments,
  tokenizeCppLine,
} from './format';

test('time and memory formatters use consistent tabular units', () => {
  assert.equal(formatTimeSec(280), '0.28s');
  assert.equal(formatTimeMs(14.6), '15 ms');
  assert.equal(formatTimeMs(1250), '1.25s');
  assert.equal(formatMemory(512), '512 KB');
  assert.equal(formatMemory(4096), '4.0 MB');
  assert.equal(formatMemory(0), '—');
});

test('tokenizeCppLine classifies keywords, types, strings, numbers, and comments', () => {
  const tokens = tokenizeCppLine('return size_t(42); // answer');
  assert.equal(tokens.find((t) => t.value === 'return')?.type, 'keyword');
  assert.equal(tokens.find((t) => t.value === 'size_t')?.type, 'type');
  assert.equal(tokens.find((t) => t.value === '42')?.type, 'number');
  assert.equal(tokens.find((t) => t.value.includes('// answer'))?.type, 'comment');
});

test('highlightLineDiffSegments isolates differing middle span cleanly', () => {
  const { prefixLen, suffixLen } = highlightLineDiffSegments('2 10 3 4', '2 99 3 4');
  assert.equal(prefixLen, 2);
  assert.equal(suffixLen, 4);
});
