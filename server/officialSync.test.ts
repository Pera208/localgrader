import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import {
  CookieJar,
  OfficialGraderClient,
  buildSyncPlan,
  parseOfficialProblemList,
  validateOfficialBaseUrl,
} from './officialSync';
import type { CatalogEntry, ProblemRegistry } from './registry';
import type { LocalStateStore } from './state';
import type { OfficialSyncStreamEvent } from '../src/types/grader';

const SAMPLE_LIST_HTML = `
<html>
  <body>
    <a href="/logout">Logout</a>
    <form action="/main/submit" method="post">
      <input name="authenticity_token" value="submit-token-789"/>
      <select name="submission[problem_id]">
        <option value="1475">[d58_q3_unary] Count Unary</option>
        <option value="1467">[d58_q3_list_replace] List Replace</option>
        <option value="1502">[a62_q1a_recur] Recur Matrix</option>
        <option value="1601">[da66_m1_line_monopoly] Line Monopoly</option>
      </select>
    </form>
    <table>
      <tr>
        <td><div class="font-monospace">d58_q3_&ZeroWidthSpace;unary</div></td>
        <td><a href="/problems/1475/download">PDF</a></td>
        <td data-order="100.0">
          <div class="progress"><div class="progress-bar bg-success" style="width: 100%"></div></div>
        </td>
        <td>2 tries · <a href="/submissions/55101">Latest</a></td>
      </tr>
      <tr>
        <td><div class="font-monospace">d58_q3_list_replace</div></td>
        <td><a href="/problems/1467/download">PDF</a></td>
        <td data-order="60.0">
          <div class="progress"><div class="progress-bar bg-warning" style="width: 60%"></div></div>
        </td>
        <td>1 try · <a href="/submissions/55199">Latest</a></td>
      </tr>
      <tr>
        <td><div class="font-monospace">a62_q1a_recur</div></td>
        <td><a href="/problems/1502/download">PDF</a></td>
        <td data-order="0.0">
          <div class="progress"><div class="progress-bar" style="width: 0%"></div></div>
        </td>
        <td>0 tries</td>
      </tr>
      <tr>
        <td><div class="font-monospace">da66_m1_line_monopoly</div></td>
        <td><a href="/problems/1601/download">PDF</a></td>
        <td>
          <div class="progress"><div class="progress-bar bg-success" style="width: 100%"></div></div>
        </td>
        <td>3 tries · <a href="/submissions/56000">Latest</a></td>
      </tr>
    </table>
  </body>
</html>
`;

function makeEntry(code: string, starterFilename = 'student.h', problemId = ''): CatalogEntry {
  return {
    id: code,
    code,
    title: code,
    group: 'Test',
    groupIndex: 0,
    orderIndex: 0,
    tag: 'Test',
    difficulty: 2,
    archetype: 'STUDENT_HEADER',
    testcaseCount: 10,
    hasStatement: false,
    hasAttachmentZip: false,
    timeLimitSec: 1,
    memoryLimitMb: 256,
    starterFilename,
    starterSourcePath: null,
    problemId,
    problemDir: '/tmp',
    attachmentFiles: [],
    headerAliases: [starterFilename],
    driverFile: 'main.cpp',
    testcaseNumbers: ['1'],
  };
}

test('validateOfficialBaseUrl enforces HTTPS and host allowlist while blocking private hosts', () => {
  assert.equal(
    validateOfficialBaseUrl('https://cedt-grader.nattee.net/'),
    'https://cedt-grader.nattee.net'
  );
  assert.throws(() => validateOfficialBaseUrl('http://cedt-grader.nattee.net'), /HTTPS/);
  assert.throws(() => validateOfficialBaseUrl('https://127.0.0.1:8080'), /private|loopback/i);
  assert.throws(() => validateOfficialBaseUrl('https://localhost/main/list'), /private|loopback/i);
  assert.throws(() => validateOfficialBaseUrl('https://169.254.169.254/latest'), /private|loopback/i);
  assert.throws(() => validateOfficialBaseUrl('https://evil.example.com'), /not allowed/i);
});

