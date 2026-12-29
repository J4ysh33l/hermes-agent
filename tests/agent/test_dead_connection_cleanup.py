"""Regression tests for stale provider sockets in agent-owned client pools."""

import datetime
import socket
import ssl
import threading
from types import SimpleNamespace
from unittest.mock import MagicMock

import httpx
import pytest

from agent.agent_runtime_helpers_dead_connections import _count_dead_pool_sockets, _socket_is_dead, cleanup_dead_connections


@pytest.fixture
def probe_socket():
    """``probe_socket(dead=...)``: a connected socket whose peer is there, or has sent FIN."""
    opened = []

    def make(*, dead):
        ours, peer = socket.socketpair()
        opened.extend((ours, peer))
        if dead:
            peer.close()
        return ours

    yield make
    for sock in opened:
        sock.close()


def _client_with_socket(sock):
    stream = SimpleNamespace(_sock=sock)
    http11 = SimpleNamespace(_network_stream=stream)
    pool_entry = SimpleNamespace(_connection=http11)
    pool = SimpleNamespace(_connections=[pool_entry])
    transport = SimpleNamespace(_pool=pool)
    http_client = SimpleNamespace(_transport=transport)
    return SimpleNamespace(_client=http_client)


def test_cleanup_retires_dead_cached_request_client(probe_socket):
    """A half-closed request pool must not be hidden by a healthy primary."""
    primary = _client_with_socket(probe_socket(dead=False))
    request = _client_with_socket(probe_socket(dead=True))
    agent = SimpleNamespace(
        client=primary,
        _request_client_cache={"client": request},
        _replace_primary_openai_client=MagicMock(),
        _close_cached_request_openai_client=MagicMock(),
    )

    assert cleanup_dead_connections(agent) is True
    agent._replace_primary_openai_client.assert_not_called()
    agent._close_cached_request_openai_client.assert_called_once_with(
        reason="dead_connection_cleanup"
    )


def test_cleanup_rebuilds_dead_primary_client(probe_socket):
    """The existing primary-client recovery remains the cleanup path."""
    primary = _client_with_socket(probe_socket(dead=True))
    request = _client_with_socket(probe_socket(dead=False))
    agent = SimpleNamespace(
        client=primary,
        _request_client_cache={"client": request},
        _replace_primary_openai_client=MagicMock(),
        _close_cached_request_openai_client=MagicMock(),
    )

    assert cleanup_dead_connections(agent) is True
    agent._replace_primary_openai_client.assert_called_once_with(
        reason="dead_connection_cleanup"
    )
    agent._close_cached_request_openai_client.assert_not_called()


def test_probe_leaves_the_socket_as_it_found_it(probe_socket):
    ours = probe_socket(dead=False)
    ours.settimeout(7)
    assert not _socket_is_dead(ours)
    assert ours.gettimeout() == 7


@pytest.fixture
def tls_context_files(tmp_path):
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import NameOID

    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "localhost")])
    now, day = datetime.datetime.now(datetime.UTC), datetime.timedelta(days=1)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
            .serial_number(1).not_valid_before(now - day).not_valid_after(now + day)
            .add_extension(x509.SubjectAlternativeName([x509.DNSName("localhost")]), critical=False)
            .sign(key, hashes.SHA256()))
    pem = tmp_path / "server.pem"
    pem.write_bytes(cert.public_bytes(serialization.Encoding.PEM) + key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    return pem


@pytest.mark.parametrize("close_notify", [True, False])
def test_an_https_connection_the_provider_closed_is_found(tls_context_files, close_notify):
    """Every provider is HTTPS, and ``SSLSocket.recv`` refuses the peek flags: no such socket was ever found dead."""
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(tls_context_files)
    listener = socket.create_server(("127.0.0.1", 0))
    hang_up, closed = threading.Event(), threading.Event()

    def serve():
        conn = context.wrap_socket(listener.accept()[0], server_side=True)
        conn.recv(65536)
        conn.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok")
        hang_up.wait(10)
        if close_notify:
            conn.settimeout(0)
            try:
                conn.unwrap()  # sends the goodbye record; nobody answers it
            except OSError:
                pass
        conn.close()
        closed.set()

    threading.Thread(target=serve, daemon=True).start()
    trust = ssl.create_default_context(cafile=str(tls_context_files))
    with listener, httpx.Client(verify=trust, trust_env=False) as http:
        client = SimpleNamespace(_client=http)
        assert http.get(f"https://localhost:{listener.getsockname()[1]}/").text == "ok"
        assert _count_dead_pool_sockets(client) == 0
        hang_up.set()
        assert closed.wait(10)
        assert _count_dead_pool_sockets(client) == 1
