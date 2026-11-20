# SPEC.md: CEDT Local Grader Specification

## 1. Objective

Provide a robust, zero-friction, terminal-based local grader for Chulalongkorn University's CEDT Data Structures course (`dataalgo`). The tool allows students to code, compile, run, test, and debug their solutions locally against official test cases, with instant feedback matching the online Cafe Grader system before submission.

---

## 2. Core Functional Requirements

### 2.1 Problem Registry & Discovery
- Automatically index all 37 problems located in the `problems/` directory.
- Parse `metadata.json` and problem directory layout (`statement.pdf`, `attachment/`, `managers/`, `testcases/`).
- Classify each problem into one of 3 archetypes:
  1. `STUDENT_HEADER`: The student implements a data structure header (`student.h`, or aliased e.g. `replace.h`, `shift.h`, `densegraph.h`, `sparsegraph.h`). A driver `main.cpp` (from `managers/` or `attachment/`) compiles against it.
  2. `STANDALONE_CPP`: The student writes a full standalone C++ program (`<problem_name>.cpp` or `solution.cpp`) containing `int main()`.
  3. `SINGLE_FILE_MOD`: The student modifies an existing complete C++ file (`reorder.cpp`, `best_bst.cpp`).

### 2.2 Student Workspace & Code Isolation
- Maintain clean separation between original problem assets (`problems/`) and student code:
  - Working directory option A: `workspace/<problem_code>/`
  - Working directory option B: In-place editing inside `problems/<problem_code>/solution/` or direct file editing.
  - Recommended default: `solutions/<problem_code>/` or in-place template scaffolding with `grader init <problem_code>`.
- Compilation must occur in an isolated build cache or temporary directory (e.g. `.build/<problem_code>/`) to prevent object files and binaries from polluting the source tree.

### 2.3 Compilation Engine
- **Compiler**: `g++` (minimum C++17 support).
- **Default Flags**:
  - Optimization: `-O3` (matches grader production evaluation) or `-O2`.
  - Standard: `-std=c++17`.
  - Diagnostics: `-Wall -Wextra -Wno-unused-result`.
  - Include search path: `-I.` pointing to the directory containing collection headers (`list.h`, `vector.h`, `map_bst.h`, etc.).
- **Manager File Overlay**:
  - If a problem contains `managers/`, manager files take precedence over `attachment/` files during compilation.
  - Specifically, if `managers/main_grader.cpp` or `managers/main.cpp` exists, it replaces `attachment/main.cpp`.
  - If `managers/map_bst.h` exists, it replaces `attachment/map_bst.h`.
- **Header Aliasing**:
  - Handle problems where the attachment references `replace.h` or `densegraph.h` while the manager driver references `student.h`. The compiler engine must ensure both names resolve to the student's implementation (e.g. symlink or duplicate copy).
- **Compilation Timeout**: Hard limit of 10.0 seconds. Failure produces `CE` (Compile Error) with compiler diagnostics.

### 2.4 Execution & Sandbox Engine
- Execute the compiled binary for each testcase (`<n>.in`) via standard input piping.
- **Limits**:
  - Time Limit: Default 1.0 second per test case (configurable via problem metadata or CLI flag `--timeout`).
  - Memory Limit: Default 256MB / 512MB (enforced via `resource.setrlimit(resource.RLIMIT_AS, ...)` on Linux where supported).
- **Process Supervision**:
  - High-precision monotonic timer (`time.perf_counter_ns()`).
  - Immediate `SIGKILL` on timeout to prevent lingering background loops.
  - Catch crash signals (SIGSEGV, SIGABRT, SIGFPE, SIGBUS).

### 2.5 Verdict & Evaluation Matrix

Matches Cafe Grader verdict notation:

| Verdict | Symbol | Full Name | Description |
|:---:|:---:|---|---|
| **AC** | `P` | Accepted | Output strictly matches expected output (whitespace-normalized). |
| **WA** | `-` | Wrong Answer | Output differs from expected solution. |
| **TLE** | `T` | Time Limit Exceeded | Execution exceeded time limit (e.g. > 1.0s). |
| **RTE** | `x` | Runtime Error | Non-zero exit status, segmentation fault, or uncaught exception. |
| **MLE** | `M` | Memory Limit Exceeded | Memory consumption exceeded limit. |
| **CE** | `C` | Compile Error | Compilation failed. |

#### Output Diffing Rules:
- Strip trailing whitespace on each line.
- Strip trailing empty lines.
- Normalize Windows CRLF (`\r\n`) to Unix LF (`\n`).
- Floating point comparison option (if applicable, with epsilon $10^{-6}$).

### 2.6 CLI Commands & UX

Commands provided by `grader` (or `python3 grader.py`):

1. **`grader list`**:
   - Display a colorful table of all 37 problems, their category (11 Nov, 12 Nov, Midterm, 18/19 Nov), submission type, testcase count, and local solve status.
2. **`grader init <problem_code>`**:
   - Initialize the starter template for the student to start coding.
   - For `STUDENT_HEADER`: creates starter `student.h`.
   - For `STANDALONE_CPP`: creates starter template `solution.cpp` with standard I/O boilerplate.
   - For `SINGLE_FILE`: copies `reorder.cpp` / `best_bst.cpp` ready to edit.
3. **`grader test <problem_code> [options]`**:
   - Compile and evaluate against all test cases.
   - Display Cafe-Grader style verdict row: `[ P P P P - P P P T P ] 80/100 (0.42s)`.
   - Options:
     - `--case <num>`: Run only a single testcase.
     - `--debug`: Print stdout/stderr and detailed side-by-side diff on failure.
     - `--timeout <float>`: Override default timeout.
     - `-O0` / `-O3`: Toggle compiler optimization.
4. **`grader run <problem_code>`**:
   - Compile and run interactively with manual terminal input (`stdin`).
5. **`grader view <problem_code>`**:
   - Display problem title, constraints, time limit, and path to `statement.pdf`.
6. **`grader diff <problem_code> <case_num>`**:
   - Show side-by-side character/token diff between actual output and expected `.sol`.
7. **`grader add-case <problem_code>`**:
   - Interactively add or paste a custom test case.

---

## 3. Non-Functional Requirements

- **Zero Heavy Dependencies**: Pure Python 3 (3.8+) standard library + `rich` for UI. No Docker or heavy VMs required.
- **Speed**: Running 20 testcases should complete in < 2 seconds for passing solutions.
- **Cross-Problem Consistency**: Must work transparently across all 37 problems without requiring custom bash scripts per problem.
- **Portability**: Native Linux environment (matching student laptop and Ubuntu grader runtime).
