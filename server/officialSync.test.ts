import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import {
  CookieJar,
  OfficialGraderClient,
  type SyncProblemResult,
} from './officialSync';
import { ProblemRegistry } from './registry';
import { LocalStateStore } from './state';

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

test('OfficialGraderClient performs simulated login and submission', async () => {
  let loginStep = 0;
  let submittedProblemId = '';
  let submittedFilename = '';

  const mockFetch: typeof fetch = async (input, init) => {
    const url = input.toString();

    if (url.endsWith('/main/login')) {
      loginStep++;
      return new Response(
        '<html><form><input name="authenticity_token" value="csrf-token-123"/></form></html>',
        {
          headers: { 'Set-Cookie': 'initial_cookie=1' },
        }
      );
    }

    if (url.endsWith('/login/login')) {
      loginStep++;
      return new Response('Redirecting', {
        status: 302,
        headers: {
          Location: 'https://cedt-grader.nattee.net/main/list',
          'Set-Cookie': '_session=session-token-456',
        },
      });
    }

    if (url.endsWith('/main/list')) {
      loginStep++;
      return new Response(
        `<html>
          <a href="/logout">Logout</a>
          <form action="/main/submit">
            <input name="authenticity_token" value="submit-token-789"/>
            <select name="submission[problem_id]">
              <option value="1475">[d58_q3_unary] Count Unary</option>
              <option value="1467">[d58_q3_list_replace] List Replace</option>
            </select>
          </form>
        </html>`,
        {
          headers: { 'Set-Cookie': 'list_cookie=2' },
        }
      );
    }

    if (url.endsWith('/main/submit')) {
      const formData = init?.body as FormData;
      submittedProblemId = formData.get('submission[problem_id]') as string;
      const file = formData.get('file') as File;
      submittedFilename = file ? file.name : '';

      return new Response('Submitted', {
        status: 302,
        headers: {
          Location: 'https://cedt-grader.nattee.net/submissions/999/edit',
        },
      });
    }

    return new Response('Not found', { status: 404 });
  };

  const client = new OfficialGraderClient({
    fetchFn: mockFetch,
    requestDelayMs: 0,
  });

  await client.login();
  assert.equal(loginStep, 3);

  const success = await client.submitSolution('1475', 'student.h', '// solution code');
  assert.equal(success, true);
  assert.equal(submittedProblemId, '1475');
  assert.equal(submittedFilename, 'student.h');
});

test('OfficialGraderClient syncSolved handles empty or non-existent problems gracefully', async () => {
  const tmpDir = path.join(process.cwd(), '.build', 'test_sync_tmp');
  fs.mkdirSync(tmpDir, { recursive: true });

  const mockRegistry = {
    get: (code: string) => null,
  } as unknown as ProblemRegistry;

  const mockStore = {} as unknown as LocalStateStore;

  const client = new OfficialGraderClient({
    requestDelayMs: 0,
  });

  const res = await client.syncSolved(tmpDir, mockRegistry, mockStore);
  assert.equal(res.totalSolved, 0);
  assert.equal(res.syncedCount, 0);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
