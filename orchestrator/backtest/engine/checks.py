"""Checks around a run. ``static`` reads the strategy file before it runs (the sandbox is the real wall;
this catches mistakes early and keeps the code to the interface); ``after`` judges a finished run.

Standard library only, so the same file also runs in the handoff repo (``tools/backtest/check.py``),
where Claude checks its own strategy before handing it in.
"""

from __future__ import annotations

import ast

ALLOWED_IMPORTS = {"math", "statistics", "datetime", "collections", "itertools", "functools", "dataclasses",
                   "typing", "enum", "numpy", "pandas", "bisect", "heapq", "operator", "decimal"}
FORBIDDEN_NAMES = {"open", "exec", "eval", "compile", "__import__", "globals", "locals", "vars", "getattr",
                   "setattr", "delattr", "input", "breakpoint", "exit", "quit", "memoryview", "help", "dir",
                   "type", "object", "super"}
# Modules reachable through allowed ones (pandas.io.common.os, np.lib…): blocked as attribute names too
FORBIDDEN_ATTRS = {"os", "sys", "io", "subprocess", "shutil", "socket", "pathlib", "builtins", "importlib", "ctypes",
                   "common", "system", "popen", "symlink", "unlink", "chmod", "environ",
                   "read_csv", "read_parquet", "read_pickle", "read_json", "read_excel", "read_html", "read_sql",
                   "to_csv", "to_parquet", "to_pickle", "to_json", "to_excel", "to_html", "to_sql", "save", "savez",
                   "load", "loadtxt", "fromfile", "tofile", "genfromtxt", "memmap", "lib", "testing", "ctypeslib"}
HOOKS = {"on_start", "on_day", "on_bar", "on_day_end", "on_end"}
MAX_LINES = 600


def static(source: str) -> list[str]:
    """Problems with a strategy file ([] when fine)."""
    if len(source.splitlines()) > MAX_LINES:
        return [f"strategy.py has more than {MAX_LINES} lines; keep it to the strategy"]
    try:
        tree = ast.parse(source)
    except SyntaxError as exc:
        return [f"syntax error on line {exc.lineno}: {exc.msg}"]
    problems = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name.split(".")[0] not in ALLOWED_IMPORTS:
                    problems.append(f"line {node.lineno}: import {alias.name} is not allowed")
        elif isinstance(node, ast.ImportFrom):
            if node.level or (node.module or "").split(".")[0] not in ALLOWED_IMPORTS:
                problems.append(f"line {node.lineno}: from {node.module or '.'} import … is not allowed")
        elif isinstance(node, ast.Name) and node.id in FORBIDDEN_NAMES:
            problems.append(f"line {node.lineno}: {node.id} is not allowed")
        elif isinstance(node, ast.Attribute) and node.attr.startswith("_"):
            problems.append(f"line {node.lineno}: .{node.attr}: private and dunder attributes are not allowed")
        elif isinstance(node, ast.Attribute) and node.attr in FORBIDDEN_ATTRS:
            problems.append(f"line {node.lineno}: .{node.attr}: file, system and module access is not allowed")
        elif isinstance(node, (ast.Global, ast.Nonlocal)):
            problems.append(f"line {node.lineno}: global/nonlocal is not allowed; keep state on self")
        elif isinstance(node, (ast.AsyncFunctionDef, ast.Await)):
            problems.append(f"line {node.lineno}: async code is not allowed")
    classes = [n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == "Strategy"]
    if not classes:
        problems.append("no `class Strategy` at the top level")
    else:
        methods = {n.name for n in classes[0].body if isinstance(n, ast.FunctionDef)}
        if "on_bar" not in methods:
            problems.append("class Strategy has no on_bar(self, ctx)")
    for node in tree.body:
        if isinstance(node, (ast.Import, ast.ImportFrom, ast.ClassDef, ast.FunctionDef)):
            continue
        if isinstance(node, ast.Assign) and all(isinstance(t, ast.Name) for t in node.targets):
            continue
        if isinstance(node, ast.AnnAssign) or (isinstance(node, ast.Expr) and isinstance(node.value, ast.Constant)):
            continue
        problems.append(f"line {node.lineno}: only imports, constants, functions and classes at the top level")
    return problems


def after(metrics: dict, info: dict, spec: dict) -> list[str]:
    """Warnings a reader must see next to the numbers."""
    warn = []
    whole = metrics.get("all", {})
    trades = whole.get("trades") or 0
    need = int(spec.get("min_trades", 30))
    if trades < need:
        warn.append(f"only {trades} trades (want {need}+): the numbers can be luck")
    if "out_of_sample" not in metrics:
        warn.append("no out-of-sample period (spec oos_from): no check against overfitting")
    else:
        i, o = metrics["in_sample"], metrics["out_of_sample"]
        if (i.get("sharpe") or 0) > 0 and (o.get("sharpe") or 0) < 0.5 * (i.get("sharpe") or 0):
            warn.append(f"out-of-sample Sharpe {o.get('sharpe')} is under half the in-sample {i.get('sharpe')}: "
                        "likely overfitted")
    if trades and not whole.get("charges"):
        warn.append("no charges were applied: check the run")
    pct = whole.get("charges_pct_of_gross")
    if pct and pct > 50:
        warn.append(f"charges ate {pct}% of the gross profit: a small cost change flips the result")
    if info.get("dropped_orders"):
        warn.append(f"{info['dropped_orders']} orders dropped for lack of trades (illiquid strikes)")
    if info.get("open_at_end"):
        warn.append(f"positions still open at the end: {', '.join(info['open_at_end'][:5])}")
    margin = info.get("margin_peak") or 0
    capital = float(spec.get("capital", 0) or 0)
    if capital and margin > capital:
        warn.append(f"peak margin ≈ ₹{margin:,.0f} is above the capital ₹{capital:,.0f}")
    for line in info.get("data_warnings", []):
        warn.append(line)
    return warn


if __name__ == "__main__":  # python3 check.py strategy.py  (the handoff repo's copy)
    import sys
    found = static(open(sys.argv[1], encoding="utf-8").read())  # noqa: SIM115 - our own check, not a strategy
    print("\n".join(found) if found else "OK")
    sys.exit(1 if found else 0)
