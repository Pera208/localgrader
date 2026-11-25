#!/usr/bin/env python3
"""
Sandboxed testcase runner for CEDT Local Grader.
Supports both single-case CLI mode and --batch NDJSON streaming mode (1 Python
process per grade run), enforcing wall timeout (SIGKILL process group), RLIMIT_AS
memory cap, RLIMIT_FSIZE output cap, and exact per-child peak RSS via os.wait4().
"""
import json
import os
import resource
import signal
import subprocess
import sys
import tempfile
import threading
import time
from typing import Any, Dict, Optional

MAX_STDOUT_BYTES = 16 * 1024 * 1024
MAX_STDERR_BYTES = 64 * 1024
MAX_FSIZE_BYTES = 32 * 1024 * 1024

_active_child_lock = threading.Lock()
_active_child_pid: Optional[int] = None


def _read_capped_file(path: str, max_bytes: int) -> bytes:
    try:
        with open(path, "rb") as f:
            return f.read(max_bytes)
    except OSError:
        return b""


def _kill_process_group(pid: int) -> None:
    try:
        os.killpg(pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError, OSError):
        try:
            os.kill(pid, signal.SIGKILL)
        except OSError:
            pass


def _handle_terminate(signum: int, _frame: Any) -> None:
    with _active_child_lock:
        pid = _active_child_pid
    if pid is not None:
        _kill_process_group(pid)
    os._exit(128 + signum)


signal.signal(signal.SIGTERM, _handle_terminate)
signal.signal(signal.SIGINT, _handle_terminate)


