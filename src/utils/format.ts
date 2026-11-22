import type { ProblemArchetype, VerdictCode } from '../types/grader';

export function formatTimeSec(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0.00s';
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatTimeMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0 ms';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)} ms`;
}

export function formatMemory(kb: number): string {
  if (!Number.isFinite(kb) || kb <= 0) return '—';
  if (kb >= 1024) {
    return `${(kb / 1024).toFixed(1)} MB`;
  }
  return `${Math.round(kb)} KB`;
}

export function formatArchetype(archetype: ProblemArchetype): string {
  switch (archetype) {
    case 'STUDENT_HEADER':
      return 'Header implementation';
    case 'STANDALONE_CPP':
      return 'Standalone C++';
    case 'SINGLE_FILE':
      return 'Single-file starter';
  }
}

export interface VerdictStyle {
  code: VerdictCode;
  label: string;
  shortLabel: string;
  textClass: string;
  cellClass: string;
  borderClass: string;
}

export function getVerdictStyle(code: VerdictCode): VerdictStyle {
  switch (code) {
    case 'P':
      return {
        code: 'P',
        label: 'Accepted',
        shortLabel: 'AC',
        textClass: 'text-accent',
        cellClass: 'bg-accent/12 text-accent border-accent/30 hover:bg-accent/20',
        borderClass: 'border-accent/30',
      };
    case '-':
      return {
        code: '-',
        label: 'Wrong Answer',
        shortLabel: 'WA',
        textClass: 'text-danger',
        cellClass: 'bg-danger/12 text-danger border-danger/30 hover:bg-danger/20',
        borderClass: 'border-danger/30',
      };
    case 'T':
      return {
        code: 'T',
        label: 'Time Limit Exceeded',
        shortLabel: 'TLE',
        textClass: 'text-warning',
        cellClass: 'bg-warning/12 text-warning border-warning/30 hover:bg-warning/20',
        borderClass: 'border-warning/30',
      };
    case 'x':
      return {
        code: 'x',
        label: 'Runtime Error',
        shortLabel: 'RE',
        textClass: 'text-verdict-re',
        cellClass: 'bg-verdict-re/12 text-verdict-re border-verdict-re/30 hover:bg-verdict-re/20',
        borderClass: 'border-verdict-re/30',
      };
    case 'M':
      return {
        code: 'M',
        label: 'Memory Limit Exceeded',
        shortLabel: 'MLE',
        textClass: 'text-verdict-mle',
        cellClass: 'bg-verdict-mle/12 text-verdict-mle border-verdict-mle/30 hover:bg-verdict-mle/20',
        borderClass: 'border-verdict-mle/30',
      };
    case 'C':
      return {
        code: 'C',
        label: 'Compile Error',
        shortLabel: 'CE',
        textClass: 'text-danger',
        cellClass: 'bg-danger/10 text-danger border-danger/25 hover:bg-danger/18',
        borderClass: 'border-danger/25',
      };
  }
}

export interface CodeToken {
  type: 'plain' | 'keyword' | 'type' | 'string' | 'comment' | 'preproc' | 'number';
  value: string;
}

const CPP_KEYWORDS = new Set([
  'alignas', 'alignof', 'auto', 'break', 'case', 'catch', 'class', 'const', 'constexpr',
  'continue', 'default', 'delete', 'do', 'else', 'enum', 'explicit', 'extern', 'false',
  'for', 'friend', 'goto', 'if', 'inline', 'mutable', 'namespace', 'new', 'noexcept',
  'nullptr', 'operator', 'private', 'protected', 'public', 'return', 'sizeof', 'static',
  'static_cast', 'struct', 'switch', 'template', 'this', 'throw', 'true', 'try', 'typedef',
  'typename', 'union', 'using', 'virtual', 'while', 'override', 'final',
]);

const CPP_TYPES = new Set([
  'void', 'bool', 'char', 'short', 'int', 'long', 'float', 'double', 'signed', 'unsigned',
  'size_t', 'ssize_t', 'int32_t', 'int64_t', 'uint32_t', 'uint64_t', 'string', 'vector',
  'map', 'set', 'unordered_map', 'unordered_set', 'list', 'queue', 'stack', 'deque',
  'pair', 'priority_queue', 'iterator', 'node', 'CP', 'std',
]);

export function tokenizeCppLine(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  const trimmedStart = line.trimStart();

  if (trimmedStart.startsWith('#')) {
    return [{ type: 'preproc', value: line }];
  }

  let i = 0;
  const n = line.length;

  while (i < n) {
    // Line comment
    if (line[i] === '/' && line[i + 1] === '/') {
      tokens.push({ type: 'comment', value: line.slice(i) });
      break;
    }

    // Block comment inline
    if (line[i] === '/' && line[i + 1] === '*') {
      const end = line.indexOf('*/', i + 2);
      if (end === -1) {
        tokens.push({ type: 'comment', value: line.slice(i) });
        break;
      }
      tokens.push({ type: 'comment', value: line.slice(i, end + 2) });
      i = end + 2;
      continue;
    }

    // String or char literal
    if (line[i] === '"' || line[i] === "'") {
      const quote = line[i];
      let j = i + 1;
      while (j < n) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ type: 'string', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // Number
    if (/[0-9]/.test(line[i]) && (i === 0 || !/[A-Za-z0-9_]/.test(line[i - 1]))) {
      let j = i + 1;
      while (j < n && /[0-9a-fA-FxX._uUlL]/.test(line[j])) j++;
      tokens.push({ type: 'number', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // Identifier / keyword / type
    if (/[A-Za-z_]/.test(line[i])) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(line[j])) j++;
      const word = line.slice(i, j);
      if (CPP_KEYWORDS.has(word)) {
        tokens.push({ type: 'keyword', value: word });
      } else if (CPP_TYPES.has(word)) {
        tokens.push({ type: 'type', value: word });
      } else {
        tokens.push({ type: 'plain', value: word });
      }
      i = j;
      continue;
    }

    // Plain punctuation / whitespace run
    let j = i + 1;
    while (
      j < n &&
      !/[A-Za-z0-9_"'/]/.test(line[j])
    ) {
      j++;
    }
    tokens.push({ type: 'plain', value: line.slice(i, j) });
    i = j;
  }

  return tokens;
}

export function highlightLineDiffSegments(
  left: string,
  right: string
): { prefixLen: number; suffixLen: number } {
  let prefixLen = 0;
  const minLen = Math.min(left.length, right.length);
  while (prefixLen < minLen && left[prefixLen] === right[prefixLen]) {
    prefixLen++;
  }

  let suffixLen = 0;
  while (
    suffixLen < minLen - prefixLen &&
    left[left.length - 1 - suffixLen] === right[right.length - 1 - suffixLen]
  ) {
    suffixLen++;
  }

  return { prefixLen, suffixLen };
}
