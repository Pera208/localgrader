# AGENTS.md: CEDT Local Grader Web App

## 1. Project Overview
`localgrader` is an offline, full-stack local judge and grading web application built for CEDT Data Structures exam preparation. It allows students to solve, test, and debug 37 CEDT problems locally with an experience mimicking the Nattee Cafe Grader (real-time `[ P P P P - P T P ]` verdicts, score cards, and side-by-side diffs).

Refer to [`SPEC.md`](SPEC.md) for detailed UI/API specifications and problem archetypes.

---

## 2. Tech Stack & Directory Structure
* **Frontend**: Next.js (React, Tailwind CSS)
* **Backend**: Python 3.10+ (FastAPI, Uvicorn)
* **Compiler & Sandbox**: `g++ -std=c++17 -O3` on Linux
* **Design Guidelines**: Use dark mode. Build the UI using the `ui-ux-pro-max` skill in `.agents/skills/ui-ux-pro-max/` as the foundational design system, then run `unslop` in `.agents/skills/unslop/` as a finishing pass to eliminate AI slop and ensure clean, high-craft aesthetics.

### Directory Layout
* `backend/` — FastAPI application (grading engine, compiler, runner, testcase evaluator)
* `frontend/` — Next.js application (problem explorer, PDF statement viewer, code submission, live verdict visualizer, diff modal)
* `problems/` — Master dataset of 37 problems (statements, attachments, managers, testcases). **Strictly Read-Only**.
* `solutions/` — Local student code directory (synced with the web app for easy IDE editing).

---

## 3. Essential Commands

### Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```

### Automated Testing
```bash
pytest backend/tests/
```

---

## 4. Key Workflows & Features
1. **Problem Catalog**: Filter and browse all 37 problems grouped by date/topic (11 Nov, 12 Nov, Midterms, Graphs) with solve status tracking.
2. **Dual-Mode Submission (Option C)**:
   * **Local Sync**: Grade directly from `solutions/<code_name>/` so students can write code in their favorite IDE.
   * **Web Submission**: Paste code into an in-browser editor or upload files directly.
3. **Real-Time Grading & Feedback**:
   * Animated Cafe Grader verdicts (`P`, `-`, `T`, `x`, `C`, `M`) streamed or polled.
   * Execution time and memory metrics per testcase.
4. **Visual Diff Viewer**: Interactive side-by-side comparison modal for failed testcases (`WA`).
5. **Statement Viewer**: Embedded viewer for `statement.pdf` within the problem workspace.

---

## 5. Strict Guardrails (What NOT to Touch)
* **`problems/` is Ground Truth**: All 444 testcases, attachments, statements, and `problems_index.json` are frozen and verified. **Never** modify, regenerate, or delete files in `problems/`.
* **Clean Build Isolation**: Stage student compilation in a temporary or gitignored `.build/` workspace.

---

## 6. Critical Domain Gotchas
* **Manager Overlay Priority**: Files in `problems/<id>/managers/` (e.g. `main_grader.cpp`) MUST take precedence over files in `problems/<id>/attachment/`.
* **Header Aliasing**: Several problem drivers include `"student.h"` while the attachment originally used custom names (`replace.h`, `shift.h`, `densegraph.h`, `sparsegraph.h`). Always alias or link the student file to both names in the build directory.
* **Process Sandboxing**: Always enforce a 1.0s timeout with `SIGKILL` cleanup to prevent runaway student loops from hanging the server.
* **Output Normalization**: Normalize `\r\n` to `\n`, strip trailing line whitespace, and strip trailing empty lines before diffing.

---

## 7. Definition of Done
The project is complete when:
1. `http://localhost:3000` lets users browse all 37 problems and view their PDF statements.
2. Students can submit code (via local folder or browser editor) and receive color-coded Cafe Grader verdicts with scores (e.g., `100/100`).
3. Clicking on any failed testcase opens a clear side-by-side diff of expected vs. actual output.
