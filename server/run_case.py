#!/usr/bin/env python3
"""
Sandboxed testcase runner for CEDT Local Grader.
Enforces 1.0s wall timeout (SIGKILL process group) and RLIMIT_AS memory cap (512MB),
returning JSON with exact execution time (ms), peak RSS (KB), and stdout/stderr.
"""
import json
import os
import resource
import signal
import subprocess
import sys
import time

MAX_STDOUT_BYTES = 16 * 1024 * 1024
MAX_STDERR_BYTES = 64 * 1024


def main() -> None:
    if len(sys.argv) < 5:
        print(json.dumps({"status": "RE", "error": "Invalid runner args"}))
        sys.exit(1)

    exe_path = sys.argv[1]
    input_path = sys.argv[2]
    timeout_sec = float(sys.argv[3])
    mem_limit_mb = int(sys.argv[4])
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

    usage_before = resource.getrusage(resource.RUSAGE_CHILDREN)
    start = time.perf_counter()

    with open(input_path, "rb") as fin:
        proc = subprocess.Popen(
            [exe_path],
            stdin=fin,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            preexec_fn=set_limits,
        )

        timed_out = False
        try:
            stdout_bytes, stderr_bytes = proc.communicate(timeout=timeout_sec)
        except subprocess.TimeoutExpired:
            timed_out = True
            try:
                os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
            except ProcessLookupError:
                pass
            except OSError:
                try:
                    proc.kill()
                except OSError:
                    pass
            try:
                stdout_bytes, stderr_bytes = proc.communicate(timeout=1.0)
            except Exception:
                stdout_bytes, stderr_bytes = b"", b""

    elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
    usage_after = resource.getrusage(resource.RUSAGE_CHILDREN)
    # On Linux ru_maxrss is in kilobytes (note: RUSAGE_CHILDREN reports max over all children of this short-lived process)
    peak_kb = int(max(usage_after.ru_maxrss, usage_before.ru_maxrss))

    stdout_str = stdout_bytes[:MAX_STDOUT_BYTES].decode("utf-8", errors="replace")
    stderr_str = stderr_bytes[:MAX_STDERR_BYTES].decode("utf-8", errors="replace")

    if timed_out:
        status = "TLE"
        sig = signal.SIGKILL
        rc = None
    elif proc.returncode < 0:
        sig = -proc.returncode
        rc = proc.returncode
        # Detect memory limit exceeded (bad_alloc abort or SIGSEGV near limit)
        if "std::bad_alloc" in stderr_str or (sig == signal.SIGABRT and peak_kb >= mem_limit_mb * 900):
            status = "MLE"
        else:
            status = "RE"
    elif proc.returncode != 0:
        sig = None
        rc = proc.returncode
        if "std::bad_alloc" in stderr_str:
            status = "MLE"
        else:
            status = "RE"
    else:
        status = "OK"
        sig = None
        rc = 0

    result = {
        "status": status,
        "exit_code": rc,
        "signal": sig,
        "time_ms": elapsed_ms,
        "memory_kb": peak_kb,
        "stdout": stdout_str,
        "stderr": stderr_str,
    }
    sys.stdout.write(json.dumps(result))


if __name__ == "__main__":
    main()
