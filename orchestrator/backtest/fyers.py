"""Signing in to Fyers for data (free API, free account): the access token lasts a day, the refresh token
15 days. Hermes refreshes the access token each day with your PIN; every 15 days (or when Fyers asks)
you sign in once more with ``/backtest fyers login``.

Setup (once): at myapi.fyers.in create an app (redirect URL: the default below, or your own), then in
``$HERMES_HOME/.env``: ``FYERS_APP_ID`` (like ``ABCD1234-100``), ``FYERS_SECRET_ID``, ``FYERS_PIN`` (your
4-digit login PIN, used only for the daily refresh) and, if you changed it, ``FYERS_REDIRECT_URI``.
The tokens are kept in ``$HERMES_HOME/brief/tokens/fyers.json`` (0600), never in chat or the repo.
Endpoints as in Fyers' own Python SDK (fyers-apiv3 3.3.0) and its API docs.
"""

from __future__ import annotations

import hashlib
import urllib.parse
from datetime import date, datetime, timedelta

from orchestrator.brief.creds import Secrets
from orchestrator.brief.net import Http, HttpError

API = "https://api-t1.fyers.in/api/v3"
REDIRECT = "https://trade.fyers.in/api-login/redirect-uri/index.html"
REFRESH_DAYS = 15


class NeedLogin(Exception):
    """Sign in again: /backtest fyers login."""


class FyersAuth:
    def __init__(self, http: Http, secrets: Secrets) -> None:
        self.http, self.secrets = http, secrets
        self.app_id = secrets.get("FYERS_APP_ID")
        self.secret = secrets.get("FYERS_SECRET_ID")
        self.pin = secrets.get("FYERS_PIN")
        self.redirect = secrets.get("FYERS_REDIRECT_URI") or REDIRECT

    @property
    def ready(self) -> bool:
        return bool(self.app_id and self.secret)

    def _hash(self) -> str:
        return hashlib.sha256(f"{self.app_id}:{self.secret}".encode()).hexdigest()

    def login_url(self) -> str:
        query = urllib.parse.urlencode({"client_id": self.app_id, "redirect_uri": self.redirect,
                                        "response_type": "code", "state": "hermes"})
        return f"{API}/generate-authcode?{query}"

    def exchange(self, pasted: str, today: date) -> None:
        """``pasted``: the page address Fyers sent you to after signing in, or just its auth_code."""
        code = pasted.strip()
        if "auth_code=" in code:
            code = urllib.parse.parse_qs(urllib.parse.urlsplit(code).query).get("auth_code", [""])[0]
        if not code:
            raise NeedLogin("no auth_code in what you pasted")
        data = self._post("validate-authcode", {"grant_type": "authorization_code", "appIdHash": self._hash(),
                                                "code": code})
        self._save(data, today, signed_in=True)

    def token(self, today: date) -> str:
        """Today's access token, refreshed with the PIN when it is from an earlier day."""
        if not self.ready:
            raise NeedLogin("Fyers is not set up: FYERS_APP_ID and FYERS_SECRET_ID in .env")
        saved = self.secrets.token("fyers")
        if saved.get("access_token") and saved.get("day") == today.isoformat():
            return saved["access_token"]
        signed = saved.get("signed_in")
        if not (saved.get("refresh_token") and self.pin and signed):
            raise NeedLogin("sign in to Fyers: /backtest fyers login" + ("" if self.pin else " (and set FYERS_PIN)"))
        if date.fromisoformat(signed) + timedelta(days=REFRESH_DAYS - 1) < today:
            raise NeedLogin("the 15-day Fyers sign-in ran out: /backtest fyers login")
        data = self._post("validate-refresh-token", {"grant_type": "refresh_token", "appIdHash": self._hash(),
                                                     "refresh_token": saved["refresh_token"], "pin": self.pin})
        self._save({**data, "refresh_token": data.get("refresh_token") or saved["refresh_token"]}, today,
                   signed_in=False, keep=saved)
        return data["access_token"]

    def status(self, today: date) -> str:
        saved = self.secrets.token("fyers")
        if not self.ready:
            return "Fyers: not set up (FYERS_APP_ID, FYERS_SECRET_ID, FYERS_PIN in .env)"
        if not saved.get("signed_in"):
            return "Fyers: set up, not signed in: /backtest fyers login"
        until = date.fromisoformat(saved["signed_in"]) + timedelta(days=REFRESH_DAYS - 1)
        return f"Fyers: signed in on {saved['signed_in']}; daily refresh works until {until}" + \
            ("" if self.pin else " (FYERS_PIN missing: no daily refresh)")

    def _post(self, path: str, body: dict) -> dict:
        try:
            data = self.http.request("POST", f"{API}/{path}", json_body=body).json()
        except HttpError as exc:
            raise NeedLogin(f"Fyers refused the sign-in (HTTP {exc.status}): /backtest fyers login") from None
        if data.get("s") != "ok" or not data.get("access_token"):
            raise NeedLogin(f"Fyers: {data.get('message') or 'no token'}: /backtest fyers login")
        return data

    def _save(self, data: dict, today: date, signed_in: bool, keep: dict | None = None) -> None:
        saved = {"access_token": data["access_token"], "refresh_token": data.get("refresh_token", ""),
                 "day": today.isoformat(), "saved": datetime.now().isoformat(timespec="seconds"),
                 "signed_in": today.isoformat() if signed_in else (keep or {}).get("signed_in", "")}
        self.secrets.save_token("fyers", saved)
