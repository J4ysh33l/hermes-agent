"""Every Telegram command this fork adds, in one table. Rules for every command (checked by
tests/test_commands.py): its first word ``help``, ``-help``, ``--help``, ``-h`` or ``?`` prints its
own help and ``/menu`` lists it. A command calls a model only when you ask it to read a sentence or
write drafts (``/slack draft``, ``/meet <sentence>``), always through the logged ``orchestrator.llm``.

Hermes owns ``/help`` (its own commands), so ours is ``/menu``.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

from orchestrator.myday.game import with_badge

HELP_WORDS = frozenset({"help", "-help", "--help", "-h", "?"})


@dataclass(frozen=True)
class ChatCommand:
    name: str
    summary: str  # one line, shown in /menu
    help_text: str  # full usage, shown by /<name> help
    run: Callable[[str], str]  # raw arguments -> reply


def _brief(args: str) -> str:
    from orchestrator.brief.cli import handle_chat_command

    return handle_chat_command(args)


def _brief_help() -> str:
    from orchestrator.brief.cli import CHAT_HELP

    return CHAT_HELP


def _usage(args: str) -> str:
    from orchestrator.usage import handle_chat_command

    return handle_chat_command(args)


def _usage_help() -> str:
    from orchestrator.usage import USAGE_HELP

    return USAGE_HELP


def _slack(args: str) -> str:
    from orchestrator.outreach.chat import handle_slack

    return handle_slack(args)


def _meet(args: str) -> str:
    from orchestrator.outreach.chat import handle_meet

    return handle_meet(args)


def _outreach_help(name: str) -> str:
    from orchestrator.outreach import chat

    return {"slack": chat.SLACK_HELP, "meet": chat.MEET_HELP}[name]


def _hr(args: str) -> str:
    from orchestrator.hr.chat import handle

    return handle(args)


def _hr_help() -> str:
    from orchestrator.hr.chat import HR_HELP

    return HR_HELP


def _recap(args: str) -> str:
    from orchestrator.recap.cli import handle

    return handle(args)


def _resume(args: str) -> str:
    from orchestrator.recap.resume import handle

    return handle(args)


def _resume_help() -> str:
    from orchestrator.recap.resume import HELP

    return HELP


def _notes(args: str) -> str:
    from orchestrator.notes.chat import handle

    return handle(args)


def _notes_help() -> str:
    from orchestrator.notes.chat import HELP

    return HELP


def _watch(args: str) -> str:
    from orchestrator.watch.chat import handle

    return handle(args)


def _watch_help() -> str:
    from orchestrator.watch.chat import HELP

    return HELP


def _backtest(args: str) -> str:
    from orchestrator.backtest.chat import handle

    return handle(args)


def _backtest_help() -> str:
    from orchestrator.backtest.chat import HELP

    return HELP


def _studio(args: str) -> str:
    from orchestrator.studio.chat import handle

    return handle(args)


def _edit(args: str) -> str:
    from orchestrator.edit.chat import handle
    return handle(args)


def _edit_help() -> str:
    from orchestrator.edit.chat import HELP
    return HELP


def _studio_help() -> str:
    from orchestrator.studio.chat import HELP

    return HELP


def _recap_help() -> str:
    from orchestrator.recap.cli import HELP

    return HELP


def _myday(name: str) -> Callable[[str], str]:
    def run(args: str) -> str:
        from orchestrator.myday import chat

        return getattr(chat, f"handle_{name}")(args)

    return run


def _myday_help(name: str) -> str:
    from orchestrator.myday import chat

    return getattr(chat, f"{name.upper()}_HELP")


def table() -> tuple[ChatCommand, ...]:
    return (
        ChatCommand("brief", "Morning brief: full list, topics, watchlist, mutes", _brief_help(), _brief),
        ChatCommand("usage", "Tokens used per workflow and model, paid-tier cost, what to trim", _usage_help(),
                    _usage),
        ChatCommand("slack", "Send Slack messages as you: send, schedule, draft, approve", _outreach_help("slack"),
                    _slack),
        ChatCommand("meet", "Book Outlook meetings + Slack notes: 1:1s, all-hands, approve", _outreach_help("meet"),
                    _meet),
        ChatCommand("hr", "Payslips, interviews on one Teams link, the HR inbox sorted, replies, /hr list", _hr_help(), _hr),
        ChatCommand("day", "Today's tasks from To Do: done, top 3, snooze, points, streak", _myday_help("day"),
                    _myday("day")),
        ChatCommand("bills", "Bills (incl. found in Gmail): due timeline, reminders, mark paid", _myday_help("bills"),
                    _myday("bills")),
        ChatCommand("recap", "What is waiting on you: approvals, HR mail, due tasks, deadlines", _recap_help(),
                    _recap),
        ChatCommand("notes", "Smriti: summaries, tasks, PRDs and docs from your Teams meetings", _notes_help(),
                    _notes),
        ChatCommand("watch", "Tells you when a page adds something: job openings, uploads, posts", _watch_help(),
                    _watch),
        ChatCommand("studio", "Video, audio, b-roll and images on your server; /studio voice <text> (Kokoro)",
                    _studio_help(), _studio),
        ChatCommand("edit", "Your own footage cut and finished in a style (zero1, aevy, mine): /edit <Drive link>",
                    _edit_help(), _edit),
        ChatCommand("backtest", "Test a trading idea: AI asks, researches, codes; our engine runs it on NSE data",
                    _backtest_help(), _backtest),
        ChatCommand("resume", "Bring back an approval that expired without your yes", _resume_help(), _resume),
        ChatCommand("goals", "Work and personal goals, milestones, Sunday review", _myday_help("goals"),
                    _myday("goals")),
    )


def menu_text() -> str:
    lines = ["**Your commands** (only /slack draft, sentences to /slack or /meet, and /backtest ideas use the AI model)", ""]
    lines += [f"/{c.name} — {c.summary}" for c in table()]
    lines += ["", "Add `help` after any command for its options, e.g. /brief help",
              "Hermes' own commands: /help"]
    return "\n".join(lines)


def dispatch(name: str, raw_args: str) -> str:
    if name == "menu":
        return menu_text()
    command = next((c for c in table() if c.name == name), None)
    if command is None:
        return menu_text()
    first = (raw_args or "").strip().split(" ", 1)[0].lower()
    if not first or first in HELP_WORDS:
        return command.help_text
    return with_badge(command.run(raw_args))
