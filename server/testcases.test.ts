import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  cleanupLegacyWorkspaceTestcases,
  clearProblemTestcaseCache,
  ensureProblemTestcases,
  getProblemTestcaseCacheDir,
  listProblemTestcaseNumbers,
  readZipEntryCount,
  readZipEntrySizes,
  warmupProblemTestcases,
} from './testcases';

test('pure Node ZIP reader parses flat and nested testcases.zip without extracting', () => {
  const flatZip = path.join(process.cwd(), 'problems', 'ex00e4', 'testcases.zip');
  assert.ok(fs.existsSync(flatZip));
  assert.equal(readZipEntryCount(flatZip), 20);
  const flatSizes = readZipEntrySizes(flatZip);
  assert.ok(flatSizes && flatSizes.size === 20);
  assert.ok((flatSizes.get('1.in') ?? 0) > 0);
  assert.ok((flatSizes.get('1.sol') ?? 0) > 0);

  // Nested zip layout (entries stored under testcases/1.in)
  const nestedDir = path.join(process.cwd(), 'problems', '69_DS4');
  const nestedZip = path.join(nestedDir, 'testcases.zip');
  assert.ok(fs.existsSync(nestedZip));
  const nestedNums = listProblemTestcaseNumbers(nestedDir);
  assert.equal(nestedNums.length, 20);
  assert.equal(nestedNums[0], '1');
  assert.equal(nestedNums[19], '20');
});

test('ensureProblemTestcases unpacks into OS temp cache outside workspace and recovers from missing/partial files', () => {
  const tmpProblemDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cedt-tc-unpack-'));
  const expectedCacheDir = getProblemTestcaseCacheDir(tmpProblemDir);
  try {
    const sampleZip = path.join(process.cwd(), 'problems', 'ex00e4', 'testcases.zip');
    assert.ok(fs.existsSync(sampleZip), 'Sample zip must exist');
    fs.copyFileSync(sampleZip, path.join(tmpProblemDir, 'testcases.zip'));

    // Listing testcase numbers does not extract anything
    const nums = listProblemTestcaseNumbers(tmpProblemDir);
    assert.equal(nums.length, 10);
    assert.equal(fs.existsSync(path.join(tmpProblemDir, 'testcases')), false);
    assert.equal(fs.existsSync(expectedCacheDir), false);

    // First ensure extracts into OS temp cache, leaving workspace problemDir clean
    const resDir = ensureProblemTestcases(tmpProblemDir);
    assert.equal(resDir, expectedCacheDir);
    assert.equal(fs.existsSync(path.join(tmpProblemDir, 'testcases')), false);
    assert.ok(fs.existsSync(expectedCacheDir));

    const files = fs.readdirSync(expectedCacheDir);
    assert.ok(files.includes('1.in'));
    assert.ok(files.includes('1.sol'));
    assert.equal(files.filter((f) => f.endsWith('.in')).length, 10);

    // Idempotent when already complete
    assert.equal(ensureProblemTestcases(tmpProblemDir), expectedCacheDir);

    // Partial/stray file recovery
    fs.rmSync(expectedCacheDir, { recursive: true, force: true });
    fs.mkdirSync(expectedCacheDir, { recursive: true });
    fs.writeFileSync(path.join(expectedCacheDir, '9.sol'), 'stray');
    ensureProblemTestcases(tmpProblemDir);
    assert.equal(fs.readdirSync(expectedCacheDir).filter((f) => f.endsWith('.in')).length, 10);

    // Missing pair recovery
    fs.unlinkSync(path.join(expectedCacheDir, '5.in'));
    fs.unlinkSync(path.join(expectedCacheDir, '5.sol'));
    ensureProblemTestcases(tmpProblemDir);
    assert.ok(fs.existsSync(path.join(expectedCacheDir, '5.in')));
    assert.ok(fs.existsSync(path.join(expectedCacheDir, '5.sol')));
  } finally {
    clearProblemTestcaseCache(tmpProblemDir);
    fs.rmSync(tmpProblemDir, { recursive: true, force: true });
  }
});

test('ensureProblemTestcases re-extracts when cached files are corrupted (size mismatch vs zip)', () => {
  const tmpProblemDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cedt-tc-mismatch-'));
  try {
    const sampleZip = path.join(process.cwd(), 'problems', 'ex00e4', 'testcases.zip');
    fs.copyFileSync(sampleZip, path.join(tmpProblemDir, 'testcases.zip'));

    const cacheDir = ensureProblemTestcases(tmpProblemDir);
    const inPath = path.join(cacheDir, '1.in');
    const expectedSize = fs.statSync(inPath).size;

    fs.writeFileSync(inPath, 'CORRUPTED-BY-TEST');
    assert.notEqual(fs.statSync(inPath).size, expectedSize);

    ensureProblemTestcases(tmpProblemDir);
    assert.equal(fs.statSync(inPath).size, expectedSize);
  } finally {
    clearProblemTestcaseCache(tmpProblemDir);
    fs.rmSync(tmpProblemDir, { recursive: true, force: true });
  }
});

