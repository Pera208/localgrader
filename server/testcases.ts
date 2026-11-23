import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

/**
 * Ensures testcase files for a problem exist on disk.
 * If problems/<id>/testcases/ does not exist or is empty,
 * unpacks problems/<id>/testcases.zip into problems/<id>/testcases/.
 */
export function ensureProblemTestcases(problemDir: string): string {
  const tcDir = path.join(problemDir, 'testcases');
  if (fs.existsSync(tcDir)) {
    try {
      const files = fs.readdirSync(tcDir);
      if (files.some((f) => f.endsWith('.in') || f.endsWith('.sol'))) {
        return tcDir;
      }
    } catch {
      // Fall through to unpack
    }
  }

  const tcZip = path.join(problemDir, 'testcases.zip');
  if (fs.existsSync(tcZip)) {
    fs.mkdirSync(tcDir, { recursive: true });
    try {
      execSync(`unzip -q -o "${tcZip}" -d "${tcDir}"`, { stdio: 'ignore' });
    } catch {
      try {
        execSync(
          `python3 -c "import zipfile; zipfile.ZipFile('${tcZip}').extractall('${tcDir}')"`,
          { stdio: 'ignore' }
        );
      } catch (err) {
        console.error(`Failed to unpack ${tcZip}:`, err);
      }
    }
  }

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
