import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ensureProblemTestcases } from './testcases';

test('ensureProblemTestcases unpacks testcases.zip when testcases dir is missing', () => {
  const tmpProblemDir = path.join(process.cwd(), '.build', 'test_tc_unpack');
  const tmpTcDir = path.join(tmpProblemDir, 'testcases');
  fs.rmSync(tmpProblemDir, { recursive: true, force: true });
  fs.mkdirSync(tmpProblemDir, { recursive: true });

  // Copy an existing small zip to test
  const sampleZip = path.join(process.cwd(), 'problems', 'ex00e4', 'testcases.zip');
  assert.ok(fs.existsSync(sampleZip), 'Sample zip must exist');
  fs.copyFileSync(sampleZip, path.join(tmpProblemDir, 'testcases.zip'));

  assert.equal(fs.existsSync(tmpTcDir), false);

  const resDir = ensureProblemTestcases(tmpProblemDir);
  assert.equal(resDir, tmpTcDir);
  assert.ok(fs.existsSync(tmpTcDir));

  const files = fs.readdirSync(tmpTcDir);
  assert.ok(files.length > 0);
  assert.ok(files.includes('1.in'));
  assert.ok(files.includes('1.sol'));

  // Idempotent test
  const resDir2 = ensureProblemTestcases(tmpProblemDir);
  assert.equal(resDir2, tmpTcDir);

  fs.rmSync(tmpProblemDir, { recursive: true, force: true });
});
