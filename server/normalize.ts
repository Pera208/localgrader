import type { CompileErrorInfo, DiffLine, VerdictCode } from '../src/types/grader';

/**
 * Normalize program output per SPEC.md §7.3:
 * 1. Normalize line endings: \r\n -> \n (and lone \r -> \n)
 * 2. Strip trailing whitespace from each line
 * 3. Strip trailing empty lines
 */
export function normalizeOutput(text: string): string {
  const normalizedEndings = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalizedEndings.split('\n').map((line) => line.replace(/[ \t]+$/g, ''));

  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  return lines.join('\n');
}

const SCRAPED_PREVIEW_CAP_BYTES = 2048;

export function isScrapedPreviewTruncated(raw: string): boolean {
  return Buffer.byteLength(raw, 'utf-8') === SCRAPED_PREVIEW_CAP_BYTES;
}

export function outputsMatch(expected: string, actual: string): boolean {
  if (normalizeOutput(expected) === normalizeOutput(actual)) {
    return true;
  }

  // Some scraped Cafe Grader .sol files are capped at exactly 2048 bytes mid-line.
  // Verify every complete line matches identically and the final partial line is an exact prefix.
  if (isScrapedPreviewTruncated(expected)) {
    const expNorm = expected.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const actNorm = actual.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    if (actNorm.startsWith(expNorm)) {
      return true;
    }

    const expLines = expNorm.split('\n');
    const actLines = actNorm.split('\n');
    if (actLines.length < expLines.length) return false;

    for (let i = 0; i < expLines.length - 1; i++) {
      if (expLines[i].replace(/[ \t]+$/g, '') !== actLines[i].replace(/[ \t]+$/g, '')) {
        return false;
      }
    }

    const lastExp = expLines[expLines.length - 1];
    if (lastExp === '') return true;
    const lastAct = actLines[expLines.length - 1] ?? '';
    return lastAct.startsWith(lastExp);
  }

  return false;
}

export function verdictLabel(code: VerdictCode): string {
  switch (code) {
    case 'P':
      return 'Accepted';
    case '-':
      return 'Wrong Answer';
    case 'T':
      return 'Time Limit Exceeded';
    case 'x':
      return 'Runtime Error';
    case 'C':
      return 'Compile Error';
    case 'M':
      return 'Memory Limit Exceeded';
  }
}

export function formatVerdictString(verdicts: VerdictCode[]): string {
  if (verdicts.length === 0) return '[ ]';
  return `[ ${verdicts.join(' ')} ]`;
}

export function calculateScore(passedCount: number, totalCount: number): number {
  if (totalCount <= 0) return 0;
  return Math.round((passedCount / totalCount) * 100);
}

export function computeSideBySideDiff(
  expectedRaw: string,
  actualRaw: string,
  maxLines = 400
): {
  lines: DiffLine[];
  totalLines: number;
  truncated: boolean;
  mismatchCount: number;
  expectedNormalized: string;
  actualNormalized: string;
} {
  const effectiveActualRaw =
    isScrapedPreviewTruncated(expectedRaw) && outputsMatch(expectedRaw, actualRaw)
      ? expectedRaw
      : actualRaw;
  const expectedNormalized = normalizeOutput(expectedRaw);
  const actualNormalized = normalizeOutput(effectiveActualRaw);

  const expLines = expectedNormalized === '' ? [] : expectedNormalized.split('\n');
  const actLines = actualNormalized === '' ? [] : actualNormalized.split('\n');
  const totalLines = Math.max(expLines.length, actLines.length);

  let mismatchCount = 0;
  const lines: DiffLine[] = [];

  for (let i = 0; i < totalLines; i++) {
    const exp = i < expLines.length ? expLines[i] : null;
    const act = i < actLines.length ? actLines[i] : null;

    let status: DiffLine['status'];
    if (exp === act) {
      status = 'equal';
    } else if (exp === null && act !== null) {
      status = 'added';
      mismatchCount++;
    } else if (exp !== null && act === null) {
      status = 'removed';
      mismatchCount++;
    } else {
      status = 'changed';
      mismatchCount++;
    }

    if (i < maxLines) {
      lines.push({
        lineNumber: i + 1,
        expected: exp,
        actual: act,
        status,
      });
    }
  }

  return {
    lines,
    totalLines,
    truncated: totalLines > maxLines,
    mismatchCount,
    expectedNormalized,
    actualNormalized,
  };
}

/**
 * Extracts the primary compiler diagnostic from g++ stderr so the UI can display
 * a focused file:line + primary error callout instead of noisy template backtraces.
 */
export function parseCompileError(stderr: string): CompileErrorInfo {
  const rawStderr = stderr.trim();
  const lines = rawStderr.split(/\r?\n/);

  let warningCount = 0;
  for (const l of lines) {
    if (/:\s*warning:/i.test(l)) warningCount++;
  }

  // Standard g++ error format: file:line:col: error: message (or fatal error:)
  const errRegex = /^([^:\n]+):(\d+):(\d+):\s*(?:fatal\s+)?error:\s*(.+)$/;
  const altErrRegex = /^([^:\n]+):(\d+):\s*(?:fatal\s+)?error:\s*(.+)$/;

  // Prefer errors in student files over driver headers when both exist
  let firstMatch: { file: string; line: number; column: number | null; message: string } | null =
    null;

  for (const rawLine of lines) {
    const m = rawLine.match(errRegex);
    if (m) {
      const file = m[1].replace(/^\.\//, '');
      const candidate = {
        file,
        line: Number(m[2]),
        column: Number(m[3]),
        message: m[4].trim(),
      };
      if (!firstMatch) firstMatch = candidate;
      if (/student\.h|main\.cpp|replace\.h|shift\.h|densegraph\.h|sparsegraph\.h|tree\.h/i.test(file)) {
        return {
          ...candidate,
          rawStderr,
          warningCount,
        };
      }
      continue;
    }

    const m2 = rawLine.match(altErrRegex);
    if (m2 && !firstMatch) {
      firstMatch = {
        file: m2[1].replace(/^\.\//, ''),
        line: Number(m2[2]),
        column: null,
        message: m2[3].trim(),
      };
    }
  }

  if (firstMatch) {
    return {
      ...firstMatch,
      rawStderr,
      warningCount,
    };
  }

  // Linker error fallback (e.g. undefined reference)
  const linkerLine = lines.find((l) => /undefined reference|ld returned|multiple definition/i.test(l));
  if (linkerLine) {
    return {
      file: null,
      line: null,
      column: null,
      message: linkerLine.trim(),
      rawStderr,
      warningCount,
    };
  }

  return {
    file: null,
    line: null,
    column: null,
    message: lines[0] || 'Compilation failed',
    rawStderr,
    warningCount,
  };
}
