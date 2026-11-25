import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const EOCD_SIGNATURE = 0x06054b50;
const ZIP64_EOCD_LOCATOR_SIGNATURE = 0x07064b50;
const ZIP64_EOCD_SIGNATURE = 0x06064b50;
const CD_FILE_HEADER_SIGNATURE = 0x02014b50;
const STAMP_FILENAME = '.zip_stamp.json';

interface ZipStamp {
  zipSize: number;
  zipMtimeMs: number;
}

const inflightWarmups = new Map<string, Promise<string>>();

function isSafeEntryBasename(rawName: string): string | null {
  const normalized = rawName.replace(/\\/g, '/');
  if (!normalized || normalized.endsWith('/')) return null;
  if (normalized.startsWith('/')) return null;

  const parts = normalized.split('/');
  for (const part of parts) {
    if (part === '..' || part === '__MACOSX' || part === '.DS_Store' || part.startsWith('._')) {
      return null;
    }
  }

  const base = parts[parts.length - 1];
  if (!base || base === '.' || base === '..') return null;
  return base;
}

function readZip64ExtraField(
  extraBuf: Buffer,
  needUncompressedSize: boolean,
  needCompressedSize: boolean
): { uncompressedSize?: number } {
  let offset = 0;
  while (offset + 4 <= extraBuf.length) {
    const headerId = extraBuf.readUInt16LE(offset);
    const dataSize = extraBuf.readUInt16LE(offset + 2);
    offset += 4;
    if (offset + dataSize > extraBuf.length) break;
    if (headerId === 0x0001) {
      let fieldPos = offset;
      if (needUncompressedSize && fieldPos + 8 <= offset + dataSize) {
        const uncompressedSize = Number(extraBuf.readBigUInt64LE(fieldPos));
        return { uncompressedSize };
      }
      if (needCompressedSize) {
        fieldPos += 8;
      }
      break;
    }
    offset += dataSize;
  }
  return {};
}

interface ParsedZipMeta {
  totalEntries: number;
  entries: Map<string, number>;
}

/**
 * Pure Node.js ZIP Central Directory parser.
 * Reads all entry basenames and uncompressed sizes in O(central directory size)
 * with a single fd and zero subprocess spawns (~0.1-0.3ms per archive).
 */
