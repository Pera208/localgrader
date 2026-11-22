# CEDT Local Grader

**An offline-first local judge and C++17 grading studio for Chulalongkorn CEDT Data Structures & Algorithms exam preparation.**

Built to mirror the crisp feedback loop of the Nattee Cafe Grader—streaming `[ P P P - T P ]` verdicts, runtime distribution micro-bars, side-by-side testcase diffs, embedded PDF statements, and live IDE file sync—while running entirely on your machine with zero network dependency.

---

## Highlights

- **Real-Time Cafe Grader Verdicts**: Streams per-testcase results over SSE inside classic `[ P P - T x M ]` brackets with proportional runtime micro-bars, animated score readouts, and a 100/100 **Terminal Stamp** lock-in.
- **Dual-Mode Submission Workflow**:
  - **Local Sync**: Automatically scaffolds starter files into `solutions/<code_name>/` and polls disk changes every `2.5s` so you can code in VS Code, CLion, or Neovim and hit `⌘↵` to judge.
  - **Web Editor**: Built-in syntax-highlighted C++ editor with 2-space `Tab` indenting, file upload, starter reset, `⌘S` save, and `⌘↵` submit.
- **Sandboxed C++17 Runner**: Compiles with `g++ -std=c++17 -O3` in an isolated build staging workspace with automatic manager-file overlay priority, header aliasing (`student.h` ↔ `replace.h`, `shift.h`, `tree.h`, `densegraph.h`, `sparsegraph.h`), and a `1.0s` `SIGKILL` execution guard.
- **Interactive Diff Inspector**: Click any testcase cell or jump straight to the first failure (`Inspect first failure`) for side-by-side expected vs. actual output comparison with inline character diffs and CRLF/whitespace normalization.
- **Exam Readiness & Filtering**: Track progress across topic groups with calibrated `1–5` difficulty ratings (`Warmup` → `Boss`), instant search, collapsible sidebar rail (`⌘B`), and a `⌘K` Command Palette.
- **Themes & Procedural Audio (`⌘,`)**:
  - Three calibrated dark palettes: **Default Graphite**, **Catppuccin Mocha**, and **Rosé Pine** (persisted locally with zero theme flash on load).
  - Zero-dependency **Web Audio API** sound effects (no MP3 assets): rotary-encoder problem switch ticks, grade triggers, per-case ticks, and distinct minimal completion cues for `100/100`, partial, fail, and compile errors.

---

## Quick Start

### Prerequisites

- **Node.js** `20+` (with `npm`)
- **GNU C++ Compiler (`g++`)** supporting `-std=c++17`

### Run Locally

```bash
# 1. Install dependencies
npm install

# 2. Start the full-stack dev server (Express API + Vite frontend on port 3000)
npm run dev
```

Open **`http://localhost:3000`** in your browser.

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts Express + Vite dev server on `http://localhost:3000` |
| `npm run build` | Builds the production frontend bundle (`dist/`) |
| `npm run start` | Runs the production server (`NODE_ENV=production tsx server.ts`) |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Runs backend grading & registry unit tests via `node:test` |

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `⌘K` / `Ctrl+K` | Open Command Palette (quick problem jump & actions) |
| `⌘↵` / `Ctrl+↵` | Compile & grade active problem |
| `⌘S` / `Ctrl+S` | Save changes in Web Editor to `solutions/<problem>/` |
| `⌘B` / `Ctrl+B` | Toggle collapsible sidebar / slim icon rail |
| `⌘,` / `Ctrl+,` | Open Settings (Sound effects & Theme switcher) |
| `Alt+[` / `Alt+]` | Switch to previous / next problem |
| `Esc` | Close active modal or palette |

---

## Verdict Legend

| Symbol | Meaning | Description |
| :---: | :--- | :--- |
| `P` | **Accepted (AC)** | Output matches expected solution after whitespace normalization |
| `-` | **Wrong Answer (WA)** | Program exited normally, but output differs from expected |
| `T` | **Time Limit Exceeded (TLE)** | Execution exceeded the `1.0s` sandbox limit (`SIGKILL`) |
| `x` | **Runtime Error (RE)** | Non-zero exit code or crash signal (`SIGSEGV`, `SIGABRT`, etc.) |
| `M` | **Memory Limit Exceeded (MLE)** | Memory usage exceeded the problem's memory limit |
| `C` | **Compile Error (CE)** | `g++ -std=c++17 -O3` failed; shows parsed file, line, and stderr |

