"""python -m orchestrator.studio reel <command> <style> … (see the package docstring)."""

from __future__ import annotations

import argparse
import subprocess
import sys
import time
from pathlib import Path

from .. import profile
from . import check, run, speak, words
from .paths import ReelError, home, reel_dir

USAGE = """python -m orchestrator.studio reel <command> <style> [options]
  demo <style> [--full]           voice → words → preview (or --full 1080×1920) → mix; prints the video's path
  voice <style> [--speed S]       script.json → audio/vo.wav in the style's voice
  words <style>                   audio/vo.wav → audio/words.json (aligned to script.json's lines)
  preview <style> [--out F]       540×960 silent render (own cache)       render <style>: full 1080×1920
  stills <style> [--out F]        contact sheet, middle frame of every shot (540×960)
                                  (--post off: no bloom or DOF; --workers N: else the profile's render.workers)
  check <style> [--shots F]       shots.json against the script: refs, order, lengths, variety (also before renders)
  mix <style> <silent.mp4> [--out F]   voice + shots.json's sounds, -14 LUFS
  segments <audio> <out.json>     Whisper sentences of any recording (e.g. a reference video's narrator)"""


def _workers(style: str, hermes: Path) -> int:
    """The style's profile's render.workers (4 measured fastest on 4 cores: 27 s vs 33 s (3) vs 43 s (2), ink-head preview)."""
    try:
        return int(profile.load(style, hermes).section("render")["workers"])
    except profile.ProfileError:
        return 4


def main(args: list[str]) -> int:
    if len(args) < 2:
        print(USAGE, file=sys.stderr)
        return 2
    p = argparse.ArgumentParser(prog="python -m orchestrator.studio reel", usage=USAGE)
    p.add_argument("command")
    p.add_argument("style")
    p.add_argument("rest", nargs="*")
    p.add_argument("--out", type=Path)
    p.add_argument("--speed", type=float)
    p.add_argument("--workers", type=int, help="headless browsers rendering in parallel (default: the profile's render.workers)")
    p.add_argument("--full", action="store_true")
    p.add_argument("--shots", type=Path)
    p.add_argument("--post", choices=("on", "off"), default="on", help="off: no bloom or DOF (quick review renders)")
    a = p.parse_args(args)
    hermes = home()
    try:
        if a.command == "segments":
            found = words.whisper(hermes, "segments", Path(a.style), Path(a.rest[0]))
            for s in found:
                print(f"{s['start']:7.2f}-{s['end']:7.2f} {s['text']}")
            return 0
        reel = reel_dir(a.style)
        t0 = time.monotonic()
        step = lambda name: print(f"{name} done ({time.monotonic() - t0:.0f} s)", flush=True)
        if a.command in ("voice", "demo"):
            sp = speak.speak(a.style, hermes, reel, reel / "audio/vo.wav", a.speed)
            print(f"{sp.path}: {sp.seconds:.2f} s")
            step("voice")
        if a.command in ("words", "demo"):
            print(f"{len(words.make(hermes, reel))} words → {reel / 'audio/words.json'}")
            step("words")
        if a.command in ("check", "preview", "render", "stills", "demo"):
            rep = check.check(reel, a.shots)
            print(rep.text(), file=sys.stderr if rep.errors else sys.stdout)
            if rep.errors:
                return 1
        if a.command in ("preview", "render", "demo"):
            full = a.command == "render" or (a.command == "demo" and a.full)
            silent = (a.out if a.command != "demo" else None) or reel / ("silent.mp4" if full else "preview_silent.mp4")
            run.render(reel, silent, preview=not full, workers=a.workers or _workers(a.style, hermes), post=a.post == "on")
            step("render")
            if a.command == "demo":
                out = a.out or reel / ("final.mp4" if full else "preview.mp4")
                run.mix(reel, silent, out)
                step("mix")
                print(out)
        if a.command == "stills":
            extra = ("--shots", str(a.shots.resolve())) if a.shots else ()  # (was checked, then never rendered)
            print(run.stills(reel, a.out or reel / "sheet.jpg", extra, post=a.post == "on"))
        if a.command == "mix":
            print(run.mix(reel, Path(a.rest[0]).resolve(), (a.out or reel / "mixed.mp4").resolve()))
        if a.command not in ("voice", "words", "check", "preview", "render", "demo", "stills", "mix"):
            print(USAGE, file=sys.stderr)
            return 2
    except (ReelError, subprocess.CalledProcessError) as exc:
        print(f"⚠️ {exc}", file=sys.stderr)
        return 1
    return 0
