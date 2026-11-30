"""When someone leaves: ``/hr terminate`` (the termination letter, then their Microsoft 365 account off and
a Slack reminder) and the relieving letter that ``/hr certificate`` makes next to the experience certificate.

Both letters are Word files on your letterhead in ``$HERMES_HOME/hr/templates/`` (private repo, ``hr/``):

``termination.docx``: {{date}} {{first}} {{talk_date}} {{as_position}} {{end}} {{email}}
``relieving.docx``:   {{date}} {{ref}} {{name}} {{position}} {{start}} {{end}} {{his}} {{him}}

``/hr terminate`` takes one person: their name, the last working day and the email the letter goes to
(a personal one: their work mailbox is turned off right after). Lines (``Name:`` ``Last day:`` ``Mail:``,
optional ``Work:`` ``Position:`` ``Talk:``) or one line ``Rahul Sharma, 15/12/2026, rahul@gmail.com``.
The work account is found by ``Work:``, else by the full name (exactly one account must have it).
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
        "office email": "work", "position": "position", "role": "position", "designation": "position",
        "talk": "talk", "talked": "talk", "conversation": "talk", "discussed": "talk", "discussed on": "talk",
        "meeting": "talk"}
LEAD = re.compile(r"(?i)^\s*(end date|last working day|last day|lwd|end|on|till|until|by)\b[\s:=-]*")


@dataclass(frozen=True)
class Leaver:
    name: str
    end: date
    email: str  # where the letter goes
    work: str = ""  # their Microsoft 365 address, when given
    position: str = ""
    talk: date | None = None  # the conversation the letter follows; None = the day it is made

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


def parse(text: str, today: date, domain: str = "") -> tuple[Leaver | None, list[str]]:
    """(the leaver, problems). ``domain``: your company's mail domain: an address on it is their work
    account, never where the letter goes."""
    lines = _lines(text)
    keyed = any(label in KEYS for label, _v in lines)
    raw = {KEYS[label]: value for label, value in lines if label in KEYS} if keyed else _free(text)
    unknown = [f"Not understood: '{label}'" for label, _v in lines if label not in KEYS] if keyed else []
    emails = (raw.pop("emails", "") or "").split()
    for address in emails:  # the free form: one on your domain is the work account
        on_domain = domain and address.lower().endswith("@" + domain.lower())
        raw.setdefault("work" if on_domain else "email", address)
    problems = list(unknown)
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
    end = talk = None
    for key, label in (("end", "Last day"), ("talk", "Talk")):
        if raw.get(key):
            try:
                found = _date(LEAD.sub("", raw[key]))
            except ValueError as exc:
                problems.append(f"{label}: {exc}")
                continue
            end, talk = (found, talk) if key == "end" else (end, found)
    if talk and talk > today:
        problems.append(f"Talk: {long_date(talk)} has not come yet")
    if problems or end is None:
        return None, problems
    title = name.title() if name == name.lower() else name
    return Leaver(title, end, email, raw.get("work", "").strip(),
                  _position(raw["position"]) if raw.get("position") else "", talk), []


def termination_values(p: Leaver, today: date) -> dict[str, str]:
    return {"date": long_date(today), "first": p.first, "talk_date": long_date(p.talk or today),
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
