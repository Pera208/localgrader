import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatRemoteScoreLabel,
  getDefaultSelectedCodes,
  getFailedResultCodes,
  groupPreviewItems,
  isSafeOfficialUrl,
  selectionIncludesAlreadyPerfect,
} from './syncHelpers';
import type { OfficialSyncPreviewItem, OfficialSyncPreviewResponse } from '../types/grader';

const SAMPLE_ITEMS: OfficialSyncPreviewItem[] = [
  {
    problemId: 'a62_q1a_recur',
    code: 'a62_q1a_recur',
    title: 'Recur Matrix',
    numericId: '1502',
    filename: 'main.cpp',
    localScore: 100,
    remoteScore: 0,
    remoteTries: 0,
    action: 'submit',
    reason: 'Not yet solved on official grader',
  },
  {
    problemId: 'd58_q3_list_replace',
    code: 'd58_q3_list_replace',
    title: 'List Replace',
    numericId: '1467',
    filename: 'replace.h',
    localScore: 100,
    remoteScore: 60,
    remoteTries: 1,
    action: 'submit',
    reason: 'Official score is 60/100',
  },
  {
    problemId: 'd58_q3_unary',
    code: 'd58_q3_unary',
    title: 'Count Unary',
    numericId: '1475',
    filename: 'student.h',
    localScore: 100,
    remoteScore: 100,
    remoteTries: 2,
    action: 'already_perfect',
    reason: 'Already 100/100 on official grader',
  },
  {
    problemId: 'mock_exam_1',
    code: 'mock_exam_1',
    title: 'Mock Exam',
    filename: 'main.cpp',
    localScore: 100,
    remoteScore: null,
    remoteTries: 0,
    action: 'not_hosted',
    reason: 'Not hosted on official CEDT grader',
  },
];

const SAMPLE_PREVIEW: OfficialSyncPreviewResponse = {
  graderHost: 'cedt-grader.nattee.net',
  totalLocalSolved: 4,
  toSubmitCount: 2,
  alreadyPerfectCount: 1,
  notHostedCount: 1,
  missingFileCount: 0,
  remoteOnlySolvedCodes: ['da66_m1_line_monopoly'],
  items: SAMPLE_ITEMS,
};

test('groupPreviewItems separates ready-to-submit, already 100/100, and other skipped items', () => {
  const grouped = groupPreviewItems(SAMPLE_ITEMS);
  assert.deepEqual(
    grouped.toSubmit.map((i) => i.code),
    ['a62_q1a_recur', 'd58_q3_list_replace']
  );
  assert.deepEqual(
    grouped.alreadyPerfect.map((i) => i.code),
    ['d58_q3_unary']
  );
  assert.deepEqual(
    grouped.otherSkipped.map((i) => i.code),
    ['mock_exam_1']
  );
});

test('getDefaultSelectedCodes selects only problems not yet 100/100', () => {
  assert.deepEqual(getDefaultSelectedCodes(SAMPLE_PREVIEW), [
    'a62_q1a_recur',
    'd58_q3_list_replace',
  ]);
});

test('selectionIncludesAlreadyPerfect detects force-resubmit selections accurately', () => {
  assert.equal(
    selectionIncludesAlreadyPerfect(SAMPLE_PREVIEW, new Set(['a62_q1a_recur'])),
    false
  );
  assert.equal(
    selectionIncludesAlreadyPerfect(SAMPLE_PREVIEW, new Set(['a62_q1a_recur', 'd58_q3_unary'])),
    true
  );
});

test('formatRemoteScoreLabel formats not-submitted, partial, perfect, and unhosted items', () => {
  assert.equal(formatRemoteScoreLabel(SAMPLE_ITEMS[0]), 'Not submitted');
  assert.equal(formatRemoteScoreLabel(SAMPLE_ITEMS[1]), '60/100');
  assert.equal(formatRemoteScoreLabel(SAMPLE_ITEMS[2]), '100/100');
  assert.equal(formatRemoteScoreLabel(SAMPLE_ITEMS[3]), 'Not hosted');
});

test('getFailedResultCodes extracts failed codes for one-click retry', () => {
  const failed = getFailedResultCodes([
    { problemId: 'p1', filename: 'main.cpp', status: 'synced' },
    { problemId: 'p2', filename: 'student.h', status: 'failed', message: 'HTTP 500' },
    { problemId: 'p3', filename: 'main.cpp', status: 'skipped', skipReason: 'already_perfect' },
  ]);
  assert.deepEqual(failed, ['p2']);
});

test('isSafeOfficialUrl allows only https URLs', () => {
  assert.equal(isSafeOfficialUrl('https://cedt-grader.nattee.net/submissions/123'), true);
  assert.equal(isSafeOfficialUrl('javascript:alert(1)'), false);
  assert.equal(isSafeOfficialUrl('http://cedt-grader.nattee.net/submissions/123'), false);
  assert.equal(isSafeOfficialUrl(undefined), false);
});
