"""Telegram text in standard markdown (Hermes converts it to Telegram's format on delivery)."""

from __future__ import annotations

import re
from datetime import datetime
from zoneinfo import ZoneInfo

from .items import Item, Markets, Quote, SourceResult

ICONS = {"slack": "💬", "gmail": "✉️", "outlook": "📧", "news": "📰"}
WORK_SOURCES = ("gmail", "outlook", "slack")
SOURCE_LABELS = {"slack": "Slack", "gmail": "Gmail", "outlook": "Outlook", "news": "News", "markets": "Markets"}
PRIVATE_SHOWN = 8
TELEGRAM_BUDGET = 3800  # one message is 4096 characters of visible text; Hermes adds its job header and a badge
MARKUP = re.compile(r"\*\*|(?<!\w)_|_(?!\w)")


def source_label(name: str) -> str:
    """'gmail:work' → 'Gmail (work)'."""
    base, _, account = name.partition(":")
    label = SOURCE_LABELS.get(base, base)
    return f"{label} ({account})" if account else label
MARKDOWN_SPECIALS = re.compile(r"[*_`\[\]]")
MORE_LIMIT = 80


def plain(text: str) -> str:
    """Titles come from outside; strip characters that would break the markdown."""
    return MARKDOWN_SPECIALS.sub("", text or "").strip()


def indian_grouping(value: float) -> str:
    """1047381.2 -> '10,47,381' (lakh/crore grouping)."""
    whole = str(round(value))
    if len(whole) <= 3:
        return whole
    head, tail = whole[:-3], whole[-3:]
    pairs = [head[max(0, i - 2):i] for i in range(len(head), 0, -2)][::-1]
    return ",".join(pairs) + "," + tail


def _arrow(pct: float | None) -> str:
    if pct is None:
        return ""
    return f" {'▲' if pct >= 0 else '▼'}{abs(pct):.2f}%"


def _price(q: Quote) -> str:
    if q.unit == "%":
        return f"{q.price:.2f}%"
    if q.unit == "$/oz":
        return f"${q.price:,.0f}/oz"
    return f"{q.price:,.2f}" if q.price < 1000 else f"{q.price:,.0f}"


def markets_block(m: Markets, tz: ZoneInfo) -> list[str]:
    """One price a line, under its market. Gold shows India's own rate; the world price converted to
    rupees stands in only when that is missing."""
    groups: dict[str, list[Quote]] = {}
    for q in m.quotes:
        groups.setdefault(q.group or "Other", []).append(q)
    gold = [f"• World: {_price(q)}{_arrow(q.change_pct)}" for q in groups.pop("Gold", [])]
    if m.india_gold:
        g = m.india_gold
        gold.append(f"• India, 24K before GST: ₹{indian_grouping(g.price_10g)}/10g{_arrow(g.change_pct)}"
                    f" ({_short_date(g.date)})")
    elif m.gold_inr_10g:
        gold.append(f"• In rupees, before duty and GST: ₹{indian_grouping(m.gold_inr_10g)}/10g")
    lines = ["**📈 Markets** (last close)"]
    for group, quotes in groups.items():
        day = quotes[0].day or datetime.fromtimestamp(quotes[0].as_of, tz).strftime("%a")
        lines += ["", f"**{plain(group)}**" + ("" if group == "Rates and FX" else f" ({day})")]
        lines += [f"• {plain(q.label)}: {_price(q)}{_arrow(q.change_pct)}" for q in quotes]
    if gold:
        lines += ["", "**Gold**", *gold]
    return lines


def _short_date(published: str) -> str:
    """IBJA writes dd/mm/yyyy; show '20 Nov'."""
    try:
        return datetime.strptime(published, "%d/%m/%Y").strftime("%d %b")
    except ValueError:
        return published


def _who(item: Item) -> str:
    """'Asha Rao <asha@x.com>' → 'Asha Rao'; a bare address stays as it is."""
    return plain(item.sender.split("<")[0].strip().strip('"') or item.sender.strip("<> "))


