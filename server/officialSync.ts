import fs from 'node:fs';
import path from 'node:path';
import type { CatalogEntry, ProblemRegistry } from './registry';
import type { LocalStateStore } from './state';

export interface SyncProblemResult {
  problemId: string;
  numericId?: string;
  filename: string;
  status: 'synced' | 'skipped' | 'failed';
  message?: string;
}

export interface OfficialSyncResponse {
  totalSolved: number;
  syncedCount: number;
  skippedCount: number;
  failedCount: number;
  results: SyncProblemResult[];
}

export class CookieJar {
  private cookies = new Map<string, string>();

  update(response: Response): void {
    const raw = typeof response.headers.getSetCookie === 'function'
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

export class OfficialGraderClient {
  private baseUrl: string;
  private username: string;
  private password: string;
  private userAgent: string;
  private requestDelayMs: number;
  private customFetch: typeof fetch;
  private jar = new CookieJar();
  private authenticityToken: string | null = null;
  private availableProblemIds = new Map<string, string>(); // code or id -> numeric problem_id

  constructor(options: OfficialGraderClientOptions = {}) {
    this.baseUrl = (options.baseUrl || process.env.OFFICIAL_GRADER_URL || 'https://cedt-grader.nattee.net').replace(/\/+$/, '');
    this.username = options.username || process.env.OFFICIAL_GRADER_USER || '6933192321';
    this.password = options.password || process.env.OFFICIAL_GRADER_PASSWORD || 'Pera_2008';
    this.userAgent = options.userAgent || 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36';
    this.requestDelayMs = options.requestDelayMs ?? 250;
    this.customFetch = options.fetchFn || fetch;
  }

  private async sleep(ms: number): Promise<void> {
    if (ms <= 0) return;
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private extractAuthenticityToken(html: string): string | null {
    const match =
      html.match(/name=["']authenticity_token["']\s+value=["']([^"']+)["']/) ||
      html.match(/value=["']([^"']+)["']\s+name=["']authenticity_token["']/);
    return match ? match[1] : null;
  }

  async login(): Promise<void> {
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
        'Cookie': this.jar.getCookieHeader(),
      },
      body: params.toString(),
      redirect: 'manual',
    });
    this.jar.update(res2);

    const location = res2.headers.get('location') || `${this.baseUrl}/main/list`;
    const listUrl = new URL(location, this.baseUrl).toString();

    const res3 = await this.customFetch(listUrl, {
      headers: {
        'User-Agent': this.userAgent,
        'Cookie': this.jar.getCookieHeader(),
      },
    });
    this.jar.update(res3);
    const listHtml = await res3.text();

    if (!listHtml.toLowerCase().includes('logout') && !listHtml.toLowerCase().includes('submission')) {
      throw new Error('Official grader login failed. Invalid credentials or session expired.');
    }

    this.authenticityToken = this.extractAuthenticityToken(listHtml);

    // Parse all problem options
    this.availableProblemIds.clear();
    const optionRegex = /<option\s+value=["'](\d+)["']>([^<]+)<\/option>/g;
    let match: RegExpExecArray | null;
    while ((match = optionRegex.exec(listHtml)) !== null) {
      const numId = match[1];
      const label = match[2];
      this.availableProblemIds.set(numId, numId);
      const codeMatch = label.match(/\[([a-zA-Z0-9_-]+)\]/);
      if (codeMatch) {
        this.availableProblemIds.set(codeMatch[1].toLowerCase(), numId);
      }
    }
  }

  isProblemAvailable(entry: CatalogEntry): string | null {
    if (this.availableProblemIds.has(entry.problemId)) {
      return entry.problemId;
    }
    const byCode = this.availableProblemIds.get(entry.code.toLowerCase());
    if (byCode) {
      return byCode;
    }
    return null;
  }

  async submitSolution(
    numericProblemId: string,
    filename: string,
    codeContent: string
  ): Promise<boolean> {
    if (!this.authenticityToken) {
      throw new Error('Not logged in or missing authenticity token');
    }

    const formData = new FormData();
    formData.append('authenticity_token', this.authenticityToken);
    formData.append('submission[problem_id]', numericProblemId);
    const fileBlob = new Blob([codeContent], { type: 'text/plain' });
    formData.append('file', fileBlob, filename);
    formData.append('commit', 'Submit');

    const submitUrl = `${this.baseUrl}/main/submit`;
    const res = await this.customFetch(submitUrl, {
      method: 'POST',
      headers: {
        'User-Agent': this.userAgent,
        'Cookie': this.jar.getCookieHeader(),
      },
      body: formData,
      redirect: 'manual',
    });
    this.jar.update(res);

    if (res.status === 302 || res.status === 200) {
      const loc = res.headers.get('location') || '';
      if (loc.includes('/submissions/') || res.status === 302) {
        return true;
      }
    }

    const bodyText = await res.text();
    const newToken = this.extractAuthenticityToken(bodyText);
    if (newToken) {
      this.authenticityToken = newToken;
    }

    return bodyText.toLowerCase().includes('notice') || bodyText.toLowerCase().includes('submission');
  }

  async syncSolved(
    workspaceRoot: string,
    registry: ProblemRegistry,
    store: LocalStateStore
  ): Promise<OfficialSyncResponse> {
    const solutionsRoot = path.join(workspaceRoot, 'solutions');
    const stateFile = path.join(solutionsRoot, '.grader_state.json');

    let state: Record<string, { status?: string }> = {};
    if (fs.existsSync(stateFile)) {
      try {
        state = JSON.parse(fs.readFileSync(stateFile, 'utf-8'));
      } catch {
        state = {};
      }
    }

    const solvedCodes = Object.keys(state).filter(
      (code) => state[code]?.status === 'solved'
    );

    if (solvedCodes.length === 0) {
      return {
        totalSolved: 0,
        syncedCount: 0,
        skippedCount: 0,
        failedCount: 0,
        results: [],
      };
    }

    // Authenticate with official grader
    await this.login();

    const results: SyncProblemResult[] = [];
    let syncedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (const code of solvedCodes) {
      const entry = registry.get(code);
      if (!entry) {
        skippedCount++;
        results.push({
          problemId: code,
          filename: 'unknown',
          status: 'skipped',
          message: 'Problem not found in registry',
        });
        continue;
      }

      const numericId = this.isProblemAvailable(entry);
      if (!numericId) {
        skippedCount++;
        results.push({
          problemId: entry.code,
          filename: entry.starterFilename,
          status: 'skipped',
          message: 'Problem is not hosted on official CEDT grader',
        });
        continue;
      }

      // Locate the student solution file
      const solDir = path.join(solutionsRoot, entry.code);
      let solutionPath = path.join(solDir, entry.starterFilename);

      if (!fs.existsSync(solutionPath)) {
        // Fallback: search for header aliases or other source file
        let found = false;
        for (const alias of entry.headerAliases) {
          const aliasPath = path.join(solDir, alias);
          if (fs.existsSync(aliasPath)) {
            solutionPath = aliasPath;
            found = true;
            break;
          }
        }
        if (!found) {
          failedCount++;
          results.push({
            problemId: entry.code,
            numericId,
            filename: entry.starterFilename,
            status: 'failed',
            message: `Solution file '${entry.starterFilename}' not found on disk`,
          });
          continue;
        }
      }

      const codeContent = fs.readFileSync(solutionPath, 'utf-8');

      try {
        await this.sleep(this.requestDelayMs);
        const success = await this.submitSolution(
          numericId,
          path.basename(solutionPath),
          codeContent
        );

        if (success) {
          syncedCount++;
          results.push({
            problemId: entry.code,
            numericId,
            filename: path.basename(solutionPath),
            status: 'synced',
            message: 'Successfully submitted to official grader',
          });
        } else {
          failedCount++;
          results.push({
            problemId: entry.code,
            numericId,
            filename: path.basename(solutionPath),
            status: 'failed',
            message: 'Official grader rejected submission',
          });
        }
      } catch (err) {
        failedCount++;
        results.push({
          problemId: entry.code,
          numericId,
          filename: path.basename(solutionPath),
          status: 'failed',
          message: err instanceof Error ? err.message : 'Unknown submission error',
        });
      }
    }

    return {
      totalSolved: solvedCodes.length,
      syncedCount,
      skippedCount,
      failedCount,
      results,
    };
  }
}

export async function syncSolvedSubmissions(
  workspaceRoot: string,
  registry: ProblemRegistry,
  store: LocalStateStore,
  options?: OfficialGraderClientOptions
): Promise<OfficialSyncResponse> {
  const client = new OfficialGraderClient(options);
  return client.syncSolved(workspaceRoot, registry, store);
}
