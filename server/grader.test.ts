import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ProblemRegistry } from './registry';
import { LocalStateStore } from './state';
import { gradeProblem } from './grader';

const WORKSPACE_ROOT = process.cwd();
const registry = new ProblemRegistry(path.join(WORKSPACE_ROOT, 'problems'));

function makeTempStore() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cedt-grader-test-'));
  // LocalStateStore writes solutions/ and .build/ inside tmpDir; gradeProblem uses WORKSPACE_ROOT/server/run_case.py
  return { tmpDir, store: new LocalStateStore(tmpDir) };
}

test('gradeProblem grades a correct STUDENT_HEADER solution (d58_q3_unary) as 100/100 P', async () => {
  const { tmpDir, store } = makeTempStore();
  try {
    const entry = registry.get('d58_q3_unary');
    assert.ok(entry);

    const correctCode = `#ifndef __STUDENT_H__
#define __STUDENT_H__

template <typename KeyT, typename MappedT, typename CompareT>
size_t CP::map_bst<KeyT, MappedT, CompareT>::process(node* ptr) const {
  if (ptr == nullptr) return 0;
  size_t is_unary = ((ptr->left == nullptr) != (ptr->right == nullptr)) ? 1 : 0;
  return is_unary + process(ptr->left) + process(ptr->right);
}

template <typename KeyT, typename MappedT, typename CompareT>
size_t CP::map_bst<KeyT, MappedT, CompareT>::count_unary() const {
  return process(mRoot);
}

#endif
`;
    const result = await gradeProblem(WORKSPACE_ROOT, entry, store, {
      source: 'web',
      code: correctCode,
    });

    assert.equal(result.compiled, true);
    assert.equal(result.score, 100);
    assert.equal(result.passedCount, entry.testcaseCount);
    assert.ok(result.cases.every((c) => c.verdict === 'P'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('gradeProblem catches Compile Error cleanly with file and line info', async () => {
  const { tmpDir, store } = makeTempStore();
  try {
    const entry = registry.get('d58_q3_unary');
    assert.ok(entry);

    const brokenCode = `#ifndef __STUDENT_H__
#define __STUDENT_H__
template <typename KeyT, typename MappedT, typename CompareT>
size_t CP::map_bst<KeyT, MappedT, CompareT>::count_unary() const {
  return undefined_symbol_xyz;
}
#endif
`;
    const result = await gradeProblem(WORKSPACE_ROOT, entry, store, {
      source: 'web',
      code: brokenCode,
    });

    assert.equal(result.compiled, false);
    assert.equal(result.score, 0);
    assert.ok(result.compileError);
    assert.equal(result.compileError.file, 'student.h');
    assert.ok(result.compileError.line && result.compileError.line > 0);
    assert.ok(result.cases.every((c) => c.verdict === 'C'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('gradeProblem catches Time Limit Exceeded (T) with SIGKILL on runaway loop', async () => {
  const { tmpDir, store } = makeTempStore();
  try {
    const entry = registry.get('d57_q3_zuma');
    assert.ok(entry);

    // Override testcaseNumbers to 1 case so test stays fast (<2s)
    const singleCaseEntry = { ...entry, testcaseCount: 1, testcaseNumbers: ['1'], timeLimitSec: 0.4 };
    const infiniteLoop = `#include <iostream>
int main() {
  volatile long long x = 0;
  while (true) { x++; }
  return 0;
}
`;
    const result = await gradeProblem(WORKSPACE_ROOT, singleCaseEntry, store, {
      source: 'web',
      code: infiniteLoop,
    });

    assert.equal(result.compiled, true);
    assert.equal(result.cases[0].verdict, 'T');
    assert.equal(result.score, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
