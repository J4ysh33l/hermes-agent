"""/stop interrupts work; it never throws away an answer that is already finished.

The turn's answer can be complete while the gateway still persists or sends it. /stop then used to
invalidate the run (its result was discarded as stale) and cancel the adapter task mid-send."""
import asyncio
from types import SimpleNamespace

import pytest

from gateway.config import GatewayConfig, Platform, PlatformConfig
from gateway.platforms.base import BasePlatformAdapter, SendResult
from gateway.platforms.event import MessageEvent, MessageType
from gateway.run import GatewayRunner
from gateway.session import SessionSource
from tests.waiting import async_wait_until

ANSWER = "the finished answer"


class _Adapter(BasePlatformAdapter):
    def __init__(self):
        super().__init__(PlatformConfig(enabled=True, token="x"), Platform.TELEGRAM)
        self.sent, self.sending, self.release_send = [], asyncio.Event(), asyncio.Event()
        self.release_send.set()

    async def connect(self, *, is_reconnect=False):
        return True

    async def disconnect(self):
        pass

    async def send(self, chat_id, content, reply_to=None, metadata=None):
        if ANSWER in content:
            self.sending.set()
            await self.release_send.wait()
        self.sent.append(content)
        return SendResult(success=True, message_id=str(len(self.sent)))

    async def get_chat_info(self, chat_id):
        return {"id": chat_id, "type": "private"}


class _Agent:
    session_id = "s"

    def __init__(self):
        self.interrupts = []

    def interrupt(self, *args, **kwargs):
        self.interrupts.append(args)


def _setup(monkeypatch, turn):
    """*turn(runner, key, generation)* stands in for the agent run; everything around it is real."""
    monkeypatch.setenv("TELEGRAM_ALLOWED_USERS", "u1")
    adapter = _Adapter()
    runner = GatewayRunner(config=GatewayConfig(platforms={Platform.TELEGRAM: PlatformConfig(enabled=True, token="x")}))
    runner.adapters = {Platform.TELEGRAM: adapter}
    adapter.gateway_runner = runner  # as the gateway does when it creates an adapter
    runner._wire_adapter_handlers(adapter)
    monkeypatch.setattr(
        runner, "_read_user_config", lambda: {"approvals": {"destructive_slash_confirm": False}}, raising=False)
    agent = _Agent()

    async def handle(event, source, key, generation):
        runner._session_state(key).turn.agent = agent
        await turn(runner, key, generation)
        # What ``_handle_message_with_agent`` does with the result of a run that is no longer current.
        return ANSWER if runner._is_session_run_current(key, generation) else None

    monkeypatch.setattr(runner, "_handle_message_with_agent", handle)
    source = SessionSource(platform=Platform.TELEGRAM, chat_id="c1", chat_type="dm", user_id="u1", user_name="t")
    return runner, adapter, agent, lambda text: MessageEvent(text=text, message_type=MessageType.TEXT, source=source)


def _answers(adapter):
    return [text for text in adapter.sent if ANSWER in text]


async def _send_command_until_ack(adapter, message, command):
    task = asyncio.create_task(adapter.handle_message(message(command)))
    before = len(adapter.sent)
    await async_wait_until(lambda: len(adapter.sent) > before or task.done(), timeout=10)
    return task


@pytest.mark.asyncio
@pytest.mark.parametrize("command, finished, delivered", [
    ("/stop", True, 1), ("/stop", False, 0), ("/new", True, 0)])
async def test_only_stop_after_the_answer_lets_it_out(monkeypatch, command, finished, delivered):
    running, release = asyncio.Event(), asyncio.Event()

    async def turn(runner, key, generation):
        if finished:
            runner._mark_answer_ready(key, generation)
        running.set()
        await release.wait()

    _runner, adapter, agent, message = _setup(monkeypatch, turn)
    await adapter.handle_message(message("hello"))
    await asyncio.wait_for(running.wait(), 10)
    task = await _send_command_until_ack(adapter, message, command)
    release.set()
    await asyncio.wait_for(task, 20)
    await async_wait_until(lambda: not adapter._session_tasks, timeout=10)
    assert len(_answers(adapter)) == delivered
    assert bool(agent.interrupts) is not bool(delivered)


