import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ensureProblemTestcases, readZipEntryCount } from './testcases';

test('ensureProblemTestcases unpacks testcases.zip when testcases dir is missing or partial', () => {
  const tmpProblemDir = path.join(process.cwd(), '.build', 'test_tc_unpack');
  const tmpTcDir = path.join(tmpProblemDir, 'testcases');
  fs.rmSync(tmpProblemDir, { recursive: true, force: true });
  fs.mkdirSync(tmpProblemDir, { recursive: true });

  const sampleZip = path.join(process.cwd(), 'problems', 'ex00e4', 'testcases.zip');
  assert.ok(fs.existsSync(sampleZip), 'Sample zip must exist');
  const zipPath = path.join(tmpProblemDir, 'testcases.zip');
  fs.copyFileSync(sampleZip, zipPath);

  const entryCount = readZipEntryCount(zipPath);
  assert.equal(entryCount, 20);
  assert.equal(fs.existsSync(tmpTcDir), false);

  const resDir = ensureProblemTestcases(tmpProblemDir);
  assert.equal(resDir, tmpTcDir);
  assert.ok(fs.existsSync(tmpTcDir));

  const files = fs.readdirSync(tmpTcDir);
  assert.ok(files.includes('1.in'));
  assert.ok(files.includes('1.sol'));
  assert.equal(files.filter((f) => f.endsWith('.in')).length, 10);

  // Idempotent when already complete
  const resDir2 = ensureProblemTestcases(tmpProblemDir);
  assert.equal(resDir2, tmpTcDir);

  // Regression: partial dir with a stray .sol (like d58_q3_list_replace) must still unpack full zip
  fs.rmSync(tmpTcDir, { recursive: true, force: true });
  fs.mkdirSync(tmpTcDir, { recursive: true });
  fs.writeFileSync(path.join(tmpTcDir, '9.sol'), 'stray');
  ensureProblemTestcases(tmpProblemDir);
  assert.equal(fs.readdirSync(tmpTcDir).filter((f) => f.endsWith('.in')).length, 10);

  // Regression: partial matched subset (like da66_m2_furthest_distance missing 5..9) must unpack rest
  fs.unlinkSync(path.join(tmpTcDir, '5.in'));
  fs.unlinkSync(path.join(tmpTcDir, '5.sol'));
  ensureProblemTestcases(tmpProblemDir);
  assert.ok(fs.existsSync(path.join(tmpTcDir, '5.in')));
  assert.ok(fs.existsSync(path.join(tmpTcDir, '5.sol')));
  fs.rmSync(tmpProblemDir, { recursive: true, force: true });
});

test('ensureProblemTestcases re-extracts when on-disk files are truncated (size mismatch vs zip)', () => {
  const tmpProblemDir = path.join(process.cwd(), '.build', 'test_tc_size_mismatch');
  const tmpTcDir = path.join(tmpProblemDir, 'testcases');
  fs.rmSync(tmpProblemDir, { recursive: true, force: true });
  fs.mkdirSync(tmpProblemDir, { recursive: true });

  const sampleZip = path.join(process.cwd(), 'problems', 'ex00e4', 'testcases.zip');
  assert.ok(fs.existsSync(sampleZip), 'Sample zip must exist');
  fs.copyFileSync(sampleZip, path.join(tmpProblemDir, 'testcases.zip'));

  const resDir = ensureProblemTestcases(tmpProblemDir);
  assert.ok(fs.existsSync(tmpTcDir));
  assert.ok(fs.existsSync(path.join(tmpTcDir, '1.in')));

  const inPath = path.join(tmpTcDir, '1.in');
  const expectedSize = fs.statSync(inPath).size;

  // Corrupt the on-disk copy so its size no longer matches the zip entry.
  fs.writeFileSync(inPath, 'CORRUPTED-BY-TEST');

  assert.notEqual(fs.statSync(inPath).size, expectedSize, 'Corruption must change the size');
  ensureProblemTestcases(tmpProblemDir);
  assert.equal(
    fs.statSync(inPath).size,
    expectedSize,
    'Mismatched file must be re-extracted back to the zip entry size'
  );

  // Second call with restored files is a no-op (idempotent).
  ensureProblemTestcases(tmpProblemDir);
  assert.equal(fs.statSync(inPath).size, expectedSize);

  fs.rmSync(tmpProblemDir, { recursive: true, force: true });
});
