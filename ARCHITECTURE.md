# ARCHITECTURE.md: CEDT Local Grader Architecture

## 1. System Overview

The CEDT Local Grader is architected as a lightweight, modular Python application with clear separation of concerns:

```
┌────────────────────────────────────────────────────────┐
│                      CLI Interface                     │
│    (argparse / click / rich terminal UI components)     │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│                   Problem Registry                     │
│  - Discovery from problems/ & problems_index.json      │
│  - Archetype classification & asset mapping            │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│                  Workspace Manager                     │
│  - Student source staging (solutions/ or in-place)     │
│  - Header & manager overlay into .build/ sandbox       │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│                  Compilation Engine                    │
│  - g++ invocation with optimization flags (-O3)        │
│  - Diagnostic log capture & error categorization       │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│                    Execution Runner                    │
│  - Process execution with stdin/stdout piping          │
│  - Resource limits (RLIMIT_AS, RLIMIT_CPU) & timeouts  │
│  - High-precision monotonic timer & exit code trap     │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│                     Verdict Engine                     │
│  - Output normalization & token/line diffing           │
│  - Score calculation & verdict mapping (P, -, T, x, C) │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│                   Reporter & UI Engine                 │
│  - Cafe-Grader style verdict bar: [ P P P - P T P ]    │
│  - Rich side-by-side diffs & timing breakdown          │
└────────────────────────────────────────────────────────┘
```

---

## 2. File & Module Structure

```
localgrader/
├── grader.py                  # Entrypoint executable script
├── localgrader/               # Core Python package
│   ├── __init__.py
│   ├── cli.py                 # Argument parsing and command handlers
│   ├── models.py              # Data classes (Problem, Testcase, Verdict, RunResult)
│   ├── registry.py            # Problem registry and metadata parser
│   ├── workspace.py           # Student code resolution & build tree preparation
│   ├── compiler.py            # g++ build orchestrator & error parser
│   ├── runner.py              # Subprocess execution, sandboxing, timing
│   ├── evaluator.py           # Output diffing and verdict assignment
│   ├── ui.py                  # Rich console rendering, tables, diffs, verdict bars
│   └── extractor.py           # Statement PDF sample testcase parser
├── problems/                  # Asset directory (37 problems)
│   ├── problems_index.json
│   ├── README.md
│   └── <problem_code>/
│       ├── statement.pdf
│       ├── metadata.json
│       ├── attachment/
│       ├── managers/
│       └── testcases/
├── solutions/                 # Default directory for student code
│   └── <problem_code>/
│       ├── student.h          (or solution.cpp / reorder.cpp)
└── .build/                    # Ephemeral build directory (gitignored)
```

---

## 3. Compilation & Build Overlay Strategy

CEDT problems require different build mechanics depending on whether `managers/` exist:

### Strategy Matrix

```
Case 1: STUDENT_HEADER with managers/
  Source files copied to .build/<problem>/:
    1. Base collection files from attachment/ (e.g., list.h, vector.h)
    2. Overwrite with files from managers/ (e.g., main_grader.cpp, map_bst.h)
    3. Student file student.h (or alias: replace.h, densegraph.h)
  Compile target: The manager driver (e.g., g++ -std=c++17 -O3 main_grader.cpp -I. -o solution.out)

Case 2: STUDENT_HEADER without managers/
  Source files copied to .build/<problem>/:
    1. All files from attachment/ (main.cpp, headers)
    2. Student file student.h
  Compile target: attachment/main.cpp

Case 3: STANDALONE_CPP
  Source files copied to .build/<problem>/:
    1. Student file <problem>.cpp (or solution.cpp)
  Compile target: g++ -std=c++17 -O3 solution.cpp -o solution.out

Case 4: SINGLE_FILE (ds04_playlist, ds04_best_bst)
  Source files copied to .build/<problem>/:
    1. Student-modified file (reorder.cpp or best_bst.cpp)
  Compile target: g++ -std=c++17 -O3 reorder.cpp -o solution.out
```

### Header Aliasing Rule
When compiling `d58_q3_list_replace`, `d57_q1_dense`, `d57_q1_sparse`, `d57_q3_shift`:
- If driver includes `"replace.h"`, create symlink/copy `replace.h` -> `student.h`.
- If driver includes `"student.h"`, create symlink/copy `student.h` -> `replace.h`.
This guarantees build success regardless of student naming choice.

---

## 4. Execution Sandbox & Isolation Details

1. **Child Process Invocation**:
   ```python
   subprocess.Popen(
       [binary_path],
       stdin=subprocess.PIPE,
       stdout=subprocess.PIPE,
       stderr=subprocess.PIPE,
       preexec_fn=sandbox_limits
   )
   ```
2. **Resource Limits (`preexec_fn`)**:
   ```python
   def sandbox_limits():
       # Limit virtual memory to 512 MB
       resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024, 512 * 1024 * 1024))
       # Limit core dump file size to 0
       resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
   ```
3. **Execution Timing**:
   - High-resolution wall-clock timer: `time.perf_counter()`.
   - Timeout enforcement with immediate process kill (`proc.kill()`) on timeout expiration.

---

## 5. Diff & Evaluation Engine

- **Whitespace Normalization Algorithm**:
  ```python
  def normalize_output(text: str) -> list[str]:
      lines = text.replace('\r\n', '\n').split('\n')
      lines = [line.rstrip() for line in lines]
      while lines and lines[-1] == '':
          lines.pop()
      return lines
  ```
- **Comparison Modes**:
  1. *Line-by-Line Token Match*: Default for competitive programming problems.
  2. *Float-tolerant Match*: If expected values are real numbers, parse floats with $\epsilon = 10^{-6}$.
- **Diff Display**:
  - For passing cases: Green `P`.
  - For failing cases (`-`): Rich side-by-side diff highlighting exact mismatched tokens/lines.
