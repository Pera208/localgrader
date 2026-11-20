# SPEC.md: CEDT Local Grader Web App Specification

## 1. Objective & Vision
Provide an offline, single-page full-stack local judge and grading web application built for Chulalongkorn University's CEDT Data Structures course (`dataalgo`). 

The application reproduces the Nattee Cafe Grader experience locally for 37 curated exam problems. It eliminates grading queues, works completely offline, supports local IDE editing, and delivers real-time grading verdicts (`[ P P P P - P T P ]`) alongside instant testcase performance popups and side-by-side diffs.

---

## 2. System Architecture

```
[ Next.js Frontend ]  <--->  HTTP / REST (or SSE)  <--->  [ FastAPI Backend ]
(Port 3000)                                              (Port 8000)
                                                               │
                                               ┌───────────────┴───────────────┐
                                               ▼                               ▼
                                       problems/ (Read-only)           solutions/ & .build/
                                  (Statements, Tests, Managers)        (Student Code & Sandbox)
```

* **Frontend**: Next.js (React, Tailwind CSS) running on `http://localhost:3000`.
* **Backend**: Python 3.10+ (FastAPI, Uvicorn) running on `http://localhost:8000`.
* **Compiler & Sandbox**: `g++ -std=c++17 -O3` running in an ephemeral `.build/` workspace on Linux.

---

## 3. Directory Layout & Storage

```
localgrader/
├── AGENTS.md                 # Agent instructions and rules of engagement
├── SPEC.md                   # This specification
├── backend/                  # FastAPI backend server
│   ├── app/
│   │   ├── main.py           # API routes and server bootstrap
│   │   ├── grader/           # Compiler, runner, and evaluator engine
│   │   ├── registry.py       # Problem catalog loader
│   │   └── models.py         # Request/response schemas & data models
│   └── requirements.txt
├── frontend/                 # Next.js web application
│   ├── app/                  # App Router pages and components
│   └── package.json
├── problems/                 # Master dataset (37 problems, strictly read-only)
│   ├── <code_name>/
│   │   ├── statement.pdf     # Problem PDF
│   │   ├── attachment/       # Starter package from grader
│   │   ├── managers/         # Grader drivers and test harnesses
│   │   ├── testcases/        # Verified .in and .sol files
│   │   └── metadata.json
│   └── problems_index.json   # Machine-readable catalog
└── solutions/                # Student working directory (auto-scaffolded)
    └── <code_name>/          # e.g., student.h, main.cpp, or reorder.cpp
```

### Zero-Friction Auto-Scaffolding `solutions/`
When a student selects a problem in the sidebar or submits code:
1. The backend automatically checks if `solutions/<code_name>/` exists.
2. If missing, it immediately creates the folder and populates it with starter code:
   - For `STUDENT_HEADER`: Scaffolds starter `student.h` (copied from attachment templates).
   - For `STANDALONE_CPP`: Scaffolds starter `.cpp` template with standard C++ I/O.
   - For `SINGLE_FILE`: Copies the starter file (`reorder.cpp` or `best_bst.cpp`).
3. The student can instantly open `solutions/<code_name>/` in VS Code and start typing without manual file extraction or copy-pasting.

---

## 4. Problem Archetypes & Overlay Rules

The backend inspects problem structure to assign one of three archetypes:

1. **`STUDENT_HEADER`** (28 problems):
   - Student writes a class/method implementation inside a header file (`student.h`).
   - The test harness is a driver program (`main_grader.cpp` or `main.cpp`).
2. **`STANDALONE_CPP`** (7 problems):
   - Student writes a complete standalone C++ program with `int main()` (e.g. `d57_q3_zuma`, `da68_m2_interesting_events`).
3. **`SINGLE_FILE`** (2 problems):
   - Student modifies an existing complete starter program (`ds04_playlist` $\rightarrow$ `reorder.cpp`, `ds04_best_bst` $\rightarrow$ `best_bst.cpp`).

