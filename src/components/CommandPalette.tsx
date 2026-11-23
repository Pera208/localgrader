import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CircleDashed,
  Code2,
  FileText,
  PanelLeft,
  Play,
  RefreshCw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import type { ProblemSummary } from '../types/grader';
import { filterProblems } from '../utils/workspaceHelpers';
import { DifficultyMeter } from './DifficultyMeter';

interface QuickAction {
  id: string;
  label: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  problems: ProblemSummary[];
  selectedId: string | null;
  onSelectProblem: (id: string) => void;
  onGrade: () => void;
  onToggleSidebar: () => void;
  onToggleMode: () => void;
  onOpenStatement: () => void;
  onOpenSync: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  problems,
  selectedId,
  onSelectProblem,
  onGrade,
  onToggleSidebar,
  onToggleMode,
  onOpenStatement,
  onOpenSync,
  onOpenSettings,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const quickActions = useMemo<QuickAction[]>(() => {
    const all: QuickAction[] = [
      {
        id: 'action-grade',
        label: 'Grade current solution',
        shortcut: '⌘↵',
        icon: <Play className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />,
        run: () => {
          onClose();
          onGrade();
        },
      },
      {
        id: 'action-sidebar',
        label: 'Toggle sidebar',
        shortcut: '⌘B',
        icon: <PanelLeft className="h-3.5 w-3.5 text-tx-secondary" strokeWidth={1.5} />,
        run: () => {
          onClose();
          onToggleSidebar();
        },
      },
      {
        id: 'action-mode',
        label: 'Switch Local sync / Web editor',
        icon: <Code2 className="h-3.5 w-3.5 text-tx-secondary" strokeWidth={1.5} />,
        run: () => {
          onClose();
          onToggleMode();
        },
      },
      {
        id: 'action-pdf',
        label: 'View statement PDF',
        icon: <FileText className="h-3.5 w-3.5 text-tx-secondary" strokeWidth={1.5} />,
        run: () => {
          onClose();
          onOpenStatement();
        },
      },
      {
        id: 'action-sync',
        label: 'Sync with official grader',
        icon: <RefreshCw className="h-3.5 w-3.5 text-tx-secondary" strokeWidth={1.5} />,
        run: () => {
          onClose();
          onOpenSync();
        },
      },
      {
        id: 'action-settings',
        label: 'Open settings (Theme & Sound)',
        shortcut: '⌘,',
        icon: <Settings className="h-3.5 w-3.5 text-tx-secondary" strokeWidth={1.5} />,
        run: () => {
          onClose();
          onOpenSettings();
        },
      },
    ];

    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((a) => a.label.toLowerCase().includes(q));
  }, [query, onClose, onGrade, onToggleSidebar, onToggleMode, onOpenStatement, onOpenSync, onOpenSettings]);

  const matchedProblems = useMemo(
    () => filterProblems(problems, query, 'all'),
    [problems, query]
  );

