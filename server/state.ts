import fs from 'node:fs';
import path from 'node:path';
import type { GradeResult, SolveStatus, SolutionResponse, TestcaseResult } from '../src/types/grader';
import { getDefaultStarterTemplate, type CatalogEntry } from './registry';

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
    this.buildRoot = path.join(workspaceRoot, '.build');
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

  ensureSolutionScaffolded(entry: CatalogEntry): SolutionResponse {
    const solDir = path.join(this.solutionsRoot, entry.code);
    const targetFile = path.join(solDir, entry.starterFilename);
    let scaffolded = false;

    if (!fs.existsSync(solDir)) {
      fs.mkdirSync(solDir, { recursive: true });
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
    const starter = getDefaultStarterTemplate(entry);
    return this.writeSolution(entry, starter, entry.starterFilename);
  }

  getLastRunOutputDir(problemId: string): string {
    return path.join(this.buildRoot, 'last_runs', problemId);
  }

  saveCaseOutput(problemId: string, caseNum: string, actualStdout: string): void {
    const dir = this.getLastRunOutputDir(problemId);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${caseNum}.out`), actualStdout, 'utf-8');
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
