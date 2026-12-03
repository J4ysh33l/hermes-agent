"""Where things are, resolved from this file: no HERMES_HOME or NODE_PATH to set by hand."""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

STUDIO = Path(__file__).resolve().parent.parent
STYLES = STUDIO / "styles"
TOOLS = STYLES / "tools"
CLOUD_HOME = Path("/home/user/faceless-home")  # cloud-setup.sh's default HERMES_HOME
SETUP_COPY = Path("/opt/hermes-setup/orchestrator/studio/styles/node_modules")  # cloud-setup.sh's install


class ReelError(RuntimeError):
    pass


def home() -> Path:
    """HERMES_HOME when set; else the cloud setup's home when it exists; else Hermes' default (~/.hermes)."""
    if os.environ.get("HERMES_HOME"):
        return Path(os.environ["HERMES_HOME"])
    if (CLOUD_HOME / "studio").is_dir():
        return CLOUD_HOME
    return Path.home() / ".hermes"


def reel_dir(style: str) -> Path:
    found = STYLES / style / "reel"
    if not (found / "index.html").is_file():
        have = sorted(p.parent.name for p in STYLES.glob("*/reel/index.html"))
        raise ReelError(f"no reel style {style!r} (have: {', '.join(have)})")
    return found


def ensure_node_modules() -> None:
    """styles/node_modules: the cloud setup's copy when there is one (linked, like Remotion's), else npm install (exact pins in styles/package.json; the repo keeps no lock files)."""
    target = STYLES / "node_modules"
    if (target / "three/package.json").is_file() and (target / "playwright/package.json").is_file():
        return
    if SETUP_COPY.is_dir() and not target.exists():
        target.symlink_to(SETUP_COPY)
        return
    if not shutil.which("npm"):
        raise ReelError("Node/npm is not installed: run orchestrator/studio/install.sh (needs Node 18+)")
    subprocess.run(["npm", "install", "--no-audit", "--no-fund", "--loglevel=error"], cwd=STYLES, check=True)
