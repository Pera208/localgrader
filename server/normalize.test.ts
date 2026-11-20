import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateScore,
  computeSideBySideDiff,
  formatVerdictString,
  normalizeOutput,
  outputsMatch,
  parseCompileError,
} from './normalize';

test('normalizeOutput handles CRLF, trailing spaces, and trailing blank lines', () => {
  const raw = '2 10 3 4   \r\n5 6\t \r\n\r\n\n';
  assert.equal(normalizeOutput(raw), '2 10 3 4\n5 6');
});

test('outputsMatch treats trailing whitespace and CRLF as equivalent', () => {
  assert.equal(outputsMatch('2 10 3 4 \n', '2 10 3 4\r\n\r\n'), true);
  assert.equal(outputsMatch('2 10 3 4', '2 10 3 5'), false);
});

test('outputsMatch validates 2048-byte scraped preview prefixes accurately', () => {
  const full = Array.from({ length: 120 }, (_, i) => `Size = ${i + 1} unary_count = ${i % 5}`).join('\n') + '\n';
  const expected2048 = Buffer.from(full, 'utf-8').subarray(0, 2048).toString('utf-8');
  assert.equal(Buffer.byteLength(expected2048, 'utf-8'), 2048);
  assert.equal(outputsMatch(expected2048, full), true);
  assert.equal(outputsMatch(expected2048, full.replace('unary_count = 1', 'unary_count = 9')), false);
});

test('computeSideBySideDiff identifies equal, changed, added, and removed lines', () => {
  const diff = computeSideBySideDiff('alpha\nbeta\ngamma\n', 'alpha\nBETA\n');
  assert.equal(diff.totalLines, 3);
  assert.equal(diff.mismatchCount, 2);
  assert.equal(diff.lines[0].status, 'equal');
  assert.equal(diff.lines[1].status, 'changed');
  assert.equal(diff.lines[2].status, 'removed');
  assert.equal(diff.lines[2].actual, null);
});

test('parseCompileError extracts primary student header file, line, column, and message', () => {
  const stderr = [
    "In file included from main.cpp:4:",
    "student.h: In member function 'size_t CP::map_bst<KeyT, MappedT, CompareT>::count_unary()':",
    "student.h:14:12: error: 'unknown_var' was not declared in this scope",
    "   14 |     return unknown_var;",
    "      |            ^~~~~~~~~~~",
    "main.cpp:8:5: warning: unused variable 'x' [-Wunused-variable]",
  ].join('\n');

  const parsed = parseCompileError(stderr);
  assert.equal(parsed.file, 'student.h');
  assert.equal(parsed.line, 14);
  assert.equal(parsed.column, 12);
  assert.equal(parsed.message, "'unknown_var' was not declared in this scope");
  assert.equal(parsed.warningCount, 1);
});

test('formatVerdictString and calculateScore produce Cafe Grader format', () => {
  assert.equal(formatVerdictString(['P', 'P', '-', 'T', 'P']), '[ P P - T P ]');
  assert.equal(calculateScore(8, 10), 80);
  assert.equal(calculateScore(13, 13), 100);
  assert.equal(calculateScore(0, 0), 0);
});