@pytest.mark.asyncio
async def test_stop_while_the_answer_is_being_sent_does_not_cut_it(monkeypatch):
    async def turn(runner, key, generation):
        runner._mark_answer_ready(key, generation)

    runner, adapter, _agent, message = _setup(monkeypatch, turn)
    adapter.release_send.clear()
    await adapter.handle_message(message("hello"))
    await asyncio.wait_for(adapter.sending.wait(), 10)
    task = await _send_command_until_ack(adapter, message, "/stop")
    adapter.release_send.set()
    await asyncio.wait_for(task, 20)
    assert len(_answers(adapter)) == 1
    # Once sent, the window is closed (a /stop now is about the next message) and the chat is free again.
    assert not runner._answer_ready(adapter._event_session_key(message("again")))
    await adapter.handle_message(message("again"))
    await async_wait_until(lambda: len(_answers(adapter)) == 2, timeout=10)


@pytest.mark.asyncio
async def test_a_send_that_never_ends_is_cancelled_after_the_wait(monkeypatch):
    async def turn(runner, key, generation):
        runner._mark_answer_ready(key, generation)

    _runner, adapter, _agent, message = _setup(monkeypatch, turn)
    monkeypatch.setattr("gateway.platforms.base_session_command._ANSWER_SEND_TIMEOUT_SECONDS", 0.05)
    adapter.release_send.clear()
    await adapter.handle_message(message("hello"))
    await asyncio.wait_for(adapter.sending.wait(), 10)
    await asyncio.wait_for(adapter.handle_message(message("/stop")), 10)
    assert not _answers(adapter) and not adapter._session_tasks and not adapter._active_sessions


@pytest.mark.asyncio
async def test_a_message_sent_while_stop_waits_for_the_answer_still_runs(monkeypatch):
    async def turn(runner, key, generation):
        runner._mark_answer_ready(key, generation)

    _runner, adapter, _agent, message = _setup(monkeypatch, turn)
    adapter.release_send.clear()
    await adapter.handle_message(message("hello"))
    await asyncio.wait_for(adapter.sending.wait(), 10)
    task = await _send_command_until_ack(adapter, message, "/stop")
    await async_wait_until(lambda: not adapter._session_tasks, timeout=10)  # the wait has begun
    await adapter.handle_message(message("next"))
    adapter.release_send.set()
    await asyncio.wait_for(task, 20)
    await async_wait_until(lambda: len(_answers(adapter)) == 2, timeout=10)


@pytest.mark.asyncio
async def test_a_turn_wedged_after_its_answer_can_still_be_killed(monkeypatch):
    running = asyncio.Event()

    async def turn(runner, key, generation):
        runner._mark_answer_ready(key, generation)
        running.set()
        await asyncio.Event().wait()

    _runner, adapter, agent, message = _setup(monkeypatch, turn)
    monkeypatch.setattr(GatewayRunner, "_ANSWER_DELIVERY_GRACE_SECONDS", 0.0)
    await adapter.handle_message(message("hello"))
    await asyncio.wait_for(running.wait(), 10)
    await asyncio.wait_for(adapter.handle_message(message("/stop")), 10)
    assert agent.interrupts and not adapter._session_tasks


@pytest.mark.parametrize("result, ready", [
    ({"final_response": "done", "completed": True}, True),
    ({"final_response": "Operation interrupted.", "interrupted": True, "completed": False}, False),
    ({"final_response": "boom", "failed": True}, False)])
def test_only_a_completed_answer_counts_as_finished(monkeypatch, result, ready):
    from gateway.run_turn_runner import TurnRunner
    from gateway.turn_context import TurnContext

    runner = GatewayRunner(config=GatewayConfig())
    generation = runner._begin_session_run_generation("k")
    turn = TurnRunner(runner, TurnContext(session_key="k", run_generation=generation, source=SimpleNamespace()))
    turn._finish_stream_consumer(result, [], None)
    assert runner._answer_ready("k") is ready
    runner._begin_session_run_generation("k")
    assert not runner._answer_ready("k")


@pytest.mark.asyncio
async def test_a_stop_during_the_first_answer_drops_the_queued_follow_up(monkeypatch):
    runner, _adapter, _agent, _message = _setup(monkeypatch, None)
    source = SessionSource(platform=Platform.TELEGRAM, chat_id="c1", chat_type="dm", user_id="u1")
    generation = runner._begin_session_run_generation("k")
    runner._mark_answer_ready("k", generation)
    assert await runner._interrupt_and_clear_session(
        "k", source, interrupt_reason="stop", invalidation_reason="stop_command") is True
    assert runner._is_session_run_current("k", generation)
    assert runner._leave_answer_window("k") is True  # the follow-up must not start
    assert not runner._answer_ready("k")
