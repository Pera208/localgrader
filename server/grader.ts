import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import type {
  GradeResult,
  GradeStreamEvent,
  TestcaseResult,
  VerdictCode,
} from '../src/types/grader';
import {
  calculateScore,
  formatVerdictString,
  parseCompileError,
  verdictLabel,
} from './normalize';
import { checkProblemOutput } from './checkers';
import { collectFilesRecursive, isSourceFile, type CatalogEntry } from './registry';
import { ensureProblemTestcases } from './testcases';
import type { LocalStateStore } from './state';

const COMPILER_FLAGS = [
  '-std=c++17',
  '-O2',
  '-Wall',
  '-Wextra',
  '-Wno-unused-result',
];
const MAX_CACHED_BINARIES = 80;
const PASS_OUTPUT_CAP_BYTES = 256 * 1024;
const FAIL_OUTPUT_CAP_BYTES = 2 * 1024 * 1024;

interface RunnerJsonOutput {
  case_num?: string;
  status: 'OK' | 'TLE' | 'RE' | 'MLE';
  exit_code: number | null;
  signal: number | null;
  time_ms: number;
  memory_kb: number;
  stdout: string;
  stderr: string;
}

interface BatchCaseSpec {
  caseNum: string;
  inputPath: string;
}

export interface GradeOptions {
  source: 'local' | 'web';
  code?: string;
  filename?: string;
  onEvent?: (event: GradeStreamEvent) => void;
  signal?: AbortSignal;
}

function getTempBuildRoot(): string {
  return path.join(os.tmpdir(), 'cedt-localgrader-build');
}

function getBinaryCacheRoot(): string {
  return path.join(os.tmpdir(), 'cedt-localgrader-bin');
}

function pruneBinaryCache(cacheRoot: string): void {
  try {
    const entries = fs
      .readdirSync(cacheRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => {
        const full = path.join(cacheRoot, d.name);
        try {
          return { full, mtimeMs: fs.statSync(full).mtimeMs };
        } catch {
          return { full, mtimeMs: 0 };
        }
      });
    if (entries.length <= MAX_CACHED_BINARIES) return;
    entries.sort((a, b) => a.mtimeMs - b.mtimeMs);
    const toRemove = entries.slice(0, entries.length - MAX_CACHED_BINARIES);
    for (const item of toRemove) {
      fs.rmSync(item.full, { recursive: true, force: true });
    }
  } catch {
    // best-effort cache pruning
  }
}

function computeStagedBuildHash(
  entry: CatalogEntry,
  buildDir: string,
  driverName: string
): string {
  const hash = crypto.createHash('sha256');
  hash.update(`flags:${COMPILER_FLAGS.join(' ')}\n`);
  hash.update(`code:${entry.code}\ndriver:${driverName}\narchetype:${entry.archetype}\n`);
  const files = fs.readdirSync(buildDir).sort();
  for (const file of files) {
    const full = path.join(buildDir, file);
    try {
      if (!fs.statSync(full).isFile()) continue;
      hash.update(`file:${file}\0`);
      hash.update(fs.readFileSync(full));
      hash.update('\0');
    } catch {
      // ignore
    }
  }
  return hash.digest('hex').slice(0, 32);
}

function runCommandWithTimeout(
  cmd: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<{
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  aborted: boolean;
}> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ code: null, stdout: '', stderr: 'Aborted', timedOut: false, aborted: true });
      return;
    }

    const child = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let aborted = false;
    let killEscalation: ReturnType<typeof setTimeout> | null = null;

    const killChild = (gracefulFirst = false) => {
      try {
        child.kill(gracefulFirst ? 'SIGTERM' : 'SIGKILL');
      } catch {
        // ignore
      }
      if (gracefulFirst) {
        killEscalation = setTimeout(() => {
          try {
            child.kill('SIGKILL');
          } catch {
            // ignore
          }
        }, 350);
      }
    };

    const onAbort = () => {
      aborted = true;
      killChild(true);
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    const timer = setTimeout(() => {
      timedOut = true;
      killChild(false);
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 24 * 1024 * 1024) stdout += chunk.toString('utf-8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 1 * 1024 * 1024) stderr += chunk.toString('utf-8');
    });

    const cleanup = () => {
      clearTimeout(timer);
      if (killEscalation) clearTimeout(killEscalation);
      signal?.removeEventListener('abort', onAbort);
    };

    child.on('close', (code) => {
      cleanup();
      resolve({ code, stdout, stderr, timedOut, aborted });
    });

    child.on('error', (err) => {
      cleanup();
      resolve({ code: 1, stdout, stderr: err.message, timedOut, aborted });
    });
  });
}

