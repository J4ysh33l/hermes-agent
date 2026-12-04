"""Custom sets and props for the three.js reels: a place or a thing the library lacks, written for one video.

The library is the fast track, never the limit. When no set fits the line (a Senate hearing, a container port, a
chip fab), the writer adds it to shots.json and writes its module:

    "custom": {"hearing": {"kind": "world", "file": "custom/hearing.js", "fallback": "office",
                           "brief": "a Senate hearing room: raised wooden dais with nameplates and mics, one witness table"}}

and then uses "hearing" like any library type (worlds: {"senate": "hearing"}; a prop: {"type": "hearing"}). The
module is ``export default function build(kit, o)`` (the style's README, "Custom sets and props", lists the kit).

Every module must pass, in order:
1. this static check: one ``export default function``, no imports, nothing that reaches outside the page or changes
   between renders (document, window, network, storage, timers, Math.random, Date, eval);
2. the page itself: a module that does not load, throws, or returns the wrong shape is replaced by its "fallback"
   (a library type) and listed in <stills>.custom.json; the video is never lost;
3. the critic, who sees it in the review stills next to the brief and the line it is under.

On top of the static check the browser blocks every request that is not a local file (tools/custom-src.mjs), so a
module can neither fetch nor send anything. Modules of finished videos are saved under
$HERMES_HOME/studio/custom-sets/<style>/ with their briefs; the next video's writer gets them and may reuse them.
After each render they are also committed to the handoff repo (custom-sets/<style>/), and every new video pulls the
ones its home lacks from there (merge), so another session or a hosted Hermes has them too.

Standard library only: the handoff repo runs this file in tools/reel/ (through check.py).
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

NAME = re.compile(r"[a-z][A-Za-z0-9]{0,31}$")
KINDS = ("world", "prop")
MAX_MODULES, MAX_BYTES, MIN_BRIEF = 8, 40_000, 12
EXPORT = re.compile(r"export\s+default\s+function(\s+\w+)?\s*\(")
FORBIDDEN = [  # (pattern, what it is): the module may only use what build(kit, o) is given
    (r"\bimport\b", "imports (everything comes in kit)"), (r"\brequire\s*\(", "require()"),
    (r"\bdocument\b", "document (use kit.canvas for textures)"), (r"\bwindow\b", "window"), (r"\bglobalThis\b", "globalThis"),
    (r"\bself\b", "self"), (r"\bfetch\b", "fetch"), (r"XMLHttpRequest|WebSocket|EventSource|sendBeacon", "network"),
    (r"\beval\b", "eval"), (r"\bFunction\b", "Function"), (r"constructor|__proto__|prototype", "constructor/prototype tricks"),
    (r"\bReflect\b|\bProxy\b|\bWebAssembly\b|\bAtomics\b|\bWorker\b|postMessage", "Reflect/Proxy/WebAssembly/workers"),
    (r"Math\s*\.\s*random", "Math.random (use kit.rand(seed))"), (r"\bDate\b|\bperformance\b", "clocks (frames must not change)"),
    (r"setTimeout|setInterval|requestAnimationFrame|queueMicrotask", "timers"),
    (r"\bnavigator\b|\blocation\b|localStorage|sessionStorage|indexedDB|\bcaches\b|cookie", "browser state"),
]


def problems(src: str) -> list[str]:
    """What is wrong with a module's source ([] = it passes the static check)."""
    found = []
    if len(src.encode("utf-8")) > MAX_BYTES:
        found.append(f"over {MAX_BYTES // 1000} KB")
    if len(EXPORT.findall(src)) != 1:
        found.append("needs exactly one `export default function build(kit, o) {…}`")
    elif len(re.findall(r"\bexport\b", src)) != 1:
        found.append("only the default function may be exported")
    code = re.sub(r"//[^\n]*|/\*.*?\*/", "", src, flags=re.S)  # comments may say anything
    for pattern, what in FORBIDDEN:
        if re.search(pattern, code):
            found.append(f"uses {what}")
    return found


def entries(doc: dict) -> dict[str, dict]:
    got = doc.get("custom") or {}
    return got if isinstance(got, dict) else {}


