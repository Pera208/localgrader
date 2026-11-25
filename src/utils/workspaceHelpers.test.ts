import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areAllGroupsCollapsed,
  buildDefaultCollapsedGroups,
  buildTopicScopeCatalog,
  computeRuntimeBarHeightPct,
  filterProblems,
  findFirstFailedCase,
  formatGroupLabel,
  getAdjacentProblemIds,
  getCursorLineCol,
  getDifficultyLabel,
  getProblemTrack,
  matchesTopicScope,
  setAllGroupsCollapsed,
} from './workspaceHelpers';
import type { ProblemSummary, TestcaseResult } from '../types/grader';

const sampleProblems: ProblemSummary[] = [
  {
    id: 'd58_q3_list_replace',
    code: 'd58_q3_list_replace',
    title: 'List Replace',
    group: '11 Nov',
    groupIndex: 0,
    tag: '11 Nov · บ่าย',
    difficulty: 2,
    archetype: 'STUDENT_HEADER',
    testcaseCount: 10,
    hasStatement: true,
    hasAttachmentZip: true,
    timeLimitSec: 1,
    memoryLimitMb: 512,
    starterFilename: 'replace.h',
    status: 'solved',
    bestScore: 100,
    lastScore: 100,
    lastVerdictString: '[ P P ]',
    lastTotalTimeMs: 20,
    lastGradedAt: null,
  },
  {
    id: 'd58_q3_unary',
    code: 'd58_q3_unary',
    title: 'Count Unary',
    group: '12 Nov',
    groupIndex: 1,
    tag: '12 Nov · การบ้าน',
    difficulty: 1,
    archetype: 'STUDENT_HEADER',
    testcaseCount: 10,
    hasStatement: true,
    hasAttachmentZip: true,
    timeLimitSec: 1,
    memoryLimitMb: 512,
    starterFilename: 'student.h',
    status: 'unsolved',
    bestScore: null,
    lastScore: null,
    lastVerdictString: null,
    lastTotalTimeMs: null,
    lastGradedAt: null,
  },
];

test('filterProblems filters by query, unsolved status, and difficulty', () => {
  assert.equal(filterProblems(sampleProblems, 'unary', 'all').length, 1);
  assert.equal(filterProblems(sampleProblems, '', 'unsolved').length, 1);
  assert.equal(filterProblems(sampleProblems, 'replace', 'unsolved').length, 0);
  assert.equal(filterProblems(sampleProblems, '', 'all', 2).length, 1);
  assert.equal(filterProblems(sampleProblems, '', 'all', 5).length, 0);
  assert.equal(filterProblems(sampleProblems, '2/5', 'all').length, 1);
  assert.equal(filterProblems(sampleProblems, 'warmup', 'all').length, 1);
  assert.equal(getDifficultyLabel(5), 'Boss');
});

test('findFirstFailedCase picks first non-AC executable failure', () => {
  const cases: TestcaseResult[] = [
    { caseNum: '1', verdict: 'P', label: 'Accepted', timeMs: 10, memoryKb: 1000 },
    { caseNum: '2', verdict: '-', label: 'Wrong Answer', timeMs: 12, memoryKb: 1000 },
    { caseNum: '3', verdict: 'T', label: 'Time Limit Exceeded', timeMs: 1000, memoryKb: 1000 },
  ];
  assert.equal(findFirstFailedCase(cases)?.caseNum, '2');
  assert.equal(findFirstFailedCase([cases[0]]), null);
});

test('getAdjacentProblemIds resolves prev and next cleanly at boundaries', () => {
  assert.deepEqual(getAdjacentProblemIds(sampleProblems, 'd58_q3_list_replace'), {
    prevId: null,
    nextId: 'd58_q3_unary',
  });
  assert.deepEqual(getAdjacentProblemIds(sampleProblems, 'd58_q3_unary'), {
    prevId: 'd58_q3_list_replace',
    nextId: null,
  });
});