test('CookieJar stores and formats cookies properly', () => {
  const jar = new CookieJar();
  const res1 = new Response('ok', {
    headers: {
      'Set-Cookie': '_grader_session=abc123xyz; path=/; HttpOnly',
    },
  });
  jar.update(res1);
  assert.equal(jar.getCookieHeader(), '_grader_session=abc123xyz');

  const res2 = new Response('ok', {
    headers: {
      'Set-Cookie': 'remember_token=tok456; path=/',
    },
  });
  jar.update(res2);
  const header = jar.getCookieHeader();
  assert.ok(header.includes('_grader_session=abc123xyz'));
  assert.ok(header.includes('remember_token=tok456'));

  jar.clear();
  assert.equal(jar.getCookieHeader(), '');
});

test('parseOfficialProblemList extracts IDs, best scores, tries, and latest submission IDs', () => {
  const parsed = parseOfficialProblemList(SAMPLE_LIST_HTML);

  const unary = parsed.byCode.get('d58_q3_unary');
  assert.ok(unary);
  assert.equal(unary.numericId, '1475');
  assert.equal(unary.bestScore, 100);
  assert.equal(unary.solved, true);
  assert.equal(unary.tries, 2);
  assert.equal(unary.latestSubmissionId, '55101');

  const replace = parsed.byCode.get('d58_q3_list_replace');
  assert.ok(replace);
  assert.equal(replace.numericId, '1467');
  assert.equal(replace.bestScore, 60);
  assert.equal(replace.solved, false);
  assert.equal(replace.tries, 1);

  const recur = parsed.byCode.get('a62_q1a_recur');
  assert.ok(recur);
  assert.equal(recur.numericId, '1502');
  assert.equal(recur.bestScore, 0);
  assert.equal(recur.solved, false);
  assert.equal(recur.tries, 0);

  // Fallback progress-bar parsing when data-order is omitted
  const mono = parsed.byCode.get('da66_m1_line_monopoly');
  assert.ok(mono);
  assert.equal(mono.bestScore, 100);
  assert.equal(mono.solved, true);
});