def _mail_line(item: Item, line: str) -> str:
    """Who and what; the sender is not repeated when the model's line already opens with their name."""
    who, body = _who(item), plain(line or item.title)
    return f"• {body}" if line and body.startswith(who) else f"• {who}: {body}"


def _slack_line(item: Item, line: str) -> str:
    """The point first, then who said it. Without a model line: who, then their words."""
    who = _who(item)
    if not line:
        return f"• {who}: {plain(item.title)}"
    body = plain(line)
    names = [n.strip() for n in who.split(",") if n.strip()]
    return f"• {body}" if any(body.startswith(n) for n in names) else f"• {body} ({who})"


def _mail_section(source: str, picked: list[Item], lines: dict[str, str], private: list[Item],
                  rest: list[Item]) -> list[str]:
    """Gmail under each account, Outlook as one. Accounts with nothing to read share one line."""
    accounts: dict[str, tuple[list[Item], list[Item], list[Item]]] = {}
    for bucket, items in enumerate((picked, private, rest)):
        for item in items:
            if item.source == source:
                accounts.setdefault(item.where if source == "gmail" else "", ([], [], []))[bucket].append(item)
    if not accounts:
        return []
    out = ["", f"**{ICONS[source]} {SOURCE_LABELS[source]}**"]
    quiet = []
    for account, (chosen, money, others) in accounts.items():
        if not chosen and not money:
            quiet.append(f"{plain(account)} ({len(others)} new)" if account else f"{len(others)} new")
            continue
        if account and account != SOURCE_LABELS[source]:
            out += ["", f"**{plain(account)}**"]
        out += [_mail_line(item, lines.get(item.uid, "")) for item in chosen]
        if money:
            out.append(f"💳 Money & HR · {len(money)}")
            out += [f"• {plain(item.title)}" for item in money[:PRIVATE_SHOWN]]
            if len(money) > PRIVATE_SHOWN:
                out.append(f"…and {len(money) - PRIVATE_SHOWN} more")
    if quiet:
        out += [*([""] if len(quiet) < len(accounts) else []), "Nothing that needs you: " + ", ".join(quiet)]
    return out


def _slack_section(picked: list[Item], lines: dict[str, str], rest: list[Item], order: tuple[str, ...]) -> list[str]:
    """One heading per channel, its points below. Your groups set the order and are named beside the
    channel; one-to-one DMs share a heading."""
    slack = [i for i in picked if i.source == "slack"]
    if not slack:
        quiet = sum(1 for i in rest if i.source == "slack")
        return ["", f"**{ICONS['slack']} Slack**", f"Nothing that needs you: {quiet} new"] if quiet else []
    dms, other = (order[0], order[-1]) if order else ("Direct messages", "Channels")
    channels: dict[str, list[str]] = {}
    for item in sorted(slack, key=lambda i: order.index(i.topic) if i.topic in order else len(order)):
        place = item.where.removesuffix(" (thread)")
        if item.topic == dms or place == item.sender:
            who, body = plain(place), plain(lines.get(item.uid, "") or item.title)
            channels.setdefault(plain(dms), []).append(f"• {body}" if body.startswith(who) else f"• {who}: {body}")
            continue
        heading = plain(place) + (f" · {plain(item.topic)}" if item.topic and item.topic != other else "")
        channels.setdefault(heading, []).append(_slack_line(item, lines.get(item.uid, "")))
    out = ["", f"**{ICONS['slack']} Slack**"]
    for heading, points in channels.items():
        out += ["", f"**{heading}**", *points]
    return out


def _news_section(picked: list[Item], lines: dict[str, str]) -> list[str]:
    topics: dict[str, list[str]] = {}
    for item in picked:
        if item.source == "news":
            topics.setdefault(plain(item.topic), []).append(
                f"• {plain(lines.get(item.uid, '') or item.title)} ({plain(item.where)})")
    if not topics:
        return []
    out = ["", f"**{ICONS['news']} News**"]
    for topic, points in topics.items():
        out += ["", f"**{topic}**", *points]
    return out


def _more_line(rest: list[Item]) -> list[str]:
    counts = [(SOURCE_LABELS[s], sum(1 for i in rest if i.source == s)) for s in (*WORK_SOURCES, "news")]
    shown = " · ".join(f"{n} {label}" for label, n in counts if n)
    return ["", f"Not shown: {shown}. All headlines: /brief more"] if shown else []


