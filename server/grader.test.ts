import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ProblemRegistry } from './registry';
import { LocalStateStore } from './state';
import { GradeAbortedError, gradeProblem } from './grader';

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

test('batch runner reports accurate per-case peak RSS via os.wait4 (no high-water bleed) and streams events in order', async () => {
  const { tmpDir, store } = makeTempStore();
  try {
    const entry = registry.get('ex00e4');
    assert.ok(entry);

    // Use 2 testcases: case 1 allocates ~32MB, case 2 allocates tiny memory
    const twoCaseEntry = { ...entry, testcaseCount: 2, testcaseNumbers: ['1', '2'] };
    const memTestCode = `#include <iostream>
#include <vector>
using namespace std;
int main() {
  int a, b;
  if (!(cin >> a >> b)) return 0;
  // ex00e4 case 1 has small a (<= 5); case 2 has different input — key off input values
  if (a == 1 && b == 1) {
    vector<char> big(32 * 1024 * 1024, 1);
    volatile char sink = big[big.size() - 1];
    (void)sink;
  } else if (a + b <= 6) {
    vector<char> big(32 * 1024 * 1024, 1);
    volatile char sink = big[big.size() - 1];
    (void)sink;
  }
  cout << "ok\\n";
  return 0;
}
`;
    // Craft deterministic custom problem dir so case 1 triggers 32MB and case 2 triggers <5MB
    const customProbDir = path.join(tmpDir, 'custom_rss_prob');
    const customTcDir = path.join(customProbDir, 'testcases');
    fs.mkdirSync(customTcDir, { recursive: true });
    fs.writeFileSync(path.join(customTcDir, '1.in'), '1 1\n');
    fs.writeFileSync(path.join(customTcDir, '1.sol'), 'ok\n');
    fs.writeFileSync(path.join(customTcDir, '2.in'), '99 99\n');
    fs.writeFileSync(path.join(customTcDir, '2.sol'), 'ok\n');

    const customEntry = {
      ...twoCaseEntry,
      id: 'custom_rss_prob',
      code: 'custom_rss_prob',
      problemDir: customProbDir,
    };

    const eventTypes: string[] = [];
    const streamedCaseIndices: number[] = [];
    const result = await gradeProblem(WORKSPACE_ROOT, customEntry, store, {
      source: 'web',
      code: memTestCode,
      onEvent: (ev) => {
        eventTypes.push(ev.type);
        if (ev.type === 'case') streamedCaseIndices.push(ev.index);
      },
    });

    assert.equal(result.compiled, true);
    assert.equal(result.score, 100);
    assert.deepEqual(eventTypes, ['compiling', 'compiled', 'case', 'case', 'done']);
    assert.deepEqual(streamedCaseIndices, [0, 1]);

    const case1MemKb = result.cases[0].memoryKb;
    const case2MemKb = result.cases[1].memoryKb;
    assert.ok(case1MemKb >= 28_000, `Expected case 1 >= 28MB RSS, got ${case1MemKb} KB`);
    assert.ok(
      case2MemKb < case1MemKb - 15_000,
      `Expected case 2 RSS (${case2MemKb} KB) to reset cleanly below case 1 (${case1MemKb} KB)`
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('batch runner stops runaway stdout cleanly via RLIMIT_FSIZE/timeout without deadlocking', async () => {
  const { tmpDir, store } = makeTempStore();
  try {
    const entry = registry.get('d57_q3_zuma');
    assert.ok(entry);
    const singleCaseEntry = { ...entry, testcaseCount: 1, testcaseNumbers: ['1'], timeLimitSec: 0.8 };
    const spamCode = `#include <iostream>
#include <string>
int main() {
  std::ios::sync_with_stdio(false);
  std::string chunk(65536, 'A');
  while (true) {
    std::cout << chunk << '\\n';
  }
  return 0;
}
`;
    const result = await gradeProblem(WORKSPACE_ROOT, singleCaseEntry, store, {
      source: 'web',
      code: spamCode,
    });
    assert.equal(result.compiled, true);
    assert.ok(
      result.cases[0].verdict === 'x' || result.cases[0].verdict === 'T',
      `Expected RE (SIGXFSZ) or TLE for infinite stdout, got ${result.cases[0].verdict}`
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('gradeProblem caches compiled binary for unchanged code (0ms compile) and invalidates on edit', async () => {
  const { tmpDir, store } = makeTempStore();
  try {
    const customProbDir = path.join(tmpDir, 'custom_cache_prob');
    const customTcDir = path.join(customProbDir, 'testcases');
    fs.mkdirSync(customTcDir, { recursive: true });
    fs.writeFileSync(path.join(customTcDir, '1.in'), '42\n');
    fs.writeFileSync(path.join(customTcDir, '1.sol'), '42\n');

    const baseEntry = registry.get('ex00e4');
    assert.ok(baseEntry);
    const entry = {
      ...baseEntry,
      id: `custom_cache_${Date.now()}`,
      code: `custom_cache_${Date.now()}`,
      problemDir: customProbDir,
      testcaseCount: 1,
      testcaseNumbers: ['1'],
    };

    const codeV1 = `#include <iostream>\nint main() { int x; std::cin >> x; std::cout << x << "\\n"; return 0; }\n`;
    const r1 = await gradeProblem(WORKSPACE_ROOT, entry, store, { source: 'web', code: codeV1 });
    assert.equal(r1.compiled, true);
    assert.equal(r1.score, 100);
    assert.ok(r1.compileTimeMs > 0);

    // Second identical run must hit binary cache (0ms compile)
    const r2 = await gradeProblem(WORKSPACE_ROOT, entry, store, { source: 'web', code: codeV1 });
    assert.equal(r2.compiled, true);
    assert.equal(r2.score, 100);
    assert.equal(r2.compileTimeMs, 0);

    // Editing source must invalidate cache and produce updated verdict
    const codeV2 = `#include <iostream>\nint main() { int x; std::cin >> x; std::cout << (x + 1) << "\\n"; return 0; }\n`;
    const r3 = await gradeProblem(WORKSPACE_ROOT, entry, store, { source: 'web', code: codeV2 });
    assert.equal(r3.compiled, true);
    assert.equal(r3.score, 0);
    assert.ok(r3.compileTimeMs > 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('gradeProblem aborts promptly via AbortSignal and kills active child without recording partial state', async () => {
  const { tmpDir, store } = makeTempStore();
  try {
    const entry = registry.get('d57_q3_zuma');
    assert.ok(entry);
    const slowEntry = {
      ...entry,
      testcaseCount: 5,
      testcaseNumbers: ['1', '2', '3', '4', '5'],
      timeLimitSec: 2.0,
    };
    const infiniteLoop = `#include <iostream>
int main() {
  volatile long long x = 0;
  while (true) { x++; }
  return 0;
}
`;
    // Pre-compile once so abort triggers cleanly during execution (fast & deterministic)
    const warmupEntry = { ...slowEntry, testcaseCount: 1, testcaseNumbers: ['1'], timeLimitSec: 0.1 };
    await gradeProblem(WORKSPACE_ROOT, warmupEntry, store, { source: 'web', code: infiniteLoop });
    const prevState = store.getProblemState(slowEntry.id);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 250);
    const t0 = performance.now();

    await assert.rejects(
      gradeProblem(WORKSPACE_ROOT, slowEntry, store, {
        source: 'web',
        code: infiniteLoop,
        signal: controller.signal,
      }),
      (err: unknown) => err instanceof GradeAbortedError
    );

    clearTimeout(timer);
    const elapsedMs = performance.now() - t0;
    assert.ok(elapsedMs < 1500, `Expected prompt abort (<1500ms), took ${Math.round(elapsedMs)}ms`);
    assert.deepEqual(store.getProblemState(slowEntry.id), prevState);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

