import type { ProblemDifficulty, ProblemSummary, TestcaseResult } from '../types/grader';

export type TrackId = 'ds' | 'algo';
export type TopicScope = 'all' | 'track:ds' | 'track:algo' | `group:${string}`;

export interface TopicGroupStat {
  name: string;
  label: string;
  track: TrackId;
  total: number;
  solved: number;
}

export interface TopicScopeCatalog {
  total: number;
  solved: number;
  dsTotal: number;
  dsSolved: number;
  dsGroupCount: number;
  algoTotal: number;
  algoSolved: number;
  algoGroupCount: number;
  groups: TopicGroupStat[];
}

export function getDifficultyLabel(difficulty: ProblemDifficulty): string {
  switch (difficulty) {
    case 1:
      return 'Warmup';
    case 2:
      return 'Easy';
    case 3:
      return 'Medium';
    case 4:
      return 'Hard';
    case 5:
      return 'Boss';
  }
}

export function getProblemTrack(
  problem: Pick<ProblemSummary, 'group' | 'groupIndex'>
): TrackId {
  if (problem.groupIndex >= 6 && problem.group !== 'Other') return 'algo';
  if (/^\d+\.\s/.test(problem.group)) return 'algo';
  return 'ds';
}

export function formatGroupLabel(groupName: string): string {
  // Strip redundant trailing item count (e.g. "14. Extra — Algorithms (23)") while preserving date suffixes
  return groupName.replace(/\s*\(\d+\)$/, '');
}

export function matchesTopicScope(
  problem: Pick<ProblemSummary, 'group' | 'groupIndex'>,
  topicScope: TopicScope = 'all'
): boolean {
  if (topicScope === 'all') return true;
  if (topicScope === 'track:ds') return getProblemTrack(problem) === 'ds';
  if (topicScope === 'track:algo') return getProblemTrack(problem) === 'algo';
  if (topicScope.startsWith('group:')) {
    return problem.group === topicScope.slice('group:'.length);
  }
  return true;
}

export function buildTopicScopeCatalog(problems: ProblemSummary[]): TopicScopeCatalog {
  const groupMap = new Map<string, TopicGroupStat>();
  let total = 0;
  let solved = 0;
  let dsTotal = 0;
  let dsSolved = 0;
  let algoTotal = 0;
  let algoSolved = 0;

  for (const p of problems) {
    const track = getProblemTrack(p);
    const isSolved = p.status === 'solved';
    total += 1;
    if (isSolved) solved += 1;

    if (track === 'ds') {
      dsTotal += 1;
      if (isSolved) dsSolved += 1;
    } else {
      algoTotal += 1;
      if (isSolved) algoSolved += 1;
    }

    let entry = groupMap.get(p.group);
    if (!entry) {
      entry = {
        name: p.group,
        label: formatGroupLabel(p.group),
        track,
        total: 0,
        solved: 0,
      };
      groupMap.set(p.group, entry);
    }
    entry.total += 1;
    if (isSolved) entry.solved += 1;
  }

  const groups = [...groupMap.values()];
  const dsGroupCount = groups.filter((g) => g.track === 'ds').length;
  const algoGroupCount = groups.filter((g) => g.track === 'algo').length;

  return {
    total,
    solved,
    dsTotal,
    dsSolved,
    dsGroupCount,
    algoTotal,
    algoSolved,
    algoGroupCount,
    groups,
  };
}

export function buildDefaultCollapsedGroups(
  groupNames: string[],
  activeGroupName?: string | null
): Record<string, boolean> {
  const next: Record<string, boolean> = {};
  const fallbackOpen = activeGroupName && groupNames.includes(activeGroupName)
    ? activeGroupName
    : groupNames[0];
  for (const name of groupNames) {
    next[name] = name !== fallbackOpen;
  }
  return next;
}

export function filterProblems(
  problems: ProblemSummary[],
  query: string,
  filter: 'all' | 'unsolved' = 'all',
  difficultyFilter: 'all' | ProblemDifficulty = 'all',
  topicScope: TopicScope = 'all'
): ProblemSummary[] {
  const q = query.trim().toLowerCase();
  return problems.filter((p) => {
    if (!matchesTopicScope(p, topicScope)) return false;
    if (filter === 'unsolved' && p.status === 'solved') return false;
    if (difficultyFilter !== 'all' && p.difficulty !== difficultyFilter) return false;
    if (!q) return true;
    const diffStr = `${p.difficulty}/5`;
    const diffLabel = getDifficultyLabel(p.difficulty).toLowerCase();
    return (
      p.code.toLowerCase().includes(q) ||
      p.title.toLowerCase().includes(q) ||
      p.group.toLowerCase().includes(q) ||
      p.tag.toLowerCase().includes(q) ||
      diffStr === q ||
      diffLabel.includes(q)
    );
  });
}

export function findFirstFailedCase(cases: TestcaseResult[]): TestcaseResult | null {
  return cases.find((c) => c.verdict !== 'P' && c.verdict !== 'C') ?? null;
}

export function getAdjacentProblemIds(
  problems: ProblemSummary[],
  currentId: string | null
): { prevId: string | null; nextId: string | null } {
  if (!currentId || problems.length === 0) return { prevId: null, nextId: null };
  const idx = problems.findIndex((p) => p.id === currentId);
  if (idx < 0) return { prevId: null, nextId: null };
  return {
    prevId: idx > 0 ? problems[idx - 1].id : null,
    nextId: idx < problems.length - 1 ? problems[idx + 1].id : null,
  };
}

export function getCursorLineCol(text: string, selectionStart: number): { line: number; col: number } {
  const clamped = Math.max(0, Math.min(selectionStart, text.length));
  const prefix = text.slice(0, clamped);
  const lines = prefix.split('\n');
  return {
    line: lines.length,
    col: lines[lines.length - 1].length + 1,
  };
}

export function computeRuntimeBarHeightPct(timeMs: number, timeLimitSec: number): number {
  const limitMs = Math.max(100, timeLimitSec * 1000);
  const ratio = Math.min(1, Math.max(0, timeMs / limitMs));
  // Ensure even fast 5ms runs remain clearly visible (min 18%)
  return Math.round(18 + ratio * 82);
}

export function areAllGroupsCollapsed(
  groupNames: string[],
  collapsedGroups: Record<string, boolean>
): boolean {
  if (groupNames.length === 0) return false;
  return groupNames.every((name) => Boolean(collapsedGroups[name]));
}

export function setAllGroupsCollapsed(
  groupNames: string[],
  collapsed: boolean
): Record<string, boolean> {
  const next: Record<string, boolean> = {};
  for (const name of groupNames) {
    next[name] = collapsed;
  }
  return next;
}
