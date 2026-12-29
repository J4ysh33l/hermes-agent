"""A silent Gemini stream is cut by the auxiliary watchdog, not by the 300s request timeout.

Both Gemini streams were plain generators, so the watchdog found no socket to shut down and a silent
compaction summary held the turn for the whole request timeout. Real sockets, real httpx."""
import importlib
import socket
import threading
import time
from types import SimpleNamespace

import httpx
import pytest

from agent.auxiliary_stream_watchdog import ChatStreamWatchdog
from agent.gemini_native_adapter import GeminiAPIError, GeminiNativeClient

_HEAD = b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n"


@pytest.fixture
def silent_server():
    """Answers with *reply* and then says nothing. ``.connections`` are the accepted sockets."""
    listener = socket.create_server(("127.0.0.1", 0))
    server = SimpleNamespace(url=f"http://127.0.0.1:{listener.getsockname()[1]}/v1beta", reply=b"", connections=[], requests=[])

    def serve():
        while True:
            try:
                conn = listener.accept()[0]
            except OSError:
                return
            server.connections.append(conn)
            server.requests.append(conn.recv(65536))
            if server.reply:
                conn.sendall(server.reply)

    threading.Thread(target=serve, daemon=True).start()
    yield server
    listener.close()
    for conn in server.connections:
        conn.close()


def _client(monkeypatch, wire, url):
    http = httpx.Client(trust_env=False)
    if wire == "generateContent":
        return GeminiNativeClient(api_key="k", base_url=url, http_client=http)
    module = importlib.import_module("plugins.model-providers.gemini.client")
    monkeypatch.setattr(module, "uses_interactions", lambda model, base_url: True)  # it asks for Google's host
    return module.GeminiClient(api_key="k", base_url=url, http_client=http)


def _stream(client, timeout=20):
    return client.chat.completions.create(
        model="gemini-3.1-flash-lite", messages=[{"role": "user", "content": "summarize"}], stream=True, timeout=timeout)


@pytest.mark.parametrize("wire", ["generateContent", "interactions"])
@pytest.mark.parametrize("reply", [b"", _HEAD], ids=["before headers", "after headers"])
def test_watchdog_ends_a_silent_stream(monkeypatch, silent_server, wire, reply):
    silent_server.reply = reply
    stream = _stream(_client(monkeypatch, wire, silent_server.url))
    watchdog = ChatStreamWatchdog(stream, 0.5, first_token_window=0.5)
    started = time.monotonic()
    with pytest.raises(GeminiAPIError):
        list(stream)
    watchdog.finish()
    assert watchdog.fired
    assert time.monotonic() - started < 10
    assert len(silent_server.connections) == 1, "a cut stream must not be resumed"
    assert (b"/interactions" in silent_server.requests[0]) is (wire == "interactions")


@pytest.mark.parametrize("wire", ["generateContent", "interactions"])
def test_an_abort_before_the_request_opens_still_ends_it(monkeypatch, silent_server, wire):
    stream = _stream(_client(monkeypatch, wire, silent_server.url))
    stream.abort_read()
    started = time.monotonic()
    with pytest.raises(GeminiAPIError):
        list(stream)
    assert time.monotonic() - started < 10


def test_abort_leaves_another_request_on_the_same_pool_alone(monkeypatch, silent_server):
    silent_server.reply = _HEAD
    client = _client(monkeypatch, "generateContent", silent_server.url)
    cut, other = _stream(client), _stream(client, timeout=3)
    outcome = {}

    def read(name, stream):
        started = time.monotonic()
        try:
            list(stream)
        except GeminiAPIError as exc:
            outcome[name] = (time.monotonic() - started, str(exc))

    threads = [threading.Thread(target=read, args=item) for item in (("cut", cut), ("other", other))]
    for thread in threads:
        thread.start()
    deadline = time.monotonic() + 5
    while len(silent_server.connections) < 2 and time.monotonic() < deadline:
        time.sleep(0.01)
    time.sleep(0.2)
    cut.abort_read()
    for thread in threads:
        thread.join(10)
    assert outcome["cut"][0] < 2
    assert outcome["other"][0] >= 2.5 and "timed out" in outcome["other"][1]  # its own read timeout