def run_single_case(
    exe_path: str,
    input_path: str,
    timeout_sec: float,
    mem_limit_mb: int,
    work_dir: Optional[str] = None,
) -> Dict[str, Any]:
    global _active_child_pid
    mem_bytes = mem_limit_mb * 1024 * 1024

    def set_limits() -> None:
        os.setsid()
        try:
            resource.setrlimit(resource.RLIMIT_AS, (mem_bytes, mem_bytes))
        except (ValueError, OSError):
            pass
        try:
            cpu_limit = max(2, int(timeout_sec) + 1)
            resource.setrlimit(resource.RLIMIT_CPU, (cpu_limit, cpu_limit))
        except (ValueError, OSError):
            pass
        try:
            resource.setrlimit(resource.RLIMIT_FSIZE, (MAX_FSIZE_BYTES, MAX_FSIZE_BYTES))
        except (ValueError, OSError):
            pass

    tmp_dir = work_dir if work_dir and os.path.isdir(work_dir) else None
    out_fd, out_path = tempfile.mkstemp(prefix="case_out_", dir=tmp_dir)
    err_fd, err_path = tempfile.mkstemp(prefix="case_err_", dir=tmp_dir)

    timed_out = False
    wait_status = 0
    peak_kb = 0
    start = time.perf_counter()

    try:
        with open(input_path, "rb") as fin, os.fdopen(out_fd, "wb") as fout, os.fdopen(
            err_fd, "wb"
        ) as ferr:
            proc = subprocess.Popen(
                [exe_path],
                stdin=fin,
                stdout=fout,
                stderr=ferr,
                preexec_fn=set_limits,
            )
            pid = proc.pid
            with _active_child_lock:
                _active_child_pid = pid

            state_lock = threading.Lock()
            finished = False

            def watchdog() -> None:
                nonlocal timed_out
                with state_lock:
                    if finished:
                        return
                    timed_out = True
                    # Child is guaranteed unreaped until waitid(WNOWAIT) returns and lock is taken
                    _kill_process_group(pid)

            timer = threading.Timer(timeout_sec, watchdog)
            timer.daemon = True
            timer.start()

            try:
                # Wait without reaping so PID cannot be recycled while watchdog might still run
                if hasattr(os, "waitid") and hasattr(os, "WNOWAIT"):
                    while True:
                        try:
                            os.waitid(os.P_PID, pid, os.WEXITED | os.WNOWAIT)
                            break
                        except InterruptedError:
                            continue

                with state_lock:
                    finished = True
                timer.cancel()

                # Reap any lingering grandchildren in the session before reaping the leader
                _kill_process_group(pid)

                # Reap child and read exact per-child resource usage (no cumulative RUSAGE_CHILDREN bleed)
                while True:
                    try:
                        _, wait_status, rusage = os.wait4(pid, 0)
                        break
                    except InterruptedError:
                        continue

                if sys.platform == "darwin":
                    peak_kb = int(rusage.ru_maxrss // 1024)
                else:
                    peak_kb = int(rusage.ru_maxrss)

                if os.WIFEXITED(wait_status):
                    proc.returncode = os.WEXITSTATUS(wait_status)
                elif os.WIFSIGNALED(wait_status):
                    proc.returncode = -os.WTERMSIG(wait_status)
                else:
                    proc.returncode = -1
            except Exception:
                with state_lock:
                    finished = True
                timer.cancel()
                _kill_process_group(pid)
                try:
                    proc.wait(timeout=1.0)
                except Exception:
                    pass
                raise
            finally:
                with _active_child_lock:
                    if _active_child_pid == pid:
                        _active_child_pid = None

        elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
        stdout_bytes = _read_capped_file(out_path, MAX_STDOUT_BYTES)
        stderr_bytes = _read_capped_file(err_path, MAX_STDERR_BYTES)
    finally:
        for p in (out_path, err_path):
            try:
                os.unlink(p)
            except OSError:
                pass

    stdout_str = stdout_bytes.decode("utf-8", errors="replace")
    stderr_str = stderr_bytes.decode("utf-8", errors="replace")

    if timed_out:
        status = "TLE"
        sig: Optional[int] = signal.SIGKILL
        rc: Optional[int] = None
    elif os.WIFSIGNALED(wait_status):
        sig = os.WTERMSIG(wait_status)
        rc = -sig
        if sig == signal.SIGXCPU:
            status = "TLE"
        elif sig == signal.SIGXFSZ:
            status = "RE"
            if not stderr_str:
                stderr_str = "Output limit exceeded (>32 MB)"
        elif "std::bad_alloc" in stderr_str or (
            sig == signal.SIGABRT and peak_kb >= mem_limit_mb * 900
        ):
            status = "MLE"
        else:
            status = "RE"
    elif os.WIFEXITED(wait_status) and os.WEXITSTATUS(wait_status) != 0:
        sig = None
        rc = os.WEXITSTATUS(wait_status)
        if "std::bad_alloc" in stderr_str:
            status = "MLE"
        else:
            status = "RE"
    else:
        status = "OK"
        sig = None
        rc = 0

    return {
        "status": status,
        "exit_code": rc,
        "signal": sig,
        "time_ms": elapsed_ms,
        "memory_kb": peak_kb,
        "stdout": stdout_str,
        "stderr": stderr_str,
    }


def run_batch(args: list[str]) -> None:
    if len(args) < 4:
        sys.stdout.write(
            json.dumps({"error": "Invalid batch runner args"}) + "\n"
        )
        sys.stdout.flush()
        sys.exit(1)

    exe_path = args[0]
    timeout_sec = float(args[1])
    mem_limit_mb = int(args[2])
    work_dir = args[3]

    raw_stdin = sys.stdin.read()
    payload = json.loads(raw_stdin) if raw_stdin.strip() else {}
    cases = payload.get("cases", [])

    for item in cases:
        case_num = item["caseNum"]
        input_path = item["inputPath"]
        try:
            res = run_single_case(
                exe_path, input_path, timeout_sec, mem_limit_mb, work_dir
            )
        except Exception as exc:
            res = {
                "status": "RE",
                "exit_code": None,
                "signal": None,
                "time_ms": 0.0,
                "memory_kb": 0,
                "stdout": "",
                "stderr": str(exc),
            }
        res["case_num"] = case_num
        sys.stdout.write(json.dumps(res) + "\n")
        sys.stdout.flush()


def main() -> None:
    if len(sys.argv) >= 2 and sys.argv[1] == "--batch":
        run_batch(sys.argv[2:])
        return

    if len(sys.argv) < 5:
        print(json.dumps({"status": "RE", "error": "Invalid runner args"}))
        sys.exit(1)

    exe_path = sys.argv[1]
    input_path = sys.argv[2]
    timeout_sec = float(sys.argv[3])
    mem_limit_mb = int(sys.argv[4])
    work_dir = sys.argv[5] if len(sys.argv) >= 6 else None

    result = run_single_case(exe_path, input_path, timeout_sec, mem_limit_mb, work_dir)
    sys.stdout.write(json.dumps(result))
    sys.stdout.flush()


if __name__ == "__main__":
    main()
