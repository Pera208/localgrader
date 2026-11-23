export type ProblemArchetype = 'STUDENT_HEADER' | 'STANDALONE_CPP' | 'SINGLE_FILE';

export type ProblemDifficulty = 1 | 2 | 3 | 4 | 5;

export type VerdictCode = 'P' | '-' | 'T' | 'x' | 'C' | 'M';

export type SolveStatus = 'solved' | 'attempted' | 'unsolved';

export interface ProblemSummary {
  id: string;
  code: string;
  title: string;
  group: string;
  groupIndex: number;
  tag: string;
  difficulty: ProblemDifficulty;
  archetype: ProblemArchetype;
  testcaseCount: number;
  hasStatement: boolean;
  hasAttachmentZip: boolean;
  timeLimitSec: number;
  memoryLimitMb: number;
  starterFilename: string;
  status: SolveStatus;
  bestScore: number | null;
  lastScore: number | null;
  lastVerdictString: string | null;
  lastTotalTimeMs: number | null;
  lastGradedAt: string | null;
}

export interface ProblemDetail extends ProblemSummary {
  problemId: string;
  attachmentFiles: string[];
  headerAliases: string[];
  driverFile: string;
  testcaseNumbers: string[];
}

export interface SolutionResponse {
  problemId: string;
  filename: string;
  relativePath: string;
  content: string;
  mtimeMs: number;
  scaffolded: boolean;
  archetype: ProblemArchetype;
}

export interface TestcaseResult {
  caseNum: string;
  verdict: VerdictCode;
  label: string;
  timeMs: number;
  memoryKb: number;
  exitCode?: number | null;
  signal?: number | null;
  errorPreview?: string;
}

export interface CompileErrorInfo {
  file: string | null;
  line: number | null;
  column: number | null;
  message: string;
  rawStderr: string;
  warningCount: number;
}

export interface GradeResult {
  problemId: string;
  source: 'local' | 'web';
  filename: string;
  gradedAt: string;
  compiled: boolean;
  compileError: CompileErrorInfo | null;
  compileTimeMs: number;
  score: number;
  maxScore: number;
  passedCount: number;
  totalCount: number;
  totalTimeMs: number;
  maxMemoryKb: number;
  verdictString: string;
  cases: TestcaseResult[];
  status: SolveStatus;
}

export type DiffLineStatus = 'equal' | 'changed' | 'added' | 'removed';

export interface DiffLine {
  lineNumber: number;
  expected: string | null;
  actual: string | null;
  status: DiffLineStatus;
}

export interface DiffResponse {
  problemId: string;
  caseNum: string;
  input: string;
  inputTruncated: boolean;
  expected: string;
  actual: string;
  expectedNormalized: string;
  actualNormalized: string;
  lines: DiffLine[];
  totalLines: number;
  truncated: boolean;
  mismatchCount: number;
  caseResult: TestcaseResult | null;
}

export type GradeStreamEvent =
  | { type: 'compiling'; totalCases: number }
  | { type: 'compiled'; compileTimeMs: number; totalCases: number }
  | { type: 'compile_error'; result: GradeResult }
  | { type: 'case'; index: number; totalCases: number; result: TestcaseResult }
  | { type: 'done'; result: GradeResult }
  | { type: 'error'; message: string };

export interface OfficialSyncProblemResult {
  problemId: string;
  numericId?: string;
  filename: string;
  status: 'synced' | 'skipped' | 'failed';
  message?: string;
}

export interface OfficialSyncResponse {
  totalSolved: number;
  syncedCount: number;
  skippedCount: number;
  failedCount: number;
  results: OfficialSyncProblemResult[];
}
