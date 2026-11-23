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

## da69 Midterm Quiz

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 43 | [`da69_m_rotate_data`](problems/da69_m_rotate_data/) | Rotate Data | da69 Midterm Quiz | [PDF](problems/da69_m_rotate_data/statement.pdf) | 2 files | 0 TCs |
| 44 | [`da69_m_front_check`](problems/da69_m_front_check/) | Front Check | da69 Midterm Quiz | [PDF](problems/da69_m_front_check/statement.pdf) | 3 files | 0 TCs |
| 45 | [`da69_m_future_parent`](problems/da69_m_future_parent/) | Future Parent | da69 Midterm Quiz | [PDF](problems/da69_m_future_parent/statement.pdf) | 3 files | 0 TCs |
| 46 | [`da69_m_separate_twins`](problems/da69_m_separate_twins/) | Separate Twins | da69 Midterm Quiz | [PDF](problems/da69_m_separate_twins/statement.pdf) | 3 files | 0 TCs |

## 6. Brute Force & Sort (16–17 Nov)

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 47 | [`a64_q1_permu_before`](problems/a64_q1_permu_before/) | Permutation with Constraint | 16 Nov · บ่าย · Brute Force | [PDF](problems/a64_q1_permu_before/statement.pdf) | - | 10 TCs |
| 48 | [`ex00e4`](problems/ex00e4/) | Gen Barcode | 16 Nov · บ่าย · Brute Force | [PDF](problems/ex00e4/statement.pdf) | - | 10 TCs |
| 49 | [`ex00e5`](problems/ex00e5/) | Consecutive Ones | 16 Nov · บ่าย · Brute Force | [PDF](problems/ex00e5/statement.pdf) | - | 10 TCs |
| 50 | [`a66_q1a_day_cover`](problems/a66_q1a_day_cover/) | Day Cover | 16 Nov · การบ้าน · Brute Force | [PDF](problems/a66_q1a_day_cover/statement.pdf) | - | 20 TCs |
| 51 | [`da66_f1_map_walk`](problems/da66_f1_map_walk/) | Map Walk | 16 Nov · การบ้าน · Brute Force | [PDF](problems/da66_f1_map_walk/statement.pdf) | - | 20 TCs |
| 52 | [`a66_q2a_insertion_count`](problems/a66_q2a_insertion_count/) | Insertion Sort Count | 17 Nov · บ่าย · Sort | [PDF](problems/a66_q2a_insertion_count/statement.pdf) | - | 0 TCs |
| 53 | [`a65_q2a_huge_array`](problems/a65_q2a_huge_array/) | Huge Array | 17 Nov · บ่าย · Sort | [PDF](problems/a65_q2a_huge_array/statement.pdf) | - | 0 TCs |

## 8. Divide & Conquer (23 Nov)

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 54 | [`a62_q1a_recur`](problems/a62_q1a_recur/) | Recursive Matrix | 23 Nov · บ่าย | [PDF](problems/a62_q1a_recur/statement.pdf) | - | 10 TCs |
| 55 | [`a62_q1b_virus`](problems/a62_q1b_virus/) | ตรวจจับไวรัส | 23 Nov · บ่าย | [PDF](problems/a62_q1b_virus/statement.pdf) | - | 10 TCs |
| 56 | [`ex01e3`](problems/ex01e3/) | Binary Search 2 | 23 Nov · บ่าย | [PDF](problems/ex01e3/statement.pdf) | - | 5 TCs |
| 57 | [`a63_q1b_virus2`](problems/a63_q1b_virus2/) | Virus 2 | 23 Nov · การบ้าน | [PDF](problems/a63_q1b_virus2/statement.pdf) | - | 0 TCs |
| 58 | [`ex02e3_bs`](problems/ex02e3_bs/) | Binary Search 3 | 23 Nov · การบ้าน | [PDF](problems/ex02e3_bs/statement.pdf) | - | 0 TCs |

