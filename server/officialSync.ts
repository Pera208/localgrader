import fs from 'node:fs';
import path from 'node:path';
import type { CatalogEntry, ProblemRegistry } from './registry';
import type { LocalStateStore, ProblemPersistedState } from './state';
import type {
  OfficialGraderConfig,
  OfficialPullStatusResponse,
  OfficialSyncPreviewItem,
  OfficialSyncPreviewResponse,
  OfficialSyncProblemResult,
  OfficialSyncResponse,
  OfficialSyncStreamEvent,
} from '../src/types/grader';

export type { OfficialSyncProblemResult as SyncProblemResult, OfficialSyncResponse };

export const DEFAULT_OFFICIAL_GRADER_URL = 'https://cedt-grader.nattee.net';

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^\[::1\]$/,
];

export function validateOfficialBaseUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid official grader URL configuration');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Official grader URL must use HTTPS');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (PRIVATE_HOST_PATTERNS.some((re) => re.test(hostname))) {
    throw new Error('Official grader URL cannot target loopback or private network hosts');
  }

  const allowedHosts = new Set<string>(['cedt-grader.nattee.net']);
  if (process.env.OFFICIAL_GRADER_URL) {
    try {
      const envHost = new URL(process.env.OFFICIAL_GRADER_URL.trim()).hostname.toLowerCase();
      if (envHost && !PRIVATE_HOST_PATTERNS.some((re) => re.test(envHost))) {
        allowedHosts.add(envHost);
      }
    } catch {
      // ignore invalid env URL here; fallback allowlist remains default host
    }
  }

  if (!allowedHosts.has(hostname)) {
    throw new Error(`Official grader host '${hostname}' is not allowed`);
  }

  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
}

export function getOfficialGraderConfig(): OfficialGraderConfig {
  const rawUrl = process.env.OFFICIAL_GRADER_URL || DEFAULT_OFFICIAL_GRADER_URL;
  let host = 'cedt-grader.nattee.net';
  try {
    host = new URL(validateOfficialBaseUrl(rawUrl)).host;
  } catch {
    // fallback to default host label
  }

  const envUser = process.env.OFFICIAL_GRADER_USER?.trim() || '';
  const envPass = process.env.OFFICIAL_GRADER_PASSWORD?.trim() || '';
  const configured = Boolean(envUser && envPass);

  let usernameHint: string | null = null;
  if (envUser) {
    usernameHint =
      envUser.length <= 4
        ? `${envUser[0]}***`
        : `${envUser.slice(0, 3)}••••${envUser.slice(-2)}`;
  }

  return {
    configured,
    host,
    usernameHint,
  };
}

export interface RemoteProblemInfo {
  numericId: string;
  code: string | null;
  bestScore: number | null;
  solved: boolean;
  tries: number;
  latestSubmissionId?: string;
}

export interface ParsedOfficialList {
  byCode: Map<string, RemoteProblemInfo>;
  byId: Map<string, RemoteProblemInfo>;
}

