import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Loader2,
  Terminal,
} from 'lucide-react';
import type { GradeResult, TestcaseResult } from '../types/grader';
import {
  formatMemory,
  formatTimeMs,
  formatTimeSec,
  getVerdictStyle,
} from '../utils/format';

export interface LiveGradingState {
  phase: 'compiling' | 'running';
  totalCases: number;
  compileTimeMs: number | null;
  completedCases: TestcaseResult[];
}

interface VerdictBarProps {
  testcaseNumbers: string[];
  result: GradeResult | null;
  liveState: LiveGradingState | null;
  errorMessage: string | null;
  onSelectCase: (caseNum: string) => void;
}

export const VerdictBar: React.FC<VerdictBarProps> = ({
  testcaseNumbers,
  result,
  liveState,
  errorMessage,
  onSelectCase,
}) => {
  const [showRawStderr, setShowRawStderr] = useState(false);

  const isGrading = liveState !== null;
  const activeCases: (TestcaseResult | null)[] = isGrading
    ? testcaseNumbers.map((num) => liveState.completedCases.find((c) => c.caseNum === num) ?? null)
    : result
      ? result.cases
      : [];

  const score = isGrading
    ? liveState.totalCases > 0
      ? Math.round(
          (liveState.completedCases.filter((c) => c.verdict === 'P').length /
            liveState.totalCases) *
            100
        )
      : 0
    : result?.score ?? null;

  const totalTimeMs = isGrading
    ? liveState.completedCases.reduce((sum, c) => sum + c.timeMs, 0)
    : result?.totalTimeMs ?? null;

  const passedCount = isGrading
    ? liveState.completedCases.filter((c) => c.verdict === 'P').length
    : result?.passedCount ?? null;

  return (
    <section
      aria-label="Grading verdicts"
      className="rounded-xl border border-[#ededed]/[0.08] bg-[#19191b] px-5 py-4"
    >
      {/* Top bar: Verdict cells + score + total time */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#a1a1a6]">
            <span className="whitespace-nowrap">Cafe grader verdict</span>
            {isGrading && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 text-[#ededed]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4cc38a]" strokeWidth={1.75} />
                  {liveState.phase === 'compiling'
                    ? 'Compiling with g++ -std=c++17 -O3'
                    : `Running ${liveState.completedCases.length}/${liveState.totalCases} testcases`}
                </span>
              </>
            )}
            {!isGrading && result && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#85858b] whitespace-nowrap">
                  {result.source === 'local' ? 'Local file' : 'Web submission'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#85858b]">
                  {result.compiled
                    ? 'Click any case to inspect timing and diff'
                    : 'Compilation error'}
                </span>
              </>
            )}
          </div>

          {/* Verdict strip */}
          {activeCases.length > 0 ? (
            <div
              data-testid="verdict-strip"
              className="mt-3 flex flex-wrap items-center gap-1.5 font-mono"
            >
              <span aria-hidden="true" className="mr-0.5 text-[16px] text-[#5b5b62]">
                [
              </span>
              {activeCases.map((tc, idx) => {
                const caseNum = tc?.caseNum ?? testcaseNumbers[idx] ?? String(idx + 1);
                if (!tc) {
                  return (
                    <span
                      key={caseNum}
                      aria-label={`Testcase ${caseNum}: pending`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#ededed]/[0.06] bg-[#141415] text-[13px] text-[#5b5b62]"
                    >
                      ·
                    </span>
                  );
                }

                const style = getVerdictStyle(tc.verdict);
                return (
                  <button
                    key={caseNum}
                    type="button"
                    onClick={() => onSelectCase(tc.caseNum)}
                    disabled={tc.verdict === 'C'}
                    title={`Case #${tc.caseNum}: ${tc.label} (${formatTimeMs(tc.timeMs)})`}
                    aria-label={`Inspect testcase ${tc.caseNum}: ${tc.label}, ${formatTimeMs(tc.timeMs)}`}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-md border text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ededed]/50 ${
                      tc.verdict === 'C' ? 'cursor-default opacity-80' : 'cursor-pointer'
                    } ${style.cellClass}`}
                  >
                    {tc.verdict}
                  </button>
                );
              })}
              <span aria-hidden="true" className="ml-0.5 text-[16px] text-[#5b5b62]">
                ]
              </span>
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-2 font-mono text-[13px] text-[#85858b]">
              <Terminal className="h-4 w-4 shrink-0 text-[#5b5b62]" strokeWidth={1.5} />
              <span>
                Ready to judge {testcaseNumbers.length} testcases. Press Grade or{' '}
                <kbd className="rounded border border-[#ededed]/12 bg-[#232325] px-1.5 py-0.5 text-[11px] text-[#d4d4d8]">
                  ⌘↵
                </kbd>
              </span>
            </div>
          )}
        </div>

        {/* Right score + runtime readout */}
        {(isGrading || result) && (
          <div className="flex shrink-0 items-baseline justify-between gap-5 border-t border-[#ededed]/[0.06] pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
            <div className="sm:text-right">
              <div className="text-[11px] text-[#85858b]">Score</div>
              <div
                data-testid="verdict-score"
                className={`mt-0.5 font-mono text-[24px] font-medium leading-none tabular-nums ${
                  score === 100
                    ? 'text-[#4cc38a]'
                    : score !== null && score > 0
                      ? 'text-[#e5a03c]'
                      : 'text-[#ededed]'
                }`}
              >
                {score ?? 0}
                <span className="text-[14px] text-[#85858b]">/100</span>
              </div>
            </div>

            <div className="text-right">
              <div className="text-[11px] text-[#85858b]">Total time</div>
              <div className="mt-0.5 font-mono text-[16px] font-medium leading-none tabular-nums text-[#ededed]">
                {totalTimeMs !== null ? formatTimeSec(totalTimeMs) : '0.00s'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Summary metadata row */}
      {!isGrading && result && result.compiled && (
        <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#ededed]/[0.06] pt-3 text-[12px] text-[#85858b]">
          <span className="font-mono tabular-nums text-[#a1a1a6]">
            {passedCount}/{result.totalCount} passed
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            Peak memory {formatMemory(result.maxMemoryKb)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            Compiled in {formatTimeMs(result.compileTimeMs)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[#a1a1a6]">
            P Accepted · - Wrong Answer · T TLE · x RE · M MLE
          </span>
        </div>
      )}

      {/* Compile Error callout */}
      {!isGrading && result && !result.compiled && result.compileError && (
        <div
          role="alert"
          data-testid="compile-error-callout"
          className="mt-4 rounded-lg border border-[#e5484d]/30 bg-[#e5484d]/[0.06] p-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-[#e5484d]"
              strokeWidth={1.75}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                <span className="font-medium text-[#ededed]">Compilation failed</span>
                {result.compileError.file && (
                  <>
                    <span aria-hidden="true" className="text-[#85858b]">
                      ·
                    </span>
                    <span className="font-mono text-[12px] tabular-nums text-[#e5484d]">
                      {result.compileError.file}
                      {result.compileError.line !== null
                        ? `:${result.compileError.line}${
                            result.compileError.column !== null
                              ? `:${result.compileError.column}`
                              : ''
                          }`
                        : ''}
                    </span>
                  </>
                )}
              </div>
              <p className="mt-1.5 font-mono text-[13px] text-[#f3b0b2] break-words">
                {result.compileError.message}
              </p>

              <button
                type="button"
                aria-expanded={showRawStderr}
                onClick={() => setShowRawStderr((v) => !v)}
                className="mt-3 inline-flex items-center gap-1.5 text-[12px] text-[#a1a1a6] transition-colors hover:text-[#ededed]"
              >
                {showRawStderr ? (
                  <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                )}
                <span>
                  {showRawStderr ? 'Hide full compiler output' : 'Show full compiler output'}
                </span>
              </button>

              {showRawStderr && (
                <pre className="mt-2.5 max-h-60 overflow-auto rounded-md border border-[#ededed]/[0.08] bg-[#141415] p-3 font-mono text-[12px] leading-relaxed text-[#d4d4d8] whitespace-pre-wrap">
                  {result.compileError.rawStderr}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Request/server error message */}
      {errorMessage && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-[#e5484d]/30 bg-[#e5484d]/[0.08] px-3.5 py-2.5 text-[13px] text-[#f3b0b2]"
        >
          {errorMessage}
        </div>
      )}
    </section>
  );
};