def check(reel: Path, doc: dict, vocab: dict | None) -> tuple[dict | None, list[str], list[str]]:
    """The document's custom modules → (the vocabulary with their names added, errors, warnings)."""
    errors: list[str] = []
    custom = doc.get("custom")
    if custom is None:
        return vocab, errors, []
    if not isinstance(custom, dict):
        return vocab, ['"custom" must be an object of name → {kind, file, brief, fallback}'], []
    if len(custom) > MAX_MODULES:
        errors.append(f"{len(custom)} custom modules (at most {MAX_MODULES}): reuse the library where it fits")
    added: dict[str, list[str]] = {"world": [], "prop": []}
    for name, c in custom.items():
        where = f'custom "{name}"'
        if not NAME.match(name):
            errors.append(f"{where}: names are camelCase letters and digits, starting lower-case (e.g. senateHearing)")
            continue
        if not isinstance(c, dict):
            errors.append(f"{where}: must be an object {{kind, file, brief, fallback}}")
            continue
        kind = c.get("kind", "world")
        if kind not in KINDS:
            errors.append(f'{where}: kind "{kind}" is not one of {", ".join(KINDS)}')
            continue
        if vocab and name in (vocab.get(kind) or []):
            errors.append(f'{where}: the library already has a {kind} "{name}": use it, or give yours another name')
        if len(str(c.get("brief", "")).strip()) < MIN_BRIEF:
            errors.append(f"{where}: needs a \"brief\" saying what it shows (the critic checks the stills against it)")
        fb = c.get("fallback")
        if kind == "world" and vocab and fb not in (vocab.get("world") or []):
            errors.append(f'{where}: "fallback" must be a library world ({", ".join(vocab.get("world") or [])}): '
                          "it is drawn if the module fails")
        elif kind == "prop" and fb is not None and vocab and fb not in (vocab.get("prop") or []):
            errors.append(f'{where}: "fallback" "{fb}" is not a library prop')
        rel = str(c.get("file") or f"custom/{name}.js")
        file = (reel / rel).resolve()
        if not rel.startswith("custom/") or not rel.endswith(".js") or reel.resolve() not in file.parents:
            errors.append(f'{where}: "file" must be custom/<name>.js inside the job\'s folder')
        elif not file.is_file():
            errors.append(f"{where}: no file {rel}: write the module there")
        else:
            errors += [f"{where} ({rel}): {p}" for p in problems(file.read_text(encoding="utf-8"))]
        added[kind].append(name)
    if vocab is not None:
        vocab = {**vocab, "world": [*(vocab.get("world") or []), *added["world"]],
                 "prop": [*(vocab.get("prop") or []), *added["prop"]]}
    return vocab, errors, []


def files(reel: Path, doc: dict) -> list[str]:
    """The module paths (relative to the job's folder) a document names."""
    return [str(c.get("file") or f"custom/{n}.js") for n, c in entries(doc).items() if isinstance(c, dict)]


def failed(path: Path) -> list[dict[str, Any]]:
    """The custom modules a page replaced by their fallback (<stills>.custom.json; [] when none or unreadable)."""
    try:
        got = json.loads(path.read_text(encoding="utf-8"))
        return [f for f in got if isinstance(f, dict)]
    except (OSError, ValueError):
        return []


def text(found: list[dict[str, Any]]) -> str:
    return "\n".join(f'- custom {f.get("kind", "world")} "{f.get("name")}": {f.get("error")} (its fallback was drawn)'
                     for f in found)


# ---------------------------------------------------------------- the saved library


def saved_dir(home: Path, style: str) -> Path:
    return home / "studio" / "custom-sets" / style


def save(home: Path, style: str, reel: Path, doc: dict, dropped: list[dict] | None = None) -> list[str]:
    """Keep a finished video's modules (not the ones that fell back) with their briefs. Returns the names saved."""
    out = saved_dir(home, style)
    bad = {f.get("name") for f in dropped or []}
    index_file = out / "index.json"
    try:
        index = json.loads(index_file.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        index = {}
    kept = []
    for name, c in entries(doc).items():
        src = reel / str(c.get("file") or f"custom/{name}.js")
        if name in bad or not isinstance(c, dict) or not src.is_file() or problems(src.read_text(encoding="utf-8")):
            continue
        out.mkdir(parents=True, exist_ok=True)
        (out / f"{name}.js").write_text(src.read_text(encoding="utf-8"), encoding="utf-8")
        index[name] = {"kind": c.get("kind", "world"), "brief": c.get("brief", ""), "fallback": c.get("fallback")}
        kept.append(name)
    if kept:
        index_file.write_text(json.dumps(index, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return kept


def saved(home: Path, style: str) -> dict[str, dict]:
    """{name: {kind, brief, fallback, src}} of the saved modules that still pass the static check."""
    out = saved_dir(home, style)
    try:
        index = json.loads((out / "index.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    got = {}
    for name, c in index.items():
        f = out / f"{name}.js"
        if NAME.match(name) and f.is_file() and not problems(src := f.read_text(encoding="utf-8")):
            got[name] = {**c, "src": src}
    return got


def merge(home: Path, style: str, index: dict, modules: dict[str, str], recent: list | None) -> list[str]:
    """Add another copy's saved modules (the handoff repo's) to this home's: the ones this home lacks and that pass the
    static check; this home's own win. The longer list of recent videos is kept. Returns the names added."""
    out = saved_dir(home, style)
    try:
        mine = json.loads((out / "index.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        mine = {}
    added = []
    for name, c in index.items() if isinstance(index, dict) else []:
        src = modules.get(name)
        if name in mine or not NAME.match(name) or not isinstance(c, dict) or src is None or problems(src):
            continue
        out.mkdir(parents=True, exist_ok=True)
        (out / f"{name}.js").write_text(src, encoding="utf-8")
        mine[name] = {"kind": c.get("kind", "world"), "brief": c.get("brief", ""), "fallback": c.get("fallback")}
        added.append(name)
    if added:
        (out / "index.json").write_text(json.dumps(mine, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    try:
        had = json.loads((out / "recent.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        had = []
    if isinstance(recent, list) and len(recent) > len(had):
        out.mkdir(parents=True, exist_ok=True)
        (out / "recent.json").write_text(json.dumps(recent[-20:]) + "\n", encoding="utf-8")
    return added