def brief_text(
    *, day: datetime, ranked: list[Item], lines: dict[str, str], rest: list[Item], markets: Markets | None,
    results: list[SourceResult], model: str, tz: ZoneInfo, private: list[Item] | None = None,
    slack_order: tuple[str, ...] = (),
) -> str:
    """Sections in a fixed order: Markets, Gmail (by account), Outlook, Slack (by channel), News (by topic).
    No links: they cost space; the saved edition keeps every URL for when one is asked for. The brief
    is one Telegram message: past TELEGRAM_BUDGET the lowest-ranked work items, then headlines,
    move into the 'Not shown' counts."""
    picked, overflow = list(ranked), list(rest)
    while True:
        text = _compose(day, picked, lines, overflow, markets, results, model, tz, private or [], slack_order)
        if visible_length(text) <= TELEGRAM_BUDGET or not picked:
            return text
        cut = next((i for i in reversed(picked) if i.source != "news"), picked[-1])
        picked.remove(cut)
        overflow.append(cut)


def visible_length(text: str) -> int:
    """What Telegram counts against its limit: bold/italic markers are entities, not text."""
    return len(MARKUP.sub("", text))


def _compose(day: datetime, picked: list[Item], lines: dict[str, str], rest: list[Item], markets: Markets | None,
             results: list[SourceResult], model: str, tz: ZoneInfo, private: list[Item],
             slack_order: tuple[str, ...]) -> str:
    out = [f"**Morning brief · {day.strftime('%a %d %b')}**"]
    if markets and (markets.quotes or markets.india_gold):
        out += [""] + markets_block(markets, tz)
    body: list[str] = []
    for source in ("gmail", "outlook"):
        body += _mail_section(source, picked, lines, private, rest)
    body += _slack_section(picked, lines, rest, slack_order)
    body += _news_section(picked, lines)
    out += body or ["", "Nothing new since the last brief."]
    out += _more_line(rest)
    out += _problems(results, markets, model, bool(picked))
    return "\n".join(out).strip()


def _problems(results: list[SourceResult], markets: Markets | None, model: str, had_items: bool) -> list[str]:
    notes = []
    for r in results:
        if r.error_kind == "auth":
            notes.append(f"🔑 {source_label(r.name)} needs a new login: {r.error}")
        elif r.error:
            notes.append(f"⚠️ {source_label(r.name)} not included: {r.error}")
    if markets and markets.errors:
        notes.append("⚠️ Markets missing: " + "; ".join(markets.errors[:4]))
    if had_items and not model:
        notes.append("⚠️ No model answered, so items are in time order, not ranked.")
    return ["", *notes] if notes else []


def more_text(edition: dict, everything: bool = False) -> str:
    """Every headline of the edition by topic; with ``everything``, Slack and mail too."""
    items = [i for i in (edition.get("top") or []) + (edition.get("rest") or [])
             if everything or i.get("source") == "news"]
    if not items:
        return "Nothing saved for the latest brief." if everything else "No headlines in the latest brief."
    out = [f"**{'All items' if everything else 'All headlines'} · {edition.get('day', '')}** ({len(items)})"]
    groups: dict[str, list[dict]] = {}
    for item in items:
        by_place = item.get("source") in ("slack", "gmail")
        key = ((item.get("where") or "").removesuffix(" (thread)") if by_place else item.get("topic")) \
            or SOURCE_LABELS.get(item.get("source", ""), item.get("source", ""))
        groups.setdefault(key, []).append(item)
    shown = 0
    for key, entries in groups.items():
        out += ["", f"**{plain(key)}**"]
        for item in entries:
            if shown >= MORE_LIMIT:
                out.append(f"… and {len(items) - shown} more in the saved edition file.")
                return "\n".join(out)
            by_place = item.get("source") in ("slack", "gmail")
            where = "" if by_place or not item.get("where") else f" ({plain(item['where'])})"
            out.append(f"• {plain(item.get('title', ''))}{where}")
            shown += 1
    return "\n".join(out)
