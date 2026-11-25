import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderSync,
  Menu,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Square,
  Upload,
} from 'lucide-react';
import {
  fetchLastResult,
  fetchProblemDetail,
  fetchProblems,
  fetchSolution,
  resetSolution,
  saveSolution,
  streamGrade,
} from './api/client';
import { CommandPalette } from './components/CommandPalette';
import { CppCodeEditor, CppCodePreview } from './components/CppCodeView';
import { DifficultyMeter } from './components/DifficultyMeter';
import { OfficialSyncModal } from './components/OfficialSyncModal';
import { ProblemSidebar } from './components/ProblemSidebar';
import { SettingsModal } from './components/SettingsModal';
import { StatementModal } from './components/StatementModal';
import { TestcaseDiffModal } from './components/TestcaseDiffModal';
import { VerdictBar, type LiveGradingState } from './components/VerdictBar';
import type {
  GradeResult,
  ProblemDetail,
  ProblemSummary,
  SolutionResponse,
} from './types/grader';
import { formatArchetype } from './utils/format';
import {
  classifyGradeOutcome,
  playCaseTick,
  playGradeOutcome,
  playGradeStart,
  playRotaryTick,
  playSoundPreview,
  playSwitchClick,
  type RotaryDirection,
} from './utils/sound';
import {
  applyThemeToDocument,
  readStoredTheme,
  writeStoredTheme,
  type ThemeId,
} from './utils/theme';
import { getAdjacentProblemIds } from './utils/workspaceHelpers';

type SubmissionMode = 'local' | 'web';

const SIDEBAR_STORAGE_KEY = 'cedt_sidebar_collapsed';
const SOUND_STORAGE_KEY = 'cedt_sound_enabled';

function readStoredBool(key: string, defaultValue = false): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return defaultValue;
    return raw === 'true';
  } catch {
    return defaultValue;
  }
}

function writeStoredBool(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, value ? 'true' : 'false');
  } catch {
    // ignore storage errors in restricted contexts
  }
}

function getInitialProblemFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get('problem');
}

function updateUrlProblem(id: string): void {
  const url = new URL(window.location.href);
  if (url.searchParams.get('problem') !== id) {
    url.searchParams.set('problem', id);
    window.history.replaceState({}, '', url.toString());
  }
}

