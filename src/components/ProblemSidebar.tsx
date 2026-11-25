import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleDashed,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from 'lucide-react';
import type { ProblemSummary } from '../types/grader';
import type { RotaryDirection } from '../utils/sound';
import {
  areAllGroupsCollapsed,
  buildDefaultCollapsedGroups,
  buildTopicScopeCatalog,
  filterProblems,
  formatGroupLabel,
  getProblemTrack,
  matchesTopicScope,
  setAllGroupsCollapsed,
  type TopicScope,
} from '../utils/workspaceHelpers';
import { DifficultyMeter } from './DifficultyMeter';
import { BrandLogo } from './BrandLogo';

interface ProblemSidebarProps {
  problems: ProblemSummary[];
  selectedId: string | null;
  onSelect: (id: string, direction?: RotaryDirection) => void;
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

const TOPIC_SCOPE_STORAGE_KEY = 'cedt_sidebar_topic_scope';
const COLLAPSED_GROUPS_STORAGE_KEY = 'cedt_sidebar_collapsed_groups';

function readStoredTopicScope(): TopicScope {
  try {
    const raw = window.localStorage.getItem(TOPIC_SCOPE_STORAGE_KEY);
    if (!raw) return 'all';
    if (
      raw === 'all' ||
      raw === 'track:ds' ||
      raw === 'track:algo' ||
      raw.startsWith('group:')
    ) {
      return raw as TopicScope;
    }
    return 'all';
  } catch {
    return 'all';
  }
}

function writeStoredTopicScope(scope: TopicScope): void {
  try {
    window.localStorage.setItem(TOPIC_SCOPE_STORAGE_KEY, scope);
  } catch {
    // ignore storage errors
  }
}

function readStoredCollapsedGroups(): Record<string, boolean> | null {
  try {
    const raw = window.localStorage.getItem(COLLAPSED_GROUPS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, boolean>;
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredCollapsedGroups(groups: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify(groups));
  } catch {
    // ignore storage errors
  }
}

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
  const [topicScope, setTopicScope] = useState<TopicScope>(() => readStoredTopicScope());
  const [topicMenuOpen, setTopicMenuOpen] = useState(false);
  const [topicActiveIndex, setTopicActiveIndex] = useState(0);

  const storedCollapsedAtMount = useMemo(() => readStoredCollapsedGroups(), []);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(
    () => storedCollapsedAtMount ?? {}
  );
  const defaultCollapseAppliedRef = useRef(storedCollapsedAtMount !== null);
  const prevSelectedIdRef = useRef<string | null>(null);
  const selectedItemRef = useRef<HTMLButtonElement | null>(null);
  const topicMenuContainerRef = useRef<HTMLDivElement | null>(null);
  const topicTriggerRef = useRef<HTMLButtonElement | null>(null);

  const topicCatalog = useMemo(() => buildTopicScopeCatalog(problems), [problems]);

  // Ensure persisted group scope still exists once catalog loads
  useEffect(() => {
    if (problems.length === 0) return;
    if (topicScope.startsWith('group:')) {
      const targetGroup = topicScope.slice('group:'.length);
      if (!topicCatalog.groups.some((g) => g.name === targetGroup)) {
        setTopicScope('all');
        writeStoredTopicScope('all');
      }
    }
  }, [problems.length, topicCatalog.groups, topicScope]);

  // First-time default: collapse all groups except the active problem's group
  useEffect(() => {
    if (defaultCollapseAppliedRef.current) return;
    if (problems.length === 0 || selectedId === null) return;
    const allGroupNames = topicCatalog.groups.map((g) => g.name);
    const activeGroup = problems.find((p) => p.id === selectedId)?.group ?? null;
    const initial = buildDefaultCollapsedGroups(allGroupNames, activeGroup);
    defaultCollapseAppliedRef.current = true;
    setCollapsedGroups(initial);
    writeStoredCollapsedGroups(initial);
  }, [problems, selectedId, topicCatalog.groups]);

  // Keep newly selected problem visible when navigating via ⌘K, Alt+[/], or URL
  useEffect(() => {
    if (!selectedId || problems.length === 0) return;
    const changed = prevSelectedIdRef.current !== selectedId;
    prevSelectedIdRef.current = selectedId;
    if (!changed) return;

    const target = problems.find((p) => p.id === selectedId);
    if (!target) return;

    if (!matchesTopicScope(target, topicScope)) {
      setTopicScope('all');
      writeStoredTopicScope('all');
    }

    setCollapsedGroups((prev) => {
      if (!prev[target.group]) return prev;
      const next = { ...prev, [target.group]: false };
      writeStoredCollapsedGroups(next);
      return next;
    });

    requestAnimationFrame(() => {
      selectedItemRef.current?.scrollIntoView({ block: 'nearest' });
    });
  }, [selectedId, problems, topicScope]);

  // Close topic popover on outside click or Escape
  useEffect(() => {
    if (!topicMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        topicMenuContainerRef.current &&
        !topicMenuContainerRef.current.contains(e.target as Node)
      ) {
        setTopicMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setTopicMenuOpen(false);
        topicTriggerRef.current?.focus();
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [topicMenuOpen]);

  const scopedProblems = useMemo(
    () => problems.filter((p) => matchesTopicScope(p, topicScope)),
    [problems, topicScope]
  );
  const scopedSolvedCount = useMemo(
    () => scopedProblems.filter((p) => p.status === 'solved').length,
    [scopedProblems]
  );
  const scopedTotalCount = scopedProblems.length;

  const filtered = useMemo(
    () => filterProblems(problems, query, filter, 'all', topicScope),
    [problems, query, filter, topicScope]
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

  const autoExpandMatches =
    Boolean(query.trim()) || topicScope.startsWith('group:');

  const groupNames = useMemo(() => grouped.map(([name]) => name), [grouped]);
  const allGroupsCollapsed = useMemo(
    () => !autoExpandMatches && areAllGroupsCollapsed(groupNames, collapsedGroups),
    [groupNames, collapsedGroups, autoExpandMatches]
  );

  const toggleGroup = (group: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [group]: !prev[group] };
      writeStoredCollapsedGroups(next);
      return next;
    });
  };

  const handleToggleAllGroups = () => {
    setCollapsedGroups((prev) => {
      const next = {
        ...prev,
        ...setAllGroupsCollapsed(groupNames, !allGroupsCollapsed),
      };
      writeStoredCollapsedGroups(next);
      return next;
    });
  };

  const handleSelectTopicScope = (nextScope: TopicScope) => {
    setTopicScope(nextScope);
    writeStoredTopicScope(nextScope);
    setTopicMenuOpen(false);
    // If selecting a track, keep collapse state usable by expanding its groups if all are collapsed
    if (nextScope === 'track:ds' || nextScope === 'track:algo') {
      const trackGroups = topicCatalog.groups
        .filter((g) => (nextScope === 'track:ds' ? g.track === 'ds' : g.track === 'algo'))
        .map((g) => g.name);
      if (trackGroups.length > 0 && trackGroups.every((name) => Boolean(collapsedGroups[name]))) {
        setCollapsedGroups((prev) => {
          const next = { ...prev, [trackGroups[0]]: false };
          writeStoredCollapsedGroups(next);
          return next;
        });
      }
    }
  };

  const topicMenuOptions = useMemo(() => {
    const dsGroups = topicCatalog.groups.filter((g) => g.track === 'ds');
    const algoGroups = topicCatalog.groups.filter((g) => g.track === 'algo');
    const flat: Array<{
      scope: TopicScope;
      label: string;
      sublabel?: string;
      solved: number;
      total: number;
      section?: 'ds' | 'algo';
      isFirstInSection?: boolean;
    }> = [
      {
        scope: 'all',
        label: 'All topics',
        sublabel: `${topicCatalog.groups.length} groups`,
        solved: topicCatalog.solved,
        total: topicCatalog.total,
      },
      {
        scope: 'track:ds',
        label: 'Data Structures',
        sublabel: `${topicCatalog.dsGroupCount} groups`,
        solved: topicCatalog.dsSolved,
        total: topicCatalog.dsTotal,
      },
      {
        scope: 'track:algo',
        label: 'Algorithms',
        sublabel: `${topicCatalog.algoGroupCount} groups`,
        solved: topicCatalog.algoSolved,
        total: topicCatalog.algoTotal,
      },
    ];

    dsGroups.forEach((g, idx) => {
      flat.push({
        scope: `group:${g.name}`,
        label: g.label,
        solved: g.solved,
        total: g.total,
        section: 'ds',
        isFirstInSection: idx === 0,
      });
    });

    algoGroups.forEach((g, idx) => {
      flat.push({
        scope: `group:${g.name}`,
        label: g.label,
        solved: g.solved,
        total: g.total,
        section: 'algo',
        isFirstInSection: idx === 0,
      });
    });

    return flat;
  }, [topicCatalog]);

  const activeTopicLabel = useMemo(() => {
    if (topicScope === 'all') return `All topics (${topicCatalog.groups.length})`;
    if (topicScope === 'track:ds') return 'Data Structures';
    if (topicScope === 'track:algo') return 'Algorithms';
    if (topicScope.startsWith('group:')) {
      return formatGroupLabel(topicScope.slice('group:'.length));
    }
    return 'All topics';
  }, [topicScope, topicCatalog.groups.length]);

  const handleOpenTopicMenu = () => {
    if (!topicMenuOpen) {
      const idx = topicMenuOptions.findIndex((o) => o.scope === topicScope);
      setTopicActiveIndex(idx >= 0 ? idx : 0);
    }
    setTopicMenuOpen((o) => !o);
  };

  const handleTopicTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (!topicMenuOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        handleOpenTopicMenu();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setTopicActiveIndex((i) => (i + 1) % topicMenuOptions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setTopicActiveIndex((i) => (i - 1 + topicMenuOptions.length) % topicMenuOptions.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setTopicActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setTopicActiveIndex(topicMenuOptions.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const chosen = topicMenuOptions[topicActiveIndex];
      if (chosen) handleSelectTopicScope(chosen.scope);
    }
  };

  const progressPct = totalCount > 0 ? Math.round((solvedCount / totalCount) * 100) : 0;

  const sidebarContent = (
    <aside
      aria-label="Problem catalog"
      className="flex h-full w-[280px] shrink-0 flex-col border-r border-tx-primary/[0.08] bg-bg-deep"
    >
      {/* Brand + collapse + readiness */}
      <div className="border-b border-tx-primary/[0.08] px-4 pb-3 pt-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandLogo className="h-7 w-7 shrink-0" />
            <span className="truncate whitespace-nowrap text-[15px] font-semibold tracking-[-0.01em] text-tx-primary">
              CEDT Local Grader
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar (⌘B)"
              aria-label="Collapse sidebar"
              className="hidden h-7 w-7 items-center justify-center rounded-md text-tx-muted transition-colors hover:bg-bg-elevated hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40 lg:flex"
            >
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close problem sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-md text-tx-muted transition-colors hover:bg-bg-elevated hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40 lg:hidden"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Readiness progress */}
        <div className="mt-3">
          <div className="flex items-baseline justify-between text-[12px]">
            <span className="text-tx-secondary">Exam readiness</span>
            <span className="font-mono tabular-nums text-tx-primary">
              {solvedCount}/{totalCount}
              <span className="ml-1.5 text-tx-muted">{progressPct}%</span>
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Solved problems progress"
            aria-valuenow={solvedCount}
            aria-valuemin={0}
            aria-valuemax={totalCount}
            className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-bg-elevated"
          >
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Search + Topic Scope + Status + Difficulty */}
        <div className="mt-3 space-y-1.5">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tx-muted"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search problems"
              aria-label="Search problems"
              className="h-8 w-full rounded-lg border border-tx-primary/[0.08] bg-bg-surface pl-8 pr-11 text-[12.5px] text-tx-primary placeholder-tx-muted transition-colors focus:border-tx-primary/25 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                title="Clear search"
                className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-tx-muted transition-colors hover:bg-bg-elevated hover:text-tx-primary"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenPalette}
                aria-label="Open quick switcher"
                title="Quick switcher (⌘K)"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded border border-tx-primary/10 bg-bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-tx-muted transition-colors hover:text-tx-primary"
              >
                ⌘K
              </button>
            )}
          </div>

          {/* Track / Topic selector popover */}
          <div ref={topicMenuContainerRef} className="relative">
            <div
              role="group"
              aria-label="Filter by track or topic"
              className={`flex h-8 w-full items-center overflow-hidden rounded-lg border bg-bg-surface transition-colors ${
                topicMenuOpen
                  ? 'border-tx-primary/25'
                  : 'border-tx-primary/[0.08] hover:border-tx-primary/[0.14]'
              }`}
            >
              <button
                ref={topicTriggerRef}
                type="button"
                onClick={handleOpenTopicMenu}
                onKeyDown={handleTopicTriggerKeyDown}
                aria-haspopup="listbox"
                aria-expanded={topicMenuOpen}
                aria-label={`Topic filter: ${activeTopicLabel}`}
                className="flex h-full min-w-0 flex-1 items-center justify-between gap-2 px-2.5 text-left transition-colors hover:bg-bg-elevated/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tx-primary/35"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Layers
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 shrink-0 ${
                      topicScope !== 'all' ? 'text-accent' : 'text-tx-muted'
                    }`}
                    strokeWidth={1.5}
                  />
                  <span
                    className={`truncate text-[12px] ${
                      topicScope !== 'all'
                        ? 'font-medium text-tx-primary'
                        : 'text-tx-secondary'
                    }`}
                  >
                    {activeTopicLabel}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <span className="font-mono text-[11px] tabular-nums text-tx-muted">
                    {scopedSolvedCount}/{scopedTotalCount}
                  </span>
                  {topicScope === 'all' && (
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-3.5 w-3.5 text-tx-muted transition-transform duration-150 ${
                        topicMenuOpen ? 'rotate-180' : ''
                      }`}
                      strokeWidth={1.5}
                    />
                  )}
                </span>
              </button>

              {topicScope !== 'all' && (
                <button
                  type="button"
                  onClick={() => handleSelectTopicScope('all')}
                  aria-label="Clear topic filter"
                  title="Show all topics"
                  className="flex h-full w-7 shrink-0 items-center justify-center border-l border-tx-primary/[0.08] text-tx-muted transition-colors hover:bg-bg-elevated hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tx-primary/35"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              )}
            </div>

            {topicMenuOpen && (
              <div
                role="listbox"
                aria-label="Tracks and topics"
                className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-[55vh] overflow-y-auto rounded-xl border border-tx-primary/[0.12] bg-bg-surface p-1.5 shadow-2xl"
              >
                {topicMenuOptions.map((opt, idx) => {
                  const isSelected = topicScope === opt.scope;
                  const isActive = idx === topicActiveIndex;
                  const isAllSolved = opt.total > 0 && opt.solved === opt.total;

                  return (
                    <React.Fragment key={opt.scope}>
                      {opt.isFirstInSection && (
                        <div className="mt-1.5 border-t border-tx-primary/[0.08] px-2.5 pb-1 pt-2 text-[11px] font-medium text-tx-muted">
                          {opt.section === 'ds' ? 'Data Structures' : 'Algorithms'}
                        </div>
                      )}
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setTopicActiveIndex(idx)}
                        onClick={() => handleSelectTopicScope(opt.scope)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
                          isActive
                            ? 'bg-bg-elevated text-tx-primary'
                            : isSelected
                              ? 'bg-bg-elevated/60 text-tx-primary'
                              : 'text-tx-secondary hover:bg-bg-elevated/50 hover:text-tx-primary'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                            {isSelected && (
                              <Check className="h-3 w-3 text-accent" strokeWidth={2} />
                            )}
                          </span>
                          <span className="truncate text-[12px]">{opt.label}</span>
                        </span>

                        <span className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] tabular-nums">
                          {opt.sublabel && (
                            <>
                              <span className="text-tx-subtle">{opt.sublabel}</span>
                              <span aria-hidden="true" className="text-tx-subtle">
                                ·
                              </span>
                            </>
                          )}
                          <span className={isAllSolved ? 'text-accent' : 'text-tx-muted'}>
                            {opt.solved}/{opt.total}
                          </span>
                        </span>
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Filter problems by solve status"
            className="grid grid-cols-2 gap-1 rounded-lg bg-bg-surface p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              onClick={() => setFilter('all')}
              className={`h-7 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-bg-elevated text-tx-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'text-tx-muted hover:text-tx-primary'
              }`}
            >
              All ({scopedTotalCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'unsolved'}
              onClick={() => setFilter('unsolved')}
              className={`h-7 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                filter === 'unsolved'
                  ? 'bg-bg-elevated text-tx-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'text-tx-muted hover:text-tx-primary'
              }`}
            >
              Unsolved ({scopedTotalCount - scopedSolvedCount})
            </button>
          </div>
        </div>
      </div>

      {/* Problem Groups */}
      <nav aria-label="Problem list" className="flex-1 overflow-y-auto px-2 pb-2.5 pt-2">
        {grouped.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-[13px] text-tx-secondary">No matching problems</p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setFilter('all');
                handleSelectTopicScope('all');
              }}
              className="mt-2 text-[12px] text-tx-primary underline underline-offset-4 hover:text-accent"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <div className="mb-1.5 flex items-center justify-between px-2">
              <span className="font-mono text-[11px] tabular-nums text-tx-muted">
                {grouped.length > 1
                  ? `${grouped.length} groups · ${filtered.length}`
                  : `${filtered.length} ${filtered.length === 1 ? 'problem' : 'problems'}`}
              </span>
              {!autoExpandMatches && grouped.length > 1 && (
                <button
                  type="button"
                  onClick={handleToggleAllGroups}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-tx-muted transition-colors hover:bg-bg-surface hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/35"
                >
                  {allGroupsCollapsed ? (
                    <>
                      <ChevronsUpDown className="h-3 w-3" strokeWidth={1.5} />
                      <span>Expand all</span>
                    </>
                  ) : (
                    <>
                      <ChevronsDownUp className="h-3 w-3" strokeWidth={1.5} />
                      <span>Collapse all</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {grouped.map(([groupName, items], idx) => {
                const isCollapsed = Boolean(collapsedGroups[groupName]) && !autoExpandMatches;
                const groupSolved = items.filter((i) => i.status === 'solved').length;
                const groupAllSolved = items.length > 0 && groupSolved === items.length;
                const prevItems = idx > 0 ? grouped[idx - 1][1] : null;
                const startsAlgoTrack =
                  topicScope === 'all' &&
                  prevItems !== null &&
                  getProblemTrack(prevItems[0]) === 'ds' &&
                  getProblemTrack(items[0]) === 'algo';

                return (
                  <section
                    key={groupName}
                    className={
                      startsAlgoTrack
                        ? 'mt-2 border-t border-tx-primary/[0.08] pt-2'
                        : undefined
                    }
                  >
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleGroup(groupName)}
                      className="sticky top-0 z-10 flex w-full items-center justify-between rounded-md bg-bg-deep px-2 py-1.5 text-left text-[12px] font-medium text-tx-secondary transition-colors hover:bg-bg-surface hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/30"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-tx-muted" strokeWidth={1.5} />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-tx-muted" strokeWidth={1.5} />
                        )}
                        <span className="truncate">{formatGroupLabel(groupName)}</span>
                      </span>
                      <span
                        className={`ml-2 shrink-0 font-mono text-[11px] tabular-nums ${
                          groupAllSolved ? 'text-accent' : 'text-tx-muted'
                        }`}
                      >
                        {groupSolved}/{items.length}
                      </span>
                    </button>

                    {!isCollapsed && (
                      <ul className="mt-1 space-y-0.5 pb-1">
                        {items.map((problem) => {
                          const isSelected = problem.id === selectedId;
                          return (
                            <li key={problem.id}>
                              <button
                                ref={isSelected ? selectedItemRef : undefined}
                                type="button"
                                onClick={() => {
                                  onSelect(problem.id, 'select');
                                  onCloseMobile();
                                }}
                                aria-current={isSelected ? 'page' : undefined}
                                className={`group flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/35 ${
                                  isSelected
                                    ? 'bg-bg-elevated text-tx-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                                    : 'text-tx-secondary hover:bg-bg-surface hover:text-tx-primary'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`truncate font-mono text-[12px] ${
                                      isSelected ? 'font-medium text-tx-primary' : 'text-tx-strong'
                                    }`}
                                  >
                                    {problem.code}
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-2 text-[12px] text-tx-muted group-hover:text-tx-secondary">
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
                                        className="h-3.5 w-3.5 text-accent"
                                        strokeWidth={2}
                                      />
                                      <span className="text-accent" aria-label="Solved 100 out of 100">
                                        100
                                      </span>
                                    </>
                                  ) : problem.status === 'attempted' ? (
                                    <>
                                      <CircleDashed
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5 text-warning"
                                        strokeWidth={1.75}
                                      />
                                      <span
                                        className="text-warning"
                                        aria-label={`Attempted, best score ${problem.bestScore ?? 0}`}
                                      >
                                        {problem.bestScore ?? 0}
                                      </span>
                                    </>
                                  ) : (
                                    <span className="text-tx-subtle" aria-label="Unsolved">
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
          </>
        )}
      </nav>
    </aside>
  );

  // Collapsed desktop icon rail (52px)
  const collapsedRail = (
    <aside
      aria-label="Collapsed problem sidebar"
      className="flex h-full w-[52px] shrink-0 flex-col items-center justify-between border-r border-tx-primary/[0.08] bg-bg-deep py-4"
    >
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="CEDT Local Grader — Expand sidebar (⌘B)"
          aria-label="Expand sidebar"
          className="flex h-8 w-8 items-center justify-center rounded-lg transition-transform hover:scale-[1.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40"
        >
          <BrandLogo className="h-7 w-7" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand sidebar (⌘B)"
          aria-label="Expand sidebar panel"
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-bg-surface text-tx-strong ring-1 ring-inset ring-tx-primary/[0.08] transition-colors hover:bg-bg-elevated hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40"
        >
          <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <button
          type="button"
          onClick={onOpenPalette}
          title="Quick jump (⌘K)"
          aria-label="Open quick switcher"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-tx-muted transition-colors hover:bg-bg-surface hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40"
        >
          <Search className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <div className="my-1 h-px w-5 bg-tx-primary/[0.08]" />

        <button
          type="button"
          disabled={!prevProblemId}
          onClick={() => prevProblemId && onSelect(prevProblemId, 'prev')}
          title="Previous problem (Alt+[)"
          aria-label="Previous problem"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-tx-muted transition-colors hover:bg-bg-surface hover:text-tx-primary disabled:opacity-30"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          disabled={!nextProblemId}
          onClick={() => nextProblemId && onSelect(nextProblemId, 'next')}
          title="Next problem (Alt+])"
          aria-label="Next problem"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-tx-muted transition-colors hover:bg-bg-surface hover:text-tx-primary disabled:opacity-30"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      {/* Compact readiness readout at bottom of rail */}
      <div
        title={`Solved ${solvedCount} of ${totalCount} problems (${progressPct}%)`}
        className="flex flex-col items-center gap-1.5"
      >
        <div className="h-12 w-1 overflow-hidden rounded-full bg-bg-elevated flex flex-col justify-end">
          <div
            className="w-full rounded-full bg-accent transition-[height] duration-300"
            style={{ height: `${progressPct}%` }}
          />
        </div>
        <span className="font-mono text-[10px] tabular-nums text-tx-muted">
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
