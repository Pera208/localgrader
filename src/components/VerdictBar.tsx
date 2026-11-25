import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Loader2,
  Maximize2,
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
import { CompilerOutputModal } from './CompilerOutputModal';
import { TerminalPassStamp } from './TerminalPassStamp';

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
  const [compilerModalOpen, setCompilerModalOpen] = useState(false);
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

  // Close compiler output modal when switching problems or starting a new grade run
  useEffect(() => {
    if (isGrading || result?.compiled !== false) {
      setCompilerModalOpen(false);
    }
  }, [isGrading, result]);

  const isPerfect = !isGrading && Boolean(result && result.compiled && result.score === 100);

  return (
    <section
      aria-label="Grading verdicts"
      data-perfect={isPerfect ? 'true' : 'false'}
      className={`relative shrink-0 overflow-hidden rounded-xl border bg-bg-surface px-5 py-4 transition-colors duration-300 ${
        isPerfect ? 'border-accent/30' : 'border-tx-primary/[0.08]'
      }`}
    >
      {/* Subtle 1px top accent hairline trace + single-pass shimmer on 100/100 AC */}
      {perfectSweepKey && (
        <>
          <div
            key={`trace-${perfectSweepKey}`}
            aria-hidden="true"
            className="animate-ac-top-trace pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-accent/20 via-accent to-accent/35"
          />
          <div
            key={`sweep-${perfectSweepKey}`}
            aria-hidden="true"
            className="animate-ac-sweep pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-accent/15 to-transparent"
          />
        </>
      )}

      {/* Top bar: Verdict cells + score + total time */}
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-tx-secondary">
            <span className="whitespace-nowrap">Cafe grader verdict</span>
            {isGrading && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 text-tx-primary">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" strokeWidth={1.75} />
                  {liveState.phase === 'compiling'
                    ? 'Compiling with g++ -std=c++17 -O2'
                    : `Running ${liveState.completedCases.length}/${liveState.totalCases} testcases`}
                </span>
              </>
            )}
            {!isGrading && result && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-tx-muted whitespace-nowrap">
                  {result.source === 'local' ? 'Local file' : 'Web submission'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-tx-muted">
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
              title={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              aria-pressed={soundEnabled}
              className="ml-auto inline-flex h-6 w-6 items-center justify-center rounded text-tx-muted transition-colors hover:bg-bg-elevated hover:text-tx-primary sm:ml-1"
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-accent" strokeWidth={1.5} />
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
              <span
                aria-hidden="true"
                className={`mr-0.5 text-[16px] transition-colors duration-300 ${
                  isPerfect ? 'text-accent/75' : 'text-tx-subtle'
                }`}
              >
                [
              </span>
              {activeCases.map((tc, idx) => {
                const caseNum = tc?.caseNum ?? testcaseNumbers[idx] ?? String(idx + 1);
                if (!tc) {
                  return (
                    <span
                      key={caseNum}
                      aria-label={`Testcase ${caseNum}: pending`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-tx-primary/[0.06] bg-bg-base text-[13px] text-tx-subtle"
                    >
                      ·
                    </span>
                  );
                }

                const style = getVerdictStyle(tc.verdict);
                const usePerfectWave = Boolean(perfectSweepKey && tc.verdict === 'P');
                const isCellHovered = hoveredCase?.caseNum === tc.caseNum;
                return (
                  <button
                    key={usePerfectWave ? `${caseNum}-${perfectSweepKey}` : caseNum}
                    type="button"
                    onClick={() => onSelectCase(tc.caseNum)}
                    onMouseEnter={() => setHoveredCase(tc)}
                    onMouseLeave={() => setHoveredCase((curr) => (curr?.caseNum === tc.caseNum ? null : curr))}
                    disabled={tc.verdict === 'C'}
                    title={`Case #${tc.caseNum}: ${tc.label} (${formatTimeMs(tc.timeMs)})`}
                    aria-label={`Inspect testcase ${tc.caseNum}: ${tc.label}, ${formatTimeMs(tc.timeMs)}`}
                    style={usePerfectWave ? { animationDelay: `${idx * 34}ms` } : undefined}
                    className={`${
                      usePerfectWave ? 'animate-ac-cell-wave' : 'animate-verdict-pop'
                    } inline-flex h-8 w-8 items-center justify-center rounded-md border text-[13px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/50 ${
                      tc.verdict === 'C' ? 'cursor-default opacity-80' : 'cursor-pointer'
                    } ${isCellHovered ? 'ring-1 ring-tx-primary/35' : ''} ${style.cellClass}`}
                  >
                    {tc.verdict}
                  </button>
                );
              })}
              <span
                aria-hidden="true"
                className={`ml-0.5 text-[16px] transition-colors duration-300 ${
                  isPerfect ? 'text-accent/75' : 'text-tx-subtle'
                }`}
              >
                ]
              </span>
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-2 font-mono text-[13px] text-tx-muted">
              <Terminal className="h-4 w-4 shrink-0 text-tx-subtle" strokeWidth={1.5} />
              <span>
                Ready to judge {testcaseNumbers.length} testcases. Press Grade or{' '}
                <kbd className="rounded border border-tx-primary/12 bg-bg-elevated px-1.5 py-0.5 text-[11px] text-tx-strong">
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
                const hasHover = hoveredCase !== null;
                const isBarHighlighted = hoveredCase?.caseNum === tc.caseNum;
                const isBarDimmed = hasHover && !isBarHighlighted;
                const barColor = isBarHighlighted
                  ? tc.verdict === 'P'
                    ? 'bg-accent'
                    : tc.verdict === '-'
                      ? 'bg-danger'
                      : tc.verdict === 'T'
                        ? 'bg-warning'
                        : 'bg-verdict-re'
                  : tc.verdict === 'P'
                    ? 'bg-accent/55 hover:bg-accent'
                    : tc.verdict === '-'
                      ? 'bg-danger/65 hover:bg-danger'
                      : tc.verdict === 'T'
                        ? 'bg-warning/75 hover:bg-warning'
                        : 'bg-verdict-re/70 hover:bg-verdict-re';
                return (
                  <button
                    key={tc.caseNum}
                    type="button"
                    data-testid={`runtime-bar-${tc.caseNum}`}
                    data-highlighted={isBarHighlighted ? 'true' : 'false'}
                    data-dimmed={isBarDimmed ? 'true' : 'false'}
                    onClick={() => onSelectCase(tc.caseNum)}
                    onMouseEnter={() => setHoveredCase(tc)}
                    onMouseLeave={() => setHoveredCase((curr) => (curr?.caseNum === tc.caseNum ? null : curr))}
                    aria-label={`Case ${tc.caseNum} runtime ${formatTimeMs(tc.timeMs)}`}
                    title={`Case #${tc.caseNum}: ${formatTimeMs(tc.timeMs)} (${tc.label})`}
                    className="group flex h-full w-3 items-end rounded-sm transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-tx-primary/50"
                  >
                    <span
                      className={`w-full rounded-[2px] transition-all duration-150 ${barColor} ${
                        isBarDimmed ? 'opacity-25' : 'opacity-100'
                      } ${isBarHighlighted ? 'scale-x-110' : ''}`}
                      style={{ height: `${pct}%` }}
                    />
                  </button>
                );
              })}
              <span className="ml-2 self-center font-mono text-[10px] tabular-nums text-tx-subtle">
                {timeLimitSec.toFixed(1)}s cap
              </span>
            </div>
          )}
        </div>

        {/* Right score + runtime readout */}
        {(isGrading || result) && (
          <div className="flex shrink-0 items-baseline justify-between gap-5 border-t border-tx-primary/[0.06] pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
            <div className="sm:text-right">
              <div className="text-[11px] text-tx-muted">Score</div>
              <div
                key={perfectSweepKey ? `score-${perfectSweepKey}` : 'score'}
                data-testid="verdict-score"
                className={`mt-0.5 font-mono text-[24px] font-medium leading-none tabular-nums ${
                  targetScore === 100
                    ? `text-accent ${perfectSweepKey ? 'animate-ac-score-lock' : ''}`
                    : targetScore !== null && targetScore > 0
                      ? 'text-warning'
                      : 'text-tx-primary'
                }`}
              >
                {displayScore}
                <span className="text-[14px] text-tx-muted">/100</span>
              </div>
            </div>

            <div className="text-right">
              <div className="text-[11px] text-tx-muted">Total time</div>
              <div className="mt-0.5 font-mono text-[16px] font-medium leading-none tabular-nums text-tx-primary">
                {totalTimeMs !== null ? formatTimeSec(totalTimeMs) : '0.00s'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Summary metadata row + Jump to first failure */}
      {!isGrading && result && result.compiled && (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-tx-primary/[0.06] pt-3 text-[12px] text-tx-muted">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {isPerfect && perfectSweepKey && passedCount !== null ? (
              <TerminalPassStamp
                passedCount={passedCount}
                totalCount={result.totalCount}
                triggerKey={perfectSweepKey}
              />
            ) : (
              <span className="font-mono tabular-nums text-tx-secondary">
                {passedCount}/{result.totalCount} passed
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Peak memory {formatMemory(result.maxMemoryKb)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {result.compileTimeMs === 0
                ? 'Cached binary'
                : `Compiled in ${formatTimeMs(result.compileTimeMs)}`}
            </span>
            <span aria-hidden="true" className="hidden md:inline">
              ·
            </span>
            <span className="hidden font-mono text-tx-faint md:inline">
              P AC · - WA · T TLE · x RE · M MLE
            </span>
          </div>

          {firstFailure && (
            <button
              type="button"
              onClick={() => onSelectCase(firstFailure.caseNum)}
              className="inline-flex items-center gap-1 font-mono text-[12px] text-danger transition-colors hover:text-danger-hover whitespace-nowrap"
            >
              <span>Inspect first failure (#{firstFailure.caseNum})</span>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      )}

      {/* Compile Error callout */}
      {!isGrading && result && !result.compiled && result.compileError && (
        <>
          <div
            role="alert"
            data-testid="compile-error-callout"
            className="mt-4 overflow-hidden rounded-lg border border-danger/30 bg-danger/[0.06] px-4 py-3.5"
          >
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <AlertTriangle
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-danger"
                  strokeWidth={1.75}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px]">
                    <span className="font-medium text-tx-primary">Compilation failed</span>
                    {result.compileError.file && (
                      <>
                        <span aria-hidden="true" className="text-tx-muted">
                          ·
                        </span>
                        <span className="font-mono text-[12px] tabular-nums text-danger">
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
                  <p className="mt-1 font-mono text-[12px] leading-relaxed text-danger-soft break-words">
                    {result.compileError.message}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCompilerModalOpen(true)}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-danger/25 bg-bg-base/80 px-2.5 text-[12px] font-medium text-tx-strong transition-colors hover:border-danger/45 hover:bg-bg-elevated hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40 whitespace-nowrap"
              >
                <Maximize2 className="h-3.5 w-3.5 text-danger" strokeWidth={1.5} />
                <span>Full output</span>
              </button>
            </div>
          </div>

          <CompilerOutputModal
            open={compilerModalOpen}
            compileError={result.compileError}
            onClose={() => setCompilerModalOpen(false)}
          />
        </>
      )}

      {/* Request/server error message */}
      {errorMessage && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-danger/30 bg-danger/[0.08] px-3.5 py-2.5 text-[13px] text-danger-soft"
        >
          {errorMessage}
        </div>
      )}
    </section>
  );
};
