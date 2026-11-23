import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { PROBLEM_DIFFICULTIES, ProblemRegistry } from './registry';

const problemsDir = path.join(process.cwd(), 'problems');

test('ProblemRegistry discovers installed problems with correct groups and archetypes', () => {
  const registry = new ProblemRegistry(problemsDir);
  const all = registry.getAll();
  assert.ok(all.length >= 90, `Expected at least 90 problems, found ${all.length}`);

  const zuma = registry.get('d57_q3_zuma');
  assert.ok(zuma);
  assert.equal(zuma.archetype, 'STANDALONE_CPP');
  assert.equal(zuma.group, '11 Nov');
  assert.equal(zuma.testcaseCount, 13);

  const listReplace = registry.get('d58_q3_list_replace');
  assert.ok(listReplace);
  assert.equal(listReplace.archetype, 'STUDENT_HEADER');
  assert.equal(listReplace.driverFile, 'main_grader.cpp');
  assert.ok(listReplace.headerAliases.includes('replace.h'));
  assert.ok(listReplace.headerAliases.includes('student.h'));

  const bstSplit = registry.get('d59_q3_bst_split');
  assert.ok(bstSplit);
  assert.equal(bstSplit.driverFile, 'main_grader.cpp');
  assert.equal(bstSplit.testcaseCount, 24);

  const sameTree = registry.get('d60_q3_same_tree');
  assert.ok(sameTree);
  assert.ok(sameTree.headerAliases.includes('tree.h'));
  assert.ok(sameTree.headerAliases.includes('student.h'));

  const qRemove = registry.get('da66_m1_queue_remove_many');
  assert.ok(qRemove);
  assert.equal(qRemove.starterFilename, 'student.h');
  assert.equal(qRemove.group, '18 Nov & 19 Nov');

  const dswarm = registry.get('69_DSWARM');
  assert.ok(dswarm);
  assert.equal(dswarm.archetype, 'STUDENT_HEADER');
  assert.equal(dswarm.group, 'Mock Exam (20 Nov)');
  assert.equal(dswarm.testcaseCount, 10);

  const ds1 = registry.get('69_DS1');
  assert.ok(ds1);
  assert.equal(ds1.archetype, 'STUDENT_HEADER');
  assert.equal(ds1.group, 'Mock Exam (20 Nov)');
  assert.equal(ds1.testcaseCount, 20);

  const ds2 = registry.get('69_DS2');
  assert.ok(ds2);
  assert.equal(ds2.archetype, 'STANDALONE_CPP');
  assert.equal(ds2.group, 'Mock Exam (20 Nov)');
  assert.equal(ds2.testcaseCount, 20);

  const ds3 = registry.get('69_DS3');
  assert.ok(ds3);
  assert.equal(ds3.archetype, 'STUDENT_HEADER');
  assert.equal(ds3.group, 'Mock Exam (20 Nov)');
  assert.equal(ds3.testcaseCount, 20);

  const ds4 = registry.get('69_DS4');
  assert.ok(ds4);
  assert.equal(ds4.archetype, 'STUDENT_HEADER');
  assert.equal(ds4.group, 'Mock Exam (20 Nov)');
  assert.equal(ds4.testcaseCount, 20);
  assert.equal(ds4.difficulty, 5);

  assert.equal(dswarm.difficulty, 2);
  assert.equal(ds1.difficulty, 3);
  assert.equal(ds2.difficulty, 3);
  assert.equal(ds3.difficulty, 4);

  // Spot-check newly imported midterm & algorithm problems
  assert.equal(registry.get('da69_m_front_check')?.difficulty, 3);
  assert.equal(registry.get('da69_m_future_parent')?.difficulty, 2);
  assert.equal(registry.get('ex02e1_fibo')?.difficulty, 1);
  assert.equal(registry.get('a65_q3a_expressway')?.difficulty, 4);
  assert.equal(registry.get('da66_f2_grid_loop')?.difficulty, 4);
  assert.equal(registry.get('da67_f_travelling_tourist')?.difficulty, 4);
  assert.equal(registry.get('a64_q4_path_sum')?.difficulty, 5);

  for (const item of all) {
    assert.ok(
      Object.prototype.hasOwnProperty.call(PROBLEM_DIFFICULTIES, item.code),
      `Missing explicit difficulty rating in PROBLEM_DIFFICULTIES for ${item.code}`
    );
    assert.ok(
      Number.isInteger(item.difficulty) && item.difficulty >= 1 && item.difficulty <= 5,
      `Expected 1-5 difficulty for ${item.code}, got ${item.difficulty}`
    );
    assert.ok(
      item.testcaseCount >= 5,
      `Expected at least 5 testcases for ${item.code}, found ${item.testcaseCount}`
    );
  }
});