---

## Architecture & Directory Layout

```text
.
├── server.ts            # Express + Vite full-stack entry point (port 3000)
├── server/
│   ├── registry.ts      # Problem discovery, difficulty mapping, README catalog parser
│   ├── grader.ts        # Sandboxed g++ compiler, header aliaser, SSE testcase runner
│   ├── normalize.ts     # Output normalization, diff builder, compiler error parser
│   └── storage.ts       # Auto-scaffolded solutions/ I/O & cached submission history
├── src/
│   ├── App.tsx          # Main workspace shell, shortcuts, SSE grading orchestration
│   ├── components/      # ProblemSidebar, VerdictBar, TerminalPassStamp, CppCodeView,
│   │                    # TestcaseDiffModal, StatementModal, CommandPalette, SettingsModal
│   └── utils/           # Procedural Web Audio engine, theme tokens, formatters, stamp frames
├── problems/            # Read-only ground-truth dataset (statements, attachments, managers, testcases)
├── solutions/           # Local student workspace synced automatically with the UI
├── DESIGN.md            # Open-standard design system specification & theme tokens
└── SPEC.md              # Detailed functional & API specification
```

### Grading Isolation & Domain Rules

1. **Read-Only Problem Dataset**: Everything inside `problems/` is strictly read-only. Every grading run stages a fresh temporary build workspace so student code never pollutes attachments or testcases.
2. **Manager Overlay Priority**: Files inside `problems/<id>/managers/` (such as `main_grader.cpp`) automatically override files from `problems/<id>/attachment/`.
3. **Header Aliasing**: Problems whose grader driver includes `"student.h"` while the attachment uses a custom header (`replace.h`, `shift.h`, `tree.h`, `densegraph.h`, `sparsegraph.h`) are automatically aliased to both filenames during compilation.
4. **Output Normalization**: Normalizes `\r\n` to `\n`, strips trailing whitespace per line, and strips trailing blank lines before comparison.

---

## Design System

Visual tokens, typography rules, component specs, motion choreography, and audio synthesis details for **Default Graphite**, **Catppuccin Mocha**, and **Rosé Pine** are documented in [`DESIGN.md`](DESIGN.md).

---

# CEDT Data Structures Problems

