import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  CloudDownload,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  fetchOfficialConfig,
  previewOfficialSync,
  pullOfficialSolved,
  streamOfficialSync,
  type OfficialCredentialsPayload,
} from '../api/client';
import type {
  OfficialGraderConfig,
  OfficialSyncPreviewItem,
  OfficialSyncPreviewResponse,
  OfficialSyncProblemResult,
  OfficialSyncResponse,
} from '../types/grader';
import {
  formatRemoteScoreLabel,
  getDefaultSelectedCodes,
  getFailedResultCodes,
  groupPreviewItems,
  isSafeOfficialUrl,
  selectionIncludesAlreadyPerfect,
} from '../utils/syncHelpers';

interface OfficialSyncModalProps {
  open: boolean;
  localSolvedCount: number;
  onCatalogUpdated: () => Promise<unknown> | void;
  onSyncCompleteToast?: (message: string, type: 'info' | 'success' | 'error') => void;
  onClose: () => void;
}

interface LiveSyncProgress {
  phase: 'authenticating' | 'checking_remote' | 'submitting';
  message: string;
  currentIndex: number;
  totalToSubmit: number;
  currentProblemId: string | null;
  currentFilename: string | null;
  completedItems: OfficialSyncProblemResult[];
}

export const OfficialSyncModal: React.FC<OfficialSyncModalProps> = ({
  open,
  localSolvedCount,
  onCatalogUpdated,
  onSyncCompleteToast,
  onClose,
}) => {
  const [config, setConfig] = useState<OfficialGraderConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(false);

  // Per-session credentials kept strictly in React memory (never persisted to storage)
  const [useCustomCreds, setUseCustomCreds] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [previewLoading, setPreviewLoading] = useState(false);
  const [preview, setPreview] = useState<OfficialSyncPreviewResponse | null>(null);
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(new Set());
  const [showAlreadyPerfect, setShowAlreadyPerfect] = useState(false);
  const [showOtherSkipped, setShowOtherSkipped] = useState(false);

  const [pulling, setPulling] = useState(false);
  const [pullNote, setPullNote] = useState<string | null>(null);

  const [liveSync, setLiveSync] = useState<LiveSyncProgress | null>(null);
  const [syncSummary, setSyncSummary] = useState<OfficialSyncResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const autoCheckedRef = useRef(false);

  const usingEnvCreds = Boolean(config?.configured && !useCustomCreds);

  const buildCredentials = useCallback((): OfficialCredentialsPayload => {
    if (usingEnvCreds) return {};
    return {
      username: username.trim(),
      password: password.trim(),
    };
  }, [usingEnvCreds, username, password]);

  const runPreview = useCallback(
    async (credsOverride?: OfficialCredentialsPayload, useEnvOverride?: boolean) => {
      const effectiveUseEnv = useEnvOverride ?? usingEnvCreds;
      const creds = effectiveUseEnv ? {} : (credsOverride ?? buildCredentials());
      if (!effectiveUseEnv && (!creds.username || !creds.password)) {
        setErrorMessage('Enter both your CEDT Student ID and password to check the official grader.');
        return;
      }

      setErrorMessage(null);
      setPullNote(null);
      setSyncSummary(null);
      setPreviewLoading(true);

      try {
        const plan = await previewOfficialSync(creds);
        setPreview(plan);
        setSelectedCodes(new Set(getDefaultSelectedCodes(plan)));
        setShowAlreadyPerfect(false);
        setShowOtherSkipped(false);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to connect to official grader.'
        );
      } finally {
        setPreviewLoading(false);
      }
    },
    [buildCredentials, usingEnvCreds]
  );

  // Load config whenever the modal opens; auto-preview if .env creds are configured
  useEffect(() => {
    if (!open) {
      autoCheckedRef.current = false;
      return;
    }

    let cancelled = false;
    setConfigLoading(true);
    setErrorMessage(null);

    fetchOfficialConfig()
      .then((cfg) => {
        if (cancelled) return;
        setConfig(cfg);
        if (cfg.configured && !useCustomCreds && !autoCheckedRef.current) {
          autoCheckedRef.current = true;
          runPreview({}, true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Failed to load official grader config.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setConfigLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, useCustomCreds, runPreview]);

  // Escape key closes when not actively streaming
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !liveSync) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, liveSync, onClose]);

  const grouped = useMemo(
    () => (preview ? groupPreviewItems(preview.items) : null),
    [preview]
  );

  const failedRetryCodes = useMemo(
    () => (syncSummary ? getFailedResultCodes(syncSummary.results) : []),
    [syncSummary]
  );

  const toggleProblem = (code: string) => {
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) {
        next.delete(code);
      } else {
        next.add(code);
      }
      return next;
    });
  };

  const handleSelectAllReady = () => {
    if (!grouped) return;
    const readyCodes = grouped.toSubmit.map((i) => i.code);
    const allSelected = readyCodes.length > 0 && readyCodes.every((c) => selectedCodes.has(c));
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const c of readyCodes) next.delete(c);
      } else {
        for (const c of readyCodes) next.add(c);
      }
      return next;
    });
  };

  const handlePullRemoteSolved = async () => {
    if (pulling || liveSync) return;
    const creds = buildCredentials();
    if (!usingEnvCreds && (!creds.username || !creds.password)) {
      setErrorMessage('Enter your credentials first to import solved status.');
      return;
    }

    setPulling(true);
    setErrorMessage(null);
    setPullNote(null);

    try {
      const pulled = await pullOfficialSolved(creds);
      await onCatalogUpdated();
      if (pulled.newlyMarkedCount > 0) {
        const msg = `Imported ${pulled.newlyMarkedCount} solved problem${
          pulled.newlyMarkedCount === 1 ? '' : 's'
        } from official grader.`;
        setPullNote(msg);
        onSyncCompleteToast?.(msg, 'success');
      } else {
        setPullNote('Local catalog already includes all official 100/100 problems.');
      }
      // Refresh preview so counts stay accurate
      const updatedPlan = await previewOfficialSync(creds);
      setPreview(updatedPlan);
      setSelectedCodes(new Set(getDefaultSelectedCodes(updatedPlan)));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to import official solved status.'
      );
    } finally {
      setPulling(false);
    }
  };

  const startSync = async (overrideCodes?: string[], overrideForceResubmit?: boolean) => {
    if (liveSync) return;
    const creds = buildCredentials();
    if (!usingEnvCreds && (!creds.username || !creds.password)) {
      setErrorMessage('Enter both your CEDT Student ID and password to submit.');
      return;
    }

    const targetCodes = overrideCodes ?? Array.from(selectedCodes);
    if (targetCodes.length === 0) {
      setErrorMessage('Select at least one problem to submit.');
      return;
    }

    const forceResubmit =
      overrideForceResubmit ??
      (preview ? selectionIncludesAlreadyPerfect(preview, new Set(targetCodes)) : false);

    setErrorMessage(null);
    setSyncSummary(null);

    const controller = new AbortController();
    abortRef.current = controller;

    setLiveSync({
      phase: 'authenticating',
      message: `Signing in to ${config?.host ?? 'cedt-grader.nattee.net'}...`,
      currentIndex: 0,
      totalToSubmit: targetCodes.length,
      currentProblemId: null,
      currentFilename: null,
      completedItems: [],
    });

    try {
      const summary = await streamOfficialSync(
        {
          ...creds,
          problemIds: targetCodes,
          forceResubmit,
        },
        (evt) => {
          if (evt.type === 'phase') {
            setLiveSync((prev) => ({
              phase: evt.phase,
              message: evt.message,
              currentIndex: prev?.currentIndex ?? 0,
              totalToSubmit: evt.totalToSubmit ?? prev?.totalToSubmit ?? targetCodes.length,
              currentProblemId: prev?.currentProblemId ?? null,
              currentFilename: prev?.currentFilename ?? null,
              completedItems: prev?.completedItems ?? [],
            }));
          } else if (evt.type === 'submitting') {
            setLiveSync((prev) => ({
              phase: 'submitting',
              message: `Submitting ${evt.problemId} (${evt.filename})...`,
              currentIndex: evt.index,
              totalToSubmit: evt.total,
              currentProblemId: evt.problemId,
              currentFilename: evt.filename,
              completedItems: prev?.completedItems ?? [],
            }));
          } else if (evt.type === 'item') {
            setLiveSync((prev) => ({
              phase: 'submitting',
              message: prev?.message ?? 'Submitting...',
              currentIndex: evt.index,
              totalToSubmit: evt.total,
              currentProblemId: evt.result.problemId,
              currentFilename: evt.result.filename,
              completedItems: [...(prev?.completedItems ?? []), evt.result],
            }));
          } else if (evt.type === 'done') {
            setSyncSummary(evt.summary);
          }
        },
        controller.signal
      );

      if (summary) {
        setSyncSummary(summary);
        if (summary.failedCount > 0) {
          onSyncCompleteToast?.(
            `Submitted ${summary.syncedCount} problem${summary.syncedCount === 1 ? '' : 's'} (${summary.failedCount} failed, ${summary.alreadyPerfectCount} already 100/100 skipped)`,
            'error'
          );
        } else if (summary.syncedCount === 0) {
          onSyncCompleteToast?.(
            summary.alreadyPerfectCount > 0
              ? `Everything is already 100/100 on ${config?.host ?? 'official grader'} (${summary.alreadyPerfectCount} skipped).`
              : `No problems were submitted to ${config?.host ?? 'official grader'}.`,
            'info'
          );
        } else {
          onSyncCompleteToast?.(
            `Submitted ${summary.syncedCount} problem${summary.syncedCount === 1 ? '' : 's'} to official grader (${summary.alreadyPerfectCount} already 100/100 skipped).`,
            'success'
          );
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setErrorMessage('Sync cancelled. Any submissions already sent remain on the official grader.');
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Official grader sync failed.');
      }
    } finally {
      setLiveSync(null);
      abortRef.current = null;
    }
  };

  const handleCancelSync = () => {
    abortRef.current?.abort();
  };

  if (!open) return null;

  const hostLabel = preview?.graderHost ?? config?.host ?? 'cedt-grader.nattee.net';
  const readyCount = grouped?.toSubmit.length ?? 0;
  const allReadySelected =
    grouped !== null &&
    grouped.toSubmit.length > 0 &&
    grouped.toSubmit.every((i) => selectedCodes.has(i.code));
  const selectedCount = selectedCodes.size;

  const progressPct =
    liveSync && liveSync.totalToSubmit > 0
      ? Math.min(100, Math.round((liveSync.completedItems.length / liveSync.totalToSubmit) * 100))
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 py-6"
      onClick={() => {
        if (!liveSync) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="official-sync-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86vh] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl border border-tx-primary/[0.12] bg-bg-surface shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-tx-primary/[0.08] px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="official-sync-modal-title"
              className="text-[14px] font-medium tracking-[-0.01em] text-tx-primary"
            >
              Sync with official grader
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-tx-muted">
              <span className="font-mono text-tx-secondary">{hostLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {localSolvedCount} solved locally
              </span>
              <span aria-hidden="true">·</span>
              <span>Skips problems already 100/100</span>
            </div>
          </div>

          <button
            type="button"
            disabled={Boolean(liveSync)}
            onClick={onClose}
            aria-label="Close official grader sync"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-tx-muted transition-colors hover:bg-bg-elevated hover:text-tx-primary disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tx-primary/40"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-tx-primary/[0.08]">
          {/* Credentials / Account Section */}
          <div className="px-5 py-4">
            {configLoading ? (
              <div className="flex items-center gap-2 text-[12px] text-tx-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                <span>Checking server configuration...</span>
              </div>
            ) : usingEnvCreds ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[12px] text-tx-secondary">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} />
                  <span>
                    Signed in via server <code className="font-mono text-tx-primary">.env</code>
                    {config?.usernameHint && (
                      <>
                        {' '}
                        <span className="font-mono text-tx-muted">({config.usernameHint})</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={previewLoading || Boolean(liveSync)}
                    onClick={() => runPreview({}, true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-tx-primary/[0.08] bg-bg-elevated px-3 text-[12px] font-medium text-tx-strong transition-colors hover:bg-bg-hover hover:text-tx-primary disabled:opacity-45"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${previewLoading ? 'animate-spin' : ''}`}
                      strokeWidth={1.5}
                    />
                    <span>{preview ? 'Re-check grader' : 'Check grader'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(liveSync)}
                    onClick={() => {
                      setUseCustomCreds(true);
                      setPreview(null);
                      setSyncSummary(null);
                    }}
                    className="text-[12px] text-tx-muted transition-colors hover:text-tx-primary disabled:opacity-40"
                  >
                    Use different account
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runPreview();
                }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[12px] text-tx-secondary">
                    Sign in to compare scores and submit only missing problems
                  </div>
                  {config?.configured && (
                    <button
                      type="button"
                      disabled={Boolean(liveSync)}
                      onClick={() => {
                        setUseCustomCreds(false);
                        setUsername('');
                        setPassword('');
                        setErrorMessage(null);
                        runPreview({}, true);
                      }}
                      className="text-[12px] text-tx-muted transition-colors hover:text-tx-primary"
                    >
                      Use server .env
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="official-grader-username"
                      className="mb-1 block text-[11px] font-medium text-tx-muted"
                    >
                      Student ID / Login
                    </label>
                    <input
                      id="official-grader-username"
                      type="text"
                      autoComplete="username"
                      value={username}
                      disabled={previewLoading || Boolean(liveSync)}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. 6733000021"
                      className="h-9 w-full rounded-lg border border-tx-primary/[0.08] bg-bg-base px-3 font-mono text-[13px] text-tx-primary placeholder-tx-subtle transition-colors focus:border-tx-primary/25 focus:outline-none disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="official-grader-password"
                      className="mb-1 block text-[11px] font-medium text-tx-muted"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="official-grader-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        disabled={previewLoading || Boolean(liveSync)}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Grader password"
                        className="h-9 w-full rounded-lg border border-tx-primary/[0.08] bg-bg-base pl-3 pr-9 text-[13px] text-tx-primary placeholder-tx-subtle transition-colors focus:border-tx-primary/25 focus:outline-none disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-tx-muted hover:text-tx-primary"
                      >
                        {showPassword ? (
                          <EyeOff className="h-3.5 w-3.5" strokeWidth={1.5} />
                        ) : (
                          <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-tx-muted">
                    Held in memory for this session only · never saved to disk
                  </span>
                  <button
                    type="submit"
                    disabled={previewLoading || Boolean(liveSync)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[12px] font-medium transition-colors disabled:opacity-50 ${
                      preview
                        ? 'border border-tx-primary/[0.08] bg-bg-elevated text-tx-strong hover:bg-bg-hover hover:text-tx-primary'
                        : 'bg-cta-bg text-cta-text hover:bg-cta-hover'
                    }`}
                  >
                    {previewLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
                    )}
                    <span>{previewLoading ? 'Checking grader...' : preview ? 'Re-check grader' : 'Check official grader'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Error Banner */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 bg-danger/[0.08] px-5 py-3 text-[12px] text-danger-soft"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" strokeWidth={1.75} />
              <span className="leading-relaxed">{errorMessage}</span>
            </div>
          )}

          {/* Pull Note Banner */}
          {pullNote && (
            <div
              role="status"
              className="flex items-center gap-2 bg-accent/[0.08] px-5 py-2.5 text-[12px] text-accent"
            >
              <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span>{pullNote}</span>
            </div>
          )}

          {/* Loading Preview State */}
          {previewLoading && !preview && (
            <div className="flex flex-col items-center justify-center gap-2 px-5 py-10 text-center">
              <Loader2 className="h-5 w-5 animate-spin text-tx-secondary" strokeWidth={1.75} />
              <p className="text-[13px] text-tx-secondary">
                Checking your scores on {hostLabel}...
              </p>
              <p className="text-[11px] text-tx-muted">
                Comparing local 100/100 solutions against official grader records
              </p>
            </div>
          )}

          {/* Live Sync Streaming Panel */}
          {liveSync && (
            <div className="px-5 py-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2 text-[13px] text-tx-primary">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" strokeWidth={1.75} />
                  <span className="truncate">{liveSync.message}</span>
                </div>
                <span className="shrink-0 font-mono text-[12px] tabular-nums text-tx-secondary">
                  {liveSync.completedItems.length}/{liveSync.totalToSubmit}
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Official sync progress"
                aria-valuenow={liveSync.completedItems.length}
                aria-valuemin={0}
                aria-valuemax={Math.max(1, liveSync.totalToSubmit)}
                className="h-1.5 w-full overflow-hidden rounded-full bg-bg-elevated"
              >
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {liveSync.completedItems.length > 0 && (
                <ul className="max-h-48 space-y-1 overflow-y-auto pt-1">
                  {liveSync.completedItems.map((item) => (
                    <SyncResultRow key={`${item.problemId}-${item.filename}`} item={item} />
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Sync Results Summary Panel */}
          {!liveSync && syncSummary && (
            <div className="px-5 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-2 text-[12px]">
                  <span className="font-mono tabular-nums font-medium text-accent">
                    {syncSummary.syncedCount} submitted
                  </span>
                  <span aria-hidden="true" className="text-tx-subtle">·</span>
                  <span className="font-mono tabular-nums text-tx-secondary">
                    {syncSummary.alreadyPerfectCount} already 100/100 skipped
                  </span>
                  {syncSummary.failedCount > 0 && (
                    <>
                      <span aria-hidden="true" className="text-tx-subtle">·</span>
                      <span className="font-mono tabular-nums text-danger">
                        {syncSummary.failedCount} failed
                      </span>
                    </>
                  )}
                </div>

                {failedRetryCodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => startSync(failedRetryCodes, false)}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-danger/30 bg-danger/10 px-2.5 text-[11px] font-medium text-danger-soft transition-colors hover:bg-danger/20"
                  >
                    <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
                    <span>Retry failed ({failedRetryCodes.length})</span>
                  </button>
                )}
              </div>

              <ul className="max-h-60 space-y-1 overflow-y-auto">
                {syncSummary.results
                  .filter((r) => r.skipReason !== 'not_selected')
                  .map((item) => (
                    <SyncResultRow key={`${item.problemId}-${item.filename}-${item.status}`} item={item} />
                  ))}
              </ul>
            </div>
          )}

          {/* Smart Diff Preview Queue */}
          {!liveSync && !syncSummary && preview && grouped && (
            <>
              {/* Two-way Pull Banner: Remote 100/100 not marked locally */}
              {preview.remoteOnlySolvedCodes.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-bg-base/75 px-5 py-3">
                  <div className="flex min-w-0 items-center gap-2 text-[12px] text-tx-secondary">
                    <CloudDownload className="h-4 w-4 shrink-0 text-accent" strokeWidth={1.5} />
                    <span>
                      <span className="font-mono tabular-nums font-medium text-tx-primary">
                        {preview.remoteOnlySolvedCodes.length}
                      </span>{' '}
                      problem{preview.remoteOnlySolvedCodes.length === 1 ? ' is' : 's are'} already
                      100/100 on official grader but not marked solved locally
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={pulling}
                    onClick={handlePullRemoteSolved}
                    className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-tx-primary/[0.1] bg-bg-elevated px-2.5 text-[11px] font-medium text-tx-strong transition-colors hover:bg-bg-hover hover:text-tx-primary disabled:opacity-50"
                  >
                    {pulling ? (
                      <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                    ) : (
                      <CloudDownload className="h-3 w-3" strokeWidth={1.5} />
                    )}
                    <span>{pulling ? 'Importing...' : 'Import solved status'}</span>
                  </button>
                </div>
              )}

              {/* Plan Metrics Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-bg-base px-5 py-2.5 text-[12px]">
                <div className="flex flex-wrap items-center gap-x-2 tabular-nums font-mono">
                  <span className={readyCount > 0 ? 'font-medium text-accent' : 'text-tx-secondary'}>
                    {readyCount} to submit
                  </span>
                  <span aria-hidden="true" className="text-tx-subtle">·</span>
                  <span className="text-tx-muted">
                    {preview.alreadyPerfectCount} already 100/100
                  </span>
                  {preview.notHostedCount > 0 && (
                    <>
                      <span aria-hidden="true" className="text-tx-subtle">·</span>
                      <span className="text-tx-muted">{preview.notHostedCount} not hosted</span>
                    </>
                  )}
                  {preview.missingFileCount > 0 && (
                    <>
                      <span aria-hidden="true" className="text-tx-subtle">·</span>
                      <span className="text-warning">{preview.missingFileCount} missing file</span>
                    </>
                  )}
                </div>

                {readyCount > 0 && (
                  <button
                    type="button"
                    onClick={handleSelectAllReady}
                    className="text-[11px] text-tx-secondary transition-colors hover:text-tx-primary"
                  >
                    {allReadySelected ? 'Clear selection' : 'Select all ready'}
                  </button>
                )}
              </div>

              {/* Ready to Submit List */}
              <div className="px-5 py-3">
                {grouped.toSubmit.length === 0 ? (
                  <div className="py-5 text-center">
                    <div className="mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-accent/15 text-accent">
                      <Check className="h-4 w-4" strokeWidth={2} />
                    </div>
                    <p className="text-[13px] font-medium text-tx-primary">
                      {preview.totalLocalSolved === 0
                        ? 'No locally solved problems yet'
                        : 'All locally solved problems are already 100/100'}
                    </p>
                    <p className="mt-1 text-[12px] text-tx-muted">
                      {preview.totalLocalSolved === 0
                        ? 'Solve a problem locally with 100/100, then sync it here.'
                        : 'Nothing new needs to be submitted to the official grader.'}
                    </p>
                  </div>
                ) : (
                  <ul aria-label="Problems ready to submit" className="space-y-1">
                    {grouped.toSubmit.map((item) => (
                      <PreviewItemRow
                        key={item.code}
                        item={item}
                        checked={selectedCodes.has(item.code)}
                        onToggle={() => toggleProblem(item.code)}
                      />
                    ))}
                  </ul>
                )}
              </div>

              {/* Already 100/100 Disclosure (Skipped by Default) */}
              {grouped.alreadyPerfect.length > 0 && (
                <div className="px-5 py-2.5">
                  <button
                    type="button"
                    aria-expanded={showAlreadyPerfect}
                    onClick={() => setShowAlreadyPerfect((prev) => !prev)}
                    className="flex w-full items-center justify-between py-1 text-left text-[12px] text-tx-secondary transition-colors hover:text-tx-primary"
                  >
                    <span className="flex items-center gap-1.5">
                      {showAlreadyPerfect ? (
                        <ChevronDown className="h-3.5 w-3.5 text-tx-muted" strokeWidth={1.5} />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-tx-muted" strokeWidth={1.5} />
                      )}
                      <span>
                        Already 100/100 on official grader ({grouped.alreadyPerfect.length} skipped
                        automatically)
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-tx-muted">
                      {showAlreadyPerfect ? 'Hide' : 'Inspect'}
                    </span>
                  </button>

                  {showAlreadyPerfect && (
                    <div className="mt-2 space-y-1.5">
                      <p className="text-[11px] text-tx-muted">
                        Skipped by default so you don&apos;t re-upload solved problems. Check any item
                        only if you explicitly want to force-resubmit it.
                      </p>
                      <ul aria-label="Already 100 out of 100 problems" className="space-y-1">
                        {grouped.alreadyPerfect.map((item) => (
                          <PreviewItemRow
                            key={item.code}
                            item={item}
                            checked={selectedCodes.has(item.code)}
                            onToggle={() => toggleProblem(item.code)}
                            muted
                          />
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Not Hosted / Missing File Disclosure */}
              {grouped.otherSkipped.length > 0 && (
                <div className="px-5 py-2.5">
                  <button
                    type="button"
                    aria-expanded={showOtherSkipped}
                    onClick={() => setShowOtherSkipped((prev) => !prev)}
                    className="flex w-full items-center justify-between py-1 text-left text-[12px] text-tx-muted transition-colors hover:text-tx-secondary"
                  >
                    <span className="flex items-center gap-1.5">
                      {showOtherSkipped ? (
                        <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                      )}
                      <span>
                        Unavailable on official grader ({grouped.otherSkipped.length})
                      </span>
                    </span>
                    <span className="font-mono text-[11px]">
                      {showOtherSkipped ? 'Hide' : 'Show'}
                    </span>
                  </button>

                  {showOtherSkipped && (
                    <ul className="mt-2 space-y-1">
                      {grouped.otherSkipped.map((item) => (
                        <li
                          key={item.code}
                          className="flex items-center justify-between gap-3 rounded-lg bg-bg-base/60 px-3 py-2 text-[12px] text-tx-muted"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-mono text-tx-secondary">{item.code}</span>
                            <span className="mx-1.5 text-tx-subtle">·</span>
                            <span>{item.title}</span>
                          </div>
                          <span className="shrink-0 text-[11px]">{item.reason}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-tx-primary/[0.08] bg-bg-base px-5 py-3">
          <div className="text-[11px] text-tx-muted">
            {liveSync ? (
              <span className="font-mono tabular-nums">
                Rate-limited submission queue active
              </span>
            ) : syncSummary ? (
              <span>Check verdicts live on {hostLabel}</span>
            ) : preview ? (
              <span className="font-mono tabular-nums">
                {selectedCount} selected to submit
              </span>
            ) : (
              <span>Only problems &lt; 100/100 are queued</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {liveSync ? (
              <button
                type="button"
                onClick={handleCancelSync}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-danger/30 bg-danger/10 px-3 text-[12px] font-medium text-danger-soft transition-colors hover:bg-danger/20"
              >
                <span>Cancel remaining</span>
              </button>
            ) : syncSummary ? (
              <>
                <button
                  type="button"
                  onClick={() => runPreview()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-tx-primary/[0.08] bg-bg-elevated px-3 text-[12px] font-medium text-tx-strong transition-colors hover:bg-bg-hover hover:text-tx-primary"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Re-check grader</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-8 items-center rounded-lg bg-cta-bg px-3.5 text-[12px] font-medium text-cta-text transition-colors hover:bg-cta-hover"
                >
                  Done
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-8 items-center rounded-lg border border-tx-primary/[0.08] bg-transparent px-3 text-[12px] text-tx-secondary transition-colors hover:bg-bg-elevated hover:text-tx-primary"
                >
                  Close
                </button>
                {preview && (
                  <button
                    type="button"
                    disabled={selectedCount === 0}
                    onClick={() => startSync()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cta-bg px-3.5 text-[12px] font-medium text-cta-text transition-colors hover:bg-cta-hover disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>
                      Submit {selectedCount} problem{selectedCount === 1 ? '' : 's'}
                    </span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface PreviewItemRowProps {
  item: OfficialSyncPreviewItem;
  checked: boolean;
  onToggle: () => void;
  muted?: boolean;
}

const PreviewItemRow: React.FC<PreviewItemRowProps> = ({
  item,
  checked,
  onToggle,
  muted = false,
}) => {
  const scoreLabel = formatRemoteScoreLabel(item);
  return (
    <li>
      <label
        className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 transition-colors ${
          checked
            ? 'border-accent/30 bg-bg-elevated/80'
            : 'border-tx-primary/[0.06] bg-bg-base/70 hover:bg-bg-elevated/50'
        } ${muted && !checked ? 'opacity-75' : ''}`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <input
            type="checkbox"
            checked={checked}
            onChange={onToggle}
            aria-label={`Select ${item.code} (${item.filename}) for submission`}
            className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-accent"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-mono text-[12px] font-medium text-tx-primary">
                {item.code}
              </span>
              <span className="truncate font-mono text-[11px] text-tx-muted">
                {item.filename}
              </span>
            </div>
            <div className="truncate text-[11px] text-tx-muted">{item.title}</div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] tabular-nums">
          <span className="text-tx-muted">Official:</span>
          <span
            className={
              item.action === 'already_perfect'
                ? 'text-accent'
                : item.remoteScore !== null && item.remoteTries > 0
                  ? 'text-warning'
                  : 'text-tx-secondary'
            }
          >
            {scoreLabel}
          </span>
        </div>
      </label>
    </li>
  );
};

interface SyncResultRowProps {
  item: OfficialSyncProblemResult;
}

const SyncResultRow: React.FC<SyncResultRowProps> = ({ item }) => {
  const safeUrl = isSafeOfficialUrl(item.submissionUrl) ? item.submissionUrl : null;
  return (
    <li className="flex items-center justify-between gap-3 rounded-lg bg-bg-base/80 px-3 py-2 text-[12px]">
      <div className="flex min-w-0 items-center gap-2">
        {item.status === 'synced' ? (
          <Check className="h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={2} />
        ) : item.status === 'failed' ? (
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-danger" strokeWidth={1.75} />
        ) : (
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-tx-muted" aria-hidden="true" />
        )}
        <span className="truncate font-mono text-tx-primary">{item.problemId}</span>
        <span className="truncate font-mono text-[11px] text-tx-muted">{item.filename}</span>
      </div>

      <div className="flex shrink-0 items-center gap-2 text-[11px]">
        <span
          className={
            item.status === 'synced'
              ? 'text-accent'
              : item.status === 'failed'
                ? 'text-danger-soft'
                : 'text-tx-muted'
          }
        >
          {item.message || item.status}
        </span>
        {safeUrl && (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View official submission for ${item.problemId}`}
            className="inline-flex items-center gap-0.5 text-tx-secondary hover:text-tx-primary"
          >
            <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
          </a>
        )}
      </div>
    </li>
  );
};
