import fs from 'node:fs';
import path from 'node:path';
import type { ProblemArchetype, ProblemDetail, ProblemDifficulty } from '../src/types/grader';
import { listProblemTestcaseNumbers } from './testcases';

export interface CatalogEntry {
  id: string;
  code: string;
  problemId: string;
  title: string;
  group: string;
  groupIndex: number;
  orderIndex: number;
  tag: string;
  difficulty: ProblemDifficulty;
  archetype: ProblemArchetype;
  testcaseCount: number;
  testcaseNumbers: string[];
  hasStatement: boolean;
  hasAttachmentZip: boolean;
  timeLimitSec: number;
  memoryLimitMb: number;
  starterFilename: string;
  starterSourcePath: string | null;
  headerAliases: string[];
  driverFile: string;
  attachmentFiles: string[];
  problemDir: string;
}

const GROUP_ORDER = [
  '11 Nov',
  '12 Nov',
  'DataAlgo (Midterms & Graphs)',
  '18 Nov & 19 Nov',
  'Mock Exam (20 Nov)',
  'da69 Midterm Quiz',
  '6. Brute Force & Sort (16–17 Nov)',
  '8. Divide & Conquer (23 Nov)',
  '9. Dynamic Programming (24 Nov)',
  '10. Graph 1 & MST (25–26 Nov)',
  '11. Shortest Path (30 Nov)',
  '12. ซ้อม Final (1 Dec)',
  '14. Extra — Algorithms (23)',
];

const SINGLE_FILE_STARTERS: Record<string, string> = {
  ds04_playlist: 'reorder.cpp',
  ds04_best_bst: 'best_bst.cpp',
};

const KNOWN_HEADER_ALIASES: Record<string, string[]> = {
  d57_q1_dense: ['densegraph.h', 'student.h'],
  d57_q1_sparse: ['sparsegraph.h', 'student.h'],
  d57_q3_shift: ['shift.h', 'student.h'],
  d58_q3_list_replace: ['replace.h', 'student.h'],
  d60_q3_same_tree: ['tree.h', 'student.h'],
};

/**
 * Calibrated 1-5 difficulty ratings (CEDT Data Structures exam scale):
 * 1 = Warmup, 2 = Easy, 3 = Medium, 4 = Hard, 5 = Boss
 */
