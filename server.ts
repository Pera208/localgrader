import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { ProblemRegistry } from './server/registry';
import { LocalStateStore } from './server/state';
import { syncIdeWorkspaceConfig } from './server/ideConfig';
import { GradeAbortedError, gradeProblem } from './server/grader';
import { computeSideBySideDiff } from './server/normalize';
import {
  getOfficialGraderConfig,
  previewOfficialSync,
  pullOfficialSolvedStatus,
  syncSolvedSubmissions,
  type OfficialGraderClientOptions,
} from './server/officialSync';
import {
  cleanupLegacyWorkspaceTestcases,
  ensureProblemTestcases,
  warmupProblemTestcases,
} from './server/testcases';
import type { DiffResponse, ProblemSummary } from './src/types/grader';

function readCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('-')) {
    return process.argv[idx + 1];
  }
  const prefix = `${flag}=`;
  const eq = process.argv.find((arg) => arg.startsWith(prefix));
  return eq ? eq.slice(prefix.length) : undefined;
}

const WORKSPACE_ROOT = process.cwd();
const envFilePath = path.join(WORKSPACE_ROOT, '.env');
if (typeof process.loadEnvFile === 'function' && fs.existsSync(envFilePath)) {
  try {
    process.loadEnvFile(envFilePath);
  } catch {
    // ignore malformed .env gracefully
  }
}

const PROBLEMS_ROOT = path.join(WORKSPACE_ROOT, 'problems');

const CLI_PORT = Number(readCliArg('--port'));
const PORT = Number.isFinite(CLI_PORT) && CLI_PORT > 0 ? CLI_PORT : Number(process.env.PORT || 3000);
const HOST = readCliArg('--host') || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

const registry = new ProblemRegistry(PROBLEMS_ROOT);
const store = new LocalStateStore(WORKSPACE_ROOT);

// Ensure already-scaffolded solutions/ folders have supporting attachment headers/drivers
// and keep solutions/compile_commands.json + .vscode/c_cpp_properties.json in sync.
store.syncExistingSolutionAttachments(registry.getAll());
syncIdeWorkspaceConfig(WORKSPACE_ROOT, registry.getAll());

const MAX_INPUT_PREVIEW_BYTES = 128 * 1024;