function parseZipCentralDirectory(zipPath: string): ParsedZipMeta | null {
  let fd: number | null = null;
  try {
    const stat = fs.statSync(zipPath);
    if (!stat.isFile() || stat.size < 22) return null;

    fd = fs.openSync(zipPath, 'r');

    // EOCD is at most 22 + 65535 bytes from EOF
    const maxTail = Math.min(stat.size, 65557);
    const tailStart = stat.size - maxTail;
    const tailBuf = Buffer.allocUnsafe(maxTail);
    fs.readSync(fd, tailBuf, 0, maxTail, tailStart);

    let eocdPos = -1;
    for (let i = maxTail - 22; i >= 0; i--) {
      if (tailBuf.readUInt32LE(i) === EOCD_SIGNATURE) {
        const commentLen = tailBuf.readUInt16LE(i + 20);
        if (i + 22 + commentLen === maxTail) {
          eocdPos = i;
          break;
        }
      }
    }
    if (eocdPos < 0) return null;

    let totalEntries = tailBuf.readUInt16LE(eocdPos + 10);
    let cdSize = tailBuf.readUInt32LE(eocdPos + 12);
    let cdOffset = tailBuf.readUInt32LE(eocdPos + 16);

    // Handle ZIP64 archives if sentinel values are present
    if (totalEntries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
      const locatorPos = eocdPos - 20;
      if (locatorPos >= 0 && tailBuf.readUInt32LE(locatorPos) === ZIP64_EOCD_LOCATOR_SIGNATURE) {
        const zip64EocdOffset = Number(tailBuf.readBigUInt64LE(locatorPos + 8));
        if (zip64EocdOffset >= 0 && zip64EocdOffset + 56 <= stat.size) {
          const z64 = Buffer.allocUnsafe(56);
          fs.readSync(fd, z64, 0, 56, zip64EocdOffset);
          if (z64.readUInt32LE(0) === ZIP64_EOCD_SIGNATURE) {
            totalEntries = Number(z64.readBigUInt64LE(32));
            cdSize = Number(z64.readBigUInt64LE(40));
            cdOffset = Number(z64.readBigUInt64LE(48));
          }
        }
      }
    }

    if (cdSize < 0 || cdOffset < 0 || cdOffset + cdSize > stat.size) {
      return null;
    }

    const cdBuf = Buffer.allocUnsafe(cdSize);
    fs.readSync(fd, cdBuf, 0, cdSize, cdOffset);

    const entries = new Map<string, number>();
    let pos = 0;
    while (pos + 46 <= cdBuf.length) {
      if (cdBuf.readUInt32LE(pos) !== CD_FILE_HEADER_SIGNATURE) break;
      const compressedSize = cdBuf.readUInt32LE(pos + 20);
      let uncompressedSize = cdBuf.readUInt32LE(pos + 24);
      const fileNameLen = cdBuf.readUInt16LE(pos + 28);
      const extraLen = cdBuf.readUInt16LE(pos + 30);
      const commentLen = cdBuf.readUInt16LE(pos + 32);

      const headerEnd = pos + 46 + fileNameLen + extraLen + commentLen;
      if (headerEnd > cdBuf.length) break;

      const rawName = cdBuf.toString('utf8', pos + 46, pos + 46 + fileNameLen);
      if (uncompressedSize === 0xffffffff && extraLen > 0) {
        const extraBuf = cdBuf.subarray(pos + 46 + fileNameLen, pos + 46 + fileNameLen + extraLen);
        const z64Extra = readZip64ExtraField(extraBuf, true, compressedSize === 0xffffffff);
        if (z64Extra.uncompressedSize !== undefined) {
          uncompressedSize = z64Extra.uncompressedSize;
        }
      }

      const safeBase = isSafeEntryBasename(rawName);
      if (safeBase) {
        entries.set(safeBase, uncompressedSize);
      }

      pos = headerEnd;
    }

    return { totalEntries, entries };
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Reads the total entry count from a zip file's End of Central Directory (EOCD)
 * record in O(1) without spawning an external process.
 * Returns null if the file cannot be parsed cleanly.
 */
export function readZipEntryCount(zipPath: string): number | null {
  const meta = parseZipCentralDirectory(zipPath);
  return meta ? meta.totalEntries : null;
}

/**
 * Reads every safe file entry basename -> uncompressed size directly from a zip's
 * Central Directory in pure Node.js (zero subprocesses).
 */
export function readZipEntrySizes(zipPath: string): Map<string, number> | null {
  const meta = parseZipCentralDirectory(zipPath);
  return meta ? meta.entries : null;
}

function sortCaseNumbers(nums: string[]): string[] {
  return nums.sort((a, b) => {
    const na = Number(a);
    const nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });
}

function extractValidCaseNumbersFromNames(names: Iterable<string>): string[] {
  const inNums = new Set<string>();
  const solNums = new Set<string>();
  for (const f of names) {
    if (f.endsWith('.in')) inNums.add(f.slice(0, -3));
    else if (f.endsWith('.sol')) solNums.add(f.slice(0, -4));
  }
  const valid = [...inNums].filter((n) => solNums.has(n));
  return sortCaseNumbers(valid);
}

/**
 * Lists valid testcase numbers for a problem WITHOUT unpacking testcases.zip.
 * Reads directly from testcases.zip's Central Directory (~0.2ms) when present,
 * falling back to an on-disk testcases/ directory otherwise.
 */
export function listProblemTestcaseNumbers(problemDir: string): string[] {
  const tcZip = path.join(problemDir, 'testcases.zip');
  if (fs.existsSync(tcZip)) {
    const entries = readZipEntrySizes(tcZip);
    if (entries && entries.size > 0) {
      return extractValidCaseNumbersFromNames(entries.keys());
    }
  }

  const rawTcDir = path.join(problemDir, 'testcases');
  if (fs.existsSync(rawTcDir)) {
    try {
      return extractValidCaseNumbersFromNames(fs.readdirSync(rawTcDir));
    } catch {
      return [];
    }
  }

  return [];
}

/**
 * Returns the deterministic OS temp cache directory for a problem's extracted testcases,
 * keeping hundreds of megabytes of raw .in/.sol files out of the workspace directory.
 */
export function getProblemTestcaseCacheDir(problemDir: string): string {
  const resolved = path.resolve(problemDir);
  const hash = crypto.createHash('sha256').update(resolved).digest('hex').slice(0, 10);
  const safeName = path.basename(resolved).replace(/[^a-zA-Z0-9._-]/g, '_') || 'problem';
  const cacheRoot =
    process.env.CEDT_TESTCASE_CACHE_DIR?.trim() ||
    path.join(os.tmpdir(), 'cedt-localgrader-testcases');
  return path.join(cacheRoot, `${safeName}-${hash}`);
}

export function clearProblemTestcaseCache(problemDir: string): void {
  const cacheDir = getProblemTestcaseCacheDir(problemDir);
  try {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

function statSizeOrNull(p: string): number | null {
  try {
    const st = fs.statSync(p);
    return st.isFile() ? st.size : null;
  } catch {
    return null;
  }
}

function readZipStamp(tcDir: string): ZipStamp | null {
  try {
    const raw = fs.readFileSync(path.join(tcDir, STAMP_FILENAME), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<ZipStamp>;
    if (typeof parsed.zipSize === 'number' && typeof parsed.zipMtimeMs === 'number') {
      return { zipSize: parsed.zipSize, zipMtimeMs: parsed.zipMtimeMs };
    }
    return null;
  } catch {
    return null;
  }
}

function writeZipStamp(tcDir: string, zipPath: string): void {
  try {
    const st = fs.statSync(zipPath);
    const stamp: ZipStamp = { zipSize: st.size, zipMtimeMs: Math.trunc(st.mtimeMs) };
    fs.writeFileSync(path.join(tcDir, STAMP_FILENAME), JSON.stringify(stamp), 'utf-8');
  } catch {
    // ignore
  }
}

function isExtractedTestcasesComplete(tcDir: string, tcZip: string): boolean {
  if (!fs.existsSync(tcDir)) return false;

  // Detect replaced/updated testcases.zip via stamp check
  try {
    const zipStat = fs.statSync(tcZip);
    const stamp = readZipStamp(tcDir);
    if (
      stamp &&
      (stamp.zipSize !== zipStat.size || stamp.zipMtimeMs !== Math.trunc(zipStat.mtimeMs))
    ) {
      return false;
    }
  } catch {
    return false;
  }

  const zipSizes = readZipEntrySizes(tcZip);
  if (!zipSizes || zipSizes.size === 0) return false;

  const expectedCases = extractValidCaseNumbersFromNames(zipSizes.keys());
  if (expectedCases.length === 0) return false;

  for (const base of expectedCases) {
    const inName = `${base}.in`;
    const solName = `${base}.sol`;
    const inSize = statSizeOrNull(path.join(tcDir, inName));
    const solSize = statSizeOrNull(path.join(tcDir, solName));
    if (inSize === null || solSize === null) return false;

    const expectedInSize = zipSizes.get(inName);
    const expectedSolSize = zipSizes.get(solName);
    if (expectedInSize !== undefined && inSize !== expectedInSize) return false;
    if (expectedSolSize !== undefined && solSize !== expectedSolSize) return false;
  }

  return true;
}

const PYTHON_FLAT_EXTRACT_SCRIPT =
  'import os, sys, zipfile\n' +
  'zpath, dest = sys.argv[1], sys.argv[2]\n' +
  'os.makedirs(dest, exist_ok=True)\n' +
  'with zipfile.ZipFile(zpath) as z:\n' +
  '  for info in z.infolist():\n' +
  '    if info.is_dir(): continue\n' +
  '    name = info.filename.replace("\\\\", "/")\n' +
  '    parts = name.split("/")\n' +
  '    if name.startswith("/") or any(p in ("..", "__MACOSX", ".DS_Store") or p.startswith("._") for p in parts):\n' +
  '      continue\n' +
  '    base = parts[-1]\n' +
  '    if not (base.endswith(".in") or base.endswith(".sol")): continue\n' +
  '    with z.open(info) as src, open(os.path.join(dest, base), "wb") as dst:\n' +
  '      while True:\n' +
  '        chunk = src.read(1024 * 1024)\n' +
  '        if not chunk: break\n' +
  '        dst.write(chunk)\n';

function finalizeStagingDir(stagingDir: string, destDir: string, zipPath: string): void {
  writeZipStamp(stagingDir, zipPath);
  fs.mkdirSync(path.dirname(destDir), { recursive: true });
  fs.rmSync(destDir, { recursive: true, force: true });
  try {
    fs.renameSync(stagingDir, destDir);
  } catch {
    // Fallback if rename races with another concurrent extractor
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

function makeStagingDir(destDir: string): string {
  const parent = path.dirname(destDir);
  fs.mkdirSync(parent, { recursive: true });
  return path.join(
    parent,
    `.staging-${path.basename(destDir)}-${process.pid}-${crypto.randomBytes(4).toString('hex')}`
  );
}

function extractZipSync(zipPath: string, destDir: string): void {
  const stagingDir = makeStagingDir(destDir);
  fs.mkdirSync(stagingDir, { recursive: true });

  try {
    // -j junks directory paths so nested archives like testcases/1.in always land flat in destDir
    const unzipRes = spawnSync('unzip', ['-j', '-q', '-o', zipPath, '-d', stagingDir], {
      stdio: 'ignore',
    });
    if (unzipRes.status === 0) {
      finalizeStagingDir(stagingDir, destDir, zipPath);
      return;
    }

    for (const pyBin of ['python3', 'python']) {
      const pyRes = spawnSync(pyBin, ['-c', PYTHON_FLAT_EXTRACT_SCRIPT, zipPath, stagingDir], {
        stdio: 'ignore',
      });
      if (pyRes.status === 0) {
        finalizeStagingDir(stagingDir, destDir, zipPath);
        return;
      }
    }

    console.error(`Failed to unpack ${zipPath}: neither unzip nor python zipfile succeeded`);
  } finally {
    if (fs.existsSync(stagingDir)) {
      fs.rmSync(stagingDir, { recursive: true, force: true });
    }
  }
}

function runSpawnAsync(cmd: string, args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: 'ignore' });
    child.on('error', () => resolve(false));
    child.on('close', (code) => resolve(code === 0));
  });
}

async function extractZipAsync(zipPath: string, destDir: string): Promise<void> {
  const stagingDir = makeStagingDir(destDir);
  fs.mkdirSync(stagingDir, { recursive: true });

  try {
    if (await runSpawnAsync('unzip', ['-j', '-q', '-o', zipPath, '-d', stagingDir])) {
      finalizeStagingDir(stagingDir, destDir, zipPath);
      return;
    }

    for (const pyBin of ['python3', 'python']) {
      if (await runSpawnAsync(pyBin, ['-c', PYTHON_FLAT_EXTRACT_SCRIPT, zipPath, stagingDir])) {
        finalizeStagingDir(stagingDir, destDir, zipPath);
        return;
      }
    }

    console.error(`Failed to unpack ${zipPath}: neither unzip nor python zipfile succeeded`);
  } finally {
    if (fs.existsSync(stagingDir)) {
      fs.rmSync(stagingDir, { recursive: true, force: true });
    }
  }
}

/**
 * Ensures testcase files for a problem exist and are complete in the OS temp cache
 * (outside the workspace directory). Falls back to problems/<id>/testcases/ only if
 * no testcases.zip archive exists.
 */
export function ensureProblemTestcases(problemDir: string): string {
  const tcZip = path.join(problemDir, 'testcases.zip');
  if (!fs.existsSync(tcZip)) {
    return path.join(problemDir, 'testcases');
  }

  const cacheDir = getProblemTestcaseCacheDir(problemDir);
  if (isExtractedTestcasesComplete(cacheDir, tcZip)) {
    return cacheDir;
  }

  extractZipSync(tcZip, cacheDir);
  return cacheDir;
}

/**
 * Non-blocking background warm-up for a single problem's testcases into OS temp cache.
 * Deduplicates concurrent warmups for the same problem directory.
 */
export function warmupProblemTestcases(problemDir: string): Promise<string> {
  const tcZip = path.join(problemDir, 'testcases.zip');
  if (!fs.existsSync(tcZip)) {
    return Promise.resolve(path.join(problemDir, 'testcases'));
  }

  const cacheDir = getProblemTestcaseCacheDir(problemDir);
  if (isExtractedTestcasesComplete(cacheDir, tcZip)) {
    return Promise.resolve(cacheDir);
  }

  const key = path.resolve(problemDir);
  const existing = inflightWarmups.get(key);
  if (existing) return existing;

  const task = extractZipAsync(tcZip, cacheDir)
    .then(() => cacheDir)
    .finally(() => {
      inflightWarmups.delete(key);
    });
  inflightWarmups.set(key, task);
  return task;
}

/**
 * Unpacks all testcase archives into the OS temp cache (not called at boot;
 * kept exported for manual/offline pre-warming if desired).
 */
export function ensureAllTestcases(problemsRoot: string): void {
  if (!fs.existsSync(problemsRoot)) return;
  try {
    const dirs = fs.readdirSync(problemsRoot, { withFileTypes: true });
    for (const d of dirs) {
      if (d.isDirectory() && !d.name.startsWith('.')) {
        ensureProblemTestcases(path.join(problemsRoot, d.name));
      }
    }
  } catch (err) {
    console.error('Failed to unpack problem testcases:', err);
  }
}

/**
 * Removes legacy extracted `problems/<id>/testcases/` directories left behind
 * from older versions ONLY when a valid `problems/<id>/testcases.zip` archive
 * with at least one `.in`/`.sol` pair exists alongside it.
 * Returns the number of legacy directories removed.
 */
export function cleanupLegacyWorkspaceTestcases(problemsRoot: string): number {
  if (!fs.existsSync(problemsRoot)) return 0;
  let removed = 0;
  try {
    const dirs = fs.readdirSync(problemsRoot, { withFileTypes: true });
    for (const d of dirs) {
      if (!d.isDirectory() || d.name.startsWith('.')) continue;
      const problemDir = path.join(problemsRoot, d.name);
      const legacyDir = path.join(problemDir, 'testcases');
      if (!fs.existsSync(legacyDir)) continue;

      const tcZip = path.join(problemDir, 'testcases.zip');
      if (!fs.existsSync(tcZip)) continue;

      const zipSizes = readZipEntrySizes(tcZip);
      if (!zipSizes || extractValidCaseNumbersFromNames(zipSizes.keys()).length === 0) {
        continue;
      }

      try {
        if (fs.statSync(legacyDir).isDirectory()) {
          fs.rmSync(legacyDir, { recursive: true, force: true });
          removed += 1;
        }
      } catch {
        // ignore individual cleanup errors
      }
    }
  } catch (err) {
    console.error('Failed to clean legacy workspace testcases:', err);
  }
  return removed;
}
