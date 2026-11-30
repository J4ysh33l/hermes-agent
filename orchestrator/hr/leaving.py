"""When someone leaves: ``/hr terminate`` (the termination letter, then their Microsoft 365 account off and
a Slack reminder) and the relieving letter that ``/hr certificate`` makes next to the experience certificate.

Both letters are Word files on your letterhead in ``$HERMES_HOME/hr/templates/`` (private repo, ``hr/``):

``termination.docx``: {{ref}} {{date}} {{first}} {{as_position}} {{end}} ({{email}} if you add it)
``relieving.docx``:   {{date}} {{ref}} {{name}} {{position}} {{start}} {{end}} {{his}} {{him}}

``/hr terminate`` takes one person or several (each ``Name:`` line, or each line, is one): their name, the last working day and the email the letter goes to
(a personal one: their work mailbox is turned off right after). Lines (``Name:`` ``Last day:`` ``Mail:``,
optional ``Work:`` ``Position:``) or one line ``Rahul Sharma, 15/12/2026, rahul@gmail.com``.
The work account is found by ``Work:``, else by the full name (exactly one account must have it). The
letter's Ref.No comes from the same register as the certificates (``certificates.json``).
No model is used.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date

from . import certificate
from .offer import EMAIL, _date, _lines, _position, long_date

RELIEVING = "relieving.docx"
TERMINATION = "termination.docx"
KEYS = {"name": "name", "full name": "name", "employee": "name", "employee name": "name",
        "end": "end", "end date": "end", "last day": "end", "last working day": "end", "lwd": "end",
        "date": "end", "relieving": "end", "relieving date": "end",
        "mail": "email", "email": "email", "email id": "email", "personal email": "email", "personal mail": "email",
        "to": "email", "work": "work", "work email": "work", "work mail": "work", "outlook": "work",
        "office email": "work", "position": "position", "role": "position", "designation": "position"}
LEAD = re.compile(r"(?i)^\s*(end date|last working day|last day|lwd|end|on|till|until|by)\b[\s:=-]*")


@dataclass(frozen=True)
class Leaver:
    name: str
    end: date
    email: str  # where the letter goes
    work: str = ""  # their Microsoft 365 address, when given
    position: str = ""

    @property
    def first(self) -> str:
        return self.name.split()[0]


FIND_EMAIL = re.compile(r"[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>().]+")
FIND_DATE = re.compile(r"\b\d{1,2}[/-]\d{1,2}[/-]\d{4}\b|\b\d{4}-\d{2}-\d{2}\b|"
                       r"\b\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9},?\s+\d{4}\b|\b[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}\b")


def _free(text: str) -> dict[str, str]:
    """'Rahul Sharma, 15/12/2026, rahul@gmail.com' (any order; commas optional): emails, a date, the name."""
    raw: dict[str, str] = {"emails": " ".join(FIND_EMAIL.findall(text))}
    rest = FIND_EMAIL.sub(" ", text)
    found = FIND_DATE.search(rest)
    if found:
        raw["end"] = re.sub(r"(?<=\d)(st|nd|rd|th)\b", "", found.group(0))
        rest = rest[:found.start()] + " " + rest[found.end():]
    rest = re.sub(r"(?i)\b(end date|last working day|last day|lwd|mail|email|on|till|until|by)\b", " ", rest)
    raw["name"] = " ".join(re.sub(r"[,;:=\n]+|\s-\s", " ", rest).split()).strip(" .-")
    return raw


PERSONAL = ("name", "email", "work")  # never shared from one person to the others


def _blocks(text: str) -> tuple[list[dict[str, str]], list[str]]:
    """One raw dict per person. Lines: each Name: starts a person, a line written once is for everyone
    (e.g. one Last day: for all). One line each: every line with an email address is a person."""
    lines = _lines(text)
    if any(label in KEYS for label, _v in lines):
        unknown = [f"Not understood: '{label}'" for label, _v in lines if label not in KEYS]
        pairs = [(KEYS[label], value) for label, value in lines if label in KEYS]
        starts = [i for i, (k, _v) in enumerate(pairs) if k == "name"] or [0]
        counts: dict[str, int] = {}
        for k, _v in pairs:
            counts[k] = counts.get(k, 0) + 1
        shared = {k: v for k, v in pairs if counts[k] == 1 and k not in PERSONAL}
        people = []
        for n, start in enumerate(starts):
            end = starts[n + 1] if n + 1 < len(starts) else len(pairs)
            own = dict(pairs[:start] if n == 0 else []) | dict(pairs[start:end])
            people.append({**shared, **own})
        return people, unknown
    rows = [ln for ln in text.splitlines() if ln.strip()]
    if sum(1 for ln in rows if FIND_EMAIL.search(ln)) > 1:
        return [_free(ln) for ln in rows], []
    return [_free(text)], []


def _one(raw: dict[str, str], domain: str, who: str) -> tuple[Leaver | None, list[str]]:
    emails = (raw.pop("emails", "") or "").split()
    for address in emails:  # the free form: one on your domain is the work account
        on_domain = domain and address.lower().endswith("@" + domain.lower())
        raw.setdefault("work" if on_domain else "email", address)
    problems = []
    name = " ".join(raw.get("name", "").split())
    if not name:
        problems.append("Name is missing (Name: …, Last day: dd/mm/yyyy, Mail: their personal email)")
    if not raw.get("end"):
        problems.append("The last working day is missing (Last day: dd/mm/yyyy)")
    email = raw.get("email", "").strip()
    if not email:
        problems.append("Mail is missing: their personal email for the letter (their work mailbox is turned off "
                        "right after it goes)")
    for label, value in (("Mail", email), ("Work", raw.get("work", "").strip())):
        if value and not EMAIL.match(value):
            problems.append(f"{label}: '{value}' is not an email address")
    if email and domain and email.lower().endswith("@" + domain.lower()):
        problems.append(f"Mail: {email} is their work mailbox, which is turned off right after the letter goes. "
                        f"Give a personal email (Work: {email} names the account to turn off).")
    end = None
    if raw.get("end"):
        try:
            end = _date(LEAD.sub("", raw["end"]))
        except ValueError as exc:
            problems.append(f"Last day: {exc}")
    if problems or end is None:
        return None, [who + p for p in problems]
    title = name.title() if name == name.lower() else name
    return Leaver(title, end, email, raw.get("work", "").strip(),
                  _position(raw["position"]) if raw.get("position") else ""), []


def parse_all(text: str, today: date, domain: str = "") -> tuple[list[Leaver], list[str]]:
    """(everyone, problems); any problem means nobody. ``domain``: your company's mail domain: an address
    on it is a work account, never where a letter goes."""
    blocks, problems = _blocks(text)
    people = []
    for n, raw in enumerate(blocks, 1):
        label = " ".join(raw.get("name", "").split()) or f"Person {n}"
        found, wrong = _one(dict(raw), domain, f"{label}: " if len(blocks) > 1 else "")
        problems += wrong
        if found:
            people.append(found)
    seen: dict[str, str] = {}
    for p in people:
        for key in (p.name.lower(), p.email.lower(), p.work.lower()):
            if key and key in seen and seen[key] != p.name:
                problems.append(f"{p.name} and {seen[key]} share '{key}': each person needs their own")
            elif key and key in seen:
                problems.append(f"{p.name} is in the list twice")
            seen.setdefault(key, p.name)
    return ([] if problems else people), list(dict.fromkeys(problems))


def parse(text: str, today: date, domain: str = "") -> tuple[Leaver | None, list[str]]:
    """One person (the first, when the message has several)."""
    people, problems = parse_all(text, today, domain)
    return (people[0] if people else None), problems


def termination_values(p: Leaver, ref: str, today: date) -> dict[str, str]:
    return {"ref": ref, "date": long_date(today), "first": p.first, "name": p.name,
            "as_position": f" as {p.position}" if p.position else "", "end": long_date(p.end), "email": p.email}


def relieving_values(p: certificate.Person, ref: str, today: date) -> dict[str, str]:
    _he, his, him = certificate.PRONOUNS[p.pronoun]
    return {"date": long_date(today), "ref": ref, "name": p.name, "position": p.position,
            "start": long_date(p.start), "end": long_date(p.end), "his": his, "him": him}


def _safe(name: str) -> str:
    return re.sub(r"[^\w .-]", "", name).strip() or "Employee"


def termination_stem(p: Leaver) -> str:
    return f"Termination Letter - {_safe(p.name)}"


def relieving_stem(p: certificate.Person) -> str:
    return f"Relieving Letter - {_safe(p.name)}"


def key_part(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:40] or "person"