export const PROBLEM_DIFFICULTIES: Record<string, ProblemDifficulty> = {
  // 11 Nov (Linked Lists)
  d58_q3_list_replace: 2,
  d61_q2_splitlist: 3,
  d57_q3_zuma: 3,
  ds04_playlist: 3,
  d57_q3_shift: 2,
  d64_q4a_list_merge: 3,

  // 12 Nov (Trees & BSTs)
  d60_q3_same_tree: 1,
  d63_q4a_leaves_count: 1,
  d64_q4a_subtree: 3,
  d58_q3_unary: 1,
  d59_q3_bst_split: 4,
  d61_q2_imbalance: 3,
  ds04_best_bst: 4,

  // DataAlgo (Midterms & Graphs)
  da68_m2_interesting_events: 3,
  da68_m2_ordered_heap_reconstruction: 4,
  da68_m2_vector_range_aggregate: 3,
  da68_m_compressed_vector: 3,
  da68_m_heap_child_swap: 3,
  da68_m_list_wrog_prev: 2,
  da68_m_stack_of_stack: 3,
  da68_m_count_value: 1,
  da67_m_bst_lca: 2,
  da67_m_chocolate_truffle: 3,
  da67_m_count_distinct: 2,
  da67_m_queue_block_insert: 3,
  d57_q1_dense: 1,
  d57_q1_sparse: 2,

  // 18 Nov & 19 Nov
  da66_m1_queue_remove_many: 2,
  da66_m1_heap_before_node: 2,
  da66_m1_tree_leaves_depth: 2,
  da66_m1_line_monopoly: 3,
  da66_m2_change_data: 3,
  da66_m2_furthest_distance: 3,
  da67_m2_dungeon: 2,
  da67_m2_queue_insert_shuffle: 3,
  da67_m2_list_zigzag: 3,
  da67_m2_bst_parity_score: 2,

  // Mock Exam (20 Nov)
  '69_DSWARM': 2,
  '69_DS1': 3,
  '69_DS2': 3,
  '69_DS3': 4,
  '69_DS4': 5,

  // da69 Midterm Quiz
  da69_m_rotate_data: 2,
  da69_m_front_check: 3,
  da69_m_future_parent: 2,
  da69_m_separate_twins: 2,

  // 6. Brute Force & Sort (16–17 Nov)
  a64_q1_permu_before: 3,
  ex00e4: 1,
  ex00e5: 2,
  a66_q1a_day_cover: 3,
  da66_f1_map_walk: 2,
  a66_q2a_insertion_count: 2,
  a65_q2a_huge_array: 2,

  // 8. Divide & Conquer (23 Nov)
  a62_q1a_recur: 2,
  a62_q1b_virus: 3,
  ex01e3: 1,
  a63_q1b_virus2: 2,
  ex02e3_bs: 1,

  // 9. Dynamic Programming (24 Nov)
  a64_q2_table_no_11: 2,
  ex02e1_fibo: 1,
  ex02e2_cnk: 1,
  a64_q1_lawn_mowing: 3,
  a60_q1_matmod: 2,
  a60b_q1_diagsum: 2,
  a62_q1b_chocolate: 2,
  ex02m1_triangle: 1,

  // 10. Graph 1 & MST (25–26 Nov)
  a65_q0_degrees: 1,
  ex05m1_cycle: 2,
  a60a_q3_component: 1,
  ex05m2_connection: 2,
  a62_q2a_line_graph: 2,
  a59_q3_cycle: 3,
  a62_q2a_pandemic: 2,
  ex06e1_cable: 2,
  a60a_q3_xor_road: 3,

  // 11. Shortest Path (30 Nov)
  a61_q2_farthest: 2,
  ex06e2_shortest: 2,
  ex06m2_exchange: 3,
  ex06e3_columbia: 3,
  a58_q3_p3a_hacking: 3,
  a65_q3a_expressway: 4,

  // 12. ซ้อม Final (1 Dec)
  da66_f1_linear_recurrence: 2,
  da66_f1_buffet_flight: 3,
  da66_f1_sea_bridge: 3,
  da66_f2_grid_loop: 4,
  da66_f2_new_game_plus: 3,

  // 14. Extra — Algorithms (23)
  da68_f2_sackknap: 3,
  da68_f2_zero_one_subset_sum: 2,
  da68_f_abcd_permutation: 2,
  da68_f_game_of_trades: 3,
  da68_f_hidden_palindrome: 3,
  da68_f_internet_provider: 3,
  da68_f_k_connected_city: 2,
  da67_f_abc_permutation: 2,
  da67_f_border_extend: 2,
  da67_f_one_two_apart: 3,
  da67_f_travelling_tourist: 4,
  a58_m_p4: 2,
  a60b_mid_p1_buffet: 2,
  ex04e1_interval: 2,
  ex04e2_fknapsack: 2,
  ex03e1_lcs: 2,
  ex01m3: 3,
  a64_q4_path_sum: 5,
  a65_q1_tower_defense: 2,
  ex04m1_sort: 3,
  ex07e1_nqueen: 2,
  ex07e2_iss: 2,
  ex07e3_coloring: 4,
};

export function resolveProblemDifficulty(
  code: string,
  metaDifficulty?: unknown
): ProblemDifficulty {
  if (
    typeof metaDifficulty === 'number' &&
    Number.isInteger(metaDifficulty) &&
    metaDifficulty >= 1 &&
    metaDifficulty <= 5
  ) {
    return metaDifficulty as ProblemDifficulty;
  }
  return PROBLEM_DIFFICULTIES[code] ?? 3;
}

interface ReadmeEntry {
  code: string;
  title: string;
  group: string;
  groupIndex: number;
  orderIndex: number;
  tag: string;
}

