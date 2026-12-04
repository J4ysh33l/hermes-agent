"""Lip sync without an audio model: each aligned script word's sounds (the CMU Pronouncing Dictionary, else spelling
rules) become mouth shapes spread over that word's time. The shapes are Rhubarb Lip Sync's (Preston Blair's):

    A  closed (P B M)          B  teeth, slightly open (K S T D N, EE)    C  open (EH AE AH)
    D  wide open (AA)          E  rounded (AO ER)                         F  puckered (UW OW W)
    G  teeth on lip (F V)      H  tongue up (L)                           X  rest (between words)

``add(words)`` puts each word's shapes on it as ``"m": [[t, shape], ...]`` (words.json; the pages read them for actors
that talk). Vowels are held longer than consonants, as they are in speech.

The dictionary ships as cmudict/mouths.txt.xz (under the repo's 500 KiB file limit): each word's sounds already turned
into shapes, a lowercase letter for a vowel, words sorted and front-coded ("7ine" = the previous word's first 7
letters + "ine"). ``python -m orchestrator.studio.reel.lips build <cmudict-en-us.dict>`` remakes it from the CMU file.
"""

from __future__ import annotations

import lzma
import re
import sys
from functools import lru_cache
from pathlib import Path

DICT = Path(__file__).with_name("cmudict") / "mouths.txt.xz"

SHAPE = {  # ARPAbet phone → mouth shape
    "P": "A", "B": "A", "M": "A",
    "F": "G", "V": "G",
    "L": "H",
    "AA": "D", "AW": "D", "AY": "D",
    "AE": "C", "AH": "C", "EH": "C", "EY": "C", "HH": "C",
    "AO": "E", "ER": "E", "OY": "E", "R": "E",
    "UW": "F", "UH": "F", "OW": "F", "W": "F",
}  # everything else (K G T D N NG S Z SH ZH CH JH TH DH Y IH IY): B, teeth
VOWELS = {"AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"}

# spelling → phones for words the dictionary lacks (names, coinages): longest match first
SPELL = [("tion", ["SH", "AH", "N"]), ("ough", ["AO"]), ("igh", ["AY"]), ("ph", ["F"]), ("th", ["TH"]), ("sh", ["SH"]),
         ("ch", ["CH"]), ("ck", ["K"]), ("ng", ["NG"]), ("qu", ["K", "W"]), ("ee", ["IY"]), ("ea", ["IY"]), ("oo", ["UW"]),
         ("ou", ["AW"]), ("ow", ["OW"]), ("oa", ["OW"]), ("ai", ["EY"]), ("ay", ["EY"]), ("oi", ["OY"]), ("oy", ["OY"]),
         ("er", ["ER"]), ("ar", ["AA", "R"]), ("or", ["AO", "R"]), ("a", ["AE"]), ("e", ["EH"]), ("i", ["IH"]), ("o", ["AA"]),
         ("u", ["AH"]), ("y", ["IY"]), ("b", ["B"]), ("c", ["K"]), ("d", ["D"]), ("f", ["F"]), ("g", ["G"]), ("h", ["HH"]),
         ("j", ["JH"]), ("k", ["K"]), ("l", ["L"]), ("m", ["M"]), ("n", ["N"]), ("p", ["P"]), ("r", ["R"]), ("s", ["S"]),
         ("t", ["T"]), ("v", ["V"]), ("w", ["W"]), ("x", ["K", "S"]), ("z", ["Z"])]
DIGITS = {"0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven",
          "8": "eight", "9": "nine"}
REST = 0.12  # a pause longer than this between words closes the mouth (X)


def code(phones: list[str]) -> str:
    """Phones → the dictionary's shape string: one letter each, lowercase for a vowel."""
    return "".join(SHAPE.get(p, "B").lower() if p in VOWELS else SHAPE.get(p, "B") for p in phones)


@lru_cache(maxsize=1)
def _dict() -> dict[str, str]:
    out, prev = {}, ""
    for line in lzma.decompress(DICT.read_bytes()).decode("utf-8").splitlines():
        head, _, shapes = line.partition(" ")
        word = prev[:int(head[0])] + head[1:]
        out[word], prev = shapes, word
    return out


def build(src: Path, out: Path = DICT) -> int:
    """cmudict-en-us.dict (one pronunciation per line, first one kept) → the front-coded shape file. Returns the words."""
    rows: dict[str, str] = {}
    for line in src.read_text(encoding="utf-8").splitlines():
        word, _, phones = line.strip().partition(" ")
        if re.fullmatch(r"[a-z']+", word) and word not in rows:
            rows[word] = code([re.sub(r"\d", "", p) for p in phones.split()])
    lines, prev = [], ""
    for word in sorted(rows):
        n = 0
        while n < min(len(prev), len(word), 9) and prev[n] == word[n]:
            n += 1
        lines.append(f"{n}{word[n:]} {rows[word]}")
        prev = word
    out.write_bytes(lzma.compress(("\n".join(lines) + "\n").encode("utf-8"), preset=9 | lzma.PRESET_EXTREME))
    return len(rows)


def _spell(word: str) -> list[str]:
    phones, i = [], 0
    word = word.removesuffix("e") if len(word) > 3 and word.endswith("e") else word  # a silent final e
    while i < len(word):
        for letters, ph in SPELL:
            if word.startswith(letters, i):
                phones += ph
                i += len(letters)
                break
        else:
            i += 1
    return phones


def codes(word: str) -> str:
    """One script word, as it is spelled in the script → its shape string (lowercase = a vowel)."""
    w = re.sub(r"[^a-z0-9']", "", word.lower()).strip("'")
    if not w:
        return ""
    found = _dict().get(w)
    if found:
        return found
    if w.isdigit():
        return "".join(codes(DIGITS[d]) for d in w)
    if w.endswith("'s") and _dict().get(w[:-2]):
        return _dict()[w[:-2]] + "B"
    return code(_spell(w))


def shapes(word: str, t: float, e: float) -> list[list]:
    """[[time, shape], ...] for one word spoken from t to e: each phone's share of the time (vowels twice a consonant's),
    neighbours with the same shape merged."""
    cs = codes(word)
    if not cs or e <= t:
        return []
    weights = [2.0 if c.islower() else 1.0 for c in cs]
    step, now, out = (e - t) / sum(weights), t, []
    for c, w in zip(cs, weights):
        m = c.upper()
        if not out or out[-1][1] != m:
            out.append([round(now, 3), m])
        now += w * step
    return out


def add(words: list[dict]) -> list[dict]:
    """Each word gets "m": its mouth shapes, then an X (rest) when a pause follows. Returns the same list."""
    for k, w in enumerate(words):
        m = shapes(str(w.get("w", "")), float(w["t"]), float(w["e"]))
        nxt = words[k + 1]["t"] if k + 1 < len(words) else None
        if nxt is None or nxt - w["e"] > REST:
            m.append([round(float(w["e"]), 3), "X"])
        w["m"] = m
    return words


if __name__ == "__main__":
    if sys.argv[1:2] != ["build"] or len(sys.argv) != 3:
        sys.exit("usage: python -m orchestrator.studio.reel.lips build <cmudict-en-us.dict>")
    print(f"{build(Path(sys.argv[2]))} words → {DICT}")