function runBatchTestcases(
  runnerScript: string,
  exePath: string,
  timeLimitSec: number,
  memoryLimitMb: number,
  buildDir: string,
  cases: BatchCaseSpec[],
  onCaseOutput: (caseNum: string, output: RunnerJsonOutput) => void,
  signal?: AbortSignal
): Promise<{
  completedCount: number;
  timedOut: boolean;
  aborted: boolean;
  stderr: string;
}> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ completedCount: 0, timedOut: false, aborted: true, stderr: '' });
      return;
    }

    const child = spawn(
      'python3',
      [
        runnerScript,
        '--batch',
        exePath,
        String(timeLimitSec),
        String(memoryLimitMb),
        buildDir,
      ],
      { cwd: buildDir, stdio: ['pipe', 'pipe', 'pipe'] }
    );

    const perCaseWatchdogMs = Math.ceil((timeLimitSec + 3.5) * 1000);
    let completedCount = 0;
    let timedOut = false;
    let aborted = false;
    let stderr = '';
    let lineBuffer = '';
    let settled = false;

    let watchdog: ReturnType<typeof setTimeout> | null = null;
    let killEscalation: ReturnType<typeof setTimeout> | null = null;

    const clearTimers = () => {
      if (watchdog !== null) {
        clearTimeout(watchdog);
        watchdog = null;
      }
      if (killEscalation !== null) {
        clearTimeout(killEscalation);
        killEscalation = null;
      }
    };

    const terminateRunner = () => {
      // Send SIGTERM first so run_case.py immediately SIGKILLs its active C++ child process group
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      killEscalation = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      }, 350);
    };

    const armWatchdog = () => {
      if (watchdog !== null) clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        timedOut = true;
        terminateRunner();
      }, perCaseWatchdogMs);
    };

    const onAbort = () => {
      aborted = true;
      terminateRunner();
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    armWatchdog();

    const processLine = (rawLine: string) => {
      if (aborted) return;
      const trimmed = rawLine.trim();
      if (!trimmed) return;
      let parsed: RunnerJsonOutput;
      try {
        parsed = JSON.parse(trimmed) as RunnerJsonOutput;
      } catch {
        return;
      }
      const expectedSpec = cases[completedCount];
      const caseNum = parsed.case_num ?? expectedSpec?.caseNum;
      if (!caseNum) return;
      completedCount += 1;
      if (completedCount < cases.length) {
        armWatchdog();
      } else if (watchdog !== null) {
        clearTimeout(watchdog);
        watchdog = null;
      }
      onCaseOutput(caseNum, parsed);
    };

    child.stdout.setEncoding('utf-8');
    child.stdout.on('data', (chunk: string) => {
      if (aborted) return;
      lineBuffer += chunk;
      let nlIdx = lineBuffer.indexOf('\n');
      while (nlIdx >= 0) {
        const line = lineBuffer.slice(0, nlIdx);
        lineBuffer = lineBuffer.slice(nlIdx + 1);
        processLine(line);
        nlIdx = lineBuffer.indexOf('\n');
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 256 * 1024) stderr += chunk.toString('utf-8');
    });

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimers();
      signal?.removeEventListener('abort', onAbort);
      if (!aborted && lineBuffer.trim()) {
        processLine(lineBuffer);
        lineBuffer = '';
      }
      resolve({ completedCount, timedOut, aborted, stderr });
    };

    child.on('close', finish);
    child.on('error', (err) => {
      stderr = stderr || err.message;
      finish();
    });

    try {
      child.stdin.write(JSON.stringify({ cases }));
      child.stdin.end();
    } catch {
      // ignore EPIPE if child exited immediately
    }
  });
}

