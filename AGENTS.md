# AGENTS.md: Multi-Agent Handoff & Implementation Guide

This document is the execution guide for the larger model / autonomous agent team tasked with building the CEDT Local Grader.

---

## 1. High-Level Mission

Build, test, and polish the `localgrader` CLI tool according to [`SPEC.md`](SPEC.md) and [`ARCHITECTURE.md`](ARCHITECTURE.md). When complete, a student should be able to type:
```bash
./grader test d58_q3_list_replace
```
and see an instant, beautiful, cafe-grader style verdict:
```
[ P P P P P P P P P P ] 100/100 (0.18s) - Accepted
```

---

## 2. Agent Team Roles & Ownership

If running in a multi-agent swarm or delegating across subagents, assign responsibilities as follows:

| Agent Role | Primary Focus | Key Deliverables |
|---|---|---|
| **Architect / Lead Agent** | Coordination, file layout, end-to-end integration | `grader.py`, `localgrader/__init__.py`, integration testing |
| **Compiler & Runner Agent** | Build pipeline, header overlays, sandboxing | `compiler.py`, `runner.py`, `workspace.py` |
| **Evaluator & Diff Agent** | Output normalization, verdicts, diffing | `evaluator.py`, `models.py` |
| **UI & CLI Agent** | Rich terminal formatting, tables, commands | `cli.py`, `ui.py` |
| **Testcase Extractor Agent** | Statement PDF parsing for restricted problems | `extractor.py`, populating `testcases/` for 16 problems |
| **QA & Verification Agent** | Test suite, edge case validation, stress tests | `tests/test_grader.py`, dummy tests for AC/WA/TLE/RTE/CE |

---

## 3. Phased Implementation Roadmap

### Phase 1: Core Foundation & Models (Target: Day 1)
- [ ] Implement `localgrader/models.py`:
  - `ProblemType` (Enum: `STUDENT_HEADER`, `STANDALONE_CPP`, `SINGLE_FILE`)
  - `Verdict` (Enum: `AC`, `WA`, `TLE`, `RTE`, `MLE`, `CE`)
  - `Problem` dataclass
  - `TestResult` dataclass
  - `SummaryResult` dataclass
- [ ] Implement `localgrader/registry.py`:
  - Scan `problems/` directory.
  - Read `problems_index.json` and individual `metadata.json`.
  - Cache problem definitions.
- [ ] Verify discovery with a unit test: All 37 problems correctly loaded and typed.

### Phase 2: Compiler & Execution Sandbox (Target: Day 1-2)
- [ ] Implement `localgrader/workspace.py`:
  - Stage build workspace in `.build/<problem_code>/`.
  - Handle `managers/` priority over `attachment/`.
  - Implement automatic header aliasing (`replace.h` <-> `student.h`, `densegraph.h` <-> `student.h`, `sparsegraph.h` <-> `student.h`, `shift.h` <-> `student.h`).
- [ ] Implement `localgrader/compiler.py`:
  - Invokes `g++ -std=c++17 -O3 ...`.
  - Captures `stdout` / `stderr`.
  - Returns binary path or CE with formatted error log.
- [ ] Implement `localgrader/runner.py`:
  - Subprocess execution with `stdin` pipe from `.in` file.
  - Enforce timeout (default 1.0s, configurable) with `SIGKILL`.
  - Memory limit via `resource.RLIMIT_AS`.
  - Time elapsed recording with nanosecond precision.

### Phase 3: Diff Engine & Verdict Assignment (Target: Day 2)
- [ ] Implement `localgrader/evaluator.py`:
  - Output normalizer (strips trailing whitespace, strips empty lines, converts CRLF -> LF).
  - Verdict assignment logic:
    - Exit code != 0 -> `RTE` (Runtime Error)
    - Timeout -> `TLE` (Time Limit Exceeded)
    - Output match -> `AC` (`P`)
    - Output mismatch -> `WA` (`-`)
  - Side-by-side diff generator highlighting token differences.

### Phase 4: Rich Terminal UI & CLI Commands (Target: Day 2-3)
- [ ] Implement `localgrader/ui.py`:
  - Colored verdict string: `[ P P P P - P P P T P ]`.
  - Summary table for `grader list`.
  - Detailed diff viewer using `rich.columns` / `rich.syntax`.
  - Problem info view (`grader view <code_name>`).
- [ ] Implement `localgrader/cli.py` & `grader.py`:
  - `grader list`: list all problems with solve status.
  - `grader init <code_name>`: scaffold working solution file in `solutions/<code_name>/`.
  - `grader test <code_name> [--case N] [--debug] [-O0]`: run test suite.
  - `grader run <code_name>`: run binary with interactive stdin.
  - `grader diff <code_name> <case_num>`: inspect failing diff.
  - `grader add-case <code_name>`: append custom input/output.

### Phase 5: Testcase Extraction for Restricted Problems (Target: Day 3)
- [ ] Implement `localgrader/extractor.py`:
  - For the 16 problems where grader testcases were restricted on the web, parse the sample inputs and sample outputs from `statement.pdf`.
  - Write parsed samples into `problems/<code_name>/testcases/sample_1.in`, `sample_1.sol`, etc.
  - Allow `grader test` to evaluate against these sample cases if no official testcases exist.

### Phase 6: QA, Verification & Polish (Target: Day 3-4)
- [ ] Create synthetic test cases in `tests/`:
  - Valid solution -> Verify all `P`.
  - Wrong output solution -> Verify `-` with diff.
  - Infinite loop `while(true)` -> Verify `T` (TLE within 1.0s).
  - Segfault `*(int*)0 = 0` -> Verify `x` (RTE).
  - Invalid C++ syntax -> Verify `C` (CE).
- [ ] Test real problems from each group:
  - Header problem with manager: `d58_q3_list_replace`
  - Header problem without manager: `d61_q2_splitlist`
  - Standalone CPP: `d57_q3_zuma`
  - Single-file: `ds04_playlist`
- [ ] Add executable permissions: `chmod +x grader.py && ln -s grader.py grader`.
- [ ] Git commit and push to remote repository.

---

## 4. Critical Edge Cases & Implementation Traps

1. **Manager Overlay Priority**:
   - Cafe Grader drivers in `managers/` MUST take precedence over `attachment/`. For example, in `d58_q3_list_replace`, `managers/main_grader.cpp` must be used, NOT `attachment/main.cpp`.
2. **Missing `student.h` vs Custom Header Name**:
   - In `d58_q3_list_replace`, the attachment has `replace.h`, but `main_grader.cpp` includes `student.h`. Always symlink or duplicate the student file to both `student.h` and the original header name.
3. **Mac Artifacts (`__MACOSX`)**:
   - Do NOT include `__MACOSX` or `.DS_Store` files in build include directories.
4. **Buffered Output on TLE / Crash**:
   - Programs that crash may not flush stdout before dying. Handle empty or partial stdout gracefully when exit status is non-zero.
5. **Fast I/O in C++**:
   - Many CEDT problems expect high volumes of input ($10^5$ items). Ensure testcase runner does not buffer in a way that blocks high-throughput pipes.
6. **Time Limit Precision**:
   - Process startup overhead (loading libc, process fork) can add 10-30ms in Python `subprocess`. Make sure wall-clock time limit has reasonable grace padding for process spawn, or use monotonic CPU clock where possible.