test('getCursorLineCol computes 1-based line and column', () => {
  assert.deepEqual(getCursorLineCol('int a = 1;\nreturn a;', 14), { line: 2, col: 4 });
  assert.deepEqual(getCursorLineCol('', 0), { line: 1, col: 1 });
});

test('computeRuntimeBarHeightPct clamps cleanly between 18% and 100%', () => {
  assert.equal(computeRuntimeBarHeightPct(0, 1.0), 18);
  assert.equal(computeRuntimeBarHeightPct(1000, 1.0), 100);
  assert.equal(computeRuntimeBarHeightPct(1500, 1.0), 100);
});

test('areAllGroupsCollapsed and setAllGroupsCollapsed toggle all group states cleanly', () => {
  const groups = ['11 Nov', '12 Nov', 'Mock Exam (20 Nov)'];
  assert.equal(areAllGroupsCollapsed(groups, {}), false);
  assert.equal(areAllGroupsCollapsed([], {}), false);

  const collapsed = setAllGroupsCollapsed(groups, true);
  assert.equal(areAllGroupsCollapsed(groups, collapsed), true);
  assert.equal(areAllGroupsCollapsed(groups, { ...collapsed, '12 Nov': false }), false);

  const expanded = setAllGroupsCollapsed(groups, false);
  assert.equal(areAllGroupsCollapsed(groups, expanded), false);
});

test('topic scope helpers classify tracks, strip redundant counts, and filter accurately', () => {
  const algoProblem: ProblemSummary = {
    ...sampleProblems[1],
    id: 'ex00e4',
    code: 'ex00e4',
    title: 'Gen Barcode',
    group: '6. Brute Force & Sort (16–17 Nov)',
    groupIndex: 6,
    status: 'solved',
  };
  const extraAlgoProblem: ProblemSummary = {
    ...sampleProblems[1],
    id: 'ex07e1_nqueen',
    code: 'ex07e1_nqueen',
    title: 'N-Queen',
    group: '14. Extra — Algorithms (23)',
    groupIndex: 12,
    status: 'unsolved',
  };
  const all = [...sampleProblems, algoProblem, extraAlgoProblem];

  assert.equal(getProblemTrack(sampleProblems[0]), 'ds');
  assert.equal(getProblemTrack(algoProblem), 'algo');
  assert.equal(formatGroupLabel('14. Extra — Algorithms (23)'), '14. Extra — Algorithms');
  assert.equal(formatGroupLabel('6. Brute Force & Sort (16–17 Nov)'), '6. Brute Force & Sort (16–17 Nov)');

  assert.equal(matchesTopicScope(algoProblem, 'track:algo'), true);
  assert.equal(matchesTopicScope(algoProblem, 'track:ds'), false);
  assert.equal(matchesTopicScope(extraAlgoProblem, 'group:14. Extra — Algorithms (23)'), true);

  assert.equal(filterProblems(all, '', 'all', 'all', 'track:ds').length, 2);
  assert.equal(filterProblems(all, '', 'all', 'all', 'track:algo').length, 2);
  assert.equal(filterProblems(all, '', 'unsolved', 'all', 'track:algo').length, 1);
  assert.equal(filterProblems(all, '', 'all', 'all', 'group:12 Nov').length, 1);

  const catalog = buildTopicScopeCatalog(all);
  assert.equal(catalog.total, 4);
  assert.equal(catalog.solved, 2);
  assert.equal(catalog.dsTotal, 2);
  assert.equal(catalog.dsSolved, 1);
  assert.equal(catalog.dsGroupCount, 2);
  assert.equal(catalog.algoTotal, 2);
  assert.equal(catalog.algoSolved, 1);
  assert.equal(catalog.algoGroupCount, 2);
  assert.equal(catalog.groups[3].label, '14. Extra — Algorithms');

  const initialCollapsed = buildDefaultCollapsedGroups(
    ['11 Nov', '12 Nov', '6. Brute Force & Sort (16–17 Nov)'],
    '12 Nov'
  );
  assert.deepEqual(initialCollapsed, {
    '11 Nov': true,
    '12 Nov': false,
    '6. Brute Force & Sort (16–17 Nov)': true,
  });
});
