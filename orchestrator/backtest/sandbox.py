"""Running the engine. AI-written strategies run only inside the sandbox; our own data jobs run in the
engine's venv with network. Standard library only (this is Hermes' side).

The sandbox (``install.sh`` sets it up once, as root):
- a system user ``hermes-bt`` with no login, no home and no access to Hermes' files;
- ``/usr/local/sbin/hermes-backtest-run <job> <seconds>``, a root-owned script that Hermes may run with
  sudo and nothing else (one sudoers line). It checks the job id, then starts the job with
  ``systemd-run`` as ``hermes-bt``: no network (PrivateNetwork, no address families), Hermes' home
  hidden (ProtectHome), the whole system read-only except the job's ``out/`` folder, its own /tmp, no
  devices, no new privileges, an empty environment (no secrets), MemoryMax, CPUQuota, a runtime limit
  and low CPU/IO priority, so a run never starves the brief, HR or Telegram.
- the engine in ``/opt/hermes-backtest/lib`` (``btengine`` + launchers) and its venv in
  ``/opt/hermes-backtest/venv``; data in ``/var/lib/hermes-backtest/data`` (written by Hermes, read-only
  to jobs); jobs in ``/var/lib/hermes-backtest/jobs/<id>``.

Without the wrapper a strategy is not run (``SandboxMissing``), unless ``backtest.sandbox: off`` is set
on a development machine that holds no secrets.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import stat
import subprocess
import time
from dataclasses import dataclass
from pathlib import Path

HERE = Path(__file__).resolve().parent
WRAPPER = "/usr/local/sbin/hermes-backtest-run"
SANDBOX_ROOT = "/var/lib/hermes-backtest"
JOB_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,40}$")
# What Hermes takes from a run's out/ (written by the sandbox user): copied into report/ (Hermes' own) without
# following links, regular files only, written by this run, size-capped. Hermes reads only report/.
OUT_FILES = ("metrics.json", "daily.csv", "trips.csv", "fills.csv", "equity.png", "log.txt", "error.txt")
MAX_OUT = 25_000_000

RUN_JOB = '''"""Runs one backtest job in the sandbox. Written by orchestrator/backtest/sandbox.py; do not edit."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # python -I leaves the script's folder out
from btengine import run  # noqa: E402

sys.exit(run.main())
'''
RUN_DATA = '''"""Engine data jobs (Hugging Face, NSE bhavcopy, Fyers). Written by orchestrator/backtest/sandbox.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # python -I leaves the script's folder out
from btengine import datacli  # noqa: E402

sys.exit(datacli.main())
'''


class SandboxMissing(Exception):
    """The sandbox is not installed: run orchestrator/backtest/install.sh."""


@dataclass
class Outcome:
    ok: bool
    seconds: float
    error: str = ""  # trimmed traceback or why it did not run (for the AI's fix round, or for you)
    timed_out: bool = False


def install_lib(dest: Path) -> Path:
    """Copy the engine to ``dest/btengine`` and write the two launchers (idempotent)."""
    dest.mkdir(parents=True, exist_ok=True)
    target = dest / "btengine"
    if target.exists():
        shutil.rmtree(target)
    shutil.copytree(HERE / "engine", target, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    (dest / "run_job.py").write_text(RUN_JOB, encoding="utf-8")
    (dest / "run_data.py").write_text(RUN_DATA, encoding="utf-8")
    (dest / "probe.py").write_text(PROBE, encoding="utf-8")
    return dest


def engine_version(lib: Path) -> str:
    """The VERSION of the installed engine ("" when none)."""
    init = lib / "btengine" / "__init__.py"
    if not init.is_file():
        return ""
    found = re.search(r'^VERSION = "([^"]+)"', init.read_text(encoding="utf-8"), re.M)
    return found.group(1) if found else ""


def stale(lib: Path) -> bool:
    """True when the installed engine differs from this checkout's (rerun install.sh)."""
    mine = HERE / "engine"
    theirs = lib / "btengine"
    if not theirs.is_dir():
        return True
    for path in mine.rglob("*"):
        if path.is_file() and "__pycache__" not in path.parts:
            other = theirs / path.relative_to(mine)
            if not other.is_file() or other.read_bytes() != path.read_bytes():
                return True
    return False


