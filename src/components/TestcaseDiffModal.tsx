import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  X,
} from 'lucide-react';
import { fetchDiff } from '../api/client';
import type { DiffLine, DiffResponse, TestcaseResult } from '../types/grader';
import {
  formatMemory,
  formatTimeMs,
  formatTimeSec,
  getVerdictStyle,
  highlightLineDiffSegments,
} from '../utils/format';

interface TestcaseDiffModalProps {
  problemId: string;
  caseNum: string | null;
  allCases: TestcaseResult[];
  timeLimitSec: number;
  onSelectCase: (caseNum: string) => void;
  onClose: () => void;
}

function renderInlineHighlight(
  text: string | null,
  other: string | null,
  accentBgClass: string
): React.ReactNode {
  if (text === null) {
    return <span className="italic text-tx-subtle">(missing line)</span>;
  }
  if (other === null || text === other) {
    return text === '' ? '\u00A0' : text;
  }

  const { prefixLen, suffixLen } = highlightLineDiffSegments(text, other);
  const midEnd = Math.max(prefixLen, text.length - suffixLen);
  const prefix = text.slice(0, prefixLen);
  const middle = text.slice(prefixLen, midEnd);
  const suffix = text.slice(midEnd);

  return (
    <>
      {prefix}
      {middle ? <mark className={`rounded-[2px] px-0.5 text-tx-primary ${accentBgClass}`}>{middle}</mark> : null}
      {suffix}
    </>
  );
}

