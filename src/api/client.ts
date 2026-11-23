import type {
  DiffResponse,
  GradeResult,
  GradeStreamEvent,
  OfficialSyncResponse,
  ProblemDetail,
  ProblemSummary,
  SolutionResponse,
} from '../types/grader';

export interface ProblemsListResponse {
  total: number;
  solvedCount: number;
  attemptedCount: number;
  problems: ProblemSummary[];
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // keep fallback
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function fetchProblems(): Promise<ProblemsListResponse> {
  const res = await fetch('/api/problems');
  return handleJson<ProblemsListResponse>(res);
}

export async function fetchProblemDetail(id: string): Promise<ProblemDetail> {
  const res = await fetch(`/api/problems/${encodeURIComponent(id)}`);
  return handleJson<ProblemDetail>(res);
}

export async function fetchSolution(id: string): Promise<SolutionResponse> {
  const res = await fetch(`/api/solutions/${encodeURIComponent(id)}`);
  return handleJson<SolutionResponse>(res);
}

export async function saveSolution(
  id: string,
  code: string,
  filename?: string
): Promise<SolutionResponse> {
  const res = await fetch(`/api/solutions/${encodeURIComponent(id)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, filename }),
  });
  return handleJson<SolutionResponse>(res);
}

export async function resetSolution(id: string): Promise<SolutionResponse> {
  const res = await fetch(`/api/solutions/${encodeURIComponent(id)}/reset`, {
    method: 'POST',
  });
  return handleJson<SolutionResponse>(res);
}

export async function fetchLastResult(id: string): Promise<GradeResult | null> {
  const res = await fetch(`/api/results/${encodeURIComponent(id)}`);
  const data = await handleJson<{ result: GradeResult | null }>(res);
  return data.result;
}

export async function fetchDiff(id: string, caseNum: string): Promise<DiffResponse> {
  const res = await fetch(
    `/api/diff/${encodeURIComponent(id)}/${encodeURIComponent(caseNum)}`
  );
  return handleJson<DiffResponse>(res);
}

export async function streamGrade(
  id: string,
  payload: { source: 'local' | 'web'; code?: string; filename?: string },
  onEvent: (event: GradeStreamEvent) => void,
  signal?: AbortSignal
): Promise<GradeResult | null> {
  const res = await fetch(`/api/grade/${encodeURIComponent(id)}/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    let message = `Grading failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  if (!res.body) {
    throw new Error('Streaming response body unavailable');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: GradeResult | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      const line = part
        .split('\n')
        .find((l) => l.startsWith('data: '));
      if (!line) continue;
      const rawJson = line.slice(6).trim();
      if (!rawJson) continue;
      try {
        const evt = JSON.parse(rawJson) as GradeStreamEvent;
        onEvent(evt);
        if (evt.type === 'done' || evt.type === 'compile_error') {
          finalResult = evt.result;
        } else if (evt.type === 'error') {
          throw new Error(evt.message);
        }
      } catch (err) {
        if (err instanceof Error && err.message !== 'Unexpected end of JSON input') {
          throw err;
        }
      }
    }
  }

  return finalResult;
}

export async function syncOfficialGrader(): Promise<OfficialSyncResponse> {
  const res = await fetch('/api/official/sync', {
    method: 'POST',
  });
  return handleJson<OfficialSyncResponse>(res);
}
