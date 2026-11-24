import fs from 'node:fs';
import { outputsMatch } from './normalize';

/**
 * Validates any-valid-output problems (special judges), falling back to standard
 * normalized output comparison for all deterministic-output problems.
 */
export function checkProblemOutput(
  problemCode: string,
  inputPath: string,
  expectedOutput: string,
  actualOutput: string
): boolean {
  if (problemCode === 'da68_f_k_connected_city') {
    const inputText = fs.readFileSync(inputPath, 'utf-8');
    return checkKConnectedCity(inputText, actualOutput);
  }
  if (problemCode === 'ex00e4') {
    return checkGenBarcode(expectedOutput, actualOutput);
  }
  if (problemCode === 'ex04e2_fknapsack') {
    return checkFractionalKnapsack(expectedOutput, actualOutput);
  }
  return outputsMatch(expectedOutput, actualOutput);
}

/**
 * Special judge for ex00e4 (Gen Barcode):
 * Problem statement: "You can output the barcode in any order as long as each
 * line is distinct and the number of lines is exactly (B choose A)."
 * Validates that actual output contains the exact same multiset of barcodes as expected.
 */
export function checkGenBarcode(expectedOutput: string, actualOutput: string): boolean {
  const normExpected = expectedOutput
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const normActual = actualOutput
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (normExpected.length !== normActual.length) return false;

  normExpected.sort();
  normActual.sort();

  for (let i = 0; i < normExpected.length; i++) {
    if (normExpected[i] !== normActual[i]) return false;
  }
  return true;
}

/**
 * Special judge for ex04e2_fknapsack (Fractional Knapsack):
 * Problem statement: "The judge will accept any solution that differs from the
 * best answer less than 0.00001%".
 * Compares numerical float output with absolute/relative tolerance.
 */
export function checkFractionalKnapsack(expectedOutput: string, actualOutput: string): boolean {
  const expTokens = expectedOutput.trim().split(/\s+/);
  const actTokens = actualOutput.trim().split(/\s+/);
  if (expTokens.length !== 1 || actTokens.length !== 1) return false;

  const expVal = parseFloat(expTokens[0]);
  const actVal = parseFloat(actTokens[0]);
  if (Number.isNaN(expVal) || Number.isNaN(actVal)) return false;

  const diff = Math.abs(expVal - actVal);
  const relDiff = diff / Math.max(1e-9, Math.abs(expVal));
  return relDiff <= 1e-6 || diff <= 1e-4;
}

/**
 * Special judge for da68_f_k_connected_city:
 * Output must contain exactly K distinct city IDs in [1..N] whose induced
 * subgraph is connected (any order, any valid K-vertex connected set).
 */
export function checkKConnectedCity(inputText: string, actualOutput: string): boolean {
  const inTokens = inputText.trim().split(/\s+/);
  if (inTokens.length < 3) return false;

  const n = Number(inTokens[0]);
  const m = Number(inTokens[1]);
  const k = Number(inTokens[2]);
  if (!Number.isInteger(n) || !Number.isInteger(m) || !Number.isInteger(k) || k < 1 || k > n) {
    return false;
  }

  const outTokens = actualOutput.trim().split(/\s+/).filter(Boolean);
  if (outTokens.length !== k) return false;

  const chosen = new Uint8Array(n + 1);
  const chosenList: number[] = [];
  for (const tok of outTokens) {
    if (!/^\d+$/.test(tok)) return false;
    const v = Number(tok);
    if (!Number.isInteger(v) || v < 1 || v > n) return false;
    if (chosen[v]) return false;
    chosen[v] = 1;
    chosenList.push(v);
  }

  if (k === 1) return true;

  // Build adjacency list only for edges whose endpoints are both in chosen
  const adj = new Map<number, number[]>();
  for (const v of chosenList) adj.set(v, []);

  for (let i = 0; i < m; i++) {
    const u = Number(inTokens[3 + i * 2]);
    const v = Number(inTokens[4 + i * 2]);
    if (u >= 1 && u <= n && v >= 1 && v <= n && chosen[u] && chosen[v]) {
      adj.get(u)!.push(v);
      adj.get(v)!.push(u);
    }
  }

  // BFS from chosenList[0] across chosen vertices
  const visited = new Uint8Array(n + 1);
  const queue: number[] = [chosenList[0]];
  visited[chosenList[0]] = 1;
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    for (const nxt of adj.get(cur) || []) {
      if (!visited[nxt]) {
        visited[nxt] = 1;
        queue.push(nxt);
      }
    }
  }

  return queue.length === k;
}