function stageBuildWorkspace(
  entry: CatalogEntry,
  buildDir: string,
  studentCode: string
): { driverPath: string } {
  fs.mkdirSync(buildDir, { recursive: true });

  const attDir = path.join(entry.problemDir, 'attachment');
  const mgrDir = path.join(entry.problemDir, 'managers');

  if (entry.archetype === 'STANDALONE_CPP' || entry.archetype === 'SINGLE_FILE') {
    const targetName = entry.driverFile || 'main.cpp';
    const driverPath = path.join(buildDir, targetName);
    fs.writeFileSync(driverPath, studentCode, 'utf-8');
    return { driverPath };
  }

  // STUDENT_HEADER:
  // 1. Copy source files (.h, .hpp, .cpp) from attachment/ (flattening nested folders like attachment/student/)
  for (const rel of collectFilesRecursive(attDir)) {
    if (!isSourceFile(rel)) continue;
    const base = path.basename(rel);
    fs.copyFileSync(path.join(attDir, rel), path.join(buildDir, base));
  }

  // 2. Overlay ALL source files from managers/ on top (strict Manager Overlay Priority)
  for (const rel of collectFilesRecursive(mgrDir)) {
    if (!isSourceFile(rel)) continue;
    const base = path.basename(rel);
    fs.copyFileSync(path.join(mgrDir, rel), path.join(buildDir, base));
  }

  // 3. Write student header to BOTH student.h and original attachment header name(s)
  const aliases = new Set<string>(['student.h', entry.starterFilename, ...entry.headerAliases]);
  for (const alias of aliases) {
    if (!alias) continue;
    fs.writeFileSync(path.join(buildDir, path.basename(alias)), studentCode, 'utf-8');
  }

  const driverPath = path.join(buildDir, entry.driverFile);
  return { driverPath };
}

export class GradeAbortedError extends Error {
  constructor() {
    super('Grading canceled');
    this.name = 'AbortError';
  }
}