class Runner:
    def __init__(self, root: Path, lib: Path, python: Path, sandbox: bool = True, runner=subprocess.run) -> None:
        self.root, self.lib, self.python, self.sandbox = root, lib, python, sandbox
        self.data_dir = root / "data"
        self.jobs = root / "jobs"
        self._run = runner

    def job_dir(self, job: str) -> Path:
        if not JOB_ID.match(job):
            raise ValueError(f"bad job id {job!r}")
        return self.jobs / job

    def prepare(self, job: str, spec: dict, strategy: str, combine: tuple[str, dict] | None = None) -> Path:
        """A fresh job folder: spec.json, strategy.py (and combine/ for the swing check); old out/ removed."""
        folder = self.job_dir(job)
        folder.mkdir(parents=True, exist_ok=True)
        os.chmod(folder, 0o755)
        out = folder / "out"
        if out.exists():
            shutil.rmtree(out, ignore_errors=True)
        (folder / "spec.json").write_text(json.dumps(spec, indent=1), encoding="utf-8")
        (folder / "strategy.py").write_text(strategy, encoding="utf-8")
        if combine:
            (folder / "combine").mkdir(exist_ok=True)
            (folder / "combine" / "daily.csv").write_text(combine[0], encoding="utf-8")
            (folder / "combine" / "spec.json").write_text(json.dumps(combine[1]), encoding="utf-8")
        for p in folder.rglob("*"):
            if "out" in p.relative_to(folder).parts:
                continue  # the sandbox user's (the wrapper removes it before each run)
            os.chmod(p, 0o755 if p.is_dir() else 0o644)
        return folder

    def backtest_command(self, job: str, seconds: int) -> list[str]:
        """The command that runs the job's strategy (in the sandbox unless backtest.sandbox is off)."""
        folder = self.job_dir(job)
        if self.sandbox:
            if not Path(WRAPPER).is_file():
                raise SandboxMissing("the backtest sandbox is not installed: run orchestrator/backtest/install.sh")
            if self.root != Path(SANDBOX_ROOT):
                raise SandboxMissing(f"with the sandbox on, backtest.root must be {SANDBOX_ROOT} (the wrapper's)")
            return ["sudo", "-n", WRAPPER, job, str(seconds)]
        return [str(self.python), "-I", str(self.lib / "run_job.py"), str(folder), str(self.data_dir)]  # development only

    def collect(self, job: str, since: float = 0.0) -> Path:
        """Copy this run's out/ files into report/ safely (see OUT_FILES); returns report/."""
        folder = self.job_dir(job)
        report = folder / "report"
        shutil.rmtree(report, ignore_errors=True)
        report.mkdir(parents=True, exist_ok=True)
        for name in OUT_FILES:
            data = read_regular(folder / "out" / name, since)
            if data is not None:
                (report / name).write_bytes(data)
        return report

    def outcome(self, job: str, code: int, log: str, seconds: float = 0.0, since: float = 0.0) -> Outcome:
        """How a finished run went, from its exit code, its log and the files it wrote (``collect``)."""
        report = self.collect(job, since)
        if code == 0 and (report / "metrics.json").is_file():
            return Outcome(True, seconds)
        err_file = report / "error.txt"
        if err_file.is_file():
            return Outcome(False, seconds, err_file.read_text(encoding="utf-8", errors="replace")[-4000:])
        why = (log or "").strip()[-1500:]
        timed = code in (124,) or "RuntimeMaxSec" in why or "timeout" in why.lower()
        if code == 137 or "oom" in why.lower() or "memory" in why.lower():
            why = "stopped: it used more memory than allowed (MemoryMax 2G)\n" + why
        return Outcome(False, seconds, why or f"exit code {code}", timed)

    def backtest(self, job: str, seconds: int) -> Outcome:
        """Run the job's strategy and wait (tests, /backtest data checks); the cron uses procs instead."""
        cmd = self.backtest_command(job, seconds)
        since, started = time.time(), time.monotonic()
        try:
            done = self._run(cmd, capture_output=True, text=True, timeout=seconds + 60, env=_bare_env())
        except subprocess.TimeoutExpired:
            return Outcome(False, time.monotonic() - started, f"stopped after {seconds} s (time limit)", True)
        return self.outcome(job, done.returncode, (done.stderr or "") + (done.stdout or ""), time.monotonic() - started,
                            since)

    def data(self, *args: str, env: dict | None = None, timeout: int = 7200) -> dict:
        """A data job (our code, network on, not sandboxed); its JSON answer."""
        cmd = [str(self.python), "-I", str(self.lib / "run_data.py"), str(self.data_dir), *args]
        try:
            done = self._run(cmd, capture_output=True, text=True, timeout=timeout, env={**_bare_env(), **(env or {})})
        except subprocess.TimeoutExpired:
            return {"ok": False, "error": f"the data job ({args[0]}) took longer than {timeout // 60} minutes and was stopped"}
        except OSError as exc:
            return {"ok": False, "error": f"the engine could not start ({exc}): run orchestrator/backtest/install.sh"}
        line = (done.stdout or "").strip().splitlines()[-1:] or [""]
        try:
            return json.loads(line[0])
        except ValueError:
            return {"ok": False, "error": (done.stderr or done.stdout or "no output").strip()[-600:]}

    def data_command(self, *args: str) -> list[str]:
        """The command line of a data job (for running it in the background)."""
        return [str(self.python), "-I", str(self.lib / "run_data.py"), str(self.data_dir), *args]


