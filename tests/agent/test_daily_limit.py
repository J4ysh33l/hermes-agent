"""A used-up per-day quota ends the turn at once, naming when it reopens; shorter throttles still wait."""

import time

import pytest

from agent import turn_api_error
from agent.agent_runtime_helpers import extract_api_error_context
from agent.error_classifier import FailoverReason, classify_api_error
from agent.retry_utils import daily_limit_reset_seconds, reset_delay_from_message
from agent.turn_retry_state import TurnRetryState
from tests.agent import test_welcome_tier_recovery as free_tier

GEMINI = "https://generativelanguage.googleapis.com/v1beta"
MODEL = "gemini-3.1-flash-lite"
DAILY = ("Gemini HTTP 429 (too_many_requests): Rate limit exceeded for model gemini-3.1-flash-lite "
         "(limit: 500 requests per day on Free Tier). Please retry in 2h37m37s.")
PER_MINUTE = "Gemini HTTP 429 (too_many_requests): limit: 15 requests per minute. Please retry in 12.5s."


def _settle(message, monkeypatch, *, fallback=False):
    """Run the first failed attempt of three; returns (verdict, waits)."""
    error = free_tier.MockAPIError(message, status_code=429)
    classified = classify_api_error(error, provider="gemini", model=MODEL, base_url=GEMINI)
    assert classified.reason == FailoverReason.rate_limit
    waits = []
    monkeypatch.setattr(turn_api_error, "compute_error_backoff", lambda *a, **k: waits.append(1) or 1.0)
    monkeypatch.setattr(turn_api_error, "interruptible_backoff_sleep", lambda *a, **k: None)
    monkeypatch.setattr("agent.conversation_loop._arm_fallback_restart", lambda agent, msgs, prompt, retry: prompt)
    agent = free_tier.TestTerminalResultsCarryTheFreeTierBlock._terminal_agent()
    agent.provider, agent.base_url, agent.model, agent.api_mode = "gemini", GEMINI, MODEL, "chat_completions"
    agent._client_log_context = lambda: ""
    agent._summarize_api_error = str
    agent._buffer_diagnostic_status = lambda *a: None
    agent._try_recover_primary_transport = lambda *a, **k: False
    agent._try_activate_fallback = lambda **k: fallback
    verdict = turn_api_error.settle_unrecovered_error(
        agent, api_error=error, classified=classified, _retry=TurnRetryState(), status_code=429,
        error_msg=message.lower(), is_context_length_error=False, is_rate_limited=True, _is_zai_coding_overload=False,
        _provider="gemini", _base=GEMINI, _model=MODEL, messages=[], api_messages=[], api_kwargs=None,
        active_system_prompt="", conversation_history=[], approx_tokens=10, retry_count=1, max_retries=3,
        compression_attempts=0, api_call_count=1, error_context=extract_api_error_context(error))
    return verdict, waits


def test_a_daily_limit_ends_the_turn_without_waiting_and_names_the_reset_time(monkeypatch):
    verdict, waits = _settle(DAILY, monkeypatch)
    assert waits == [] and verdict.action == "return"
    text = verdict.result["final_response"]
    assert text.startswith("Daily limit reached for ")
    resets = {time.strftime("%H:%M", time.localtime(time.time() + 9457 - ago)) for ago in (0, 60)}
    assert any(f"Limit resets at {clock} (in 2h 38m)" in text for clock in resets)


def test_a_daily_limit_still_moves_to_a_backup_provider_first(monkeypatch):
    verdict, waits = _settle(DAILY, monkeypatch, fallback=True)
    assert waits == [] and verdict.action == "break" and verdict.result is None


def test_a_per_minute_limit_still_waits_and_retries(monkeypatch):
    verdict, waits = _settle(PER_MINUTE, monkeypatch)
    assert waits == [1] and verdict.action == "fallthrough"


def test_a_daily_quota_with_a_short_wait_is_retried():
    error = free_tier.MockAPIError("500 requests per day. Please retry in 40s", status_code=429)
    assert daily_limit_reset_seconds(error) is None


@pytest.mark.parametrize("text, seconds", [
    ("Please retry in 2h37m37s.", 9457.0), ("Please retry in 2h37m37.5s", 9457.5), ("Please retry in 12.5s.", 12.5),
    ("retry in 5m", 300.0), ("Please retry in 500ms", None), ("Please retry in a few minutes", None),
])
def test_geminis_retry_in_wording_is_read_as_seconds(text, seconds):
    assert reset_delay_from_message(text) == seconds
