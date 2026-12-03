"""Runs inside the studio's voice environment ($HERMES_HOME/venvs/studio), where faster-whisper lives.

    python whisper_worker.py words <audio> <out.json>       [{w, t, e}] word times (was words.py)
    python whisper_worker.py segments <audio> <out.json>    [{start, end, text}] (was wordsfull.py)
    python whisper_worker.py align <audio> <out.json> <text.txt>   [{w, t, e}] forced alignment of the given text
                                                            (stable-ts on the same faster-whisper model)

Audio is decoded with ffmpeg to 16 kHz float32 (the environment's PyAV does not match its libraries)."""

import json
import subprocess
import sys

import numpy as np
from faster_whisper import WhisperModel


def main() -> None:
    mode, src, out = sys.argv[1:4]
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                         capture_output=True, check=True).stdout
    audio = np.frombuffer(raw, dtype="float32")
    if mode == "align":
        import stable_whisper
        with open(sys.argv[4], encoding="utf-8") as f:
            text = f.read()
        model = stable_whisper.load_faster_whisper("small", device="cpu", compute_type="int8", cpu_threads=4)
        result = model.align(audio, text, language="en", verbose=None)
        found = [{"w": x.word.strip(), "t": round(x.start, 3), "e": round(x.end, 3)} for s in result.segments for x in s.words]
        with open(out, "w", encoding="utf-8") as f:
            json.dump(found, f, ensure_ascii=False)
        print(len(found))
        return
    model = WhisperModel("small", device="cpu", compute_type="int8", cpu_threads=4)
    segments, _ = model.transcribe(audio, language="en", word_timestamps=True)
    if mode == "words":
        found = [{"w": x.word.strip(" .,!?"), "t": round(x.start, 3), "e": round(x.end, 3)} for s in segments for x in s.words]
    else:
        found = [{"start": round(s.start, 2), "end": round(s.end, 2), "text": s.text.strip()} for s in segments]
    with open(out, "w", encoding="utf-8") as f:
        json.dump(found, f, ensure_ascii=False)
    print(len(found))


if __name__ == "__main__":
    main()
