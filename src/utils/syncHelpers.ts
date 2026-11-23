import type {
  OfficialSyncPreviewItem,
  OfficialSyncPreviewResponse,
  OfficialSyncProblemResult,
} from '../types/grader';

export interface GroupedPreviewItems {
  toSubmit: OfficialSyncPreviewItem[];
  alreadyPerfect: OfficialSyncPreviewItem[];
  otherSkipped: OfficialSyncPreviewItem[];
}

export function groupPreviewItems(items: OfficialSyncPreviewItem[]): GroupedPreviewItems {
  const toSubmit: OfficialSyncPreviewItem[] = [];
  const alreadyPerfect: OfficialSyncPreviewItem[] = [];
  const otherSkipped: OfficialSyncPreviewItem[] = [];

  for (const item of items) {
    if (item.action === 'submit') {
      toSubmit.push(item);
    } else if (item.action === 'already_perfect') {
      alreadyPerfect.push(item);
    } else {
      otherSkipped.push(item);
    }
  }

  return { toSubmit, alreadyPerfect, otherSkipped };
}

export function getDefaultSelectedCodes(preview: OfficialSyncPreviewResponse): string[] {
  return preview.items.filter((i) => i.action === 'submit').map((i) => i.code);
}

export function selectionIncludesAlreadyPerfect(
  preview: OfficialSyncPreviewResponse,
  selectedCodes: ReadonlySet<string>
): boolean {
  return preview.items.some(
    (item) => item.action === 'already_perfect' && selectedCodes.has(item.code)
  );
}

export function getFailedResultCodes(results: OfficialSyncProblemResult[]): string[] {
  return results.filter((r) => r.status === 'failed').map((r) => r.problemId);
}

export function formatRemoteScoreLabel(item: OfficialSyncPreviewItem): string {
  if (item.action === 'already_perfect') {
    const score = item.remoteScore ?? 100;
    return `${Math.round(score)}/100`;
  }
  if (item.action === 'not_hosted') {
    return 'Not hosted';
  }
  if (item.remoteScore !== null && item.remoteTries > 0) {
    return `${Math.round(item.remoteScore)}/100`;
  }
  return 'Not submitted';
}

export function isSafeOfficialUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