function readFileHeadUtf8(
  filePath: string,
  maxBytes: number
): { text: string; truncated: boolean } {
  const stat = fs.statSync(filePath);
  const toRead = Math.min(stat.size, maxBytes);
  const buf = Buffer.allocUnsafe(toRead);
  const fd = fs.openSync(filePath, 'r');
  try {
    if (toRead > 0) {
      fs.readSync(fd, buf, 0, toRead, 0);
    }
  } finally {
    fs.closeSync(fd);
  }
  return {
    text: buf.toString('utf-8'),
    truncated: stat.size > maxBytes,
  };
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // 5.1 Problem Management
  app.get('/api/problems', (_req, res) => {
    const summaries: ProblemSummary[] = registry.getAll().map((entry) => {
      const persisted = store.getProblemState(entry.id);
      return {
        id: entry.id,
        code: entry.code,
        title: entry.title,
        group: entry.group,
        groupIndex: entry.groupIndex,
        tag: entry.tag,
        difficulty: entry.difficulty,
        archetype: entry.archetype,
        testcaseCount: entry.testcaseCount,
        hasStatement: entry.hasStatement,
        hasAttachmentZip: entry.hasAttachmentZip,
        timeLimitSec: entry.timeLimitSec,
        memoryLimitMb: entry.memoryLimitMb,
        starterFilename: entry.starterFilename,
        status: persisted?.status ?? 'unsolved',
        bestScore: persisted?.bestScore ?? null,
        lastScore: persisted?.lastScore ?? null,
        lastVerdictString: persisted?.lastVerdictString ?? null,
        lastTotalTimeMs: persisted?.lastTotalTimeMs ?? null,
        lastGradedAt: persisted?.lastGradedAt ?? null,
      };
    });

    res.json({
      total: summaries.length,
      solvedCount: summaries.filter((p) => p.status === 'solved').length,
      attemptedCount: summaries.filter((p) => p.status === 'attempted').length,
      problems: summaries,
    });
  });

  app.get('/api/problems/:id', (req, res) => {
    const entry = registry.get(req.params.id);
    if (!entry) {
      res.status(404).json({ error: `Problem '${req.params.id}' not found` });
      return;
    }
    const persisted = store.getProblemState(entry.id);
    // Warm up this single problem's testcases in OS temp cache while user reads statement
    void warmupProblemTestcases(entry.problemDir).catch(() => {});
    res.json(
      registry.toDetail(entry, {
        status: persisted?.status ?? 'unsolved',
        bestScore: persisted?.bestScore ?? null,
        lastScore: persisted?.lastScore ?? null,
        lastVerdictString: persisted?.lastVerdictString ?? null,
        lastTotalTimeMs: persisted?.lastTotalTimeMs ?? null,
        lastGradedAt: persisted?.lastGradedAt ?? null,
      })
    );
  });

  app.get('/api/problems/:id/statement', (req, res) => {
    const entry = registry.get(req.params.id);
    if (!entry) {
      res.status(404).json({ error: `Problem '${req.params.id}' not found` });
      return;
    }
    const pdfPath = path.join(entry.problemDir, 'statement.pdf');
    if (!fs.existsSync(pdfPath)) {
      res.status(404).json({ error: 'Statement PDF not found' });
      return;
    }
    const stat = fs.statSync(pdfPath);
    const etag = `W/"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${entry.code}_statement.pdf"`);
    fs.createReadStream(pdfPath).pipe(res);
  });

  app.get('/api/problems/:id/attachment', (req, res) => {
    const entry = registry.get(req.params.id);
    if (!entry) {
      res.status(404).json({ error: `Problem '${req.params.id}' not found` });
      return;
    }
    const zipPath = path.join(entry.problemDir, 'attachment.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'Attachment archive not available for this problem' });
      return;
    }
    const stat = fs.statSync(zipPath);
    const etag = `W/"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${entry.code}_starter.zip"`);
    fs.createReadStream(zipPath).pipe(res);
  });

  // 5.2 Solutions & Auto-Scaffolding
  app.get('/api/solutions/:id', (req, res) => {
    const entry = registry.get(req.params.id);
    if (!entry) {
      res.status(404).json({ error: `Problem '${req.params.id}' not found` });
      return;
    }
    const sol = store.ensureSolutionScaffolded(entry);
    if (sol.scaffolded) {
      syncIdeWorkspaceConfig(WORKSPACE_ROOT, registry.getAll());
    }
    res.json(sol);
  });

  app.post('/api/solutions/:id', (req, res) => {
    const entry = registry.get(req.params.id);
    if (!entry) {
      res.status(404).json({ error: `Problem '${req.params.id}' not found` });
      return;
    }
    const { code, filename } = req.body as { code?: unknown; filename?: unknown };
    if (typeof code !== 'string') {
      res.status(400).json({ error: 'Request body must include string field "code"' });
      return;
    }
    const sol = store.writeSolution(
      entry,
      code,
      typeof filename === 'string' && filename.trim() ? filename.trim() : undefined
    );
    res.json(sol);
  });

  app.post('/api/solutions/:id/reset', (req, res) => {
    const entry = registry.get(req.params.id);
    if (!entry) {
      res.status(404).json({ error: `Problem '${req.params.id}' not found` });
      return;
    }
    const sol = store.resetSolution(entry);
    res.json(sol);
  });

  // Last grade result lookup
  app.get('/api/results/:id', (req, res) => {
    const entry = registry.get(req.params.id);
    if (!entry) {
      res.status(404).json({ error: `Problem '${req.params.id}' not found` });
      return;
    }
    const persisted = store.getProblemState(entry.id);
    res.json({ result: persisted?.lastResult ?? null });
  });

  // 5.3 Grading (JSON)
  app.post('/api/grade/:id', async (req, res) => {
    const entry = registry.get(req.params.id);
    if (!entry) {
      res.status(404).json({ error: `Problem '${req.params.id}' not found` });
      return;
    }
    const { source = 'local', code, filename } = req.body as {
      source?: 'local' | 'web';
      code?: string;
      filename?: string;
    };

    if (source === 'web' && (typeof code !== 'string' || code.trim().length === 0)) {
      res.status(400).json({ error: 'Source code cannot be empty for web submission' });
      return;
    }

    try {
      const result = await gradeProblem(WORKSPACE_ROOT, entry, store, {
        source,
        code,
        filename,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Grading failed unexpectedly',
      });
    }
  });

  // 5.3 Grading (SSE live stream for real-time Cafe Grader verdict updates)
  app.post('/api/grade/:id/stream', async (req, res) => {
    const entry = registry.get(req.params.id);
    if (!entry) {
      res.status(404).json({ error: `Problem '${req.params.id}' not found` });
      return;
    }
    const { source = 'local', code, filename } = req.body as {
      source?: 'local' | 'web';
      code?: string;
      filename?: string;
    };

    if (source === 'web' && (typeof code !== 'string' || code.trim().length === 0)) {
      res.status(400).json({ error: 'Source code cannot be empty for web submission' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const sendEvent = (payload: unknown) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      await gradeProblem(WORKSPACE_ROOT, entry, store, {
        source,
        code,
        filename,
        onEvent: sendEvent,
        signal: abortController.signal,
      });
    } catch (err) {
      if (err instanceof GradeAbortedError || abortController.signal.aborted) {
        // Client canceled or disconnected; runner already killed cleanly
      } else {
        sendEvent({
          type: 'error',
          message: err instanceof Error ? err.message : 'Grading failed unexpectedly',
        });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // 5.3 Testcase Diff Details
  app.get('/api/diff/:id/:case_num', (req, res) => {
    const entry = registry.get(req.params.id);
    if (!entry) {
      res.status(404).json({ error: `Problem '${req.params.id}' not found` });
      return;
    }

    const caseNum = path.basename(req.params.case_num);
    if (!entry.testcaseNumbers.includes(caseNum)) {
      res.status(404).json({ error: `Testcase '${caseNum}' not found` });
      return;
    }

    const tcDir = ensureProblemTestcases(entry.problemDir);
    const inPath = path.join(tcDir, `${caseNum}.in`);
    const solPath = path.join(tcDir, `${caseNum}.sol`);

    const { text: input, truncated: inputTruncated } = readFileHeadUtf8(
      inPath,
      MAX_INPUT_PREVIEW_BYTES
    );

    const expected = fs.readFileSync(solPath, 'utf-8');
    const actual = store.readCaseOutput(entry.id, caseNum) ?? '';

    let expForDiff = expected;
    let actForDiff = actual;
    if (entry.code === 'ex00e4') {
      expForDiff = expected
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .sort()
        .join('\n');
      actForDiff = actual
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .sort()
        .join('\n');
    }

    const diff = computeSideBySideDiff(expForDiff, actForDiff, 400);
    const caseResult = store.getLastCaseResult(entry.id, caseNum);

    const payload: DiffResponse = {
      problemId: entry.id,
      caseNum,
      input,
      inputTruncated,
      lines: diff.lines,
      totalLines: diff.totalLines,
      truncated: diff.truncated,
      mismatchCount: diff.mismatchCount,
      caseResult,
    };

    res.json(payload);
  });

  // 5.4 Official Grader Sync
  const parseOfficialCredentials = (body: unknown): OfficialGraderClientOptions => {
    if (!body || typeof body !== 'object') return {};
    const record = body as Record<string, unknown>;
    const username =
      typeof record.username === 'string' && record.username.trim().length > 0
        ? record.username.trim()
        : undefined;
    const password =
      typeof record.password === 'string' && record.password.trim().length > 0
        ? record.password.trim()
        : undefined;
    return { username, password };
  };

  const parseSyncRunBody = (body: unknown): { problemIds?: string[]; forceResubmit: boolean } => {
    if (!body || typeof body !== 'object') {
      return { forceResubmit: false };
    }
    const record = body as Record<string, unknown>;
    const problemIds = Array.isArray(record.problemIds)
      ? record.problemIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : undefined;
    const forceResubmit = record.forceResubmit === true;
    return { problemIds, forceResubmit };
  };

  app.get('/api/official/config', (_req, res) => {
    res.json(getOfficialGraderConfig());
  });

  app.post('/api/official/preview', async (req, res) => {
    try {
      const creds = parseOfficialCredentials(req.body);
      const preview = await previewOfficialSync(WORKSPACE_ROOT, registry, store, creds);
      res.json(preview);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to inspect official grader status',
      });
    }
  });

  app.post('/api/official/pull', async (req, res) => {
    try {
      const creds = parseOfficialCredentials(req.body);
      const pulled = await pullOfficialSolvedStatus(registry, store, creds);
      res.json(pulled);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to import official grader status',
      });
    }
  });

  app.post('/api/official/sync', async (req, res) => {
    try {
      const creds = parseOfficialCredentials(req.body);
      const runOpts = parseSyncRunBody(req.body);
      const summary = await syncSolvedSubmissions(WORKSPACE_ROOT, registry, store, creds, runOpts);
      res.json(summary);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Official grader sync failed',
      });
    }
  });

  app.post('/api/official/sync/stream', async (req, res) => {
    const creds = parseOfficialCredentials(req.body);
    const runOpts = parseSyncRunBody(req.body);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    // Must listen on `res`, not `req`: in Node 16+, `req` emits 'close' as soon as
    // express.json() finishes reading the POST body, while the SSE response is still open.
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const sendEvent = (payload: unknown) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      await syncSolvedSubmissions(WORKSPACE_ROOT, registry, store, creds, {
        ...runOpts,
        onEvent: sendEvent,
        signal: abortController.signal,
      });
    } catch (err) {
      sendEvent({
        type: 'error',
        message: err instanceof Error ? err.message : 'Official grader sync failed',
      });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  return app;
}

const VITE_CLIENT_NO_WS_SHIM = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
`;

async function startServer() {
  const cleanedLegacyDirs = cleanupLegacyWorkspaceTestcases(PROBLEMS_ROOT);
  if (cleanedLegacyDirs > 0) {
    console.log(
      `Cleaned ${cleanedLegacyDirs} legacy workspace testcases/ director${cleanedLegacyDirs === 1 ? 'y' : 'ies'} (now extracted lazily to OS temp)`
    );
  }

  const app = createApp();

  if (!IS_PROD) {
    // HMR is disabled in this environment; serve a WebSocket-free /@vite/client
    // so Tailwind/CSS style updates work cleanly without failed WebSocket transports.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(VITE_CLIENT_NO_WS_SHIM);
    });

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: {
          ignored: ['**/problems/**', '**/solutions/**', '**/.build/**', '**/.agents/**'],
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(WORKSPACE_ROOT, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(
      `CEDT Local Grader running at http://localhost:${PORT} (${registry.getAll().length} problems loaded)`
    );
  });
}

const isMainModule =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start CEDT Local Grader server:', err);
    process.exit(1);
  });
}
