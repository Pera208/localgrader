import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Loader2,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GradeResult, TestcaseResult } from '../types/grader';
import {
  formatMemory,
  formatTimeMs,
  formatTimeSec,
  getVerdictStyle,
} from '../utils/format';
import {
  computeRuntimeBarHeightPct,
  findFirstFailedCase,
} from '../utils/workspaceHelpers';

export interface LiveGradingState {
  phase: 'compiling' | 'running';
  totalCases: number;
  compileTimeMs: number | null;
  completedCases: TestcaseResult[];
}

interface VerdictBarProps {
  testcaseNumbers: string[];
  timeLimitSec: number;
  result: GradeResult | null;
  liveState: LiveGradingState | null;
  errorMessage: string | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onSelectCase: (caseNum: string) => void;
}

export const VerdictBar: React.FC<VerdictBarProps> = ({
  testcaseNumbers,
  timeLimitSec,
  result,
  liveState,
  errorMessage,
  soundEnabled,
  onToggleSound,
  onSelectCase,
}) => {
  const [showRawStderr, setShowRawStderr] = useState(false);
  const [hoveredCase, setHoveredCase] = useState<TestcaseResult | null>(null);
  const [displayScore, setDisplayScore] = useState<number>(0);
  const [perfectSweepKey, setPerfectSweepKey] = useState<string | null>(null);
  const prevScoreRef = useRef<number>(0);

  const isGrading = liveState !== null;
  const activeCases: (TestcaseResult | null)[] = isGrading
    ? testcaseNumbers.map((num) => liveState.completedCases.find((c) => c.caseNum === num) ?? null)
    : result
      ? result.cases
      : [];

  const targetScore = isGrading
    ? liveState.totalCases > 0
      ? Math.round(
          (liveState.completedCases.filter((c) => c.verdict === 'P').length /
            liveState.totalCases) *
            100
        )
      : 0
    : result?.score ?? null;

  // Smooth score count-up tween (respects prefers-reduced-motion)
  useEffect(() => {
    if (targetScore === null) {
      prevScoreRef.current = 0;
      setDisplayScore(0);
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      prevScoreRef.current = targetScore;
      setDisplayScore(targetScore);
      return;
    }

    const from = prevScoreRef.current;
    const to = targetScore;
    if (from === to) {
      setDisplayScore(to);
      return;
    }

    const start = performance.now();
    const duration = 260;
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(from + (to - from) * eased);
      setDisplayScore(val);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevScoreRef.current = to;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [targetScore]);

  // Trigger a single-pass subtle sweep when a freshly graded run hits 100/100
  useEffect(() => {
    if (!isGrading && result && result.compiled && result.score === 100) {
      setPerfectSweepKey(result.gradedAt);
    } else if (isGrading) {
      setPerfectSweepKey(null);
    }
  }, [isGrading, result]);

  const totalTimeMs = isGrading
    ? liveState.completedCases.reduce((sum, c) => sum + c.timeMs, 0)
    : result?.totalTimeMs ?? null;

  const passedCount = isGrading
    ? liveState.completedCases.filter((c) => c.verdict === 'P').length
    : result?.passedCount ?? null;

  const firstFailure =
    !isGrading && result && result.compiled ? findFirstFailedCase(result.cases) : null;

  return (
    <section
      aria-label="Grading verdicts"
      className="relative overflow-hidden rounded-xl border border-[#ededed]/[0.08] bg-[#19191b] px-5 py-4"
    >
      {/* Subtle single-pass emerald shimmer on 100/100 AC */}
      {perfectSweepKey && (
        <div
          key={perfectSweepKey}
          aria-hidden="true"
          className="animate-ac-sweep pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[#4cc38a]/15 to-transparent"
        />
      )}

      {/* Top bar: Verdict cells + score + total time */}
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
                    ? hoveredCase
                      ? `Case #${hoveredCase.caseNum} · ${hoveredCase.label} · ${formatTimeMs(hoveredCase.timeMs)} · ${formatMemory(hoveredCase.memoryKb)}`
                      : 'Click any case to inspect timing and diff'
                    : 'Compilation error'}
                </span>
              </>
            )}

            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'Mute grading audio cues' : 'Enable subtle grading audio cues'}
              aria-label={soundEnabled ? 'Mute grading sound' : 'Enable grading sound'}
              aria-pressed={soundEnabled}
              className="ml-auto inline-flex h-6 w-6 items-center justify-center rounded text-[#85858b] transition-colors hover:bg-[#232325] hover:text-[#ededed] sm:ml-1"
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[#4cc38a]" strokeWidth={1.5} />
              ) : (
                <VolumeX className="h-3.5 w-3.5" strokeWidth={1.5} />
              )}
            </button>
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
                    onMouseEnter={() => setHoveredCase(tc)}
                    onMouseLeave={() => setHoveredCase((curr) => (curr?.caseNum === tc.caseNum ? null : curr))}
                    disabled={tc.verdict === 'C'}
                    title={`Case #${tc.caseNum}: ${tc.label} (${formatTimeMs(tc.timeMs)})`}
                    aria-label={`Inspect testcase ${tc.caseNum}: ${tc.label}, ${formatTimeMs(tc.timeMs)}`}
                    className={`animate-verdict-pop inline-flex h-8 w-8 items-center justify-center rounded-md border text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ededed]/50 ${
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

          {/* Proportional per-testcase runtime micro-bars (when compiled) */}
          {!isGrading && result && result.compiled && result.cases.length > 0 && (
            <div
              aria-label="Testcase runtime distribution"
              className="mt-3 flex h-5 items-end gap-1"
            >
              {result.cases.map((tc) => {
                const pct = computeRuntimeBarHeightPct(tc.timeMs, timeLimitSec);
                const barColor =
                  tc.verdict === 'P'
                    ? 'bg-[#4cc38a]/55 hover:bg-[#4cc38a]'
                    : tc.verdict === '-'
                      ? 'bg-[#e5484d]/65 hover:bg-[#e5484d]'
                      : tc.verdict === 'T'
                        ? 'bg-[#e5a03c]/75 hover:bg-[#e5a03c]'
                        : 'bg-[#eb6f92]/70 hover:bg-[#eb6f92]';
                return (
                  <button
                    key={tc.caseNum}
                    type="button"
                    onClick={() => onSelectCase(tc.caseNum)}
                    onMouseEnter={() => setHoveredCase(tc)}
                    onMouseLeave={() => setHoveredCase((curr) => (curr?.caseNum === tc.caseNum ? null : curr))}
                    aria-label={`Case ${tc.caseNum} runtime ${formatTimeMs(tc.timeMs)}`}
                    title={`Case #${tc.caseNum}: ${formatTimeMs(tc.timeMs)} (${tc.label})`}
                    className="group flex h-full w-3 items-end rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#ededed]/50"
                  >
                    <span
                      className={`w-full rounded-[2px] transition-colors ${barColor}`}
                      style={{ height: `${pct}%` }}
                    />
                  </button>
                );
              })}
              <span className="ml-2 self-center font-mono text-[10px] tabular-nums text-[#5b5b62]">
                {timeLimitSec.toFixed(1)}s cap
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
                  targetScore === 100
                    ? 'text-[#4cc38a]'
                    : targetScore !== null && targetScore > 0
                      ? 'text-[#e5a03c]'
                      : 'text-[#ededed]'
                }`}
              >
                {displayScore}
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

      {/* Summary metadata row + Jump to first failure */}
      {!isGrading && result && result.compiled && (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#ededed]/[0.06] pt-3 text-[12px] text-[#85858b]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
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
            <span aria-hidden="true" className="hidden md:inline">
              ·
            </span>
            <span className="hidden font-mono text-[#76767d] md:inline">
              P AC · - WA · T TLE · x RE · M MLE
            </span>
          </div>

          {firstFailure && (
            <button
              type="button"
              onClick={() => onSelectCase(firstFailure.caseNum)}
              className="inline-flex items-center gap-1 font-mono text-[12px] text-[#e5484d] transition-colors hover:text-[#f38b8e] whitespace-nowrap"
            >
              <span>Inspect first failure (#{firstFailure.caseNum})</span>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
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