### Build Overlay Rules (Critical):
* **Manager Overlay Priority**: Files in `problems/<id>/managers/` take precedence over files in `problems/<id>/attachment/`. For example, `managers/main_grader.cpp` must override `attachment/main.cpp`.
* **Header Aliasing**: Several drivers include `"student.h"` while the attachment originally called it `replace.h`, `shift.h`, `densegraph.h`, or `sparsegraph.h`. The build workspace MUST alias or link the student file to both `student.h` and the original header name.
* **Mac Artifact Hygiene**: Always exclude `__MACOSX` and `.DS_Store` files when staging includes.

---

## 5. Backend API Endpoints

### 5.1 Problem Management
* **`GET /api/problems`**:
  Returns all 37 problems with metadata, topic groupings (11 Nov, 12 Nov, Midterms, 18-19 Nov), archetype, testcase count, and current local solve status.
* **`GET /api/problems/{id}`**:
  Returns full metadata for problem `{id}`, including time/memory limits and attachment file listings.
* **`GET /api/problems/{id}/statement`**:
  Streams `statement.pdf` directly to open in a new browser tab.

### 5.2 Solutions & Scaffolding
* **`GET /api/solutions/{id}`**:
  Checks if `solutions/{id}/` exists. If not, auto-scaffolds it from attachment starter templates. Returns file paths and current file contents.
* **`POST /api/solutions/{id}`**:
  Saves code submitted via the web editor into `solutions/{id}/`.

### 5.3 Grading & Case Details
* **`POST /api/grade/{id}`**:
  Grades a submission. Accepts JSON:
  ```json
  {
    "source": "local",          // "local" to read solutions/<id>/, or "web"
    "code": "...",               // optional source string if source == "web"
    "filename": "student.h"      // target filename
  }
  ```
  Returns full test results:
  - Overall verdict: score (e.g. `100/100`), total time, Cafe Grader string (`[ P P P P - P T P ]`).
  - Per-case breakdown: case number, verdict (`P`, `-`, `T`, `x`, `C`, `M`), execution time, memory used.
* **`GET /api/diff/{id}/{case_num}`**:
  Returns testcase input, expected output, and actual student output for testcase `{case_num}` to render side-by-side comparison.

---

## 6. Frontend UI / UX Specifications

### 6.1 Layout: Persistent Sidebar + Main Workspace
To avoid navigating in and out of different pages, the web app uses a **single-page layout with a persistent problem sidebar**:

* **Design System & Theme**:
  - Use dark mode.
  - **Design Execution Workflow**: Use the `ui-ux-pro-max` skill (located in `.agents/skills/ui-ux-pro-max/`) as the foundation for component hierarchy, accessible contrasts, typography, and layout structure. Afterwards, execute the `unslop` skill (located in `.agents/skills/unslop/`) to audit and refine the interface—eliminating generic AI tropes (such as unnecessary purple gradients, glowing borders, or emoji icons) to ensure a disciplined, tactile, professional developer tool aesthetic.
* **Left Sidebar (Persistent Problem Catalog)**:
  - Displays all 37 problems grouped into 4 collapsible sections:
    1. **11 Nov** (Lists, SplitList, Zuma, Playlist, Shift, List Merge)
    2. **12 Nov** (Same Tree, Leaves Count, Subtree, Unary, BST Split, Imbalance, Best BST)
    3. **DataAlgo (Midterms & Graphs)** (Interesting Events, Ordered Heap, Vector Range, Compressed Vector, Heap Child Swap, List Wrong Prev, Stack of Stack, Count Value, LCA, Truffle, Count Distinct, Queue Block Insert, Dense/Sparse Graph)
    4. **18 Nov & 19 Nov** (Queue Remove Many, Heap Before Node, Tree Leaves Depth, Line Monopoly, Change Data, Furthest Distance, Dungeon, Queue Insert Shuffle, List Zigzag, BST Parity Score)
  - Overall progress / readiness indicator (e.g. solve count and completion metrics).
  - Quick search input and filter tabs: `[All]` / `[Unsolved]`.
  - Each problem item displays:
    - Code name and short description.
    - Solve status badge: 🟢 `100/100`, 🟡 `Attempted`, or ⚪ `Unsolved`.
  - Clicking any problem loads it immediately into the main workspace without a full page reload.