export function App() {
  const [problems, setProblems] = useState<ProblemSummary[]>([]);
  const [solvedCount, setSolvedCount] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProblemDetail | null>(null);
  const [solution, setSolution] = useState<SolutionResponse | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);

  const [mode, setMode] = useState<SubmissionMode>('local');
  const [editorCode, setEditorCode] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });

  const [gradeResult, setGradeResult] = useState<GradeResult | null>(null);
  const [liveState, setLiveState] = useState<LiveGradingState | null>(null);
  const [gradeError, setGradeError] = useState<string | null>(null);

  const [inspectCaseNum, setInspectCaseNum] = useState<string | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    readStoredBool(SIDEBAR_STORAGE_KEY)
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    readStoredBool(SOUND_STORAGE_KEY, true)
  );
  const [theme, setTheme] = useState<ThemeId>(() => readStoredTheme());
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ message, type });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  const handleOpenSyncModal = useCallback(() => {
    if (soundEnabled) playSwitchClick(true);
    setPaletteOpen(false);
    setSettingsOpen(false);
    setSyncModalOpen(true);
  }, [soundEnabled]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const soundEnabledRef = useRef<boolean>(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const handleSelectTheme = useCallback(
    (nextTheme: ThemeId) => {
      if (theme !== nextTheme && soundEnabledRef.current) {
        playSwitchClick(true);
      }
      setTheme(nextTheme);
      writeStoredTheme(nextTheme);
      applyThemeToDocument(nextTheme);
    },
    [theme]
  );

  const toggleSidebarCollapsed = useCallback(() => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    writeStoredBool(SIDEBAR_STORAGE_KEY, next);
    if (soundEnabledRef.current) {
      playSwitchClick(!next);
    }
  }, [sidebarCollapsed]);

  const handleSelectMode = useCallback(
    (nextMode: SubmissionMode) => {
      if (mode !== nextMode && soundEnabledRef.current) {
        playSwitchClick(nextMode === 'web');
      }
      setMode(nextMode);
    },
    [mode]
  );

  const toggleSoundEnabled = useCallback(() => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    writeStoredBool(SOUND_STORAGE_KEY, next);
    if (next) {
      playSoundPreview();
    }
  }, [soundEnabled]);

  const { prevId: prevProblemId, nextId: nextProblemId } = useMemo(
    () => getAdjacentProblemIds(problems, selectedId),
    [problems, selectedId]
  );

  const loadCatalog = useCallback(async () => {
    try {
      const data = await fetchProblems();
      setProblems(data.problems);
      setSolvedCount(data.solvedCount);
      setCatalogError(null);
      return data.problems;
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Failed to load problem catalog');
      return [];
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  // Initial load + URL query sync
  useEffect(() => {
    loadCatalog().then((list) => {
      if (list.length === 0) return;
      const fromUrl = getInitialProblemFromUrl();
      const matched = fromUrl && list.some((p) => p.id === fromUrl) ? fromUrl : list[0].id;
      setSelectedId(matched);
      updateUrlProblem(matched);
    });
  }, [loadCatalog]);

  // Handle browser back/forward
  useEffect(() => {
    const onPopState = () => {
      const fromUrl = getInitialProblemFromUrl();
      if (fromUrl) setSelectedId(fromUrl);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Load selected problem details, auto-scaffolded solution, and last result
  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;

    abortRef.current?.abort();
    setLiveState(null);
    setGradeError(null);
    setConfirmReset(false);
    setInspectCaseNum(null);
    setWorkspaceLoading(true);
    updateUrlProblem(selectedId);

    Promise.all([
      fetchProblemDetail(selectedId),
      fetchSolution(selectedId),
      fetchLastResult(selectedId),
    ])
      .then(([det, sol, lastRes]) => {
        if (cancelled) return;
        setDetail(det);
        setSolution(sol);
        setEditorCode(sol.content);
        setDirty(false);
        setGradeResult(lastRes);
      })
      .catch((err) => {
        if (!cancelled) {
          setGradeError(err instanceof Error ? err.message : 'Failed to load problem workspace');
        }
      })
      .finally(() => {
        if (!cancelled) setWorkspaceLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  // Automatic disk refresh in Local Sync mode (every 2.5s when visible)
  useEffect(() => {
    if (!selectedId || mode !== 'local') return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      fetchSolution(selectedId)
        .then((sol) => {
          setSolution((prev) => {
            if (!prev || prev.mtimeMs !== sol.mtimeMs || prev.content !== sol.content) {
              setEditorCode(sol.content);
              setDirty(false);
              return sol;
            }
            return prev;
          });
        })
        .catch(() => {
          // ignore transient poll errors
        });
    }, 2500);
    return () => window.clearInterval(timer);
  }, [selectedId, mode]);

  const handleSelectProblem = useCallback(
    (id: string, direction: RotaryDirection = 'select') => {
      if (id === selectedId) return;
      if (soundEnabledRef.current) {
        playRotaryTick(direction);
      }
      setSelectedId(id);
    },
    [selectedId]
  );

  const handleManualRefreshDisk = async () => {
    if (!selectedId) return;
    try {
      const sol = await fetchSolution(selectedId);
      setSolution(sol);
      setEditorCode(sol.content);
      setDirty(false);
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : 'Failed to reload local file');
    }
  };

  const handleCopyPath = async () => {
    if (!solution) return;
    try {
      await navigator.clipboard.writeText(solution.relativePath);
      if (soundEnabledRef.current) playSwitchClick(true);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      // clipboard fallback ignored in non-secure contexts
    }
  };

  const handleCopyCode = async () => {
    const text = mode === 'local' ? (solution?.content ?? '') : editorCode;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (soundEnabledRef.current) playSwitchClick(true);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // clipboard fallback ignored in non-secure contexts
    }
  };

  const handleSaveEditor = useCallback(async () => {
    if (!selectedId || !solution) return;
    setSaving(true);
    try {
      const updated = await saveSolution(selectedId, editorCode, solution.filename);
      setSolution(updated);
      setDirty(false);
      if (soundEnabledRef.current) playSwitchClick(true);
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 1600);
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : 'Failed to save solution');
    } finally {
      setSaving(false);
    }
  }, [selectedId, solution, editorCode]);

  const handleResetStarter = async () => {
    if (!selectedId) return;
    try {
      const reset = await resetSolution(selectedId);
      setSolution(reset);
      setEditorCode(reset.content);
      setDirty(false);
      setConfirmReset(false);
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : 'Failed to reset starter template');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditorCode(reader.result);
        setDirty(true);
        setMode('web');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCancelGrade = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleGrade = useCallback(async () => {
    if (!selectedId || !detail || liveState) return;

    if (mode === 'web' && editorCode.trim().length === 0) {
      setGradeError('Source code cannot be empty. Write or upload C++ code before grading.');
      return;
    }

    if (soundEnabledRef.current) {
      playGradeStart();
    }

    setGradeError(null);
    setConfirmReset(false);
    const controller = new AbortController();
    abortRef.current = controller;

    setLiveState({
      phase: 'compiling',
      totalCases: detail.testcaseCount,
      compileTimeMs: null,
      completedCases: [],
    });

    try {
      const finalResult = await streamGrade(
        selectedId,
        {
          source: mode,
          code: mode === 'web' ? editorCode : undefined,
          filename: solution?.filename,
        },
        (evt) => {
          if (evt.type === 'compiling') {
            setLiveState({
              phase: 'compiling',
              totalCases: evt.totalCases,
              compileTimeMs: null,
              completedCases: [],
            });
          } else if (evt.type === 'compiled') {
            setLiveState((prev) => ({
              phase: 'running',
              totalCases: evt.totalCases,
              compileTimeMs: evt.compileTimeMs,
              completedCases: prev?.completedCases ?? [],
            }));
          } else if (evt.type === 'case') {
            if (soundEnabledRef.current) {
              playCaseTick(evt.result.verdict === 'P');
            }
            setLiveState((prev) => ({
              phase: 'running',
              totalCases: evt.totalCases,
              compileTimeMs: prev?.compileTimeMs ?? null,
              completedCases: [...(prev?.completedCases ?? []), evt.result],
            }));
          } else if (evt.type === 'compile_error') {
            if (soundEnabledRef.current) {
              playGradeOutcome('compile_error');
            }
            setGradeResult(evt.result);
          } else if (evt.type === 'done') {
            if (soundEnabledRef.current) {
              playGradeOutcome(classifyGradeOutcome(evt.result));
            }
            setGradeResult(evt.result);
          }
        },
        controller.signal
      );

      if (finalResult) {
        setGradeResult(finalResult);
        setDirty(false);
        // Sync updated solve status in sidebar & refresh local solution snapshot
        const [updatedList, refreshedSol] = await Promise.all([
          fetchProblems(),
          fetchSolution(selectedId),
        ]);
        setProblems(updatedList.problems);
        setSolvedCount(updatedList.solvedCount);
        setSolution(refreshedSol);
        if (mode === 'local') {
          setEditorCode(refreshedSol.content);
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setGradeError(err instanceof Error ? err.message : 'Grading failed');
      }
    } finally {
      setLiveState(null);
      abortRef.current = null;
    }
  }, [selectedId, detail, liveState, mode, editorCode, solution?.filename]);

  // Global keyboard shortcuts (Cmd/Ctrl+K, Cmd/Ctrl+B, Cmd/Ctrl+,, Alt+[/], Cmd/Ctrl+Enter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSettingsOpen(false);
        setPaletteOpen((prev) => !prev);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setPaletteOpen(false);
        setSettingsOpen((prev) => !prev);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebarCollapsed();
        return;
      }

      if (paletteOpen || settingsOpen || syncModalOpen || inspectCaseNum || statementOpen) return;

      if (e.altKey && !e.metaKey && !e.ctrlKey && e.key === '[') {
        if (prevProblemId) {
          e.preventDefault();
          handleSelectProblem(prevProblemId, 'prev');
        }
        return;
      }

      if (e.altKey && !e.metaKey && !e.ctrlKey && e.key === ']') {
        if (nextProblemId) {
          e.preventDefault();
          handleSelectProblem(nextProblemId, 'next');
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleGrade();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleGrade,
    handleSelectProblem,
    inspectCaseNum,
    statementOpen,
    settingsOpen,
    syncModalOpen,
    paletteOpen,
    toggleSidebarCollapsed,
    prevProblemId,
    nextProblemId,
  ]);

  const errorLineHighlight =
    gradeResult && !gradeResult.compiled && gradeResult.compileError?.line
      ? gradeResult.compileError.line
      : null;

  const displayedCode = mode === 'local' ? (solution?.content ?? '') : editorCode;
  const displayedLineCount = displayedCode ? displayedCode.split('\n').length : 0;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-bg-base text-tx-primary">
      <ProblemSidebar
        problems={problems}
        selectedId={selectedId}
        onSelect={handleSelectProblem}
        solvedCount={solvedCount}
        totalCount={problems.length}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
        onOpenPalette={() => setPaletteOpen(true)}
        prevProblemId={prevProblemId}
        nextProblemId={nextProblemId}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Workspace */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Problem Header Bar */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-tx-primary/[0.08] bg-bg-base px-5 py-4 lg:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open problem catalog"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-tx-primary/[0.08] bg-bg-surface text-tx-strong transition-colors hover:bg-bg-elevated lg:hidden"
            >
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            </button>

            <div className="min-w-0">
              {detail ? (
                <>
                  <h1 className="truncate text-[20px] font-medium tracking-[-0.015em] text-tx-primary">
                    {detail.title}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-tx-muted">
                    <span className="font-mono text-tx-secondary">{detail.code}</span>
                    <span aria-hidden="true">·</span>
                    <span>{detail.tag}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{detail.testcaseCount} testcases</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {detail.timeLimitSec.toFixed(1)}s / {detail.memoryLimitMb} MB
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatArchetype(detail.archetype)}</span>
                    <span aria-hidden="true">·</span>
                    <DifficultyMeter
                      difficulty={detail.difficulty}
                      showNumber={true}
                      showLabel={true}
                      size="md"
                    />
                  </div>
                </>
              ) : (
                <div className="space-y-1.5">
                  <div className="h-6 w-48 rounded bg-bg-elevated" />
                  <div className="h-3.5 w-72 rounded bg-bg-surface" />
                </div>
              )}
            </div>
          </div>

          {/* Problem resource actions + quick navigation + settings */}
          <div className="flex shrink-0 items-center gap-2">
            {detail && (
              <>
                {sidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => setPaletteOpen(true)}
                    aria-label="Jump to problem"
                    className="hidden h-9 items-center gap-2 rounded-lg border border-tx-primary/[0.08] bg-bg-surface px-3 text-[12px] text-tx-secondary transition-colors hover:bg-bg-elevated hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40 whitespace-nowrap shrink-0 lg:inline-flex"
                  >
                    <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Jump</span>
                    <kbd className="rounded border border-tx-primary/10 bg-bg-base px-1 py-0.5 font-mono text-[10px] text-tx-muted">
                      ⌘K
                    </kbd>
                  </button>
                )}

                <div className="hidden items-center overflow-hidden rounded-lg border border-tx-primary/[0.08] bg-bg-surface sm:inline-flex">
                  <button
                    type="button"
                    disabled={!prevProblemId}
                    onClick={() => prevProblemId && handleSelectProblem(prevProblemId, 'prev')}
                    title="Previous problem (Alt+[)"
                    aria-label="Previous problem"
                    className="flex h-9 w-8 items-center justify-center text-tx-secondary transition-colors hover:bg-bg-elevated hover:text-tx-primary disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                  <span aria-hidden="true" className="h-4 w-px bg-tx-primary/[0.08]" />
                  <button
                    type="button"
                    disabled={!nextProblemId}
                    onClick={() => nextProblemId && handleSelectProblem(nextProblemId, 'next')}
                    title="Next problem (Alt+])"
                    aria-label="Next problem"
                    className="flex h-9 w-8 items-center justify-center text-tx-secondary transition-colors hover:bg-bg-elevated hover:text-tx-primary disabled:opacity-30"
                  >
                    <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>

                {detail.hasStatement && (
                  <>
                    <button
                      type="button"
                      onClick={() => setStatementOpen(true)}
                      className="inline-flex h-9 items-center gap-2 rounded-lg border border-tx-primary/[0.1] bg-bg-surface px-3.5 text-[13px] font-medium text-tx-primary transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40 whitespace-nowrap shrink-0"
                    >
                      <FileText className="h-4 w-4 text-tx-secondary" strokeWidth={1.5} />
                      <span>View statement</span>
                    </button>
                    <a
                      href={`/api/problems/${encodeURIComponent(detail.id)}/statement`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open statement PDF in new tab"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-tx-primary/[0.08] bg-transparent px-3 text-[13px] text-tx-secondary transition-colors hover:bg-bg-surface hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40 whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span className="hidden sm:inline">Open PDF</span>
                    </a>
                  </>
                )}

                {detail.hasAttachmentZip && (
                  <a
                    href={`/api/problems/${encodeURIComponent(detail.id)}/attachment`}
                    download
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-tx-primary/[0.08] bg-transparent px-3 text-[13px] text-tx-secondary transition-colors hover:bg-bg-surface hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span className="hidden md:inline">Starter .zip</span>
                  </a>
                )}
              </>
            )}

            {/* Minimal Official Grader Sync Button */}
            <button
              type="button"
              onClick={handleOpenSyncModal}
              title="Compare and sync solved problems with official grader (cedt-grader.nattee.net)"
              aria-label="Sync solved problems to official grader"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-tx-primary/[0.08] bg-transparent px-2.5 text-[13px] text-tx-secondary transition-colors hover:bg-bg-surface hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40 shrink-0"
            >
              <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
              <span className="hidden sm:inline">Sync</span>
            </button>

            {/* Minimal Settings Button */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Settings (⌘,)"
              aria-label="Open settings"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-tx-primary/[0.08] bg-transparent text-tx-secondary transition-colors hover:bg-bg-surface hover:text-tx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40"
            >
              <Settings className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </header>

        {/* Workspace body */}
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4 lg:px-7 lg:py-5">
          {catalogError ? (
            <div className="rounded-xl border border-danger/30 bg-danger/[0.08] p-5 text-[14px] text-danger-soft">
              {catalogError}
            </div>
          ) : catalogLoading || !detail ? (
            <div className="flex flex-1 items-center justify-center text-[13px] text-tx-muted">
              Loading problem catalog...
            </div>
          ) : (
            <>
              {/* Cafe Grader Verdict Bar */}
              <VerdictBar
                testcaseNumbers={detail.testcaseNumbers}
                timeLimitSec={detail.timeLimitSec}
                result={gradeResult}
                liveState={liveState}
                errorMessage={gradeError}
                soundEnabled={soundEnabled}
                onToggleSound={toggleSoundEnabled}
                onSelectCase={(caseNum) => setInspectCaseNum(caseNum)}
              />

              {/* Dual-Mode Submission Panel */}
              <section
                aria-label="Solution workspace"
                className="flex min-h-[420px] flex-1 flex-col overflow-hidden rounded-xl border border-tx-primary/[0.08] bg-bg-surface"
              >
                {/* Submission Mode Bar + Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-tx-primary/[0.08] px-4 py-3">
                  {/* Segmented Mode Switch */}
                  <div className="flex flex-wrap items-center gap-3">
                    <div
                      role="tablist"
                      aria-label="Submission source mode"
                      className="inline-flex rounded-lg bg-bg-base p-1"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'local'}
                        onClick={() => handleSelectMode('local')}
                        className={`inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-[12px] font-medium transition-colors whitespace-nowrap ${
                          mode === 'local'
                            ? 'bg-bg-elevated text-tx-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                            : 'text-tx-muted hover:text-tx-primary'
                        }`}
                      >
                        <FolderSync className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Local sync</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'web'}
                        onClick={() => handleSelectMode('web')}
                        className={`inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-[12px] font-medium transition-colors whitespace-nowrap ${
                          mode === 'web'
                            ? 'bg-bg-elevated text-tx-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                            : 'text-tx-muted hover:text-tx-primary'
                        }`}
                      >
                        <Code2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Web editor</span>
                      </button>
                    </div>

                    {/* Synced relative path + Copy button */}
                    {solution && (
                      <div className="flex items-center gap-1.5 font-mono text-[12px] text-tx-secondary">
                        <span className="truncate max-w-[260px] sm:max-w-[360px]">
                          {solution.relativePath}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyPath}
                          aria-label="Copy solution path"
                          className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-tx-muted transition-colors hover:bg-bg-elevated hover:text-tx-primary whitespace-nowrap"
                        >
                          {copiedPath ? (
                            <>
                              <Check className="h-3 w-3 text-accent" strokeWidth={2} />
                              <span className="text-accent">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" strokeWidth={1.5} />
                              <span>Copy path</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right toolbar actions + Primary Grade CTA */}
                  <div className="flex flex-wrap items-center gap-2">
                    {mode === 'local' ? (
                      <button
                        type="button"
                        onClick={handleManualRefreshDisk}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-tx-primary/[0.08] bg-bg-elevated px-3 text-[12px] font-medium text-tx-strong transition-colors hover:bg-bg-hover hover:text-tx-primary whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-tx-secondary" strokeWidth={1.5} />
                        <span>Reload disk</span>
                      </button>
                    ) : (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".h,.hpp,.cpp,.cc,.c,.txt"
                          onChange={handleFileUpload}
                          className="hidden"
                          aria-label="Upload C++ source file"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-tx-primary/[0.08] bg-bg-elevated px-3 text-[12px] font-medium text-tx-strong transition-colors hover:bg-bg-hover hover:text-tx-primary whitespace-nowrap shrink-0"
                        >
                          <Upload className="h-3.5 w-3.5 text-tx-secondary" strokeWidth={1.5} />
                          <span>Upload</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleSaveEditor}
                          disabled={saving || !dirty}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-tx-primary/[0.08] bg-bg-elevated px-3 text-[12px] font-medium text-tx-strong transition-colors hover:bg-bg-hover hover:text-tx-primary disabled:opacity-45 whitespace-nowrap shrink-0"
                        >
                          {savedToast ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-accent" strokeWidth={2} />
                              <span className="text-accent">Saved</span>
                            </>
                          ) : (
                            <>
                              <Save className="h-3.5 w-3.5 text-tx-secondary" strokeWidth={1.5} />
                              <span>{dirty ? 'Save*' : 'Saved'}</span>
                            </>
                          )}
                        </button>

                        {confirmReset ? (
                          <div className="inline-flex items-center gap-1.5 rounded-lg border border-danger/30 bg-danger/10 px-2.5 py-1 text-[12px]">
                            <span className="text-danger-soft">Reset file?</span>
                            <button
                              type="button"
                              onClick={handleResetStarter}
                              className="rounded bg-danger px-2 py-0.5 font-medium text-bg-deep hover:opacity-90"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmReset(false)}
                              className="px-1 text-tx-secondary hover:text-tx-primary"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmReset(true)}
                            aria-label="Reset to starter code"
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-tx-primary/[0.08] bg-transparent px-3 text-[12px] text-tx-muted transition-colors hover:bg-bg-elevated hover:text-tx-primary whitespace-nowrap shrink-0"
                          >
                            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                            <span className="hidden sm:inline">Reset</span>
                          </button>
                        )}
                      </>
                    )}

                    {/* Primary Grade / Stop Action */}
                    {liveState ? (
                      <button
                        type="button"
                        onClick={handleCancelGrade}
                        aria-label="Stop grading"
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-danger/35 bg-danger/15 px-4 text-[13px] font-medium text-danger transition-colors hover:bg-danger/25 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger whitespace-nowrap shrink-0"
                      >
                        <Square className="h-3 w-3 fill-current" strokeWidth={1.5} />
                        <span>Stop grading</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleGrade}
                        disabled={workspaceLoading}
                        className="inline-flex h-9 items-center gap-2 rounded-lg bg-cta-bg px-4 text-[13px] font-medium text-cta-text shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] transition-colors hover:bg-cta-hover active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap shrink-0"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" strokeWidth={1.5} />
                        <span>
                          {mode === 'local' ? 'Grade local solution' : 'Submit from browser'}
                        </span>
                        <kbd className="hidden rounded bg-cta-text/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-cta-text/75 sm:inline">
                          ⌘↵
                        </kbd>
                      </button>
                    )}
                  </div>
                </div>

                {/* Sub-bar context info */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-tx-primary/[0.06] bg-bg-base px-4 py-2 text-[12px] text-tx-muted">
                  <div className="flex flex-wrap items-center gap-2">
                    {mode === 'local' ? (
                      <span>
                        Auto-synced with disk every 2.5s · Edit{' '}
                        <code className="text-tx-secondary">{solution?.relativePath}</code> in your IDE
                      </span>
                    ) : (
                      <span>
                        Submitting writes directly to{' '}
                        <code className="text-tx-secondary">{solution?.relativePath}</code> and compiles
                        with <code className="text-tx-secondary">g++ -std=c++17 -O2</code>
                      </span>
                    )}
                    {detail.archetype === 'STUDENT_HEADER' && detail.headerAliases.length > 1 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] text-tx-muted">
                          Aliased as {detail.headerAliases.join(', ')}
                        </span>
                      </>
                    )}
                  </div>

                  {mode === 'local' && (
                    <button
                      type="button"
                      onClick={() => handleSelectMode('web')}
                      className="text-[12px] text-tx-secondary transition-colors hover:text-tx-primary"
                    >
                      Edit in browser
                    </button>
                  )}
                </div>

                {/* Code Preview / Interactive Editor */}
                {workspaceLoading ? (
                  <div className="flex flex-1 items-center justify-center bg-bg-base text-[13px] text-tx-muted">
                    Scaffolding workspace...
                  </div>
                ) : mode === 'local' ? (
                  <CppCodePreview
                    code={solution?.content ?? ''}
                    highlightLine={errorLineHighlight}
                  />
                ) : (
                  <CppCodeEditor
                    value={editorCode}
                    onChange={(next) => {
                      setEditorCode(next);
                      setDirty(true);
                    }}
                    onSubmitShortcut={handleGrade}
                    onSaveShortcut={handleSaveEditor}
                    onCursorChange={setCursorPos}
                    highlightLine={errorLineHighlight}
                    ariaLabel={`C++ code editor for ${detail.code}`}
                  />
                )}

                {/* Quiet Editor Status Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-tx-primary/[0.06] bg-bg-base px-4 py-1.5 font-mono text-[11px] tabular-nums text-tx-faint">
                  <div className="flex items-center gap-3">
                    <span>
                      {mode === 'web'
                        ? `Ln ${cursorPos.line}, Col ${cursorPos.col}`
                        : 'Read-only live preview'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{displayedLineCount} lines</span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1 text-tx-muted transition-colors hover:text-tx-primary"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="h-3 w-3 text-accent" strokeWidth={2} />
                          <span className="text-accent">Copied code</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" strokeWidth={1.5} />
                          <span>Copy code</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="hidden items-center gap-2.5 sm:flex">
                    <span>⌘K Jump</span>
                    <span aria-hidden="true">·</span>
                    <span>⌘B Sidebar</span>
                    <span aria-hidden="true">·</span>
                    <span>⌘, Settings</span>
                    {mode === 'web' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>⌘S Save</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>⌘↵ Grade</span>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </main>

      {/* Command Palette (⌘K) */}
      <CommandPalette
        open={paletteOpen}
        problems={problems}
        selectedId={selectedId}
        onSelectProblem={(id) => handleSelectProblem(id, 'select')}
        onGrade={handleGrade}
        onToggleSidebar={toggleSidebarCollapsed}
        onToggleMode={() => handleSelectMode(mode === 'local' ? 'web' : 'local')}
        onOpenStatement={() => {
          if (detail?.hasStatement) setStatementOpen(true);
        }}
        onOpenSync={handleOpenSyncModal}
        onOpenSettings={() => setSettingsOpen(true)}
        onClose={() => setPaletteOpen(false)}
      />

      {/* Official Grader Smart Sync Modal */}
      <OfficialSyncModal
        open={syncModalOpen}
        localSolvedCount={solvedCount}
        onCatalogUpdated={loadCatalog}
        onSyncCompleteToast={showToast}
        onClose={() => setSyncModalOpen(false)}
      />

      {/* Minimal Settings Modal (⌘,) */}
      <SettingsModal
        open={settingsOpen}
        soundEnabled={soundEnabled}
        theme={theme}
        onToggleSound={toggleSoundEnabled}
        onTestSound={playSoundPreview}
        onSelectTheme={handleSelectTheme}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Modals */}
      {detail && (
        <>
          <TestcaseDiffModal
            problemId={detail.id}
            caseNum={inspectCaseNum}
            allCases={gradeResult?.cases ?? []}
            timeLimitSec={detail.timeLimitSec}
            onSelectCase={(num) => setInspectCaseNum(num)}
            onClose={() => setInspectCaseNum(null)}
          />
          <StatementModal
            problemId={detail.id}
            title={detail.title}
            open={statementOpen}
            onClose={() => setStatementOpen(false)}
          />
        </>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-2.5 rounded-lg border border-tx-primary/[0.12] bg-bg-elevated px-4 py-3 text-[13px] text-tx-primary shadow-xl backdrop-blur-sm transition-all"
        >
          {toast.type === 'success' ? (
            <Check className="h-4 w-4 shrink-0 text-accent" strokeWidth={2} />
          ) : toast.type === 'error' ? (
            <div className="h-2 w-2 shrink-0 rounded-full bg-danger" />
          ) : (
            <div className="h-2 w-2 shrink-0 rounded-full bg-tx-muted" />
          )}
          <span className="leading-snug">{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default App;
