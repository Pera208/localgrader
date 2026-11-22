import type { ProblemDifficulty, ProblemSummary, TestcaseResult } from '../types/grader';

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

export function filterProblems(
  problems: ProblemSummary[],
  query: string,
  filter: 'all' | 'unsolved' = 'all',
  difficultyFilter: 'all' | ProblemDifficulty = 'all'
): ProblemSummary[] {
  const q = query.trim().toLowerCase();
  return problems.filter((p) => {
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
