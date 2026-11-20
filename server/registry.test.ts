import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { ProblemRegistry } from './registry';

const problemsDir = path.join(process.cwd(), 'problems');

test('ProblemRegistry discovers installed problems with correct groups and archetypes', () => {
  const registry = new ProblemRegistry(problemsDir);
  const all = registry.getAll();
  assert.ok(all.length >= 19, `Expected at least 19 problems, found ${all.length}`);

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
});