export const TestcaseDiffModal: React.FC<TestcaseDiffModalProps> = ({
  problemId,
  caseNum,
  allCases,
  timeLimitSec,
  onSelectCase,
  onClose,
}) => {
  const [diff, setDiff] = useState<DiffResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inputOpen, setInputOpen] = useState(false);
  const [onlyDiffs, setOnlyDiffs] = useState(false);
  const [copiedInput, setCopiedInput] = useState(false);

  const currentIdx = caseNum ? allCases.findIndex((c) => c.caseNum === caseNum) : -1;
  const activeCase = currentIdx >= 0 ? allCases[currentIdx] : null;
  const prevCase = currentIdx > 0 ? allCases[currentIdx - 1] : null;
  const nextCase =
    currentIdx >= 0 && currentIdx < allCases.length - 1 ? allCases[currentIdx + 1] : null;

  useEffect(() => {
    if (!caseNum) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setOnlyDiffs(false);

    fetchDiff(problemId, caseNum)
      .then((res) => {
        if (!cancelled) {
          setDiff(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load testcase diff');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [problemId, caseNum]);

  useEffect(() => {
    if (!caseNum) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && prevCase) onSelectCase(prevCase.caseNum);
      if (e.key === 'ArrowRight' && nextCase) onSelectCase(nextCase.caseNum);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [caseNum, onClose, onSelectCase, prevCase, nextCase]);

  if (!caseNum) return null;

  const caseInfo = activeCase ?? diff?.caseResult ?? null;
  const style = caseInfo ? getVerdictStyle(caseInfo.verdict) : null;

  const visibleLines: DiffLine[] = diff
    ? onlyDiffs
      ? diff.lines.filter((l) => l.status !== 'equal')
      : diff.lines
    : [];

  const handleCopyInput = async () => {
    if (!diff) return;
    try {
      await navigator.clipboard.writeText(diff.input);
      setCopiedInput(true);
      setTimeout(() => setCopiedInput(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="testcase-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-tx-primary/[0.1] bg-bg-surface shadow-2xl"
      >
        {/* Modal header */}
        <div className="flex items-center justify-between gap-4 border-b border-tx-primary/[0.08] px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2
              id="testcase-modal-title"
              className="font-mono text-[16px] font-medium text-tx-primary"
            >
              Testcase #{caseNum}
            </h2>
            {style && (
              <span className={`font-mono text-[13px] font-medium ${style.textClass}`}>
                {style.label} ({style.code})
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!prevCase}
              onClick={() => prevCase && onSelectCase(prevCase.caseNum)}
              aria-label="Previous testcase"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-tx-primary/[0.08] bg-bg-elevated text-tx-secondary transition-colors hover:text-tx-primary disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              disabled={!nextCase}
              onClick={() => nextCase && onSelectCase(nextCase.caseNum)}
              aria-label="Next testcase"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-tx-primary/[0.08] bg-bg-elevated text-tx-secondary transition-colors hover:text-tx-primary disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close testcase modal"
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-tx-muted transition-colors hover:bg-bg-elevated hover:text-tx-primary"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Performance metrics strip */}
        {caseInfo && (
          <div className="grid grid-cols-2 gap-4 border-b border-tx-primary/[0.08] bg-bg-base px-5 py-3.5 sm:grid-cols-4">
            <div>
              <div className="text-[11px] text-tx-muted">Execution time</div>
              <div className="mt-1 font-mono text-[15px] font-medium tabular-nums text-tx-primary">
                {formatTimeSec(caseInfo.timeMs)}{' '}
                <span className="text-[12px] text-tx-muted">({formatTimeMs(caseInfo.timeMs)})</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-tx-muted">Time limit</div>
              <div className="mt-1 font-mono text-[15px] tabular-nums text-tx-secondary">
                {timeLimitSec.toFixed(1)}s
              </div>
            </div>
            <div>
              <div className="text-[11px] text-tx-muted">Peak memory</div>
              <div className="mt-1 font-mono text-[15px] tabular-nums text-tx-primary">
                {formatMemory(caseInfo.memoryKb)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-tx-muted">Exit status</div>
              <div className="mt-1 font-mono text-[15px] tabular-nums text-tx-secondary">
                {caseInfo.signal
                  ? `Signal ${caseInfo.signal}`
                  : caseInfo.exitCode !== null && caseInfo.exitCode !== undefined
                    ? `Exit ${caseInfo.exitCode}`
                    : '—'}
              </div>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-tx-secondary">
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              <span>Loading testcase output</span>
            </div>
          ) : error ? (
            <div className="rounded-lg border border-danger/30 bg-danger/10 p-4 text-[13px] text-danger-soft">
              {error}
            </div>
          ) : diff ? (
            <>
              {/* Runtime stderr preview if RE / MLE */}
              {caseInfo?.errorPreview && (
                <div className="rounded-lg border border-danger/25 bg-danger/[0.06] p-3.5">
                  <div className="text-[12px] font-medium text-danger">Standard error</div>
                  <pre className="mt-1.5 font-mono text-[12px] text-danger-soft whitespace-pre-wrap">
                    {caseInfo.errorPreview}
                  </pre>
                </div>
              )}

              {/* Collapsible Testcase Input (.in) */}
              <div className="rounded-xl border border-tx-primary/[0.08] bg-bg-base">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <button
                    type="button"
                    aria-expanded={inputOpen}
                    onClick={() => setInputOpen((v) => !v)}
                    className="flex items-center gap-2 text-[13px] font-medium text-tx-strong hover:text-tx-primary"
                  >
                    {inputOpen ? (
                      <ChevronDown className="h-4 w-4 text-tx-muted" strokeWidth={1.5} />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-tx-muted" strokeWidth={1.5} />
                    )}
                    <span>Testcase input</span>
                    <span className="font-mono text-[11px] text-tx-muted">
                      ({caseNum}.in{diff.inputTruncated ? ', truncated' : ''})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyInput}
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] text-tx-secondary transition-colors hover:bg-bg-elevated hover:text-tx-primary"
                  >
                    {copiedInput ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                        <span className="text-accent">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Copy input</span>
                      </>
                    )}
                  </button>
                </div>

                {inputOpen && (
                  <pre className="max-h-56 overflow-auto border-t border-tx-primary/[0.06] px-4 py-3 font-mono text-[12px] leading-relaxed text-tx-strong whitespace-pre">
                    {diff.input}
                  </pre>
                )}
              </div>

              {/* Side-by-Side Diff Viewer */}
              <div className="overflow-hidden rounded-xl border border-tx-primary/[0.08] bg-bg-base">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-tx-primary/[0.08] bg-bg-surface px-4 py-2.5">
                  <div className="flex items-center gap-2.5 text-[12px]">
                    <span className="font-medium text-tx-primary">Side-by-side output diff</span>
                    <span aria-hidden="true" className="text-tx-subtle">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-tx-secondary">
                      {diff.mismatchCount === 0
                        ? `All ${diff.totalLines} lines match`
                        : `${diff.mismatchCount} differing ${diff.mismatchCount === 1 ? 'line' : 'lines'} of ${diff.totalLines}`}
                    </span>
                  </div>

                  {diff.mismatchCount > 0 && (
                    <div className="flex items-center gap-1 rounded-md bg-bg-base p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setOnlyDiffs(false)}
                        className={`rounded px-2 py-1 transition-colors ${
                          !onlyDiffs ? 'bg-bg-elevated text-tx-primary' : 'text-tx-muted hover:text-tx-primary'
                        }`}
                      >
                        All lines
                      </button>
                      <button
                        type="button"
                        onClick={() => setOnlyDiffs(true)}
                        className={`rounded px-2 py-1 transition-colors ${
                          onlyDiffs ? 'bg-bg-elevated text-tx-primary' : 'text-tx-muted hover:text-tx-primary'
                        }`}
                      >
                        Differences only
                      </button>
                    </div>
                  )}
                </div>

                {/* Column headers */}
                <div className="grid grid-cols-2 border-b border-tx-primary/[0.06] bg-bg-gutter font-mono text-[11px] text-tx-muted">
                  <div className="border-r border-tx-primary/[0.06] px-4 py-2">
                    Expected output ({caseNum}.sol)
                  </div>
                  <div className="px-4 py-2">Your output</div>
                </div>

                {/* Diff rows */}
                <div className="max-h-[42vh] overflow-auto font-mono text-[12px] leading-[1.6]">
                  {visibleLines.length === 0 ? (
                    <div className="px-4 py-8 text-center text-tx-muted">
                      {diff.totalLines === 0 ? 'Both outputs are empty' : 'No differing lines'}
                    </div>
                  ) : (
                    visibleLines.map((row) => {
                      const isDiff = row.status !== 'equal';
                      const expBg =
                        row.status === 'changed' || row.status === 'removed'
                          ? 'bg-accent/[0.08]'
                          : '';
                      const actBg =
                        row.status === 'changed' || row.status === 'added'
                          ? 'bg-danger/[0.10]'
                          : '';

                      return (
                        <div
                          key={row.lineNumber}
                          className={`grid grid-cols-2 border-b border-tx-primary/[0.03] ${
                            isDiff ? '' : 'hover:bg-tx-primary/[0.02]'
                          }`}
                        >
                          {/* Expected column */}
                          <div
                            className={`flex min-w-0 border-r border-tx-primary/[0.06] px-3 py-0.5 ${expBg}`}
                          >
                            <span className="w-8 shrink-0 select-none pr-3 text-right tabular-nums text-tx-subtle">
                              {row.lineNumber}
                            </span>
                            <span className="min-w-0 flex-1 whitespace-pre-wrap break-all text-tx-primary">
                              {renderInlineHighlight(row.expected, row.actual, 'bg-accent/30')}
                            </span>
                          </div>

                          {/* Actual column */}
                          <div className={`flex min-w-0 px-3 py-0.5 ${actBg}`}>
                            <span className="w-8 shrink-0 select-none pr-3 text-right tabular-nums text-tx-subtle">
                              {row.lineNumber}
                            </span>
                            <span className="min-w-0 flex-1 whitespace-pre-wrap break-all text-tx-primary">
                              {renderInlineHighlight(row.actual, row.expected, 'bg-danger/35')}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {diff.truncated && (
                  <div className="border-t border-tx-primary/[0.06] bg-bg-surface px-4 py-2 text-[11px] text-tx-muted">
                    Showing first 400 of {diff.totalLines} output lines.
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