export async function gradeProblem(
  workspaceRoot: string,
  entry: CatalogEntry,
  store: LocalStateStore,
  options: GradeOptions
): Promise<GradeResult> {
  const filename = options.filename ? path.basename(options.filename) : entry.starterFilename;

  let studentCode: string;
  if (options.source === 'web' && typeof options.code === 'string') {
    // Persist web submission to solutions/<code_name>/ per SPEC.md §6.1
    store.writeSolution(entry, options.code, filename);
    studentCode = options.code;
  } else {
    const sol = store.ensureSolutionScaffolded(entry);
    studentCode = sol.content;
  }

  const runId = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const buildDir = path.join(getTempBuildRoot(), 'staging', `${entry.code}_${runId}`);
  const runnerScript = path.join(workspaceRoot, 'server', 'run_case.py');
  const totalCases = entry.testcaseNumbers.length;

  options.onEvent?.({ type: 'compiling', totalCases });

  try {
    if (options.signal?.aborted) {
      throw new GradeAbortedError();
    }

    const { driverPath } = stageBuildWorkspace(entry, buildDir, studentCode);
    const driverName = path.basename(driverPath);
    const buildHash = computeStagedBuildHash(entry, buildDir, driverName);
    const binCacheRoot = getBinaryCacheRoot();
    const cachedBinDir = path.join(binCacheRoot, buildHash);
    const cachedExePath = path.join(cachedBinDir, 'solution_exec');

    let exePath = path.join(buildDir, 'solution_exec');
    let compileTimeMs = 0;

    if (fs.existsSync(cachedExePath)) {
      // Touch cache directory mtime for LRU pruning and reuse compiled binary (0ms compile)
      exePath = cachedExePath;
      try {
        const now = new Date();
        fs.utimesSync(cachedBinDir, now, now);
      } catch {
        // ignore
      }
    } else {
      const compileStart = performance.now();
      const compileRes = await runCommandWithTimeout(
        'g++',
        [...COMPILER_FLAGS, '-I.', driverName, '-o', exePath],
        buildDir,
        10_000,
        options.signal
      );
      compileTimeMs = Math.round(performance.now() - compileStart);

      if (compileRes.aborted || options.signal?.aborted) {
        throw new GradeAbortedError();
      }

      if (compileRes.timedOut || compileRes.code !== 0 || !fs.existsSync(exePath)) {
        const stderr = compileRes.timedOut
          ? 'Compilation timed out after 10.0s'
          : compileRes.stderr || 'Compilation failed with non-zero exit code';
        const compileError = parseCompileError(stderr);
        const cases: TestcaseResult[] = entry.testcaseNumbers.map((caseNum) => ({
          caseNum,
          verdict: 'C',
          label: verdictLabel('C'),
          timeMs: 0,
          memoryKb: 0,
        }));
        const verdicts: VerdictCode[] = cases.map(() => 'C');
        const result: GradeResult = {
          problemId: entry.id,
          source: options.source,
          filename,
          gradedAt: new Date().toISOString(),
          compiled: false,
          compileError,
          compileTimeMs,
          score: 0,
          maxScore: 100,
          passedCount: 0,
          totalCount: totalCases,
          totalTimeMs: 0,
          maxMemoryKb: 0,
          verdictString: formatVerdictString(verdicts),
          cases,
          status: 'attempted',
        };
        store.clearLastRunOutputs(entry.id);
        const persisted = store.recordGradeResult(result);
        result.status = persisted.status;
        options.onEvent?.({ type: 'compile_error', result });
        return result;
      }

      // Atomically populate OS temp binary cache for instant re-grades on unchanged source
      try {
        fs.mkdirSync(cachedBinDir, { recursive: true });
        const tmpCached = path.join(cachedBinDir, `.tmp_${process.pid}_${runId}`);
        fs.copyFileSync(exePath, tmpCached);
        fs.chmodSync(tmpCached, 0o755);
        fs.renameSync(tmpCached, cachedExePath);
        pruneBinaryCache(binCacheRoot);
      } catch {
        // non-fatal if cache write races
      }
    }

    if (options.signal?.aborted) {
      throw new GradeAbortedError();
    }

    options.onEvent?.({ type: 'compiled', compileTimeMs, totalCases });
    store.clearLastRunOutputs(entry.id);

    const caseResults: TestcaseResult[] = [];
    let passedCount = 0;
    let totalTimeMs = 0;
    let maxMemoryKb = 0;

    const tcDir = ensureProblemTestcases(entry.problemDir);
    const batchSpecs: BatchCaseSpec[] = entry.testcaseNumbers.map((caseNum) => ({
      caseNum,
      inputPath: path.join(tcDir, `${caseNum}.in`),
    }));

    const recordCase = (idx: number, caseNum: string, parsed: RunnerJsonOutput) => {
      const inPath = path.join(tcDir, `${caseNum}.in`);
      const solPath = path.join(tcDir, `${caseNum}.sol`);
      const expected = fs.readFileSync(solPath, 'utf-8');

      let verdict: VerdictCode;
      if (parsed.status === 'TLE') {
        verdict = 'T';
      } else if (parsed.status === 'MLE') {
        verdict = 'M';
      } else if (parsed.status === 'RE') {
        verdict = 'x';
      } else {
        const matched = checkProblemOutput(entry.code, inPath, expected, parsed.stdout);
        verdict = matched ? 'P' : '-';
      }

      if (verdict === 'P') passedCount++;
      totalTimeMs += parsed.time_ms;
      maxMemoryKb = Math.max(maxMemoryKb, parsed.memory_kb);

      // Cap stored diff output (256KB for AC, 2MB for failures) to keep /tmp fast & lean
      const capBytes = verdict === 'P' ? PASS_OUTPUT_CAP_BYTES : FAIL_OUTPUT_CAP_BYTES;
      store.saveCaseOutput(entry.id, caseNum, parsed.stdout, capBytes);

      const tcResult: TestcaseResult = {
        caseNum,
        verdict,
        label: verdictLabel(verdict),
        timeMs: Math.round(parsed.time_ms * 100) / 100,
        memoryKb: parsed.memory_kb,
        exitCode: parsed.exit_code,
        signal: parsed.signal,
        errorPreview: parsed.stderr ? parsed.stderr.slice(0, 300) : undefined,
      };
      caseResults.push(tcResult);
      options.onEvent?.({
        type: 'case',
        index: idx,
        totalCases,
        result: tcResult,
      });
    };

    const batchOutcome = await runBatchTestcases(
      runnerScript,
      exePath,
      entry.timeLimitSec,
      entry.memoryLimitMb,
      buildDir,
      batchSpecs,
      (caseNum, parsed) => {
        const idx = caseResults.length;
        recordCase(idx, caseNum, parsed);
      },
      options.signal
    );

    if (batchOutcome.aborted || options.signal?.aborted) {
      throw new GradeAbortedError();
    }

    // Self-healing fallback: if batch runner was interrupted or timed out mid-run,
    // finish any remaining testcases cleanly in isolated single-case runs.
    for (let idx = caseResults.length; idx < entry.testcaseNumbers.length; idx++) {
      if (options.signal?.aborted) {
        throw new GradeAbortedError();
      }

      const caseNum = entry.testcaseNumbers[idx];
      if (idx === batchOutcome.completedCount && batchOutcome.timedOut) {
        recordCase(idx, caseNum, {
          status: 'TLE',
          exit_code: null,
          signal: 9,
          time_ms: entry.timeLimitSec * 1000,
          memory_kb: 0,
          stdout: '',
          stderr: batchOutcome.stderr || 'Runner watchdog timeout',
        });
        continue;
      }

      const inPath = path.join(tcDir, `${caseNum}.in`);
      const runRes = await runCommandWithTimeout(
        'python3',
        [
          runnerScript,
          exePath,
          inPath,
          String(entry.timeLimitSec),
          String(entry.memoryLimitMb),
          buildDir,
        ],
        buildDir,
        Math.ceil((entry.timeLimitSec + 2.5) * 1000),
        options.signal
      );

      if (runRes.aborted || options.signal?.aborted) {
        throw new GradeAbortedError();
      }

      let parsed: RunnerJsonOutput;
      try {
        parsed = JSON.parse(runRes.stdout) as RunnerJsonOutput;
      } catch {
        parsed = {
          status: runRes.timedOut ? 'TLE' : 'RE',
          exit_code: runRes.code,
          signal: null,
          time_ms: runRes.timedOut ? entry.timeLimitSec * 1000 : 0,
          memory_kb: 0,
          stdout: '',
          stderr: runRes.stderr || 'Runner failed to parse execution output',
        };
      }
      recordCase(idx, caseNum, parsed);
    }

    const score = calculateScore(passedCount, totalCases);
    const result: GradeResult = {
      problemId: entry.id,
      source: options.source,
      filename,
      gradedAt: new Date().toISOString(),
      compiled: true,
      compileError: null,
      compileTimeMs,
      score,
      maxScore: 100,
      passedCount,
      totalCount: totalCases,
      totalTimeMs: Math.round(totalTimeMs * 100) / 100,
      maxMemoryKb,
      verdictString: formatVerdictString(caseResults.map((c) => c.verdict)),
      cases: caseResults,
      status: score >= 100 ? 'solved' : 'attempted',
    };

    const persisted = store.recordGradeResult(result);
    result.status = persisted.status;
    options.onEvent?.({ type: 'done', result });
    return result;
  } finally {
    // Clean up ephemeral staging workspace
    try {
      fs.rmSync(buildDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}
