# AGENTS.md: CEDT Local Grader Web App

## 1. Project Overview
`localgrader` is an offline, full-stack local judge and grading web application built for CEDT Data Structures exam preparation. It allows students to solve, test, and debug 109 CEDT problems locally with an experience mimicking the Nattee Cafe Grader (real-time `[ P P P P - P T P ]` verdicts, score cards, and side-by-side diffs).

---

## 2. Tech Stack & Directory Structure
* **Frontend**: React 19, Vite, Tailwind CSS, Lucide icons, Monaco editor, PDF.js
* **Backend**: Node.js, Express, TypeScript, tsx / Vitest
* **Compiler & Sandbox**: `g++ -std=c++17 -O2` on Linux (per-grade batch runner, source-hash binary cache, process isolation with timeout and SIGKILL)
* **Design Guidelines**: Dark mode first, high-craft matte aesthetic (see `DESIGN.md`), avoiding generic AI slop.

### Directory Layout
* `server.ts` & `server/` — Express backend (grading engine, compiler, testcase runner, diff calculator, official grader sync)
* `src/` — React application (problem explorer, PDF statement viewer, in-browser editor, live verdict visualizer, diff modal)
* `problems/` — Master dataset of 109 problems (statements, attachments, managers, and `testcases.zip`).
* `solutions/` — Local student code directory (synced with the web app for easy local IDE editing).

---

## 3. Testcase Storage & Web IDE Protection Architecture

### The Problem
Contest problems have massive inputs (e.g. $N=100,000$ operations across 20 testcases, resulting in 400,000+ lines per file and over 14,000,000 lines total). Storing these as raw text in Git causes web-based IDEs (like Google AI Studio Build Mode, GitHub web editor) to completely freeze and crash due to memory exhaustion while computing diffs or indexing files.

### The Solution: Compressed Binary Archives (`testcases.zip`)
1. **Per-Problem Archives**: Every problem stores its testcase inputs (`.in`) and expected outputs (`.sol`) in `problems/<problem_id>/testcases.zip`.
2. **Git Tracking Policy**:
   * `problems/**/testcases/` is strictly **gitignored**. Raw testcase text files are NEVER committed to Git.
   * `problems/<problem_id>/testcases.zip` is tracked by Git (binary files, each problem typically < 1MB, largest is ~34MB, well under GitHub's 100MB limit).
3. **Lazy Extraction to OS Temp & Catalog Inspection**:
   * `server/testcases.ts` reads testcase listings directly from each `testcases.zip` Central Directory in pure Node.js (zero boot-time unzipping).
   * When a problem is opened, graded, or diffed, `warmupProblemTestcases` / `ensureProblemTestcases` lazily unpacks `testcases.zip` into the OS temp cache (`/tmp/cedt-localgrader-testcases/`), keeping raw `.in`/`.sol` files out of the workspace.
   * On startup, `cleanupLegacyWorkspaceTestcases` safely removes any stale `problems/<id>/testcases/` directories when a valid `testcases.zip` exists alongside them.
4. **Contest-Scale Inputs Preserved**:
   * Testcase data is NEVER downscaled or truncated. Full $N$ is retained so $O(N^2)$ algorithms properly receive Time Limit Exceeded (`T`) verdicts against $O(N \log N)$ expected solutions.

---

## 4. Essential Commands

### Development Server (Unified Frontend + Backend)
```bash
npm install
npm run dev
```
Starts Express API on `http://localhost:3000` (serving API endpoints and proxying/serving Vite frontend).

### Running Tests
```bash
npm test
```

### Type Checking & Build
```bash
npm run lint    # runs tsc --noEmit
npm run build   # builds Vite frontend bundle
```

---

## 5. Key Workflows & Features
1. **Problem Catalog (109 Problems)**: Filter and browse all 109 problems grouped by section/topic (Intro, Vector, Stack/Queue, Map/Set, Priority Queue, Midterms, Brute Force, Divide & Conquer, Dynamic Programming, Graphs, Finals) with difficulty ratings (1–5) and solve status tracking.
2. **Dual-Mode Submission**:
   * **Local Sync**: Grade directly from `solutions/<code_name>/` so students can write code in their favorite IDE (VS Code, Neovim, CLion).
   * **Web Submission**: Paste code into the Monaco web editor or upload files directly.
3. **Real-Time Grading & Feedback**:
   * Animated Cafe Grader verdicts (`P`, `-`, `T`, `x`, `C`, `M`) streamed or polled.
   * Execution time and memory metrics per testcase.
4. **Visual Diff Viewer**: Interactive side-by-side comparison modal for failed testcases (`WA`).
5. **Statement Viewer**: Embedded viewer for `statement.pdf` within the problem workspace.
6. **Official Grader Sync**: One-click sync to push verified local solutions to Nattee Cafe Grader (`cedt-grader.nattee.net`).
7. **Mock Test Disambiguation**: Problems named `69_DS*` (`69_DS1`, `69_DS2`, `69_DS3`, `69_DS4`, `69_DSWARM`) are **mock tests** and are **not** on the Nattee Cafe Grader — the official grader has no such codes or IDs. They live on the separate Data Algo Atlas site (`https://drasogo.github.io/2110328-DATA-ALGO/`).

---

## 6. Strict Guardrails
* **`problems/` is Ground Truth**: Problem statements, attachments, managers, and `testcases.zip` are frozen and verified.
* **Do NOT track raw testcase text**: Keep `problems/**/testcases/` in `.gitignore`.
* **Clean Build Isolation**: Student compilation is staged in OS temp (`/tmp/cedt-localgrader-build/` and `/tmp/cedt-localgrader-bin/` source-hash cache) outside the git workspace.
* **Manager Overlay Priority**: Files in `problems/<id>/managers/` (e.g. `main_grader.cpp`) MUST take precedence over files in `problems/<id>/attachment/`.
* **Header Aliasing**: Several problem drivers include `"student.h"` while the attachment originally used custom names (`replace.h`, `shift.h`, `densegraph.h`, `sparsegraph.h`). The build system automatically aliases or links the student file to both names in the build directory.
* **Process Sandboxing**: Always enforce timeout (1.0s default, or problem-specific) with `SIGKILL` cleanup to prevent runaway student loops from hanging the server.
* **Output Normalization**: Normalize `\r\n` to `\n`, strip trailing whitespace and trailing newlines before diffing.
