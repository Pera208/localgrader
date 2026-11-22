import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from 'lucide-react';
import type { ProblemDifficulty, ProblemSummary } from '../types/grader';
import { filterProblems } from '../utils/workspaceHelpers';
import { DifficultyMeter } from './DifficultyMeter';
import { BrandLogo } from './BrandLogo';

interface ProblemSidebarProps {
  problems: ProblemSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  solvedCount: number;
  totalCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenPalette: () => void;
  prevProblemId: string | null;
  nextProblemId: string | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

type FilterTab = 'all' | 'unsolved';
type DifficultyFilter = 'all' | ProblemDifficulty;
const DIFFICULTY_OPTIONS: DifficultyFilter[] = ['all', 1, 2, 3, 4, 5];

export const ProblemSidebar: React.FC<ProblemSidebarProps> = ({
  problems,
  selectedId,
  onSelect,
  solvedCount,
  totalCount,
  collapsed,
  onToggleCollapse,
  onOpenPalette,
  prevProblemId,
  nextProblemId,
  mobileOpen,
  onCloseMobile,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>('all');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const filtered = useMemo(
    () => filterProblems(problems, query, filter, difficultyFilter),
    [problems, query, filter, difficultyFilter]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, ProblemSummary[]>();
    for (const p of filtered) {
      const list = map.get(p.group) ?? [];
      list.push(p);
      map.set(p.group, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const toggleGroup = (group: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  const progressPct = totalCount > 0 ? Math.round((solvedCount / totalCount) * 100) : 0;

  const sidebarContent = (
    <aside
      aria-label="Problem catalog"
      className="flex h-full w-[280px] shrink-0 flex-col border-r border-[#ededed]/[0.08] bg-[#0f0f10]"
    >
      {/* Brand + collapse + readiness */}
      <div className="border-b border-[#ededed]/[0.08] px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo className="h-7 w-7 shrink-0" />
            <span className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[#ededed] whitespace-nowrap">
              CEDT Local Grader
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar (⌘B)"
              aria-label="Collapse sidebar"
              className="hidden h-7 w-7 items-center justify-center rounded-md text-[#85858b] transition-colors hover:bg-[#232325] hover:text-[#ededed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ededed]/40 lg:flex"
            >
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close problem sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#85858b] transition-colors hover:bg-[#232325] hover:text-[#ededed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ededed]/40 lg:hidden"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Readiness progress */}
        <div className="mt-4">
          <div className="flex items-baseline justify-between text-[12px]">
            <span className="text-[#a1a1a6]">Exam readiness</span>
            <span className="font-mono tabular-nums text-[#ededed]">
              {solvedCount}/{totalCount}
              <span className="ml-1.5 text-[#85858b]">{progressPct}%</span>
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Solved problems progress"
            aria-valuenow={solvedCount}
            aria-valuemin={0}
            aria-valuemax={totalCount}
            className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#232325]"
          >
            <div
              className="h-full rounded-full bg-[#4cc38a] transition-[width] duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Search + Filter */}
        <div className="mt-4 space-y-2">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#85858b]"
              strokeWidth={1.5}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search problems"
              aria-label="Search problems"
              className="h-9 w-full rounded-lg border border-[#ededed]/[0.08] bg-[#19191b] pl-8 pr-11 text-[13px] text-[#ededed] placeholder-[#85858b] transition-colors focus:border-[#ededed]/25 focus:outline-none"
            />
            {!query && (
              <button
                type="button"
                onClick={onOpenPalette}
                aria-label="Open quick switcher"
                title="Quick switcher (⌘K)"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded border border-[#ededed]/10 bg-[#232325] px-1.5 py-0.5 font-mono text-[10px] text-[#85858b] transition-colors hover:text-[#ededed]"
              >
                ⌘K
              </button>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Filter problems by solve status"
            className="grid grid-cols-2 gap-1 rounded-lg bg-[#19191b] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              onClick={() => setFilter('all')}
              className={`h-7 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-[#232325] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'text-[#85858b] hover:text-[#ededed]'
              }`}
            >
              All ({totalCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'unsolved'}
              onClick={() => setFilter('unsolved')}
              className={`h-7 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                filter === 'unsolved'
                  ? 'bg-[#232325] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'text-[#85858b] hover:text-[#ededed]'
              }`}
            >
              Unsolved ({totalCount - solvedCount})
            </button>
          </div>

          {/* Compact 1-5 difficulty filter */}
          <div
            role="group"
            aria-label="Filter problems by difficulty"
            className="grid grid-cols-6 gap-1 rounded-lg bg-[#19191b] p-1"
          >
            {DIFFICULTY_OPTIONS.map((opt) => {
              const active = difficultyFilter === opt;
              const label = opt === 'all' ? 'All' : `${opt}`;
              return (
                <button
                  key={String(opt)}
                  type="button"
                  aria-pressed={active}
                  title={opt === 'all' ? 'All difficulties' : `Difficulty ${opt}/5`}
                  onClick={() => setDifficultyFilter(opt)}
                  className={`h-6 rounded-md font-mono text-[11px] tabular-nums transition-colors ${
                    active
                      ? 'bg-[#232325] font-medium text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                      : 'text-[#85858b] hover:text-[#ededed]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Problem Groups */}
      <nav aria-label="Problem list" className="flex-1 overflow-y-auto px-2 py-3">
        {grouped.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-[13px] text-[#a1a1a6]">No matching problems</p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setFilter('all');
                setDifficultyFilter('all');
              }}
              className="mt-2 text-[12px] text-[#ededed] underline underline-offset-4 hover:text-[#4cc38a]"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {grouped.map(([groupName, items]) => {
              const isCollapsed =
                Boolean(collapsedGroups[groupName]) && !query.trim() && difficultyFilter === 'all';
              const groupSolved = items.filter((i) => i.status === 'solved').length;

              return (
                <section key={groupName}>
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleGroup(groupName)}
                    className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[12px] font-medium text-[#a1a1a6] transition-colors hover:bg-[#19191b] hover:text-[#ededed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ededed]/30"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      {isCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#85858b]" strokeWidth={1.5} />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#85858b]" strokeWidth={1.5} />
                      )}
                      <span className="truncate">{groupName}</span>
                    </span>
                    <span className="ml-2 shrink-0 font-mono text-[11px] tabular-nums text-[#85858b]">
                      {groupSolved}/{items.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <ul className="mt-1 space-y-0.5">
                      {items.map((problem) => {
                        const isSelected = problem.id === selectedId;
                        return (
                          <li key={problem.id}>
                            <button
                              type="button"
                              onClick={() => {
                                onSelect(problem.id);
                                onCloseMobile();
                              }}
                              aria-current={isSelected ? 'page' : undefined}
                              className={`group flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ededed]/35 ${
                                isSelected
                                  ? 'bg-[#232325] text-[#ededed] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                                  : 'text-[#a1a1a6] hover:bg-[#19191b] hover:text-[#ededed]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div
                                  className={`truncate font-mono text-[12px] ${
                                    isSelected ? 'font-medium text-[#ededed]' : 'text-[#d4d4d8]'
                                  }`}
                                >
                                  {problem.code}
                                </div>
                                <div className="mt-0.5 flex items-center gap-2 text-[12px] text-[#85858b] group-hover:text-[#a1a1a6]">
                                  <span className="truncate">{problem.title}</span>
                                  <DifficultyMeter
                                    difficulty={problem.difficulty}
                                    showNumber={true}
                                    size="sm"
                                  />
                                </div>
                              </div>

                              {/* Clean unboxed solve status */}
                              <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] tabular-nums">
                                {problem.status === 'solved' ? (
                                  <>
                                    <Check
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5 text-[#4cc38a]"
                                      strokeWidth={2}
                                    />
                                    <span className="text-[#4cc38a]" aria-label="Solved 100 out of 100">
                                      100
                                    </span>
                                  </>
                                ) : problem.status === 'attempted' ? (
                                  <>
                                    <CircleDashed
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5 text-[#e5a03c]"
                                      strokeWidth={1.75}
                                    />
                                    <span
                                      className="text-[#e5a03c]"
                                      aria-label={`Attempted, best score ${problem.bestScore ?? 0}`}
                                    >
                                      {problem.bestScore ?? 0}
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-[#5b5b62]" aria-label="Unsolved">
                                    —
                                  </span>
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </nav>
    </aside>
  );

  // Collapsed desktop icon rail (52px)
  const collapsedRail = (
    <aside
      aria-label="Collapsed problem sidebar"
      className="flex h-full w-[52px] shrink-0 flex-col items-center justify-between border-r border-[#ededed]/[0.08] bg-[#0f0f10] py-4"
    >
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="CEDT Local Grader — Expand sidebar (⌘B)"
          aria-label="Expand sidebar"
          className="flex h-8 w-8 items-center justify-center rounded-lg transition-transform hover:scale-[1.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ededed]/40"
        >
          <BrandLogo className="h-7 w-7" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand sidebar (⌘B)"
          aria-label="Expand sidebar panel"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#19191b] text-[#d4d4d8] ring-1 ring-inset ring-[#ededed]/[0.08] transition-colors hover:bg-[#232325] hover:text-[#ededed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ededed]/40"
        >
          <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <button
          type="button"
          onClick={onOpenPalette}
          title="Quick jump (⌘K)"
          aria-label="Open quick switcher"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#85858b] transition-colors hover:bg-[#19191b] hover:text-[#ededed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ededed]/40"
        >
          <Search className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <div className="my-1 h-px w-5 bg-[#ededed]/[0.08]" />

        <button
          type="button"
          disabled={!prevProblemId}
          onClick={() => prevProblemId && onSelect(prevProblemId)}
          title="Previous problem (Alt+[)"
          aria-label="Previous problem"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#85858b] transition-colors hover:bg-[#19191b] hover:text-[#ededed] disabled:opacity-30"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          disabled={!nextProblemId}
          onClick={() => nextProblemId && onSelect(nextProblemId)}
          title="Next problem (Alt+])"
          aria-label="Next problem"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#85858b] transition-colors hover:bg-[#19191b] hover:text-[#ededed] disabled:opacity-30"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      {/* Compact readiness readout at bottom of rail */}
      <div
        title={`Solved ${solvedCount} of ${totalCount} problems (${progressPct}%)`}
        className="flex flex-col items-center gap-1.5"
      >
        <div className="h-12 w-1 overflow-hidden rounded-full bg-[#232325] flex flex-col justify-end">
          <div
            className="w-full rounded-full bg-[#4cc38a] transition-[height] duration-300"
            style={{ height: `${progressPct}%` }}
          />
        </div>
        <span className="font-mono text-[10px] tabular-nums text-[#85858b]">
          {solvedCount}/{totalCount}
        </span>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop sidebar or slim rail */}
      <div className="hidden h-full lg:block">
        {collapsed ? collapsedRail : sidebarContent}
      </div>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            aria-hidden="true"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/65"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
