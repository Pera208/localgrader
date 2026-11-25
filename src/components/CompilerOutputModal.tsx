import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, X } from 'lucide-react';
import type { CompileErrorInfo } from '../types/grader';

interface CompilerOutputModalProps {
  open: boolean;
  compileError: CompileErrorInfo;
  onClose: () => void;
}

export const CompilerOutputModal: React.FC<CompilerOutputModalProps> = ({
  open,
  compileError,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const locationLabel = compileError.file
    ? `${compileError.file}${
        compileError.line !== null
          ? `:${compileError.line}${compileError.column !== null ? `:${compileError.column}` : ''}`
          : ''
      }`
    : null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(compileError.rawStderr);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="compiler-output-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-tx-primary/[0.12] bg-bg-surface shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-tx-primary/[0.08] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <AlertTriangle
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-danger"
              strokeWidth={1.75}
            />
            <div className="min-w-0">
              <h2
                id="compiler-output-modal-title"
                className="truncate text-[14px] font-medium tracking-[-0.01em] text-tx-primary"
              >
                Full compiler output
              </h2>
              {locationLabel && (
                <p className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-danger">
                  {locationLabel}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-tx-primary/[0.08] bg-bg-elevated px-2.5 text-[11px] font-medium text-tx-secondary transition-colors hover:bg-bg-hover hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-accent" strokeWidth={2} />
                  <span className="text-accent">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Copy output</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close compiler output"
              className="flex h-7 w-7 items-center justify-center rounded-md text-tx-muted transition-colors hover:bg-bg-elevated hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Scrollable raw g++ stderr */}
        <div className="min-h-0 flex-1 overflow-auto bg-bg-base p-5">
          <pre
            data-testid="compiler-output-pre"
            className="font-mono text-[12px] leading-[1.6] text-tx-strong whitespace-pre-wrap break-words"
          >
            {compileError.rawStderr}
          </pre>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-tx-primary/[0.06] bg-bg-surface px-5 py-2 font-mono text-[11px] text-tx-muted">
          <span>g++ -std=c++17 -O2 -Wall -Wextra</span>
          <span>Esc close</span>
        </div>
      </div>
    </div>
  );
};
