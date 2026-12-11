"""Background processes that outlive the command that started them (a data download, a backtest run):
each writes ``<name>.log`` and, when it ends, ``<name>.done`` with its exit code. The cron's next tick
reads them, so a Telegram command or a cron run never waits minutes."""

from __future__ import annotations

import os
import shlex
import subprocess
from pathlib import Path


def start(cmd: list[str], folder: Path, name: str, env: dict | None = None) -> int:
    folder.mkdir(parents=True, exist_ok=True)
    log, done = folder / f"{name}.log", folder / f"{name}.done"
    done.unlink(missing_ok=True)
    line = f"{shlex.join(cmd)} > {shlex.quote(str(log))} 2>&1; echo $? > {shlex.quote(str(done))}"
    proc = subprocess.Popen(["sh", "-c", line], start_new_session=True, env=env, stdin=subprocess.DEVNULL,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return proc.pid


def alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def poll(folder: Path, name: str, pid: int) -> tuple[int, str] | None:
    """(exit code, the log's tail) once it has ended; None while it runs. A process that vanished without
    writing its code (a restart, a kill) reports -1."""
    log, done = folder / f"{name}.log", folder / f"{name}.done"
    if done.is_file():
        try:
            code = int(done.read_text().strip() or "-1")
        except ValueError:
            code = -1
    elif alive(pid):
        return None
    else:
        code = -1
    tail = log.read_text(encoding="utf-8", errors="replace")[-6000:] if log.is_file() else ""
    return code, tail
