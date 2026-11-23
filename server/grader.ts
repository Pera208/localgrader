import fs from 'node:fs';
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

interface RunnerJsonOutput {
  status: 'OK' | 'TLE' | 'RE' | 'MLE';
  exit_code: number | null;
  signal: number | null;
  time_ms: number;
  memory_kb: number;
  stdout: string;
  stderr: string;
}

export interface GradeOptions {
  source: 'local' | 'web';
  code?: string;
  filename?: string;
  onEvent?: (event: GradeStreamEvent) => void;
}

function runCommandWithTimeout(
  cmd: string,
  args: string[],
  cwd: string,
  timeoutMs: number
): Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 24 * 1024 * 1024) stdout += chunk.toString('utf-8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 1 * 1024 * 1024) stderr += chunk.toString('utf-8');
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: 1, stdout, stderr: err.message, timedOut });
    });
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
  const buildDir = path.join(workspaceRoot, '.build', `${entry.code}_${runId}`);
  const runnerScript = path.join(workspaceRoot, 'server', 'run_case.py');
  const totalCases = entry.testcaseNumbers.length;

  options.onEvent?.({ type: 'compiling', totalCases });

  try {
    const { driverPath } = stageBuildWorkspace(entry, buildDir, studentCode);
    const exePath = path.join(buildDir, 'solution_exec');

    const compileStart = performance.now();
    const compileRes = await runCommandWithTimeout(
      'g++',
      [
        '-std=c++17',
        '-O3',
        '-Wall',
        '-Wextra',
        '-Wno-unused-result',
        '-I.',
        path.basename(driverPath),
        '-o',
        exePath,
      ],
      buildDir,
      10_000
    );
    const compileTimeMs = Math.round(performance.now() - compileStart);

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

    options.onEvent?.({ type: 'compiled', compileTimeMs, totalCases });
    store.clearLastRunOutputs(entry.id);

    const caseResults: TestcaseResult[] = [];
    let passedCount = 0;
    let totalTimeMs = 0;
    let maxMemoryKb = 0;

    const tcDir = ensureProblemTestcases(entry.problemDir);
    for (let idx = 0; idx < entry.testcaseNumbers.length; idx++) {
      const caseNum = entry.testcaseNumbers[idx];
      const inPath = path.join(tcDir, `${caseNum}.in`);
      const solPath = path.join(tcDir, `${caseNum}.sol`);
      const expected = fs.readFileSync(solPath, 'utf-8');

      const runRes = await runCommandWithTimeout(
        'python3',
        [
          runnerScript,
          exePath,
          inPath,
          String(entry.timeLimitSec),
          String(entry.memoryLimitMb),
        ],
        buildDir,
        Math.ceil((entry.timeLimitSec + 2.5) * 1000)
      );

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

      // Save actual output for diff viewer
      store.saveCaseOutput(entry.id, caseNum, parsed.stdout);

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