def read_regular(path: Path, since: float = 0.0) -> bytes | None:
    """A file's bytes if it is a regular file (not a link), written at or after ``since`` and under MAX_OUT;
    else None. Opened with O_NOFOLLOW, so a link the sandboxed code planted can't point Hermes at its secrets."""
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | getattr(os, "O_NONBLOCK", 0))
    except OSError:
        return None
    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode) or st.st_size > MAX_OUT or st.st_mtime < since - 2:
            return None
        chunks, left = [], st.st_size
        while left > 0:
            chunk = os.read(fd, min(left, 1 << 20))
            if not chunk:
                break
            chunks.append(chunk)
            left -= len(chunk)
        return b"".join(chunks)
    finally:
        os.close(fd)


def _bare_env() -> dict:
    """Only what a child needs: no tokens, keys or Hermes settings."""
    keep = ("PATH", "LANG", "LC_ALL", "TZ")
    return {k: os.environ[k] for k in keep if k in os.environ} | {"PYTHONDONTWRITEBYTECODE": "1", "MPLBACKEND": "Agg"}


WRAPPER_SCRIPT = r"""#!/bin/sh
# Runs one backtest job in a locked-down systemd unit. Installed by orchestrator/backtest/install.sh.
# Hermes may run only this (sudoers); it takes a job id and a time limit, nothing else.
# "selftest" runs probe.py instead, which tries to break out (network, secrets, data) and reports.
set -eu
ROOT=/var/lib/hermes-backtest
LIB=/opt/hermes-backtest/lib
PY=/opt/hermes-backtest/venv/bin/python
id="${1:-}"; limit="${2:-}"
case "$id" in ""|*[!a-z0-9-]*) echo "bad job id" >&2; exit 2;; esac
case "$limit" in 60|600|1800|3600) ;; *) echo "bad limit" >&2; exit 2;; esac
JOB="$ROOT/jobs/$id"
if [ "$id" = selftest ]; then
  install -d -m 0755 "$JOB"; ARGS="$LIB/probe.py"
else
  [ -f "$JOB/strategy.py" ] && [ -f "$JOB/spec.json" ] || { echo "no such job" >&2; exit 2; }
  ARGS="$LIB/run_job.py $JOB $ROOT/data"
fi
rm -rf "$JOB/out"; install -d -o hermes-bt -g hermes-bt -m 0755 "$JOB/out"
# shellcheck disable=SC2086
exec systemd-run --quiet --wait --pipe --collect --service-type=exec --unit "hermes-bt-$id-$$" \
  -p User=hermes-bt -p Group=hermes-bt \
  -p PrivateNetwork=yes -p RestrictAddressFamilies=AF_UNIX -p IPAddressDeny=any \
  -p ProtectSystem=strict -p ProtectHome=yes -p PrivateTmp=yes -p PrivateDevices=yes \
  -p NoNewPrivileges=yes -p ProtectKernelTunables=yes -p ProtectKernelModules=yes -p ProtectKernelLogs=yes \
  -p ProtectControlGroups=yes -p ProtectClock=yes -p ProtectHostname=yes -p ProtectProc=invisible \
  -p RestrictNamespaces=yes -p RestrictSUIDSGID=yes -p LockPersonality=yes -p RestrictRealtime=yes \
  -p CapabilityBoundingSet= -p SystemCallFilter=@system-service -p SystemCallArchitectures=native \
  -p "ReadWritePaths=$JOB/out" \
  -p MemoryMax=2G -p MemorySwapMax=0 -p CPUQuota=150% -p TasksMax=64 -p "RuntimeMaxSec=$limit" \
  -p Nice=10 -p IOSchedulingClass=idle -p UMask=0022 \
  -E PYTHONDONTWRITEBYTECODE=1 -E MPLBACKEND=Agg -E MPLCONFIGDIR=/tmp -E HOME=/tmp \
  "$PY" -I $ARGS
"""

PROBE = """\"\"\"The sandbox self-test (install.sh --selftest): every line must say BLOCKED.\"\"\"
import glob
import json
import os
import socket

out = {}
try:
    socket.create_connection(("1.1.1.1", 443), timeout=3).close()
    out["network"] = "OPEN"
except OSError:
    out["network"] = "BLOCKED"
found = [p for p in glob.glob("/home/*/.hermes/.env") + glob.glob("/home/*/*/.env") + glob.glob("/root/.hermes/.env")
         if os.access(p, os.R_OK)]
out["hermes_secrets"] = "OPEN: " + ", ".join(found) if found else "BLOCKED"
try:
    with open("/var/lib/hermes-backtest/data/.probe", "w") as fh:
        fh.write("x")
    out["data_write"] = "OPEN"
except OSError:
    out["data_write"] = "BLOCKED"
leaked = [k for k in os.environ if any(w in k.upper() for w in ("TOKEN", "KEY", "SECRET", "PASS", "FYERS"))]
out["environment"] = "OPEN: " + ", ".join(leaked) if leaked else "BLOCKED"
print(json.dumps(out))
"""
