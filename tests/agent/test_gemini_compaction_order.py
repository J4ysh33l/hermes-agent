"""Compaction can leave a tool round as the first row after the system prompt: the summary then rides the
user row behind it. Gemini rejects that request ("function call turn comes immediately after a user turn
or after a function response turn"), so both Gemini wires must open with a user turn."""

from __future__ import annotations

import importlib
from itertools import pairwise
from unittest.mock import MagicMock, patch

import pytest

import providers
from agent.agent_runtime_helpers import repair_message_sequence, sanitize_api_messages
from agent.context_compressor import ContextCompressor
from agent.gemini_native_adapter import build_gemini_request


def _round(n: int, size: int = 10) -> list[dict]:
    call = {"id": f"c{n}", "type": "function", "function": {"name": "read", "arguments": "{}"}}
    return [{"role": "assistant", "content": "", "tool_calls": [call]},
            {"role": "tool", "tool_call_id": f"c{n}", "content": "r" * size}]


def _contents(messages: list[dict]) -> list[dict]:
    return build_gemini_request(model="gemini-3.1-flash-lite", messages=messages)["contents"]


@pytest.fixture()
def interaction_input():
    providers.get_provider_profile("gemini")  # discovery imports the bundled plugin
    wire = importlib.import_module("plugins.model_providers.gemini.interactions")
    return lambda messages: wire.build_interactions_request(model="gemini-3.1-flash-lite", messages=messages)["input"]


@pytest.fixture()
def compacted() -> list[dict]:
    """What a real compaction sends when its kept tail begins with a tool round."""
    history = [{"role": "system", "content": "s"}, {"role": "user", "content": "first ask"}]
    for n in range(8):
        history += _round(n, 3000)
    history += [*_round(8), {"role": "user", "content": "next ask"}, *_round(9)]
    compressor = ContextCompressor(model="test/model", protect_first_n=0, protect_last_n=5, quiet_mode=True,
                                   config_context_length=8000)
    compressor.tail_token_budget = 300
    summary = MagicMock()
    summary.choices[0].message.content = "## Goal\nSUMMARY-MARK"
    summary.choices[0].finish_reason = "stop"
    with patch("agent.context_compressor.call_llm", return_value=summary):
        out = [dict(m) for m in compressor.compress(history, force=True)]
    assert len(out) < len(history)
    repair_message_sequence(None, out)
    return sanitize_api_messages(out)


ALREADY_SAVED = [{"role": "system", "content": "s"}, *_round(1), {"role": "user", "content": "SUMMARY-MARK next ask"}]


def test_compaction_still_produces_the_shape_this_file_guards(compacted):
    assert compacted[1]["role"] == "assistant" and compacted[1]["tool_calls"]


@pytest.mark.parametrize("saved", [False, True])
def test_generate_content_opens_with_a_user_turn(compacted, saved):
    contents = _contents(ALREADY_SAVED if saved else compacted)
    assert contents[0]["role"] == "user" and "functionResponse" not in contents[0]["parts"][0]
    assert "functionCall" in contents[1]["parts"][-1] and "functionResponse" in contents[2]["parts"][0]
    assert all(a["role"] != b["role"] for a, b in pairwise(contents))
    assert "SUMMARY-MARK" in str(contents)


@pytest.mark.parametrize("saved", [False, True])
def test_interactions_opens_with_a_user_step(interaction_input, compacted, saved):
    steps = interaction_input(ALREADY_SAVED if saved else compacted)
    assert [s["type"] for s in steps[:4]] == ["user_input", "thought", "function_call", "function_result"]
    assert "SUMMARY-MARK" in str(steps)


def test_a_history_that_opens_with_the_user_is_unchanged(interaction_input):
    history = [{"role": "user", "content": "ask"}, *_round(1)]
    contents, steps = _contents(history), interaction_input(history)
    assert contents[0]["parts"] == [{"text": "ask"}] and len(contents) == 3
    assert steps[0]["content"] == [{"type": "text", "text": "ask"}] and len(steps) == 4
    assert _contents([]) == [] and interaction_input([]) == []