* **Main Workspace**:
  - **URL & State Persistence**:
    - The active problem is tracked via URL route/parameter (e.g., `?problem=<code_name>`) and remembered across page reloads.
    - All student code and submissions are persisted to disk in `solutions/<code_name>/` and in state.
  - **Header Bar**:
    - Problem title, code name, time limit (e.g. 1.0s), and archetype tag.
    - **"Open Statement (PDF)" Button**: Opens `statement.pdf` in a clean new browser tab (Cafe Grader style, allowing native browser zooming, searching, and readability).
    - **"Download Starter (.zip)" Button**: Quick link to original attachment if needed.
  - **Submission Area (Option C)**:
    - **Local Mode (Default)**:
      - Shows synced local path: `solutions/<code_name>/student.h` alongside a **"Copy Path" button** (copies relative path to clipboard with a brief `Copied!` tooltip).
      - Live preview with automatic disk refresh.
      - Action: **"Grade Local Solution"** button.
    - **Web Editor Mode**:
      - Code editor with C++ syntax highlighting and direct file upload option.
      - Action: **"Submit from Browser"** button.

### 6.2 Verdict Bar & Interactive Testcase Popups
* Real-time Cafe Grader verdict visualization:
  ```
  [ P P P P - P P P T P ]   80/100   Total Time: 0.28s
  ```
* **Clickable Testcase Popups**:
  - Clicking on any case in the verdict string opens a modal/popup showing:
    - Testcase Number.
    - Verdict: `Accepted`, `Wrong Answer`, `Time Limit Exceeded`, `Runtime Error`, or `Compile Error`.
    - Exact Execution Time (e.g., `0.02s` vs `0.94s`).
    - Memory usage.
    - If `WA` (`-`): Side-by-side diff comparing **Expected Output** (`.sol`) vs. **Your Output** with highlighted line/character discrepancies and collapsible testcase input (`.in`).
* **Compile Error (`CE`) Callout**:
  - If compilation fails, highlight the specific file, line number, and primary error message in a clean callout box instead of dumping raw, verbose C++ template diagnostics.

---

## 7. Execution Sandbox & Evaluation Engine

### 7.1 Compiler Flags
* Command: `g++ -std=c++17 -O3 -Wall -Wextra -Wno-unused-result -I.`
* Timeout: 10.0 seconds. Failure returns `C` (Compile Error) with compiler diagnostics.

### 7.2 Execution Safeguards
* Time limit: **1.0 second** per testcase.
* On timeout: Send `SIGKILL` immediately.
* Memory limit: Enforced via `resource.RLIMIT_AS` (512MB default).

### 7.3 Output Normalization Rules
Before comparing student output against `.sol`:
1. Normalize line endings: `\r\n` $\rightarrow$ `\n`.
2. Strip trailing whitespace from each line.
3. Strip trailing empty lines.
4. If normalized strings match $\rightarrow$ `P` (Accepted). Otherwise $\rightarrow$ `WA` (`-`).

---

## 8. Definition of Done
The project is complete when:
1. Running `npm run dev` in `frontend` and `uvicorn app.main:app` in `backend` serves the single-page web app.
2. The persistent sidebar lets the user switch between all 37 problems instantly.
3. Selecting a problem auto-scaffolds `solutions/<problem_id>/` with starter files and provides an "Open Statement (PDF)" button.
4. Clicking "Grade" evaluates all testcases and displays the color-coded verdict bar.
5. Clicking any testcase opens the popup with runtime metrics and diff comparison for failed cases.
