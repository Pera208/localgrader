import React, { useEffect, useMemo, useState } from 'react';
import { buildTerminalStampFrames } from '../utils/terminalStamp';

interface TerminalPassStampProps {
  passedCount: number;
  totalCount: number;
  triggerKey: string;
}

/**
 * Monospace "Terminal Stamp" / Matrix Lock-In shown in place of `../.. passed`
 * whenever all brackets turn `[ P ]` (100/100). Scrambles through 3–4 random
 * hex/ASCII glyphs before locking left-to-right into `${passed}/${total} passed`.
 */
export const TerminalPassStamp: React.FC<TerminalPassStampProps> = ({
  passedCount,
  totalCount,
  triggerKey,
}) => {
  const target = `${passedCount}/${totalCount} passed`;

  const frames = useMemo(() => {
    // Derive a deterministic per-run seed from triggerKey so repeated runs scramble freshly
    let seed = 17;
    for (let i = 0; i < triggerKey.length; i++) {
      seed = (seed * 31 + triggerKey.charCodeAt(i)) | 0;
    }
    return buildTerminalStampFrames(target, 4, Math.abs(seed) + 1);
  }, [target, triggerKey]);

  const [frameIdx, setFrameIdx] = useState<number>(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return reducedMotion ? frames.length - 1 : 0;
  });

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setFrameIdx(frames.length - 1);
      return;
    }

    setFrameIdx(0);
    let current = 0;
    const timer = window.setInterval(() => {
      current += 1;
      if (current >= frames.length - 1) {
        setFrameIdx(frames.length - 1);
        window.clearInterval(timer);
      } else {
        setFrameIdx(current);
      }
    }, 34);

    return () => window.clearInterval(timer);
  }, [frames]);

  const frame = frames[Math.min(frameIdx, frames.length - 1)];
  const lockedText = frame.text.slice(0, frame.lockedCount);
  const scramblingText = frame.text.slice(frame.lockedCount);

  return (
    <span
      data-testid="terminal-pass-stamp"
      data-locked={frame.locked ? 'true' : 'false'}
      aria-label={target}
      className={`inline-flex items-center gap-1.5 rounded-[4px] border px-1.5 py-0.5 font-mono text-[11px] leading-none tabular-nums transition-colors ${
        frame.locked
          ? 'animate-stamp-lock border-accent/35 bg-accent/[0.09] text-accent'
          : 'border-accent/25 bg-accent/[0.05] text-accent/80'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block text-[10px] leading-none ${
          frame.locked ? 'text-accent' : 'text-accent/55'
        }`}
      >
        {frame.locked ? '✓' : '▸'}
      </span>
      <span
        aria-hidden="true"
        className="whitespace-pre font-medium tracking-[-0.01em]"
        style={{ minWidth: `${target.length}ch` }}
      >
        <span>{lockedText}</span>
        {scramblingText && <span className="text-accent/55">{scramblingText}</span>}
      </span>
    </span>
  );
};