function stripZeroWidth(input: string): string {
  return input.replace(/&ZeroWidthSpace;|&#8203;|&#x200b;|\u200b/gi, '');
}

/**
 * Parses both the quick-submit <select> options and the main problem table rows
 * from Nattee Cafe Grader's /main/list HTML to extract problem IDs, best scores,
 * attempt counts, and latest submission IDs.
 */
export function parseOfficialProblemList(html: string): ParsedOfficialList {
  const byCode = new Map<string, RemoteProblemInfo>();
  const byId = new Map<string, RemoteProblemInfo>();

  const upsert = (info: RemoteProblemInfo) => {
    const existing =
      (info.numericId ? byId.get(info.numericId) : undefined) ??
      (info.code ? byCode.get(info.code.toLowerCase()) : undefined);

    const merged: RemoteProblemInfo = {
      numericId: info.numericId || existing?.numericId || '',
      code: info.code || existing?.code || null,
      bestScore: info.bestScore !== null ? info.bestScore : (existing?.bestScore ?? null),
      solved: info.solved || Boolean(existing?.solved),
      tries: Math.max(info.tries, existing?.tries ?? 0),
      latestSubmissionId: info.latestSubmissionId || existing?.latestSubmissionId,
    };

    if (merged.bestScore !== null && merged.bestScore >= 100) {
      merged.solved = true;
    }

    if (merged.numericId) {
      byId.set(merged.numericId, merged);
    }
    if (merged.code) {
      byCode.set(merged.code.toLowerCase(), merged);
    }
  };

  // 1. Parse <option value="ID">[code] Title</option> from quick-submit dropdown
  const optionRegex = /<option[^>]*\bvalue=["'](\d+)["'][^>]*>([^<]+)<\/option>/gi;
  let optMatch: RegExpExecArray | null;
  while ((optMatch = optionRegex.exec(html)) !== null) {
    const numId = optMatch[1];
    const label = stripZeroWidth(optMatch[2]);
    const codeMatch = label.match(/\[([a-zA-Z0-9_-]+)\]/);
    const code = codeMatch ? codeMatch[1] : null;
    upsert({
      numericId: numId,
      code,
      bestScore: null,
      solved: false,
      tries: 0,
    });
  }

  // 2. Parse problem rows <tr> from the main problem table (includes Best Score + tries + latest submission)
  const trRegex = /<tr\b[\s\S]*?<\/tr>/gi;
  let trMatch: RegExpExecArray | null;
  while ((trMatch = trRegex.exec(html)) !== null) {
    const rowClean = stripZeroWidth(trMatch[0]);

    // Extract problem code from monospace cell (Cafe Grader renders codes in font-monospace div)
    const codeMatch = rowClean.match(
      /<div[^>]*class=["'][^"']*font-monospace[^"']*["'][^>]*>\s*([a-zA-Z0-9_-]+)\s*<\/div>/i
    );

    const idMatch =
      rowClean.match(/\/problems\/(\d+)\/download/i) ||
      rowClean.match(/\/submissions\/prob\/(\d+)/i) ||
      rowClean.match(/\/testcases\/show_problem\/(\d+)/i);

    if (!codeMatch && !idMatch) continue;

    const code = codeMatch ? codeMatch[1].trim() : null;
    const numericId =
      idMatch?.[1] ?? (code ? byCode.get(code.toLowerCase())?.numericId ?? '' : '');

    // Best Score cell: <td data-order='100.0' ...><div class='progress ...'>
    let bestScore: number | null = null;
    const scoreTdMatch = rowClean.match(
      /<td[^>]*\bdata-order=["']([0-9]+(?:\.[0-9]+)?)["'][^>]*>\s*<div[^>]*class=["'][^"']*progress/i
    );
    if (scoreTdMatch) {
      const parsed = Number.parseFloat(scoreTdMatch[1]);
      if (Number.isFinite(parsed)) {
        bestScore = parsed;
      }
    } else {
      // Fallback: inspect progress-bar aria-valuenow or width percentage if data-order is absent
      const ariaValMatch = rowClean.match(
        /class=["'][^"']*progress-bar[^"']*["'][^>]*\baria-valuenow=["']([0-9]+(?:\.[0-9]+)?)["']/i
      );
      const barWidthMatch =
        rowClean.match(
          /class=["'][^"']*progress-bar[^"']*["'][^>]*style=["'][^"']*width:\s*([0-9]+(?:\.[0-9]+)?)%/i
        ) ||
        rowClean.match(
          /style=["'][^"']*width:\s*([0-9]+(?:\.[0-9]+)?)%[^"']*["'][^>]*class=["'][^"']*progress-bar/i
        );
      const rawFallback = ariaValMatch?.[1] ?? barWidthMatch?.[1];
      if (rawFallback) {
        const parsed = Number.parseFloat(rawFallback);
        if (Number.isFinite(parsed)) {
          bestScore = parsed;
        }
      }
    }

    const triesMatch = rowClean.match(/(\d+)\s+tr(?:y|ies)\b/i);
    const tries = triesMatch ? Number.parseInt(triesMatch[1], 10) : 0;

    const subMatch = rowClean.match(/href=["']\/submissions\/(\d+)["']/i);
    const latestSubmissionId = subMatch ? subMatch[1] : undefined;

    upsert({
      numericId,
      code,
      bestScore,
      solved: bestScore !== null && bestScore >= 100,
      tries: Number.isFinite(tries) ? tries : 0,
      latestSubmissionId,
    });
  }

  return { byCode, byId };
}

export class CookieJar {
  private cookies = new Map<string, string>();

  update(response: Response): void {
    const raw =
      typeof response.headers.getSetCookie === 'function'
        ? response.headers.getSetCookie()
        : [];
    for (const header of raw) {
      const parts = header.split(';')[0].split('=');
      if (parts.length >= 2) {
        const name = parts[0].trim();
        const value = parts.slice(1).join('=').trim();
        this.cookies.set(name, value);
      }
    }
  }

  getCookieHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  clear(): void {
    this.cookies.clear();
  }
}

export interface OfficialGraderClientOptions {
  baseUrl?: string;
  username?: string;
  password?: string;
  userAgent?: string;
  requestDelayMs?: number;
  fetchFn?: typeof fetch;
}

export interface OfficialSyncRunOptions {
  problemIds?: string[];
  forceResubmit?: boolean;
  onEvent?: (event: OfficialSyncStreamEvent) => void;
  signal?: AbortSignal;
}

export interface SubmitSolutionResult {
  ok: boolean;
  submissionId?: string;
  submissionUrl?: string;
  message?: string;
}

function resolveSolutionFilePath(
  solutionsRoot: string,
  entry: CatalogEntry
): string | null {
  const resolvedRoot = path.resolve(solutionsRoot);
  const solDir = path.resolve(resolvedRoot, entry.code);
  if (!solDir.startsWith(resolvedRoot + path.sep)) {
    return null;
  }

  const candidates = [entry.starterFilename, ...entry.headerAliases];
  for (const name of candidates) {
    const safeName = path.basename(name);
    const candidatePath = path.resolve(solDir, safeName);
    if (!candidatePath.startsWith(solDir + path.sep)) continue;
    if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
      return candidatePath;
    }
  }

  return null;
}

function readLocalStateSnapshot(
  workspaceRoot: string,
  store?: LocalStateStore
): Record<string, Partial<ProblemPersistedState>> {
  if (store && typeof store.getAllStates === 'function') {
    return store.getAllStates();
  }

  const stateFile = path.join(workspaceRoot, 'solutions', '.grader_state.json');
  if (fs.existsSync(stateFile)) {
    try {
      return JSON.parse(fs.readFileSync(stateFile, 'utf-8')) as Record<
        string,
        Partial<ProblemPersistedState>
      >;
    } catch {
      return {};
    }
  }
  return {};
}

export function lookupRemoteProblem(
  parsed: ParsedOfficialList,
  entry: CatalogEntry
): RemoteProblemInfo | null {
  if (entry.problemId && parsed.byId.has(entry.problemId)) {
    return parsed.byId.get(entry.problemId)!;
  }
  const byCode = parsed.byCode.get(entry.code.toLowerCase());
  if (byCode) {
    return byCode;
  }
  return null;
}

export function buildSyncPlan(
  workspaceRoot: string,
  registry: ProblemRegistry,
  store: LocalStateStore,
  parsed: ParsedOfficialList,
  graderHost: string
): OfficialSyncPreviewResponse {
  const solutionsRoot = path.join(workspaceRoot, 'solutions');
  const state = readLocalStateSnapshot(workspaceRoot, store);

  const solvedCodes = Object.keys(state).filter((code) => state[code]?.status === 'solved');
  const items: OfficialSyncPreviewItem[] = [];

  for (const code of solvedCodes) {
    const entry = registry.get(code);
    if (!entry) continue;

    const localScore = state[code]?.bestScore ?? 100;
    const remote = lookupRemoteProblem(parsed, entry);
    const solutionPath = resolveSolutionFilePath(solutionsRoot, entry);
    const filename = solutionPath ? path.basename(solutionPath) : entry.starterFilename;

    if (!remote || !remote.numericId) {
      items.push({
        problemId: entry.id,
        code: entry.code,
        title: entry.title,
        filename,
        localScore,
        remoteScore: null,
        remoteTries: 0,
        action: 'not_hosted',
        reason: 'Not hosted on official CEDT grader',
      });
      continue;
    }

    if (remote.solved || (remote.bestScore !== null && remote.bestScore >= 100)) {
      items.push({
        problemId: entry.id,
        code: entry.code,
        title: entry.title,
        numericId: remote.numericId,
        filename,
        localScore,
        remoteScore: remote.bestScore ?? 100,
        remoteTries: remote.tries,
        latestSubmissionId: remote.latestSubmissionId,
        action: 'already_perfect',
        reason: 'Already 100/100 on official grader',
      });
      continue;
    }

    if (!solutionPath) {
      items.push({
        problemId: entry.id,
        code: entry.code,
        title: entry.title,
        numericId: remote.numericId,
        filename: entry.starterFilename,
        localScore,
        remoteScore: remote.bestScore,
        remoteTries: remote.tries,
        latestSubmissionId: remote.latestSubmissionId,
        action: 'missing_file',
        reason: `Solution file '${entry.starterFilename}' not found on disk`,
      });
      continue;
    }

    const scoreLabel =
      remote.bestScore !== null && remote.tries > 0
        ? `Official score is ${remote.bestScore}/100`
        : 'Not yet solved on official grader';

    items.push({
      problemId: entry.id,
      code: entry.code,
      title: entry.title,
      numericId: remote.numericId,
      filename,
      localScore,
      remoteScore: remote.bestScore,
      remoteTries: remote.tries,
      latestSubmissionId: remote.latestSubmissionId,
      action: 'submit',
      reason: scoreLabel,
    });
  }

  // Sort: submit items first, then missing_file, then already_perfect, then not_hosted
  const actionRank: Record<OfficialSyncPreviewItem['action'], number> = {
    submit: 0,
    missing_file: 1,
    already_perfect: 2,
    not_hosted: 3,
  };
  items.sort((a, b) => {
    const diff = actionRank[a.action] - actionRank[b.action];
    return diff !== 0 ? diff : a.code.localeCompare(b.code);
  });

  // Also detect problems already 100/100 on official grader that aren't marked solved locally
  const remoteOnlySolvedCodes: string[] = [];
  if (typeof registry.getAll === 'function') {
    for (const entry of registry.getAll()) {
      if (state[entry.id]?.status === 'solved') continue;
      const remote = lookupRemoteProblem(parsed, entry);
      if (remote && (remote.solved || (remote.bestScore !== null && remote.bestScore >= 100))) {
        remoteOnlySolvedCodes.push(entry.code);
      }
    }
  }

  return {
    graderHost,
    totalLocalSolved: solvedCodes.length,
    toSubmitCount: items.filter((i) => i.action === 'submit').length,
    alreadyPerfectCount: items.filter((i) => i.action === 'already_perfect').length,
    notHostedCount: items.filter((i) => i.action === 'not_hosted').length,
    missingFileCount: items.filter((i) => i.action === 'missing_file').length,
    remoteOnlySolvedCodes,
    items,
  };
}

export class OfficialGraderClient {
  private baseUrl: string;
  private graderHost: string;
  private username: string;
  private password: string;
  private userAgent: string;
  private requestDelayMs: number;
  private customFetch: typeof fetch;
  private jar = new CookieJar();
  private authenticityToken: string | null = null;
  private parsedList: ParsedOfficialList = {
    byCode: new Map(),
    byId: new Map(),
  };

  constructor(options: OfficialGraderClientOptions = {}) {
    const rawUrl = options.baseUrl || process.env.OFFICIAL_GRADER_URL || DEFAULT_OFFICIAL_GRADER_URL;
    this.baseUrl = validateOfficialBaseUrl(rawUrl);
    this.graderHost = new URL(this.baseUrl).host;
    this.username = (options.username ?? process.env.OFFICIAL_GRADER_USER ?? '').trim();
    this.password = (options.password ?? process.env.OFFICIAL_GRADER_PASSWORD ?? '').trim();
    this.userAgent = options.userAgent || 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36';
    this.requestDelayMs = options.requestDelayMs ?? 350;
    this.customFetch = options.fetchFn || fetch;
  }

  private async sleep(ms: number): Promise<void> {
    if (ms <= 0) return;
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private extractAuthenticityToken(html: string): string | null {
    const match =
      html.match(/name=["']authenticity_token["'][^>]*\bvalue=["']([^"']+)["']/) ||
      html.match(/value=["']([^"']+)["'][^>]*\bname=["']authenticity_token["']/) ||
      html.match(/<meta\s+name=["']csrf-token["']\s+content=["']([^"']+)["']/i);
    return match ? match[1] : null;
  }

  async login(): Promise<ParsedOfficialList> {
    if (!this.username || !this.password) {
      throw new Error(
        'Official grader credentials required. Enter your CEDT Student ID & password or set OFFICIAL_GRADER_USER and OFFICIAL_GRADER_PASSWORD in .env.'
      );
    }

    this.jar.clear();
    const loginPageUrl = `${this.baseUrl}/main/login`;
    const res1 = await this.customFetch(loginPageUrl, {
      headers: { 'User-Agent': this.userAgent },
    });
    this.jar.update(res1);
    const html1 = await res1.text();
    const loginToken = this.extractAuthenticityToken(html1);

    if (!loginToken) {
      throw new Error(`Failed to extract authenticity_token from login page at ${loginPageUrl}`);
    }

    const params = new URLSearchParams();
    params.append('authenticity_token', loginToken);
    params.append('login', this.username);
    params.append('password', this.password);

    const postLoginUrl = `${this.baseUrl}/login/login`;
    const res2 = await this.customFetch(postLoginUrl, {
      method: 'POST',
      headers: {
        'User-Agent': this.userAgent,
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: this.jar.getCookieHeader(),
      },
      body: params.toString(),
      redirect: 'manual',
    });
    this.jar.update(res2);

    const location = res2.headers.get('location') || `${this.baseUrl}/main/list`;
    const listUrl = new URL(location, this.baseUrl);
    if (listUrl.origin !== new URL(this.baseUrl).origin) {
      throw new Error('Unexpected cross-origin redirect during official grader login');
    }

    const res3 = await this.customFetch(listUrl.toString(), {
      headers: {
        'User-Agent': this.userAgent,
        Cookie: this.jar.getCookieHeader(),
      },
    });
    this.jar.update(res3);
    const listHtml = await res3.text();

    const lowerHtml = listHtml.toLowerCase();
    const looksLikeLoginPage =
      listUrl.pathname.toLowerCase().includes('/login') ||
      lowerHtml.includes('action="/login/login"') ||
      lowerHtml.includes("action='/login/login'");

    if (
      looksLikeLoginPage ||
      (!lowerHtml.includes('logout') && !lowerHtml.includes('submission'))
    ) {
      throw new Error('Official grader login failed. Check your Student ID and password.');
    }

    this.authenticityToken = this.extractAuthenticityToken(listHtml);
    this.parsedList = parseOfficialProblemList(listHtml);
    return this.parsedList;
  }

  private async refreshListToken(): Promise<void> {
    const res = await this.customFetch(`${this.baseUrl}/main/list`, {
      headers: {
        'User-Agent': this.userAgent,
        Cookie: this.jar.getCookieHeader(),
      },
    });
    this.jar.update(res);
    const html = await res.text();
    const tok = this.extractAuthenticityToken(html);
    if (tok) {
      this.authenticityToken = tok;
    }
  }

  isProblemAvailable(entry: CatalogEntry): string | null {
    const remote = lookupRemoteProblem(this.parsedList, entry);
    return remote?.numericId || null;
  }

  getRemoteProblem(entry: CatalogEntry): RemoteProblemInfo | null {
    return lookupRemoteProblem(this.parsedList, entry);
  }

  async submitSolution(
    numericProblemId: string,
    filename: string,
    codeContent: string
  ): Promise<SubmitSolutionResult> {
    if (!this.authenticityToken) {
      throw new Error('Not logged in or missing authenticity token');
    }

    const attemptSubmit = async (): Promise<Response> => {
      const formData = new FormData();
      formData.append('authenticity_token', this.authenticityToken!);
      formData.append('submission[problem_id]', numericProblemId);
      const fileBlob = new Blob([codeContent], { type: 'text/plain' });
      formData.append('file', fileBlob, path.basename(filename));
      formData.append('commit', 'Submit');

      return this.customFetch(`${this.baseUrl}/main/submit`, {
        method: 'POST',
        headers: {
          'User-Agent': this.userAgent,
          Cookie: this.jar.getCookieHeader(),
        },
        body: formData,
        redirect: 'manual',
      });
    };

    let res = await attemptSubmit();
    this.jar.update(res);

    // Retry once if CSRF token rotated (HTTP 422)
    if (res.status === 422) {
      await this.refreshListToken();
      res = await attemptSubmit();
      this.jar.update(res);
    }

    if (res.status === 302 || res.status === 303) {
      const loc = res.headers.get('location') || '';
      const subIdMatch = loc.match(/\/submissions\/(\d+)/);
      const submissionId = subIdMatch?.[1];
      const submissionUrl = submissionId ? `${this.baseUrl}/submissions/${submissionId}` : undefined;
      return {
        ok: true,
        submissionId,
        submissionUrl,
        message: submissionId
          ? `Submitted (#${submissionId})`
          : 'Successfully submitted to official grader',
      };
    }

    const bodyText = await res.text();
    const newToken = this.extractAuthenticityToken(bodyText);
    if (newToken) {
      this.authenticityToken = newToken;
    }

    const subIdMatch = bodyText.match(/\/submissions\/(\d+)/);
    const submissionId = subIdMatch?.[1];
    const submissionUrl = submissionId ? `${this.baseUrl}/submissions/${submissionId}` : undefined;
    const accepted =
      res.status === 200 &&
      (bodyText.toLowerCase().includes('notice') || bodyText.toLowerCase().includes('submission'));

    return {
      ok: accepted,
      submissionId,
      submissionUrl,
      message: accepted
        ? submissionId
          ? `Submitted (#${submissionId})`
          : 'Successfully submitted to official grader'
        : `Official grader returned HTTP ${res.status}`,
    };
  }

  async previewSync(
    workspaceRoot: string,
    registry: ProblemRegistry,
    store: LocalStateStore
  ): Promise<OfficialSyncPreviewResponse> {
    const parsed = await this.login();
    return buildSyncPlan(workspaceRoot, registry, store, parsed, this.graderHost);
  }

  async pullRemoteSolved(
    registry: ProblemRegistry,
    store: LocalStateStore
  ): Promise<OfficialPullStatusResponse> {
    const parsed = await this.login();
    let remoteSolvedTotal = 0;
    const newlyMarkedCodes: string[] = [];

    for (const entry of registry.getAll()) {
      const remote = lookupRemoteProblem(parsed, entry);
      if (!remote || !(remote.solved || (remote.bestScore !== null && remote.bestScore >= 100))) {
        continue;
      }
      remoteSolvedTotal++;
      if (store.markRemoteSolved(entry.id, remote.bestScore ?? 100)) {
        newlyMarkedCodes.push(entry.code);
      }
    }

    return {
      remoteSolvedTotal,
      newlyMarkedCount: newlyMarkedCodes.length,
      newlyMarkedCodes,
    };
  }

  async syncSolved(
    workspaceRoot: string,
    registry: ProblemRegistry,
    store: LocalStateStore,
    runOptions: OfficialSyncRunOptions = {}
  ): Promise<OfficialSyncResponse> {
    const { problemIds, forceResubmit = false, onEvent, signal } = runOptions;
    const solutionsRoot = path.join(workspaceRoot, 'solutions');
    const state = readLocalStateSnapshot(workspaceRoot, store);

    const solvedCodes = Object.keys(state).filter((code) => state[code]?.status === 'solved');
    if (solvedCodes.length === 0) {
      const empty: OfficialSyncResponse = {
        totalSolved: 0,
        syncedCount: 0,
        skippedCount: 0,
        alreadyPerfectCount: 0,
        failedCount: 0,
        results: [],
      };
      onEvent?.({ type: 'done', summary: empty });
      return empty;
    }

    const selectedSet = Array.isArray(problemIds) ? new Set(problemIds) : null;

    onEvent?.({
      type: 'phase',
      phase: 'authenticating',
      message: `Signing in to ${this.graderHost}...`,
    });

    await this.login();

    onEvent?.({
      type: 'phase',
      phase: 'checking_remote',
      message: 'Comparing local solutions against official grader scores...',
    });

    const results: OfficialSyncProblemResult[] = [];
    let syncedCount = 0;
    let skippedCount = 0;
    let alreadyPerfectCount = 0;
    let failedCount = 0;

    interface QueuedSubmission {
      entry: CatalogEntry;
      numericId: string;
      solutionPath: string;
      remoteScore: number | null;
    }

    const queue: QueuedSubmission[] = [];

    for (const code of solvedCodes) {
      const entry = registry.get(code);
      if (!entry) {
        skippedCount++;
        results.push({
          problemId: code,
          filename: 'unknown',
          status: 'skipped',
          skipReason: 'not_in_registry',
          message: 'Problem not found in registry',
        });
        continue;
      }

      if (selectedSet && !selectedSet.has(entry.id) && !selectedSet.has(entry.code)) {
        skippedCount++;
        results.push({
          problemId: entry.code,
          filename: entry.starterFilename,
          status: 'skipped',
          skipReason: 'not_selected',
          message: 'Excluded from selection',
        });
        continue;
      }

      const remote = this.getRemoteProblem(entry);
      if (!remote || !remote.numericId) {
        skippedCount++;
        results.push({
          problemId: entry.code,
          filename: entry.starterFilename,
          status: 'skipped',
          skipReason: 'not_hosted',
          message: 'Not hosted on official CEDT grader',
        });
        continue;
      }

      const isAlreadyPerfect =
        remote.solved || (remote.bestScore !== null && remote.bestScore >= 100);
      if (isAlreadyPerfect && !forceResubmit) {
        skippedCount++;
        alreadyPerfectCount++;
        results.push({
          problemId: entry.code,
          numericId: remote.numericId,
          filename: entry.starterFilename,
          status: 'skipped',
          skipReason: 'already_perfect',
          remoteScore: remote.bestScore ?? 100,
          submissionId: remote.latestSubmissionId,
          submissionUrl: remote.latestSubmissionId
            ? `${this.baseUrl}/submissions/${remote.latestSubmissionId}`
            : undefined,
          message: 'Already 100/100 on official grader',
        });
        continue;
      }

      const solutionPath = resolveSolutionFilePath(solutionsRoot, entry);
      if (!solutionPath) {
        failedCount++;
        results.push({
          problemId: entry.code,
          numericId: remote.numericId,
          filename: entry.starterFilename,
          status: 'failed',
          remoteScore: remote.bestScore,
          message: `Solution file '${entry.starterFilename}' not found on disk`,
        });
        continue;
      }

      queue.push({
        entry,
        numericId: remote.numericId,
        solutionPath,
        remoteScore: remote.bestScore,
      });
    }

    onEvent?.({
      type: 'phase',
      phase: 'submitting',
      message:
        queue.length === 0
          ? 'Everything is already up to date on the official grader.'
          : `Submitting ${queue.length} problem${queue.length === 1 ? '' : 's'} not yet 100/100...`,
      totalToSubmit: queue.length,
    });

    for (let i = 0; i < queue.length; i++) {
      if (signal?.aborted) {
        break;
      }
      const job = queue[i];
      const filename = path.basename(job.solutionPath);

      onEvent?.({
        type: 'submitting',
        index: i + 1,
        total: queue.length,
        problemId: job.entry.code,
        filename,
      });

      const codeContent = fs.readFileSync(job.solutionPath, 'utf-8');

      try {
        if (i > 0) {
          await this.sleep(this.requestDelayMs);
        }
        if (signal?.aborted) {
          break;
        }
        const sub = await this.submitSolution(job.numericId, filename, codeContent);

        let itemResult: OfficialSyncProblemResult;
        if (sub.ok) {
          syncedCount++;
          itemResult = {
            problemId: job.entry.code,
            numericId: job.numericId,
            filename,
            status: 'synced',
            remoteScore: job.remoteScore,
            submissionId: sub.submissionId,
            submissionUrl: sub.submissionUrl,
            message: sub.message || 'Successfully submitted to official grader',
          };
        } else {
          failedCount++;
          itemResult = {
            problemId: job.entry.code,
            numericId: job.numericId,
            filename,
            status: 'failed',
            remoteScore: job.remoteScore,
            message: sub.message || 'Official grader rejected submission',
          };
        }

        results.push(itemResult);
        onEvent?.({ type: 'item', index: i + 1, total: queue.length, result: itemResult });
      } catch (err) {
        failedCount++;
        const itemResult: OfficialSyncProblemResult = {
          problemId: job.entry.code,
          numericId: job.numericId,
          filename,
          status: 'failed',
          remoteScore: job.remoteScore,
          message: err instanceof Error ? err.message : 'Unknown submission error',
        };
        results.push(itemResult);
        onEvent?.({ type: 'item', index: i + 1, total: queue.length, result: itemResult });
      }
    }

    const summary: OfficialSyncResponse = {
      totalSolved: solvedCodes.length,
      syncedCount,
      skippedCount,
      alreadyPerfectCount,
      failedCount,
      results,
    };

    if (!signal?.aborted) {
      onEvent?.({ type: 'done', summary });
    }
    return summary;
  }
}

export async function previewOfficialSync(
  workspaceRoot: string,
  registry: ProblemRegistry,
  store: LocalStateStore,
  options?: OfficialGraderClientOptions
): Promise<OfficialSyncPreviewResponse> {
  const client = new OfficialGraderClient(options);
  return client.previewSync(workspaceRoot, registry, store);
}

export async function syncSolvedSubmissions(
  workspaceRoot: string,
  registry: ProblemRegistry,
  store: LocalStateStore,
  options?: OfficialGraderClientOptions,
  runOptions?: OfficialSyncRunOptions
): Promise<OfficialSyncResponse> {
  const client = new OfficialGraderClient(options);
  return client.syncSolved(workspaceRoot, registry, store, runOptions);
}

export async function pullOfficialSolvedStatus(
  registry: ProblemRegistry,
  store: LocalStateStore,
  options?: OfficialGraderClientOptions
): Promise<OfficialPullStatusResponse> {
  const client = new OfficialGraderClient(options);
  return client.pullRemoteSolved(registry, store);
}
