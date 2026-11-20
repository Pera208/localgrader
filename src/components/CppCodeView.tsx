import React, { useMemo, useRef } from 'react';
import { tokenizeCppLine, type CodeToken } from '../utils/format';

function tokenColorClass(type: CodeToken['type']): string {
  switch (type) {
    case 'keyword':
      return 'text-[#d8a657]';
    case 'type':
      return 'text-[#7daea3]';
    case 'string':
      return 'text-[#a9b665]';
    case 'comment':
      return 'text-[#76767d]';
    case 'preproc':
      return 'text-[#c997c6]';
    case 'number':
      return 'text-[#e78a4e]';
    default:
      return 'text-[#e6e6e8]';
  }
}

interface CppCodePreviewProps {
  code: string;
  highlightLine?: number | null;
}

export const CppCodePreview: React.FC<CppCodePreviewProps> = ({ code, highlightLine }) => {
  const lines = useMemo(() => code.split('\n'), [code]);

  return (
    <div className="relative flex-1 overflow-auto bg-[#141415] font-mono text-[13px] leading-[1.6]">
      <div className="min-w-max py-3">
        {lines.map((line, idx) => {
          const lineNo = idx + 1;
          const isHighlighted = highlightLine === lineNo;
          const tokens = tokenizeCppLine(line);
          return (
            <div
              key={lineNo}
              className={`flex px-4 ${
                isHighlighted ? 'bg-[#e5484d]/12' : 'hover:bg-[#ededed]/[0.025]'
              }`}
            >
              <span
                className={`w-10 shrink-0 select-none pr-4 text-right tabular-nums ${
                  isHighlighted ? 'text-[#e5484d]' : 'text-[#5b5b62]'
                }`}
              >
                {lineNo}
              </span>
              <span className="whitespace-pre">
                {tokens.length === 0 ? (
                  '\u00A0'
                ) : (
                  tokens.map((tok, tIdx) => (
                    <span key={tIdx} className={tokenColorClass(tok.type)}>
                      {tok.value}
                    </span>
                  ))
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface CppCodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  onSubmitShortcut?: () => void;
  onSaveShortcut?: () => void;
  onCursorChange?: (pos: { line: number; col: number }) => void;
  highlightLine?: number | null;
  ariaLabel?: string;
}

export const CppCodeEditor: React.FC<CppCodeEditorProps> = ({
  value,
  onChange,
  onSubmitShortcut,
  onSaveShortcut,
  onCursorChange,
  highlightLine,
  ariaLabel = 'C++ source code editor',
}) => {
  const preRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const lines = useMemo(() => value.split('\n'), [value]);

  const reportCursor = (ta: HTMLTextAreaElement) => {
    if (!onCursorChange) return;
    const prefix = ta.value.slice(0, ta.selectionStart);
    const parts = prefix.split('\n');
    onCursorChange({
      line: parts.length,
      col: parts[parts.length - 1].length + 1,
    });
  };

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onSubmitShortcut?.();
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onSaveShortcut?.();
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = `${value.slice(0, start)}  ${value.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 2;
        reportCursor(ta);
      });
    }
  };

  return (
    <div className="relative flex flex-1 overflow-hidden bg-[#141415] font-mono text-[13px] leading-[1.6]">
      {/* Line number gutter */}
      <div
        ref={gutterRef}
        aria-hidden="true"
        className="w-12 shrink-0 select-none overflow-hidden border-r border-[#ededed]/[0.06] bg-[#111112] py-3 pr-3 text-right tabular-nums text-[#5b5b62]"
      >
        {lines.map((_, idx) => {
          const lineNo = idx + 1;
          return (
            <div
              key={lineNo}
              className={highlightLine === lineNo ? 'text-[#e5484d]' : undefined}
            >
              {lineNo}
            </div>
          );
        })}
      </div>

      {/* Layered syntax highlight + transparent editing textarea */}
      <div className="relative flex-1 overflow-hidden [font-variant-ligatures:none]">
        <div
          ref={preRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden py-3 pl-4 pr-6 whitespace-pre"
        >
          {lines.map((line, idx) => {
            const lineNo = idx + 1;
            const tokens = tokenizeCppLine(line);
            const isHighlighted = highlightLine === lineNo;
            return (
              <div
                key={lineNo}
                className={isHighlighted ? '-mx-4 bg-[#e5484d]/12 px-4' : undefined}
              >
                {tokens.length === 0 ? (
                  '\u00A0'
                ) : (
                  tokens.map((tok, tIdx) => (
                    <span key={tIdx} className={tokenColorClass(tok.type)}>
                      {tok.value}
                    </span>
                  ))
                )}
              </div>
            );
          })}
        </div>

        <textarea
          ref={textareaRef}
          aria-label={ariaLabel}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            reportCursor(e.currentTarget);
          }}
          onSelect={(e) => reportCursor(e.currentTarget)}
          onKeyUp={(e) => reportCursor(e.currentTarget)}
          onClick={(e) => reportCursor(e.currentTarget)}
          onScroll={syncScroll}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className="absolute inset-0 h-full w-full resize-none overflow-auto bg-transparent py-3 pl-4 pr-6 font-mono text-[13px] leading-[1.6] text-transparent caret-[#ededed] outline-none whitespace-pre [font-variant-ligatures:none]"
        />
      </div>
    </div>
  );
};
