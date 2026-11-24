import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const EOCD_SIGNATURE = 0x06054b50;

/**
 * Reads the total entry count from a zip file's End of Central Directory (EOCD)
 * record in O(1) without spawning an external process.
 * Returns null if the file cannot be parsed cleanly.
 */
export function readZipEntryCount(zipPath: string): number | null {
  try {
    const stat = fs.statSync(zipPath);
    if (!stat.isFile() || stat.size < 22) return null;
    const readSize = Math.min(stat.size, 1024);
    const buf = Buffer.allocUnsafe(readSize);
    const fd = fs.openSync(zipPath, 'r');
    try {
      fs.readSync(fd, buf, 0, readSize, stat.size - readSize);
    } finally {
      fs.closeSync(fd);
    }
    for (let i = readSize - 22; i >= 0; i--) {
      if (buf.readUInt32LE(i) === EOCD_SIGNATURE) {
        return buf.readUInt16LE(i + 10);
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Reads every entry name -> size from a zip file by parsing it with Python's
 * zipfile module. Returns null when the zip can't be parsed (e.g. missing or
 * unreadable), so callers degrade gracefully instead of forcing a re-extract.
 */
export function readZipEntrySizes(zipPath: string): Map<string, number> | null {
  const pyScript =
    'import sys, json, zipfile\n' +
    'try:\n' +
    '  z = zipfile.ZipFile(sys.argv[1])\n' +
    '  print(json.dumps({i.filename: i.file_size for i in z.infolist()}))\n' +
    'except Exception:\n' +
    '  print("null")';
  const res = spawnSync('python3', ['-c', pyScript, zipPath], {
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  if (res.status !== 0) return null;
  const raw = res.stdout.toString('utf-8').trim();
  try {
    const parsed = JSON.parse(raw) as Record<string, number> | null;
    if (parsed === null || typeof parsed !== 'object') return null;
    // Accept entries that are stored under a leading directory (e.g. "testcases/")
    // by also indexing their basename, so lookups work against flat layouts.
    const sizes = new Map<string, number>();
    for (const [name, size] of Object.entries(parsed)) {
      sizes.set(name, size);
      const slash = name.indexOf('/');
      if (slash >= 0 && !sizes.has(name.slice(slash + 1))) {
        sizes.set(name.slice(slash + 1), size);
      }
    }
    return sizes;
  } catch {
    return null;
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

function isExtractedTestcasesComplete(tcDir: string, tcZip: string): boolean {
  if (!fs.existsSync(tcDir)) return false;
  let files: string[];
  try {
    files = fs.readdirSync(tcDir);
  } catch {
    return false;
  }

  const inBases = new Set<string>();
  const solBases = new Set<string>();
  for (const f of files) {
    if (f.endsWith('.in')) inBases.add(f.slice(0, -3));
    else if (f.endsWith('.sol')) solBases.add(f.slice(0, -4));
  }

  if (inBases.size === 0 || inBases.size !== solBases.size) {
    return false;
  }
  for (const base of inBases) {
    if (!solBases.has(base)) return false;
  }

  // Verify extracted pair count covers every .in/.sol entry inside testcases.zip
  const zipEntries = readZipEntryCount(tcZip);
  if (zipEntries !== null && inBases.size * 2 < zipEntries) {
    return false;
  }

  // Verify on-disk file sizes match the zip entries. Stale, truncated or
  // replaced copies on disk must trigger re-extraction instead of being trusted.
  const zipSizes = readZipEntrySizes(tcZip);
  if (zipSizes) {
    for (const base of inBases) {
      const inSize = statSizeOrNull(path.join(tcDir, `${base}.in`));
      const solSize = statSizeOrNull(path.join(tcDir, `${base}.sol`));
      const inZip = zipSizes.get(`${base}.in`);
      const solZip = zipSizes.get(`${base}.sol`);
      if (inZip !== undefined && inSize !== null && inZip !== inSize) return false;
      if (solZip !== undefined && solSize !== null && solZip !== solSize) return false;
    }
  }

  return true;
}

function extractZip(zipPath: string, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });

  const unzipRes = spawnSync('unzip', ['-q', '-o', zipPath, '-d', destDir], {
    stdio: 'ignore',
  });
  if (unzipRes.status === 0) return;

  const pyScript = 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])';
  for (const pyBin of ['python3', 'python']) {
    const pyRes = spawnSync(pyBin, ['-c', pyScript, zipPath, destDir], {
      stdio: 'ignore',
    });
    if (pyRes.status === 0) return;
  }

  console.error(`Failed to unpack ${zipPath}: neither unzip nor python zipfile succeeded`);
}

/**
 * Ensures testcase files for a problem exist and are complete on disk.
 * If problems/<id>/testcases.zip exists and problems/<id>/testcases/ is missing,
 * empty, or partial (e.g. stray single file or missing cases), unpacks testcases.zip.
 */
export function ensureProblemTestcases(problemDir: string): string {
  const tcDir = path.join(problemDir, 'testcases');
  const tcZip = path.join(problemDir, 'testcases.zip');

  if (!fs.existsSync(tcZip)) {
    return tcDir;
  }

  if (isExtractedTestcasesComplete(tcDir, tcZip)) {
    return tcDir;
  }

  extractZip(tcZip, tcDir);
  return tcDir;
}

/**
 * Ensures all testcase archives are unpacked across all problems.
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