test('buildSyncPlan queues only problems not yet 100/100 and surfaces remote-only solved problems', () => {
  const tmpDir = path.join(process.cwd(), '.build', 'test_sync_plan_tmp');
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(tmpDir, 'solutions', 'd58_q3_unary'), { recursive: true });
  fs.mkdirSync(path.join(tmpDir, 'solutions', 'd58_q3_list_replace'), { recursive: true });
  fs.mkdirSync(path.join(tmpDir, 'solutions', 'a62_q1a_recur'), { recursive: true });
  fs.writeFileSync(path.join(tmpDir, 'solutions', 'd58_q3_unary', 'student.h'), '// unary');
  fs.writeFileSync(path.join(tmpDir, 'solutions', 'd58_q3_list_replace', 'replace.h'), '// replace');
  fs.writeFileSync(path.join(tmpDir, 'solutions', 'a62_q1a_recur', 'main.cpp'), '// recur');

  const entries = [
    makeEntry('d58_q3_unary', 'student.h', '1475'),
    makeEntry('d58_q3_list_replace', 'replace.h', '1467'),
    makeEntry('a62_q1a_recur', 'main.cpp', '1502'),
    makeEntry('da66_m1_line_monopoly', 'main.cpp', '1601'),
    makeEntry('mock_local_only', 'main.cpp', ''),
  ];
  const entryMap = new Map(entries.map((e) => [e.code, e]));
  const mockRegistry = {
    get: (code: string) => entryMap.get(code),
    getAll: () => entries,
  } as unknown as ProblemRegistry;

  const mockStore = {
    getAllStates: () => ({
      d58_q3_unary: { status: 'solved', bestScore: 100 },
      d58_q3_list_replace: { status: 'solved', bestScore: 100 },
      a62_q1a_recur: { status: 'solved', bestScore: 100 },
      mock_local_only: { status: 'solved', bestScore: 100 },
    }),
  } as unknown as LocalStateStore;

  const parsed = parseOfficialProblemList(SAMPLE_LIST_HTML);
  const plan = buildSyncPlan(tmpDir, mockRegistry, mockStore, parsed, 'cedt-grader.nattee.net');

  assert.equal(plan.totalLocalSolved, 4);
  assert.equal(plan.toSubmitCount, 2); // list_replace (60/100) + recur (0/100)
  assert.equal(plan.alreadyPerfectCount, 1); // unary (100/100)
  assert.equal(plan.notHostedCount, 1); // mock_local_only
  assert.deepEqual(
    plan.items.filter((i) => i.action === 'submit').map((i) => i.code),
    ['a62_q1a_recur', 'd58_q3_list_replace']
  );
  assert.deepEqual(plan.remoteOnlySolvedCodes, ['da66_m1_line_monopoly']);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('OfficialGraderClient skips already-100/100 problems, submits only incomplete ones, and retries CSRF 422', async () => {
  const tmpDir = path.join(process.cwd(), '.build', 'test_sync_run_tmp');
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(tmpDir, 'solutions', 'd58_q3_unary'), { recursive: true });
  fs.mkdirSync(path.join(tmpDir, 'solutions', 'd58_q3_list_replace'), { recursive: true });
  fs.mkdirSync(path.join(tmpDir, 'solutions', 'a62_q1a_recur'), { recursive: true });
  fs.writeFileSync(path.join(tmpDir, 'solutions', 'd58_q3_unary', 'student.h'), '// unary');
  fs.writeFileSync(path.join(tmpDir, 'solutions', 'd58_q3_list_replace', 'replace.h'), '// replace');
  fs.writeFileSync(path.join(tmpDir, 'solutions', 'a62_q1a_recur', 'main.cpp'), '// recur');

  const submittedIds: string[] = [];
  let submitCalls = 0;

  const mockFetch: typeof fetch = async (input, init) => {
    const url = input.toString();

    if (url.endsWith('/main/login')) {
      return new Response(
        '<html><form><input name="authenticity_token" value="csrf-token-123"/></form></html>',
        { headers: { 'Set-Cookie': 'initial_cookie=1' } }
      );
    }

    if (url.endsWith('/login/login')) {
      return new Response('Redirecting', {
        status: 302,
        headers: {
          Location: 'https://cedt-grader.nattee.net/main/list',
          'Set-Cookie': '_session=session-token-456',
        },
      });
    }

    if (url.endsWith('/main/list')) {
      return new Response(SAMPLE_LIST_HTML, {
        headers: { 'Set-Cookie': 'list_cookie=2' },
      });
    }

    if (url.endsWith('/main/submit')) {
      submitCalls++;
      // Simulate rotated CSRF on first attempt to verify automatic 422 recovery
      if (submitCalls === 1) {
        return new Response('Unprocessable Entity', { status: 422 });
      }
      const formData = init?.body as FormData;
      const pid = formData.get('submission[problem_id]') as string;
      submittedIds.push(pid);
      return new Response('Submitted', {
        status: 302,
        headers: {
          Location: `https://cedt-grader.nattee.net/submissions/${8000 + submitCalls}`,
        },
      });
    }

    return new Response('Not found', { status: 404 });
  };

  const entries = [
    makeEntry('d58_q3_unary', 'student.h', '1475'),
    makeEntry('d58_q3_list_replace', 'replace.h', '1467'),
    makeEntry('a62_q1a_recur', 'main.cpp', '1502'),
  ];
  const entryMap = new Map(entries.map((e) => [e.code, e]));
  const mockRegistry = {
    get: (code: string) => entryMap.get(code),
    getAll: () => entries,
  } as unknown as ProblemRegistry;

  const mockStore = {
    getAllStates: () => ({
      d58_q3_unary: { status: 'solved', bestScore: 100 },
      d58_q3_list_replace: { status: 'solved', bestScore: 100 },
      a62_q1a_recur: { status: 'solved', bestScore: 100 },
    }),
  } as unknown as LocalStateStore;

  const events: OfficialSyncStreamEvent[] = [];
  const client = new OfficialGraderClient({
    username: '6733000021',
    password: 'secret-test-password',
    fetchFn: mockFetch,
    requestDelayMs: 0,
  });

  const summary = await client.syncSolved(tmpDir, mockRegistry, mockStore, {
    onEvent: (e) => events.push(e),
  });

  assert.equal(summary.totalSolved, 3);
  assert.equal(summary.syncedCount, 2);
  assert.equal(summary.alreadyPerfectCount, 1);
  assert.equal(summary.skippedCount, 1);
  assert.equal(summary.failedCount, 0);
  // Unary (1475) MUST NOT be submitted because it's already 100/100 on official grader
  assert.deepEqual(submittedIds.sort(), ['1467', '1502']);
  assert.ok(events.some((e) => e.type === 'phase' && e.phase === 'authenticating'));
  assert.ok(events.some((e) => e.type === 'item' && e.result.status === 'synced'));
  assert.ok(events.some((e) => e.type === 'done'));

  // Explicit empty problemIds selection submits 0 problems
  submittedIds.length = 0;
  const emptySelectionSummary = await client.syncSolved(tmpDir, mockRegistry, mockStore, {
    problemIds: [],
  });
  assert.equal(emptySelectionSummary.syncedCount, 0);
  assert.deepEqual(submittedIds, []);

  // Force resubmit allows re-submitting an explicitly selected 100/100 problem
  const forceSummary = await client.syncSolved(tmpDir, mockRegistry, mockStore, {
    problemIds: ['d58_q3_unary'],
    forceResubmit: true,
  });
  assert.equal(forceSummary.syncedCount, 1);
  assert.deepEqual(submittedIds, ['1475']);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('OfficialGraderClient pullRemoteSolved imports remote 100/100 problems into local state', async () => {
  const mockFetch: typeof fetch = async (input) => {
    const url = input.toString();
    if (url.endsWith('/main/login')) {
      return new Response('<input name="authenticity_token" value="tok"/>');
    }
    if (url.endsWith('/login/login')) {
      return new Response('Redirecting', {
        status: 302,
        headers: { Location: 'https://cedt-grader.nattee.net/main/list' },
      });
    }
    return new Response(SAMPLE_LIST_HTML);
  };

  const entries = [
    makeEntry('d58_q3_unary', 'student.h', '1475'),
    makeEntry('d58_q3_list_replace', 'replace.h', '1467'),
    makeEntry('da66_m1_line_monopoly', 'main.cpp', '1601'),
  ];
  const marked: string[] = [];
  const mockRegistry = {
    getAll: () => entries,
  } as unknown as ProblemRegistry;
  const mockStore = {
    markRemoteSolved: (id: string) => {
      if (id === 'd58_q3_unary') return false; // already marked locally
      marked.push(id);
      return true;
    },
  } as unknown as LocalStateStore;

  const client = new OfficialGraderClient({
    username: '6733000021',
    password: 'secret-test-password',
    fetchFn: mockFetch,
    requestDelayMs: 0,
  });

  const pulled = await client.pullRemoteSolved(mockRegistry, mockStore);
  assert.equal(pulled.remoteSolvedTotal, 2);
  assert.equal(pulled.newlyMarkedCount, 1);
  assert.deepEqual(pulled.newlyMarkedCodes, ['da66_m1_line_monopoly']);
  assert.deepEqual(marked, ['da66_m1_line_monopoly']);
});

test('OfficialGraderClient syncSolved handles empty local solved state gracefully without network calls', async () => {
  const tmpDir = path.join(process.cwd(), '.build', 'test_sync_empty_tmp');
  fs.mkdirSync(tmpDir, { recursive: true });

  const mockRegistry = {
    get: () => null,
  } as unknown as ProblemRegistry;

  const mockStore = {
    getAllStates: () => ({}),
  } as unknown as LocalStateStore;

  const client = new OfficialGraderClient({
    requestDelayMs: 0,
  });

  const res = await client.syncSolved(tmpDir, mockRegistry, mockStore);
  assert.equal(res.totalSolved, 0);
  assert.equal(res.syncedCount, 0);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('POST SSE sync stream with express.json() + res.on(close) submits all selected problems without premature abort', async () => {
  const tmpDir = path.join(process.cwd(), '.build', 'test_sync_sse_tmp');
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(tmpDir, 'solutions', 'd58_q3_list_replace'), { recursive: true });
  fs.mkdirSync(path.join(tmpDir, 'solutions', 'a62_q1a_recur'), { recursive: true });
  fs.writeFileSync(path.join(tmpDir, 'solutions', 'd58_q3_list_replace', 'replace.h'), '// replace');
  fs.writeFileSync(path.join(tmpDir, 'solutions', 'a62_q1a_recur', 'main.cpp'), '// recur');

  const submittedIds: string[] = [];
  const mockFetch: typeof fetch = async (input, init) => {
    const url = input.toString();
    if (url.endsWith('/main/login')) {
      return new Response('<input name="authenticity_token" value="csrf-1"/>');
    }
    if (url.endsWith('/login/login')) {
      return new Response('Redirect', {
        status: 302,
        headers: { Location: 'https://cedt-grader.nattee.net/main/list' },
      });
    }
    if (url.endsWith('/main/list')) {
      // Simulate realistic network delay after POST body has already closed on `req`
      await new Promise((r) => setTimeout(r, 25));
      return new Response(SAMPLE_LIST_HTML);
    }
    if (url.endsWith('/main/submit')) {
      const formData = init?.body as FormData;
      const pid = formData.get('submission[problem_id]') as string;
      submittedIds.push(pid);
      return new Response('Submitted', {
        status: 302,
        headers: { Location: `https://cedt-grader.nattee.net/submissions/${9000 + submittedIds.length}` },
      });
    }
    return new Response('Not found', { status: 404 });
  };

  const entries = [
    makeEntry('d58_q3_unary', 'student.h', '1475'),
    makeEntry('d58_q3_list_replace', 'replace.h', '1467'),
    makeEntry('a62_q1a_recur', 'main.cpp', '1502'),
  ];
  const entryMap = new Map(entries.map((e) => [e.code, e]));
  const mockRegistry = {
    get: (code: string) => entryMap.get(code),
    getAll: () => entries,
  } as unknown as ProblemRegistry;
  const mockStore = {
    getAllStates: () => ({
      d58_q3_unary: { status: 'solved', bestScore: 100 },
      d58_q3_list_replace: { status: 'solved', bestScore: 100 },
      a62_q1a_recur: { status: 'solved', bestScore: 100 },
    }),
  } as unknown as LocalStateStore;

  const app = express();
  app.use(express.json());
  app.post('/api/official/sync/stream', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.flushHeaders?.();

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const client = new OfficialGraderClient({
      username: '6733000021',
      password: 'secret-test-password',
      fetchFn: mockFetch,
      requestDelayMs: 0,
    });
    const problemIds = Array.isArray(req.body?.problemIds) ? (req.body.problemIds as string[]) : undefined;
    await client.syncSolved(tmpDir, mockRegistry, mockStore, {
      problemIds,
      onEvent: (payload) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        }
      },
      signal: abortController.signal,
    });
    if (!res.writableEnded) res.end();
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/official/sync/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problemIds: ['d58_q3_list_replace', 'a62_q1a_recur'] }),
    });
    assert.equal(response.status, 200);
    const body = await response.text();
    const events = body
      .split('\n\n')
      .map((chunk) => chunk.replace(/^data:\s*/, '').trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line) as OfficialSyncStreamEvent);

    const doneEvent = events.find((e) => e.type === 'done');
    assert.ok(doneEvent && doneEvent.type === 'done');
    assert.equal(doneEvent.summary.syncedCount, 2);
    assert.deepEqual(submittedIds.sort(), ['1467', '1502']);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