test('ensureProblemTestcases flattens nested testcases.zip archives (e.g. 69_DS4) and warmupProblemTestcases deduplicates', async () => {
  const tmpProblemDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cedt-tc-nested-'));
  try {
    const nestedZip = path.join(process.cwd(), 'problems', '69_DS4', 'testcases.zip');
    fs.copyFileSync(nestedZip, path.join(tmpProblemDir, 'testcases.zip'));

    // Run two concurrent warmups
    const [dirA, dirB] = await Promise.all([
      warmupProblemTestcases(tmpProblemDir),
      warmupProblemTestcases(tmpProblemDir),
    ]);
    assert.equal(dirA, dirB);
    assert.ok(fs.existsSync(path.join(dirA, '1.in')));
    assert.ok(fs.existsSync(path.join(dirA, '20.sol')));
  } finally {
    clearProblemTestcaseCache(tmpProblemDir);
    fs.rmSync(tmpProblemDir, { recursive: true, force: true });
  }
});

test('ensureProblemTestcases falls back to raw testcases/ folder when testcases.zip is absent', () => {
  const tmpProblemDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cedt-tc-raw-'));
  try {
    const rawDir = path.join(tmpProblemDir, 'testcases');
    fs.mkdirSync(rawDir, { recursive: true });
    fs.writeFileSync(path.join(rawDir, '1.in'), '5\n');
    fs.writeFileSync(path.join(rawDir, '1.sol'), '5\n');

    assert.equal(ensureProblemTestcases(tmpProblemDir), rawDir);
    assert.deepEqual(listProblemTestcaseNumbers(tmpProblemDir), ['1']);
  } finally {
    fs.rmSync(tmpProblemDir, { recursive: true, force: true });
  }
});

test('cleanupLegacyWorkspaceTestcases deletes raw testcases/ only when a valid testcases.zip exists', () => {
  const tmpProblemsRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cedt-tc-cleanup-'));
  try {
    const sampleZip = path.join(process.cwd(), 'problems', 'ex00e4', 'testcases.zip');

    // 1. Problem with valid testcases.zip AND legacy testcases/ -> should delete legacy testcases/
    const withZipDir = path.join(tmpProblemsRoot, 'prob_with_zip');
    fs.mkdirSync(path.join(withZipDir, 'testcases'), { recursive: true });
    fs.copyFileSync(sampleZip, path.join(withZipDir, 'testcases.zip'));
    fs.writeFileSync(path.join(withZipDir, 'testcases', '1.in'), 'stale\n');

    // 2. Problem with ONLY raw testcases/ (no zip) -> must preserve
    const rawOnlyDir = path.join(tmpProblemsRoot, 'prob_raw_only');
    fs.mkdirSync(path.join(rawOnlyDir, 'testcases'), { recursive: true });
    fs.writeFileSync(path.join(rawOnlyDir, 'testcases', '1.in'), 'keep\n');

    // 3. Problem with corrupt/invalid testcases.zip -> must preserve
    const badZipDir = path.join(tmpProblemsRoot, 'prob_bad_zip');
    fs.mkdirSync(path.join(badZipDir, 'testcases'), { recursive: true });
    fs.writeFileSync(path.join(badZipDir, 'testcases.zip'), 'not-a-valid-zip');
    fs.writeFileSync(path.join(badZipDir, 'testcases', '1.in'), 'keep-bad\n');

    const removed = cleanupLegacyWorkspaceTestcases(tmpProblemsRoot);
    assert.equal(removed, 1);
    assert.equal(fs.existsSync(path.join(withZipDir, 'testcases')), false);
    assert.equal(fs.existsSync(path.join(withZipDir, 'testcases.zip')), true);
    assert.equal(fs.existsSync(path.join(rawOnlyDir, 'testcases', '1.in')), true);
    assert.equal(fs.existsSync(path.join(badZipDir, 'testcases', '1.in')), true);

    // Second run is a clean no-op
    assert.equal(cleanupLegacyWorkspaceTestcases(tmpProblemsRoot), 0);
  } finally {
    fs.rmSync(tmpProblemsRoot, { recursive: true, force: true });
  }
});