  // Unified flat list for keyboard arrow navigation
  const flatItems = useMemo(() => {
    const items: Array<
      | { kind: 'problem'; problem: ProblemSummary }
      | { kind: 'action'; action: QuickAction }
    > = [];
    for (const p of matchedProblems) items.push({ kind: 'problem', problem: p });
    for (const a of quickActions) items.push({ kind: 'action', action: a });
    return items;
  }, [matchedProblems, quickActions]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  useEffect(() => {
    if (activeIndex >= flatItems.length) {
      setActiveIndex(Math.max(0, flatItems.length - 1));
    }
  }, [flatItems.length, activeIndex]);

  if (!open) return null;

  const executeItem = (idx: number) => {
    const item = flatItems[idx];
    if (!item) return;
    if (item.kind === 'problem') {
      onSelectProblem(item.problem.id);
      onClose();
    } else {
      item.action.run();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (flatItems.length ? (i + 1) % flatItems.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) =>
        flatItems.length ? (i - 1 + flatItems.length) % flatItems.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeItem(activeIndex);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[12vh]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick jump and commands"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-tx-primary/[0.12] bg-bg-surface shadow-2xl"
      >
        {/* Search bar */}
        <div className="flex items-center gap-3 border-b border-tx-primary/[0.08] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-tx-muted" strokeWidth={1.5} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Jump to problem or run command"
            aria-label="Jump to problem or run command"
            className="flex-1 bg-transparent text-[14px] text-tx-primary placeholder-tx-muted outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="flex h-7 w-7 items-center justify-center rounded-md text-tx-muted hover:bg-bg-elevated hover:text-tx-primary"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-2">
          {flatItems.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-tx-muted">
              No matching problems or commands
            </div>
          ) : (
            <>
              {matchedProblems.length > 0 && (
                <div className="mb-2">
                  <div className="px-2.5 py-1.5 text-[11px] font-medium text-tx-muted">
                    Problems ({matchedProblems.length})
                  </div>
                  <div className="space-y-0.5">
                    {matchedProblems.map((problem, idx) => {
                      const isActive = idx === activeIndex;
                      const isCurrent = problem.id === selectedId;
                      return (
                        <button
                          key={problem.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => executeItem(idx)}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                            isActive ? 'bg-bg-elevated text-tx-primary' : 'text-tx-secondary hover:bg-bg-elevated/60'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-mono text-[13px] text-tx-primary">
                                {problem.code}
                              </span>
                              {isCurrent && (
                                <span className="text-[11px] text-tx-muted">current</span>
                              )}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-tx-muted">
                              <span className="truncate">{problem.title}</span>
                              <span aria-hidden="true">·</span>
                              <span className="shrink-0">{problem.group}</span>
                              <span aria-hidden="true">·</span>
                              <span className="shrink-0 font-mono tabular-nums">
                                {problem.testcaseCount} TCs
                              </span>
                              <span aria-hidden="true">·</span>
                              <DifficultyMeter
                                difficulty={problem.difficulty}
                                showNumber={true}
                                size="sm"
                              />
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 font-mono text-[12px] tabular-nums">
                            {problem.status === 'solved' ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-accent" strokeWidth={2} />
                                <span className="text-accent">100</span>
                              </>
                            ) : problem.status === 'attempted' ? (
                              <>
                                <CircleDashed className="h-3.5 w-3.5 text-warning" strokeWidth={1.75} />
                                <span className="text-warning">{problem.bestScore ?? 0}</span>
                              </>
                            ) : (
                              <span className="text-tx-subtle">—</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {quickActions.length > 0 && (
                <div>
                  <div className="px-2.5 py-1.5 text-[11px] font-medium text-tx-muted">
                    Commands
                  </div>
                  <div className="space-y-0.5">
                    {quickActions.map((action, aIdx) => {
                      const idx = matchedProblems.length + aIdx;
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={action.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => executeItem(idx)}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                            isActive ? 'bg-bg-elevated text-tx-primary' : 'text-tx-secondary hover:bg-bg-elevated/60'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 text-[13px]">
                            {action.icon}
                            <span>{action.label}</span>
                          </span>
                          {action.shortcut && (
                            <kbd className="rounded border border-tx-primary/10 bg-bg-base px-1.5 py-0.5 font-mono text-[11px] text-tx-muted">
                              {action.shortcut}
                            </kbd>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer keyboard legend */}
        <div className="flex items-center justify-between border-t border-tx-primary/[0.06] bg-bg-base px-4 py-2 text-[11px] text-tx-muted">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded border border-tx-primary/10 bg-bg-surface px-1 py-0.5 font-mono text-[10px]">
                ↑↓
              </kbd>{' '}
              navigate
            </span>
            <span>
              <kbd className="rounded border border-tx-primary/10 bg-bg-surface px-1 py-0.5 font-mono text-[10px]">
                ↵
              </kbd>{' '}
              select
            </span>
            <span>
              <kbd className="rounded border border-tx-primary/10 bg-bg-surface px-1 py-0.5 font-mono text-[10px]">
                esc
              </kbd>{' '}
              close
            </span>
          </div>
          <span className="font-mono tabular-nums">{problems.length} problems</span>
        </div>
      </div>
    </div>
  );
};
