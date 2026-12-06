"""Listens to one music track with librosa, in the studio environment (``install.sh``); ``rhythm.py`` runs it.

stdin: {"file": "<track>", "limit": 420}
stdout: {"seconds", "tempo", "beats": [s, ...], "hop": 0.25, "energy": [0..1 every hop seconds]}

Beats come from librosa's beat tracker; energy is the RMS loudness in dB, every ``hop`` seconds, scaled
so the loudest quarter-second is 1 and 40 dB under it is 0 (how full the music is there, not the peak).
Only the first ``limit`` seconds are read.
"""

from __future__ import annotations

import json
import sys

HOP_SECONDS = 0.25
SR = 11025  # beats and loudness need no more; 4× faster than 22 kHz, the same tempo


def analyse(path: str, limit: float) -> dict:
    import librosa
    import numpy as np

    y, sr = librosa.load(path, sr=SR, mono=True, duration=limit)
    if y.size < sr:  # under a second: nothing to find
        return {"seconds": round(y.size / sr, 3), "tempo": 0.0, "beats": [], "hop": HOP_SECONDS, "energy": []}
    tempo, frames = librosa.beat.beat_track(y=y, sr=sr, units="frames")
    beats = librosa.frames_to_time(frames, sr=sr).tolist()
    hop = int(sr * HOP_SECONDS)
    rms = librosa.feature.rms(y=y, frame_length=hop * 2, hop_length=hop)[0]
    db = librosa.amplitude_to_db(rms, ref=np.max(rms) if rms.max() > 0 else 1.0)
    energy = np.clip((db + 40.0) / 40.0, 0.0, 1.0)
    return {"seconds": round(y.size / sr, 3), "tempo": round(float(np.atleast_1d(tempo)[0]), 2),
            "beats": [round(b, 3) for b in beats], "hop": HOP_SECONDS,
            "energy": [round(float(e), 3) for e in energy]}


def main() -> int:
    job = json.loads(sys.stdin.read())
    try:
        out = analyse(job["file"], float(job.get("limit", 420)))
    except Exception as exc:
        print(json.dumps({"error": f"{type(exc).__name__}: {exc}"[:300]}))
        return 1
    print(json.dumps(out))
    return 0


if __name__ == "__main__":
    sys.exit(main())