Scraped and curated from [CEDT Grader](https://cedt-grader.nattee.net). Each row links directly to the problem directory and PDF statement in `problems/`.

> **Note:** The catalog tables below are also read by `server/registry.ts` to preserve problem grouping, display titles, and tags.

## 11 Nov

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 1 | [`d58_q3_list_replace`](problems/d58_q3_list_replace/) | List Replace | 11 Nov · บ่าย | [PDF](problems/d58_q3_list_replace/statement.pdf) | 4 files | 10 TCs |
| 2 | [`d61_q2_splitlist`](problems/d61_q2_splitlist/) | Split List | 11 Nov · บ่าย | [PDF](problems/d61_q2_splitlist/statement.pdf) | 5 files | 10 TCs |
| 3 | [`d57_q3_zuma`](problems/d57_q3_zuma/) | Zuma | 11 Nov · บ่าย | [PDF](problems/d57_q3_zuma/statement.pdf) | - | 13 TCs |
| 4 | [`ds04_playlist`](problems/ds04_playlist/) | Playlist Management | 11 Nov · การบ้าน | [PDF](problems/ds04_playlist/statement.pdf) | 1 files | 10 TCs |
| 5 | [`d57_q3_shift`](problems/d57_q3_shift/) | Shift | 11 Nov · การบ้าน | [PDF](problems/d57_q3_shift/statement.pdf) | 5 files | 10 TCs |
| 6 | [`d64_q4a_list_merge`](problems/d64_q4a_list_merge/) | List Merge | 11 Nov · การบ้าน | [PDF](problems/d64_q4a_list_merge/statement.pdf) | 4 files | 10 TCs |

## 12 Nov

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 7 | [`d60_q3_same_tree`](problems/d60_q3_same_tree/) | ต้นไม้เหมือน | 12 Nov · บ่าย | [PDF](problems/d60_q3_same_tree/statement.pdf) | 3 files | 10 TCs |
| 8 | [`d63_q4a_leaves_count`](problems/d63_q4a_leaves_count/) | Leaves Count | 12 Nov · บ่าย | [PDF](problems/d63_q4a_leaves_count/statement.pdf) | 7 files | 10 TCs |
| 9 | [`d64_q4a_subtree`](problems/d64_q4a_subtree/) | Subtree Extract | 12 Nov · บ่าย | [PDF](problems/d64_q4a_subtree/statement.pdf) | 4 files | 10 TCs |
| 10 | [`d58_q3_unary`](problems/d58_q3_unary/) | Count Unary | 12 Nov · การบ้าน | [PDF](problems/d58_q3_unary/statement.pdf) | 5 files | 10 TCs |
| 11 | [`d59_q3_bst_split`](problems/d59_q3_bst_split/) | BST Split | 12 Nov · การบ้าน | [PDF](problems/d59_q3_bst_split/statement.pdf) | 4 files | 24 TCs |
| 12 | [`d61_q2_imbalance`](problems/d61_q2_imbalance/) | Imbalance | 12 Nov · Optional (AVL — ไม่จำเป็นต้องทำ) | [PDF](problems/d61_q2_imbalance/statement.pdf) | 5 files | 10 TCs |
| 13 | [`ds04_best_bst`](problems/ds04_best_bst/) | Optimal Binary Search Tree | 12 Nov · Optional (AVL — ไม่จำเป็นต้องทำ) | [PDF](problems/ds04_best_bst/statement.pdf) | 1 files | 10 TCs |

## DataAlgo (Midterms & Graphs)

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 14 | [`da68_m2_interesting_events`](problems/da68_m2_interesting_events/) | Interesting Events | Interesting Events · DataAlgo | [PDF](problems/da68_m2_interesting_events/statement.pdf) | - | 10 TCs |
| 15 | [`da68_m2_ordered_heap_reconstruction`](problems/da68_m2_ordered_heap_reconstruction/) | Ordered Heap Reconstruction | Ordered Heap Reconstruction · DataAlgo | [PDF](problems/da68_m2_ordered_heap_reconstruction/statement.pdf) | 3 files | 12 TCs |
| 16 | [`da68_m2_vector_range_aggregate`](problems/da68_m2_vector_range_aggregate/) | Vector Range Aggregate | Vector Range Aggregate · DataAlgo | [PDF](problems/da68_m2_vector_range_aggregate/statement.pdf) | 4 files | 11 TCs |
| 17 | [`da68_m_compressed_vector`](problems/da68_m_compressed_vector/) | Compressed Vector | Compressed Vector · vector, DataAlgo | [PDF](problems/da68_m_compressed_vector/statement.pdf) | 3 files | 10 TCs |
| 18 | [`da68_m_heap_child_swap`](problems/da68_m_heap_child_swap/) | Heap Child Swap | Heap Child Swap · heap, DataAlgo | [PDF](problems/da68_m_heap_child_swap/statement.pdf) | 3 files | 11 TCs |
| 19 | [`da68_m_list_wrog_prev`](problems/da68_m_list_wrog_prev/) | List Wrong Prev | List Wrong Prev · list, DataAlgo | [PDF](problems/da68_m_list_wrog_prev/statement.pdf) | 3 files | 10 TCs |
| 20 | [`da68_m_stack_of_stack`](problems/da68_m_stack_of_stack/) | Stack Of Stack | Stack Of Stack · stack, DataAlgo | [PDF](problems/da68_m_stack_of_stack/statement.pdf) | 8 files | 10 TCs |
| 21 | [`da68_m_count_value`](problems/da68_m_count_value/) | Count Value in Map | Count Value in Map · stl, DataAlgo | [PDF](problems/da68_m_count_value/statement.pdf) | 2 files | 10 TCs |
| 22 | [`da67_m_bst_lca`](problems/da67_m_bst_lca/) | BST Lowest Common Ancestor | BST Lowest Common Ancestor · DataAlgo | [PDF](problems/da67_m_bst_lca/statement.pdf) | 5 files | 12 TCs |
| 23 | [`da67_m_chocolate_truffle`](problems/da67_m_chocolate_truffle/) | Chocolate Truffle | Chocolate Truffle · DataAlgo | [PDF](problems/da67_m_chocolate_truffle/statement.pdf) | - | 10 TCs |
| 24 | [`da67_m_count_distinct`](problems/da67_m_count_distinct/) | Count Distinct | Count Distinct · DataAlgo | [PDF](problems/da67_m_count_distinct/statement.pdf) | 5 files | 10 TCs |
| 25 | [`da67_m_queue_block_insert`](problems/da67_m_queue_block_insert/) | Queue Block Insert | Queue Block Insert · DataAlgo | [PDF](problems/da67_m_queue_block_insert/statement.pdf) | 5 files | 10 TCs |
| 26 | [`d57_q1_dense`](problems/d57_q1_dense/) | Dense Graph | Dense Graph · .h, DataAlgo | [PDF](problems/d57_q1_dense/statement.pdf) | 2 files | 10 TCs |
| 27 | [`d57_q1_sparse`](problems/d57_q1_sparse/) | Sparse Graph | Sparse Graph · .h, DataAlgo | [PDF](problems/d57_q1_sparse/statement.pdf) | 3 files | 10 TCs |

## 18 Nov & 19 Nov

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 28 | [`da66_m1_queue_remove_many`](problems/da66_m1_queue_remove_many/) | Queue Remove Many | 18 Nov · บ่าย | [PDF](problems/da66_m1_queue_remove_many/statement.pdf) | 4 files | 20 TCs |
| 29 | [`da66_m1_heap_before_node`](problems/da66_m1_heap_before_node/) | Heap Before Node | 18 Nov · บ่าย | [PDF](problems/da66_m1_heap_before_node/statement.pdf) | - | 20 TCs |
| 30 | [`da66_m1_tree_leaves_depth`](problems/da66_m1_tree_leaves_depth/) | Tree Leaves Depth | 18 Nov · บ่าย | [PDF](problems/da66_m1_tree_leaves_depth/statement.pdf) | 3 files | 20 TCs |
| 31 | [`da66_m1_line_monopoly`](problems/da66_m1_line_monopoly/) | Line Monopoly | 19 Nov · บ่าย | [PDF](problems/da66_m1_line_monopoly/statement.pdf) | - | 20 TCs |
| 32 | [`da66_m2_change_data`](problems/da66_m2_change_data/) | Change Data | 19 Nov · บ่าย | [PDF](problems/da66_m2_change_data/statement.pdf) | 3 files | 10 TCs |
| 33 | [`da66_m2_furthest_distance`](problems/da66_m2_furthest_distance/) | Furthest Distance | 19 Nov · บ่าย | [PDF](problems/da66_m2_furthest_distance/statement.pdf) | 3 files | 20 TCs |
| 34 | [`da67_m2_dungeon`](problems/da67_m2_dungeon/) | Welcome to the dungeon | 19 Nov · การบ้าน | [PDF](problems/da67_m2_dungeon/statement.pdf) | - | 10 TCs |
| 35 | [`da67_m2_queue_insert_shuffle`](problems/da67_m2_queue_insert_shuffle/) | Queue Insert Shuffle | 19 Nov · การบ้าน | [PDF](problems/da67_m2_queue_insert_shuffle/statement.pdf) | 3 files | 10 TCs |
| 36 | [`da67_m2_list_zigzag`](problems/da67_m2_list_zigzag/) | List Zigzag | 19 Nov · การบ้าน | [PDF](problems/da67_m2_list_zigzag/statement.pdf) | 6 files | 10 TCs |
| 37 | [`da67_m2_bst_parity_score`](problems/da67_m2_bst_parity_score/) | BST Parity Score | 19 Nov · การบ้าน | [PDF](problems/da67_m2_bst_parity_score/statement.pdf) | 3 files | 11 TCs |

## Mock Exam (20 Nov)

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 38 | [`69_DSWARM`](problems/69_DSWARM/) | Filtered. | Mock Exam · DataAlgo | [PDF](problems/69_DSWARM/statement.pdf) | 3 files | 10 TCs |
| 39 | [`69_DS1`](problems/69_DS1/) | Flatten Tree | Mock Exam · DataAlgo | [PDF](problems/69_DS1/statement.pdf) | 3 files | 20 TCs |
| 40 | [`69_DS2`](problems/69_DS2/) | The Grand Hotel | Mock Exam · DataAlgo | [PDF](problems/69_DS2/statement.pdf) | - | 20 TCs |
| 41 | [`69_DS3`](problems/69_DS3/) | QueueAdvancedFusion | Mock Exam · DataAlgo | [PDF](problems/69_DS3/statement.pdf) | 3 files | 20 TCs |
| 42 | [`69_DS4`](problems/69_DS4/) | Segment Rotator | Mock Exam · DataAlgo | [PDF](problems/69_DS4/statement.pdf) | 3 files | 20 TCs |