## 9. Dynamic Programming (24 Nov)

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 59 | [`a64_q2_table_no_11`](problems/a64_q2_table_no_11/) | Table without 11 | 24 Nov · บ่าย | [PDF](problems/a64_q2_table_no_11/statement.pdf) | - | 10 TCs |
| 60 | [`ex02e1_fibo`](problems/ex02e1_fibo/) | Fibonacci Number | 24 Nov · บ่าย | [PDF](problems/ex02e1_fibo/statement.pdf) | - | 8 TCs |
| 61 | [`ex02e2_cnk`](problems/ex02e2_cnk/) | Binomial Coefficient | 24 Nov · บ่าย | [PDF](problems/ex02e2_cnk/statement.pdf) | - | 8 TCs |
| 62 | [`a64_q1_lawn_mowing`](problems/a64_q1_lawn_mowing/) | Lawn Mowing | 24 Nov · การบ้าน | [PDF](problems/a64_q1_lawn_mowing/statement.pdf) | - | 10 TCs |
| 63 | [`a60_q1_matmod`](problems/a60_q1_matmod/) | Matrix Modulo | 24 Nov · การบ้าน | [PDF](problems/a60_q1_matmod/statement.pdf) | - | 10 TCs |
| 64 | [`a60b_q1_diagsum`](problems/a60b_q1_diagsum/) | Diagonal Sum | 24 Nov · การบ้าน | [PDF](problems/a60b_q1_diagsum/statement.pdf) | - | 10 TCs |
| 65 | [`a62_q1b_chocolate`](problems/a62_q1b_chocolate/) | แบ่งช็อกโกแลต | 24 Nov · การบ้าน | [PDF](problems/a62_q1b_chocolate/statement.pdf) | - | 10 TCs |
| 66 | [`ex02m1_triangle`](problems/ex02m1_triangle/) | Number Triangles | 24 Nov · การบ้าน | [PDF](problems/ex02m1_triangle/statement.pdf) | - | 10 TCs |

## 10. Graph 1 & MST (25–26 Nov)

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 67 | [`a65_q0_degrees`](problems/a65_q0_degrees/) | Degree in Graph | 25 Nov · บ่าย · Graph 1 | [PDF](problems/a65_q0_degrees/statement.pdf) | - | 5 TCs |
| 68 | [`ex05m1_cycle`](problems/ex05m1_cycle/) | Detecting Cycle | 25 Nov · บ่าย · Graph 1 | [PDF](problems/ex05m1_cycle/statement.pdf) | - | 10 TCs |
| 69 | [`a60a_q3_component`](problems/a60a_q3_component/) | Connected Component | 25 Nov · บ่าย · Graph 1 | [PDF](problems/a60a_q3_component/statement.pdf) | - | 10 TCs |
| 70 | [`ex05m2_connection`](problems/ex05m2_connection/) | Connection | 25 Nov · การบ้าน · Graph 1 | [PDF](problems/ex05m2_connection/statement.pdf) | - | 10 TCs |
| 71 | [`a62_q2a_line_graph`](problems/a62_q2a_line_graph/) | กราฟเส้นตรง | 25 Nov · การบ้าน · Graph 1 | [PDF](problems/a62_q2a_line_graph/statement.pdf) | - | 10 TCs |
| 72 | [`a59_q3_cycle`](problems/a59_q3_cycle/) | Cycle in Tree | 25 Nov · การบ้าน · Graph 1 | [PDF](problems/a59_q3_cycle/statement.pdf) | - | 15 TCs |
| 73 | [`a62_q2a_pandemic`](problems/a62_q2a_pandemic/) | Pandemic | 25 Nov · การบ้าน · Graph 1 | [PDF](problems/a62_q2a_pandemic/statement.pdf) | - | 10 TCs |
| 74 | [`ex06e1_cable`](problems/ex06e1_cable/) | Cable Company | 26 Nov · บ่าย · MST | [PDF](problems/ex06e1_cable/statement.pdf) | - | 10 TCs |
| 75 | [`a60a_q3_xor_road`](problems/a60a_q3_xor_road/) | XOR Road | 26 Nov · บ่าย · MST | [PDF](problems/a60a_q3_xor_road/statement.pdf) | - | 10 TCs |