export function parseReadmeCatalog(readmeContent: string): Map<string, ReadmeEntry> {
  const entries = new Map<string, ReadmeEntry>();
  let currentGroup = GROUP_ORDER[0];
  let orderCounter = 0;

  const lines = readmeContent.split(/\r?\n/);
  for (const line of lines) {
    const headingMatch = line.match(/^##\s+(.+)$/);
    if (headingMatch) {
      currentGroup = headingMatch[1].trim();
      continue;
    }

    // Markdown table row: | 1 | [`d58_q3_list_replace`](...) | List Replace | 11 Nov · บ่าย | ...
    const rowMatch = line.match(
      /^\|\s*\d+\s*\|\s*\[`([^`]+)`\]\([^)]+\)\s*\|\s*([^|]+)\|\s*([^|]+)\|/
    );
    if (rowMatch) {
      const code = rowMatch[1].trim();
      const title = rowMatch[2].trim();
      const tag = rowMatch[3].trim();
      const groupIdx = GROUP_ORDER.indexOf(currentGroup);
      entries.set(code, {
        code,
        title,
        group: currentGroup,
        groupIndex: groupIdx >= 0 ? groupIdx : GROUP_ORDER.length,
        orderIndex: orderCounter++,
        tag,
      });
    }
  }

  return entries;
}

export function isIgnoredArtifact(relPath: string): boolean {
  const parts = relPath.split(/[\\/]/);
  for (const part of parts) {
    if (part === '__MACOSX' || part === '.DS_Store' || part.startsWith('._')) {
      return true;
    }
  }
  return false;
}

export function isSourceFile(filename: string): boolean {
  const ext = path.extname(filename).toLowerCase();
  return ext === '.h' || ext === '.hpp' || ext === '.cpp' || ext === '.cc' || ext === '.c';
}

export function collectFilesRecursive(baseDir: string): string[] {
  if (!fs.existsSync(baseDir)) return [];
  const results: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      const rel = path.relative(baseDir, fullPath);
      if (isIgnoredArtifact(rel)) continue;
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        results.push(rel);
      }
    }
  }

  walk(baseDir);
  return results.sort();
}

export function listTestcaseNumbers(testcasesDir: string): string[] {
  if (!fs.existsSync(testcasesDir)) {
    return listProblemTestcaseNumbers(path.dirname(testcasesDir));
  }
  const files = fs.readdirSync(testcasesDir);
  const inNums = new Set<string>();
  const solNums = new Set<string>();

  for (const f of files) {
    if (f.endsWith('.in')) inNums.add(f.slice(0, -3));
    if (f.endsWith('.sol')) solNums.add(f.slice(0, -4));
  }

  const valid = [...inNums].filter((n) => solNums.has(n));
  valid.sort((a, b) => {
    const na = Number(a);
    const nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });
  return valid;
}

export function resolveProblemSpec(
  code: string,
  problemDir: string,
  readmeEntry?: ReadmeEntry
): CatalogEntry {
  const metaPath = path.join(problemDir, 'metadata.json');
  let meta: {
    problem_id?: string;
    code?: string;
    title?: string;
    difficulty?: number;
    attachment_files?: string[];
  } = {};
  if (fs.existsSync(metaPath)) {
    try {
      meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
    } catch {
      meta = {};
    }
  }

  const attDir = path.join(problemDir, 'attachment');
  const mgrDir = path.join(problemDir, 'managers');

  const attFilesAll = collectFilesRecursive(attDir);
  const mgrFilesAll = collectFilesRecursive(mgrDir);
  const attSourceFiles = attFilesAll.filter((f) => isSourceFile(f));
  const mgrSourceFiles = mgrFilesAll.filter((f) => isSourceFile(f));

  const testcaseNumbers = listProblemTestcaseNumbers(problemDir);

  let archetype: ProblemArchetype;
  let starterFilename: string;
  let starterSourcePath: string | null = null;
  let headerAliases: string[] = [];
  let driverFile = 'main.cpp';

  if (SINGLE_FILE_STARTERS[code]) {
    archetype = 'SINGLE_FILE';
    starterFilename = SINGLE_FILE_STARTERS[code];
    driverFile = starterFilename;
    const found = attSourceFiles.find((f) => path.basename(f) === starterFilename);
    if (found) starterSourcePath = path.join(attDir, found);
  } else if (mgrSourceFiles.length === 0 && attSourceFiles.length === 0) {
    archetype = 'STANDALONE_CPP';
    starterFilename = 'main.cpp';
    driverFile = 'main.cpp';
  } else {
    archetype = 'STUDENT_HEADER';

    // Determine driver .cpp with Manager Overlay Priority
    const mgrCpp = mgrSourceFiles.filter((f) => f.endsWith('.cpp'));
    const attCpp = attSourceFiles.filter((f) => f.endsWith('.cpp'));
    const preferredMgr =
      mgrCpp.find((f) => /grader/i.test(path.basename(f))) ||
      mgrCpp.find((f) => /main/i.test(path.basename(f))) ||
      mgrCpp[0];
    const preferredAtt =
      attCpp.find((f) => /main/i.test(path.basename(f))) || attCpp[0];
    driverFile = path.basename(preferredMgr || preferredAtt || 'main.cpp');

    // Determine starter header file
    const mgrHeaderBasenames = new Set(
      mgrSourceFiles.filter((f) => f.endsWith('.h') || f.endsWith('.hpp')).map((f) => path.basename(f))
    );
    const attHeaders = attSourceFiles.filter((f) => f.endsWith('.h') || f.endsWith('.hpp'));

    const explicitStudent = attHeaders.find((f) => path.basename(f) === 'student.h');
    const nonManagerHeader = attHeaders.find((f) => !mgrHeaderBasenames.has(path.basename(f)));
    const chosenRel = explicitStudent || nonManagerHeader || attHeaders[0] || null;

    if (chosenRel) {
      starterFilename = path.basename(chosenRel);
      starterSourcePath = path.join(attDir, chosenRel);
    } else {
      starterFilename = 'student.h';
      starterSourcePath = null;
    }

    const aliasSet = new Set<string>(['student.h', starterFilename]);
    for (const known of KNOWN_HEADER_ALIASES[code] || []) {
      aliasSet.add(known);
    }
    headerAliases = [...aliasSet];
  }

  const title = meta.title || readmeEntry?.title || code;
  const group = readmeEntry?.group || 'Other';
  const groupIndex = readmeEntry?.groupIndex ?? GROUP_ORDER.length;
  const orderIndex = readmeEntry?.orderIndex ?? 999;
  const tag = readmeEntry?.tag || group;
  const difficulty = resolveProblemDifficulty(code, meta.difficulty);

  return {
    id: code,
    code,
    problemId: meta.problem_id || code,
    title,
    group,
    groupIndex,
    orderIndex,
    tag,
    difficulty,
    archetype,
    testcaseCount: testcaseNumbers.length,
    testcaseNumbers,
    hasStatement: fs.existsSync(path.join(problemDir, 'statement.pdf')),
    hasAttachmentZip: fs.existsSync(path.join(problemDir, 'attachment.zip')),
    timeLimitSec: 1.0,
    memoryLimitMb: 512,
    starterFilename,
    starterSourcePath,
    headerAliases,
    driverFile,
    attachmentFiles: attFilesAll,
    problemDir,
  };
}

export class ProblemRegistry {
  private entries = new Map<string, CatalogEntry>();
  private orderedIds: string[] = [];
  private problemsRoot: string;

  constructor(problemsRoot: string) {
    this.problemsRoot = problemsRoot;
    this.reload();
  }

  reload(): void {
    this.entries.clear();
    this.orderedIds = [];

    const readmePath = path.join(this.problemsRoot, 'README.md');
    const readmeMap = fs.existsSync(readmePath)
      ? parseReadmeCatalog(fs.readFileSync(readmePath, 'utf-8'))
      : new Map<string, ReadmeEntry>();

    if (!fs.existsSync(this.problemsRoot)) return;

    const dirs = fs
      .readdirSync(this.problemsRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
      .map((d) => d.name);

    const list: CatalogEntry[] = [];
    for (const code of dirs) {
      const pDir = path.join(this.problemsRoot, code);
      // Verify it's a valid problem folder (has metadata.json, testcases.zip, or testcases/)
      if (
        !fs.existsSync(path.join(pDir, 'metadata.json')) &&
        !fs.existsSync(path.join(pDir, 'testcases.zip')) &&
        !fs.existsSync(path.join(pDir, 'testcases'))
      ) {
        continue;
      }
      list.push(resolveProblemSpec(code, pDir, readmeMap.get(code)));
    }

    list.sort((a, b) => {
      if (a.groupIndex !== b.groupIndex) return a.groupIndex - b.groupIndex;
      if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
      return a.code.localeCompare(b.code);
    });

    for (const item of list) {
      this.entries.set(item.id, item);
      this.orderedIds.push(item.id);
    }
  }

  getAll(): CatalogEntry[] {
    return this.orderedIds.map((id) => this.entries.get(id)!);
  }

  get(id: string): CatalogEntry | undefined {
    if (this.entries.has(id)) return this.entries.get(id);
    const lower = id.toLowerCase();
    for (const [key, value] of this.entries.entries()) {
      if (key.toLowerCase() === lower) return value;
    }
    return undefined;
  }

  toDetail(entry: CatalogEntry, statusInfo?: Partial<ProblemDetail>): ProblemDetail {
    return {
      id: entry.id,
      code: entry.code,
      problemId: entry.problemId,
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
      attachmentFiles: entry.attachmentFiles,
      headerAliases: entry.headerAliases,
      driverFile: entry.driverFile,
      testcaseNumbers: entry.testcaseNumbers,
      status: statusInfo?.status ?? 'unsolved',
      bestScore: statusInfo?.bestScore ?? null,
      lastScore: statusInfo?.lastScore ?? null,
      lastVerdictString: statusInfo?.lastVerdictString ?? null,
      lastTotalTimeMs: statusInfo?.lastTotalTimeMs ?? null,
      lastGradedAt: statusInfo?.lastGradedAt ?? null,
    };
  }
}

export function getDefaultStarterTemplate(entry: CatalogEntry): string {
  if (entry.starterSourcePath && fs.existsSync(entry.starterSourcePath)) {
    return fs.readFileSync(entry.starterSourcePath, 'utf-8');
  }

  if (entry.archetype === 'STANDALONE_CPP') {
    return `#include <iostream>
#include <vector>
#include <algorithm>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(nullptr);

    // Solve ${entry.code} (${entry.title}) here

    return 0;
}
`;
  }

  return `#ifndef __STUDENT_H__
#define __STUDENT_H__

// Implement your solution for ${entry.code} (${entry.title}) here

#endif
`;
}
