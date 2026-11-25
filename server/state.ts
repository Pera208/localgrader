import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { GradeResult, SolveStatus, SolutionResponse, TestcaseResult } from '../src/types/grader';
import {
  collectFilesRecursive,
  getDefaultStarterTemplate,
  isSourceFile,
  type CatalogEntry,
} from './registry';

export interface ProblemPersistedState {
  status: SolveStatus;
  bestScore: number | null;
  lastScore: number | null;
  lastVerdictString: string | null;
  lastTotalTimeMs: number | null;
  lastGradedAt: string | null;
  lastResult: GradeResult | null;
}

type StateFile = Record<string, ProblemPersistedState>;

export class LocalStateStore {
  private solutionsRoot: string;
  private buildRoot: string;
  private stateFilePath: string;
  private state: StateFile = {};

  constructor(workspaceRoot: string) {
    this.solutionsRoot = path.join(workspaceRoot, 'solutions');
    const wsHash = crypto
      .createHash('sha256')
      .update(path.resolve(workspaceRoot))
      .digest('hex')
      .slice(0, 10);
    this.buildRoot = path.join(os.tmpdir(), 'cedt-localgrader-build', wsHash);
    this.stateFilePath = path.join(this.solutionsRoot, '.grader_state.json');
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(this.stateFilePath)) {
        this.state = JSON.parse(fs.readFileSync(this.stateFilePath, 'utf-8'));
      }
    } catch {
      this.state = {};
    }
  }

  private save(): void {
    fs.mkdirSync(this.solutionsRoot, { recursive: true });
    fs.writeFileSync(this.stateFilePath, JSON.stringify(this.state, null, 2), 'utf-8');
  }

  getProblemState(id: string): ProblemPersistedState | undefined {
    return this.state[id];
  }

  getAllStates(): Record<string, ProblemPersistedState> {
    return { ...this.state };
  }

  markRemoteSolved(problemId: string, remoteScore = 100): boolean {
    const prev = this.state[problemId];
    if (prev && prev.status === 'solved' && (prev.bestScore ?? 0) >= 100) {
      return false;
    }

    const score = Math.min(100, Math.max(0, Math.round(remoteScore)));
    this.state[problemId] = {
      status: score >= 100 ? 'solved' : 'attempted',
      bestScore: prev?.bestScore != null ? Math.max(prev.bestScore, score) : score,
      lastScore: prev?.lastScore ?? score,
      lastVerdictString: prev?.lastVerdictString ?? (score >= 100 ? '[ Official 100/100 ]' : null),
      lastTotalTimeMs: prev?.lastTotalTimeMs ?? null,
      lastGradedAt: prev?.lastGradedAt ?? new Date().toISOString(),
      lastResult: prev?.lastResult ?? null,
    };
    this.save();
    return true;
  }

  recordGradeResult(result: GradeResult): ProblemPersistedState {
    const prev = this.state[result.problemId];
    const bestScore =
      prev?.bestScore !== null && prev?.bestScore !== undefined
        ? Math.max(prev.bestScore, result.score)
        : result.score;

    const status: SolveStatus =
      bestScore >= 100 || result.score >= 100
        ? 'solved'
        : 'attempted';

    const updated: ProblemPersistedState = {
      status,
      bestScore,
      lastScore: result.score,
      lastVerdictString: result.verdictString,
      lastTotalTimeMs: result.totalTimeMs,
      lastGradedAt: result.gradedAt,
      lastResult: result,
    };

    this.state[result.problemId] = updated;
    this.save();
    return updated;
  }

  /**
   * Copies supporting attachment source files (main.cpp, list.h, map_bst.h, etc.)
   * into solutions/<code>/ if they do not already exist, so students get full
   * IDE IntelliSense and can compile/run locally without ever overwriting edits.
   */
  scaffoldSupportingAttachments(entry: CatalogEntry): string[] {
    if (entry.archetype !== 'STUDENT_HEADER') return [];
    const attDir = path.join(entry.problemDir, 'attachment');
    if (!fs.existsSync(attDir)) return [];

    const solDir = path.join(this.solutionsRoot, entry.code);
    fs.mkdirSync(solDir, { recursive: true });

    const copied: string[] = [];
    const starterBase = path.basename(entry.starterFilename);

    for (const rel of collectFilesRecursive(attDir)) {
      if (!isSourceFile(rel)) continue;
      const base = path.basename(rel);
      if (base === starterBase) continue;
      const destPath = path.join(solDir, base);
      if (!fs.existsSync(destPath)) {
        fs.copyFileSync(path.join(attDir, rel), destPath);
        copied.push(base);
      }
    }

    return copied;
  }

  /**
   * Backfills missing attachment support files for any solutions/<code>/ folders
   * that already exist on disk (non-destructive: never overwrites existing files).
   */
  syncExistingSolutionAttachments(entries: CatalogEntry[]): number {
    let copiedCount = 0;
    for (const entry of entries) {
      const solDir = path.join(this.solutionsRoot, entry.code);
      if (!fs.existsSync(solDir)) continue;
      copiedCount += this.scaffoldSupportingAttachments(entry).length;
    }
    return copiedCount;
  }

  ensureSolutionScaffolded(entry: CatalogEntry): SolutionResponse {
    const solDir = path.join(this.solutionsRoot, entry.code);
    const targetFile = path.join(solDir, entry.starterFilename);
    let scaffolded = false;

    if (!fs.existsSync(solDir)) {
      fs.mkdirSync(solDir, { recursive: true });
    }

    const copiedAttachments = this.scaffoldSupportingAttachments(entry);
    if (copiedAttachments.length > 0) {
      scaffolded = true;
    }

    if (!fs.existsSync(targetFile)) {
      const starter = getDefaultStarterTemplate(entry);
      fs.writeFileSync(targetFile, starter, 'utf-8');
      scaffolded = true;
    }

    const stat = fs.statSync(targetFile);
    const content = fs.readFileSync(targetFile, 'utf-8');

    return {
      problemId: entry.id,
      filename: entry.starterFilename,
      relativePath: path.posix.join('solutions', entry.code, entry.starterFilename),
      content,
      mtimeMs: stat.mtimeMs,
      scaffolded,
      archetype: entry.archetype,
    };
  }

  writeSolution(entry: CatalogEntry, code: string, filename?: string): SolutionResponse {
    const safeName = filename ? path.basename(filename) : entry.starterFilename;
    const solDir = path.join(this.solutionsRoot, entry.code);
    fs.mkdirSync(solDir, { recursive: true });
    this.scaffoldSupportingAttachments(entry);
    const targetFile = path.join(solDir, safeName);
    fs.writeFileSync(targetFile, code, 'utf-8');
    const stat = fs.statSync(targetFile);

    return {
      problemId: entry.id,
      filename: safeName,
      relativePath: path.posix.join('solutions', entry.code, safeName),
      content: code,
      mtimeMs: stat.mtimeMs,
      scaffolded: false,
      archetype: entry.archetype,
    };
  }

  resetSolution(entry: CatalogEntry): SolutionResponse {
    this.scaffoldSupportingAttachments(entry);
    const starter = getDefaultStarterTemplate(entry);
    return this.writeSolution(entry, starter, entry.starterFilename);
  }

  getLastRunOutputDir(problemId: string): string {
    return path.join(this.buildRoot, 'last_runs', problemId);
  }

  saveCaseOutput(
    problemId: string,
    caseNum: string,
    actualStdout: string,
    maxBytes = 2 * 1024 * 1024
  ): void {
    const dir = this.getLastRunOutputDir(problemId);
    fs.mkdirSync(dir, { recursive: true });
    const capped =
      actualStdout.length > maxBytes ? actualStdout.slice(0, maxBytes) : actualStdout;
    fs.writeFileSync(path.join(dir, `${caseNum}.out`), capped, 'utf-8');
  }

  clearLastRunOutputs(problemId: string): void {
    const dir = this.getLastRunOutputDir(problemId);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  readCaseOutput(problemId: string, caseNum: string): string | null {
    const p = path.join(this.getLastRunOutputDir(problemId), `${caseNum}.out`);
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p, 'utf-8');
  }

  getLastCaseResult(problemId: string, caseNum: string): TestcaseResult | null {
    const last = this.state[problemId]?.lastResult;
    if (!last) return null;
    return last.cases.find((c) => c.caseNum === caseNum) ?? null;
  }
}