## 11. Shortest Path (30 Nov)

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 76 | [`a61_q2_farthest`](problems/a61_q2_farthest/) | เมืองไกลสุด | 30 Nov · บ่าย | [PDF](problems/a61_q2_farthest/statement.pdf) | - | 10 TCs |
| 77 | [`ex06e2_shortest`](problems/ex06e2_shortest/) | Shortest Path with Negative Edge | 30 Nov · บ่าย | [PDF](problems/ex06e2_shortest/statement.pdf) | - | 10 TCs |
| 78 | [`ex06m2_exchange`](problems/ex06m2_exchange/) | Exchange | 30 Nov · บ่าย | [PDF](problems/ex06m2_exchange/statement.pdf) | - | 10 TCs |
| 79 | [`ex06e3_columbia`](problems/ex06e3_columbia/) | Columbia | 30 Nov · การบ้าน | [PDF](problems/ex06e3_columbia/statement.pdf) | - | 10 TCs |
| 80 | [`a58_q3_p3a_hacking`](problems/a58_q3_p3a_hacking/) | Hacking | 30 Nov · การบ้าน | [PDF](problems/a58_q3_p3a_hacking/statement.pdf) | - | 10 TCs |
| 81 | [`a65_q3a_expressway`](problems/a65_q3a_expressway/) | Expressway | 30 Nov · การบ้าน | [PDF](problems/a65_q3a_expressway/statement.pdf) | - | 10 TCs |

## 12. ซ้อม Final (1 Dec)

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 82 | [`da66_f1_linear_recurrence`](problems/da66_f1_linear_recurrence/) | Linear Recurrence | 1 Dec | [PDF](problems/da66_f1_linear_recurrence/statement.pdf) | - | 20 TCs |
| 83 | [`da66_f1_buffet_flight`](problems/da66_f1_buffet_flight/) | Buffet Flight | 1 Dec | [PDF](problems/da66_f1_buffet_flight/statement.pdf) | - | 20 TCs |
| 84 | [`da66_f1_sea_bridge`](problems/da66_f1_sea_bridge/) | Sea Bridge | 1 Dec | [PDF](problems/da66_f1_sea_bridge/statement.pdf) | - | 20 TCs |
| 85 | [`da66_f2_grid_loop`](problems/da66_f2_grid_loop/) | Grid Loop | 1 Dec | [PDF](problems/da66_f2_grid_loop/statement.pdf) | - | 20 TCs |
| 86 | [`da66_f2_new_game_plus`](problems/da66_f2_new_game_plus/) | New Game Plus | 1 Dec | [PDF](problems/da66_f2_new_game_plus/statement.pdf) | - | 20 TCs |

## 14. Extra — Algorithms (23)

