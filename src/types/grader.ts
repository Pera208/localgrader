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

export type OfficialSyncSkipReason =
  | 'already_perfect'
  | 'not_hosted'
  | 'not_selected'
  | 'not_in_registry';

export interface OfficialGraderConfig {
  configured: boolean;
  host: string;
  usernameHint: string | null;
}

export interface OfficialSyncPreviewItem {
  problemId: string;
  code: string;
  title: string;
  numericId?: string;
  filename: string;
  localScore: number;
  remoteScore: number | null;
  remoteTries: number;
  latestSubmissionId?: string;
  action: 'submit' | 'already_perfect' | 'not_hosted' | 'missing_file';
  reason: string;
}

export interface OfficialSyncPreviewResponse {
  graderHost: string;
  totalLocalSolved: number;
  toSubmitCount: number;
  alreadyPerfectCount: number;
  notHostedCount: number;
  missingFileCount: number;
  remoteOnlySolvedCodes: string[];
  items: OfficialSyncPreviewItem[];
}

export interface OfficialSyncProblemResult {
  problemId: string;
  numericId?: string;
  filename: string;
  status: 'synced' | 'skipped' | 'failed';
  skipReason?: OfficialSyncSkipReason;
  remoteScore?: number | null;
  submissionId?: string;
  submissionUrl?: string;
  message?: string;
}

export interface OfficialSyncResponse {
  totalSolved: number;
  syncedCount: number;
  skippedCount: number;
  alreadyPerfectCount: number;
  failedCount: number;
  results: OfficialSyncProblemResult[];
}

export type OfficialSyncStreamEvent =
  | { type: 'phase'; phase: 'authenticating' | 'checking_remote' | 'submitting'; message: string; totalToSubmit?: number }
  | { type: 'submitting'; index: number; total: number; problemId: string; filename: string }
  | { type: 'item'; index: number; total: number; result: OfficialSyncProblemResult }
  | { type: 'done'; summary: OfficialSyncResponse }
  | { type: 'error'; message: string };

export interface OfficialPullStatusResponse {
  remoteSolvedTotal: number;
  newlyMarkedCount: number;
  newlyMarkedCodes: string[];
}