| # | Code | Title | Category / Tag | Statement | Attachment | Testcases |
|---|---|---|---|:---:|:---:|:---:|
| 87 | [`da68_f2_sackknap`](problems/da68_f2_sackknap/) | SackKnap | Extra · DataAlgo | [PDF](problems/da68_f2_sackknap/statement.pdf) | - | 0 TCs |
| 88 | [`da68_f2_zero_one_subset_sum`](problems/da68_f2_zero_one_subset_sum/) | Zero-one Subset Sum | Extra · DataAlgo | [PDF](problems/da68_f2_zero_one_subset_sum/statement.pdf) | - | 0 TCs |
| 89 | [`da68_f_abcd_permutation`](problems/da68_f_abcd_permutation/) | ABCD Permutation | Extra · Brute, DataAlgo | [PDF](problems/da68_f_abcd_permutation/statement.pdf) | - | 0 TCs |
| 90 | [`da68_f_game_of_trades`](problems/da68_f_game_of_trades/) | Game of Trades | Extra · DataAlgo | [PDF](problems/da68_f_game_of_trades/statement.pdf) | - | 0 TCs |
| 91 | [`da68_f_hidden_palindrome`](problems/da68_f_hidden_palindrome/) | Hidden Palindrome | Extra · DP, DataAlgo | [PDF](problems/da68_f_hidden_palindrome/statement.pdf) | - | 0 TCs |
| 92 | [`da68_f_internet_provider`](problems/da68_f_internet_provider/) | Internet Provider | Extra · MST, DataAlgo | [PDF](problems/da68_f_internet_provider/statement.pdf) | - | 0 TCs |
| 93 | [`da68_f_k_connected_city`](problems/da68_f_k_connected_city/) | K Connected City | Extra · Graph, DFS, BFS, DataAlgo | [PDF](problems/da68_f_k_connected_city/statement.pdf) | - | 0 TCs |
| 94 | [`da67_f_abc_permutation`](problems/da67_f_abc_permutation/) | ABC Permutation | Extra · DataAlgo | [PDF](problems/da67_f_abc_permutation/statement.pdf) | - | 0 TCs |
| 95 | [`da67_f_border_extend`](problems/da67_f_border_extend/) | Border Extend | Extra · DataAlgo | [PDF](problems/da67_f_border_extend/statement.pdf) | - | 0 TCs |
| 96 | [`da67_f_one_two_apart`](problems/da67_f_one_two_apart/) | One Two Apart | Extra · DataAlgo | [PDF](problems/da67_f_one_two_apart/statement.pdf) | - | 0 TCs |
| 97 | [`da67_f_travelling_tourist`](problems/da67_f_travelling_tourist/) | Travelling Tourist | Extra · DataAlgo | [PDF](problems/da67_f_travelling_tourist/statement.pdf) | - | 0 TCs |
| 98 | [`a58_m_p4`](problems/a58_m_p4/) | Interval Selection | Extra · DataAlgo | [PDF](problems/a58_m_p4/statement.pdf) | - | 0 TCs |
| 99 | [`a60b_mid_p1_buffet`](problems/a60b_mid_p1_buffet/) | Buffet | Extra · DataAlgo | [PDF](problems/a60b_mid_p1_buffet/statement.pdf) | - | 10 TCs |
| 100 | [`ex04e1_interval`](problems/ex04e1_interval/) | Interval Selection | Extra · DataAlgo | [PDF](problems/ex04e1_interval/statement.pdf) | - | 10 TCs |
| 101 | [`ex04e2_fknapsack`](problems/ex04e2_fknapsack/) | Fractional Knapsack | Extra · DataAlgo | [PDF](problems/ex04e2_fknapsack/statement.pdf) | - | 6 TCs |
| 102 | [`ex03e1_lcs`](problems/ex03e1_lcs/) | Longest Common Subsequence | Extra · DP, DataAlgo | [PDF](problems/ex03e1_lcs/statement.pdf) | - | 10 TCs |
| 103 | [`ex01m3`](problems/ex01m3/) | Larger Restaurant | Extra · D&C, DataAlgo | [PDF](problems/ex01m3/statement.pdf) | - | 10 TCs |
| 104 | [`a64_q4_path_sum`](problems/a64_q4_path_sum/) | Path Sum | Extra · DataAlgo | [PDF](problems/a64_q4_path_sum/statement.pdf) | - | 10 TCs |
| 105 | [`a65_q1_tower_defense`](problems/a65_q1_tower_defense/) | Tower Defense | Extra · Brute, DataAlgo | [PDF](problems/a65_q1_tower_defense/statement.pdf) | - | 10 TCs |
| 106 | [`ex04m1_sort`](problems/ex04m1_sort/) | 3 Values Sort | Extra · DataAlgo | [PDF](problems/ex04m1_sort/statement.pdf) | - | 10 TCs |
| 107 | [`ex07e1_nqueen`](problems/ex07e1_nqueen/) | N Queen | Extra · DataAlgo | [PDF](problems/ex07e1_nqueen/statement.pdf) | - | 10 TCs |
| 108 | [`ex07e2_iss`](problems/ex07e2_iss/) | Increasing Sequence Sum | Extra · DataAlgo | [PDF](problems/ex07e2_iss/statement.pdf) | - | 10 TCs |
| 109 | [`ex07e3_coloring`](problems/ex07e3_coloring/) | Graph Coloring | Extra · DataAlgo | [PDF](problems/ex07e3_coloring/statement.pdf) | - | 10 TCs |
