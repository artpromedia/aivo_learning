"""
Scrubbed Sentry for the FastAPI services (SEC-3) — Python twin of
sentry-scrub.ts + sentry-options.ts.

Vendored, byte-for-byte, as ``_sentry.py`` into the package of every
python-service component in ci/components.json, like fastapi-middleware.py;
packages/observability's sentry-python-parity test fails when a copy drifts
or a component lacks one. Edit this canonical file, then copy it.

Rules:
  * OFF unless SENTRY_DSN is set: ``init_sentry`` returns False and never
    imports sentry_sdk;
  * ``before_send`` / ``before_send_transaction`` run ``scrub_event`` and
    ``before_breadcrumb`` runs ``scrub_breadcrumb``;
  * ``send_default_pii=False``, ``max_request_body_size="never"``,
    ``include_local_variables=False``, no tracing, and the logging
    integration records nothing (log lines are free text);
  * the scrubber drops request bodies, cookies, query strings and env,
    redacts auth/cookie/IP headers, redacts values under name / free-text /
    learner / IEP / credential keys, drops console/log breadcrumbs, and
    replaces email addresses, bearer credentials and JWTs in every string.

Usage in a service's main.py, before ``app = FastAPI(...)``::

    from ._sentry import init_sentry
    init_sentry("ai-svc")
"""

from __future__ import annotations

import hashlib
import os
import re
from collections.abc import Mapping
from typing import Any

SENSITIVE_KEY_FAMILIES = (
    "learner",
    "student",
    "guardian",
    "email",
    "displayname",
    "display_name",
    "username",
    "nickname",
    "surname",
    "firstname",
    "first_name",
    "lastname",
    "last_name",
    "fullname",
    "full_name",
    "iep",
    "medical",
    "diagnos",
    "accommodation",
    "transcript",
    "prompt",
    "utterance",
    "chat",
    "narrative",
    "password",
    "passwd",
    "token",
    "secret",
    "credential",
    "apikey",
    "api_key",
    "api-key",
    "signature",
    "csrf",
    "xsrf",
    "jwt",
    "bearer",
    "cookie",
    "authorization",
    "session",
    "forwarded",
    "birth",
    "address",
    "phone",
)
SENSITIVE_EXACT_KEYS = frozenset({"dob", "ssn", "pin", "ip", "ip_address"})
SENSITIVE_KEY_WORDS = frozenset(
    {
        "name", "names", "text", "texts", "message", "messages", "msg", "content", "contents",
        "body", "comment", "comments", "note", "notes", "reply", "replies", "answer", "answers",
        "question", "questions", "input", "inputs", "query", "completion", "completions",
        "summary", "description", "goal", "goals", "child", "kid",
    }
)
DROPPED_KEYS = frozenset({"cookies", "data", "body", "request_body"})
SDK_PRODUCT_CONTEXTS = frozenset({"os", "runtime", "browser", "culture", "cloud_resource"})
SDK_PRODUCT_FIELDS = frozenset({"name", "version", "build", "kernel_version", "type", "locale", "timezone"})
URL_KEYS = frozenset({"url", "to", "from", "http.url", "url.full", "http.target", "referer", "referrer"})
REDACTED = "[scrubbed]"

_EMAIL_RE = re.compile(r"[A-Z0-9._%+'-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}", re.IGNORECASE)
_BEARER_RE = re.compile(r"\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+")
_JWT_RE = re.compile(r"\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}")
_CAMEL_1 = re.compile(r"([a-z0-9])([A-Z])")
_CAMEL_2 = re.compile(r"([A-Z]+)([A-Z][a-z])")
_IP_SUFFIX = re.compile(r"(^|[-_])ip$")
_DSN_RE = re.compile(r"^https?://[^\s/@]+@[^\s/]+/\S+$")


def _key_words(key: str) -> list[str]:
    spaced = _CAMEL_2.sub(r"\1 \2", _CAMEL_1.sub(r"\1 \2", key)).lower()
    return [w for w in re.split(r"[^a-z0-9]+", spaced) if w]


def is_sensitive_header(key: str) -> bool:
    lower = key.lower()
    if lower in SENSITIVE_EXACT_KEYS or _IP_SUFFIX.search(lower):
        return True
    return any(family in lower for family in SENSITIVE_KEY_FAMILIES)


def is_sensitive_key(key: str) -> bool:
    return is_sensitive_header(key) or any(w in SENSITIVE_KEY_WORDS for w in _key_words(key))


def scrub_string(value: str) -> str:
    value = _JWT_RE.sub("[jwt]", value)
    value = _BEARER_RE.sub(r"\1 [scrubbed]", value)
    return _EMAIL_RE.sub("[email]", value)


def _strip_query(value: str) -> str:
    cut = min((i for i in (value.find("?"), value.find("#")) if i >= 0), default=-1)
    return value if cut < 0 else value[:cut]


def _scrub(value: Any, allow: frozenset[str] = frozenset(), depth: int = 0) -> Any:
    if depth > 20:
        return REDACTED
    if isinstance(value, str):
        return scrub_string(value)
    if isinstance(value, (list, tuple)):
        return [_scrub(v, depth=depth + 1) for v in value]
    if isinstance(value, Mapping):
        out: dict[str, Any] = {}
        for key, entry in value.items():
            k = str(key)
            if k.lower() in DROPPED_KEYS:
                continue
            if k.lower() not in allow and is_sensitive_key(k):
                out[k] = REDACTED
            elif isinstance(entry, str) and k.lower() in URL_KEYS:
                out[k] = scrub_string(_strip_query(entry))
            else:
                out[k] = _scrub(entry, depth=depth + 1)
        return out
    return value


def _scrub_strings(value: Any, depth: int = 0) -> Any:
    if isinstance(value, str):
        return scrub_string(value)
    if depth > 30:
        return value
    if isinstance(value, (list, tuple)):
        return [_scrub_strings(v, depth + 1) for v in value]
    if isinstance(value, Mapping):
        return {k: _scrub_strings(v, depth + 1) for k, v in value.items()}
    return value


def _is_free_text_crumb(crumb: Mapping[str, Any]) -> bool:
    # console (JS) and log-record breadcrumbs carry arbitrary text.
    return str(crumb.get("category", "")).lower() == "console" or crumb.get("type") == "log"


def _scrub_crumb(crumb: Mapping[str, Any]) -> dict[str, Any]:
    out = dict(crumb)
    if isinstance(out.get("message"), str):
        out["message"] = scrub_string(out["message"])
    if "data" in out:
        out["data"] = _scrub(out["data"])
    return out


def scrub_breadcrumb(crumb: Mapping[str, Any], hint: Any = None) -> dict[str, Any] | None:
    """``before_breadcrumb``: drop free-text breadcrumbs, scrub the rest."""
    if _is_free_text_crumb(crumb):
        return None
    return _scrub_crumb(crumb)


def scrub_event(event: Mapping[str, Any], hint: Any = None) -> dict[str, Any]:
    """``before_send``: never returns None, so errors are not silently lost."""
    out: dict[str, Any] = dict(event)

    user = out.get("user")
    if isinstance(user, Mapping):
        uid = user.get("id")
        # A stable, non-reversible tag so events still correlate per user.
        out["user"] = {"id": "anon_" + hashlib.sha256(str(uid).encode()).hexdigest()[:12]} if uid is not None else {}

    request = out.get("request")
    if isinstance(request, Mapping):
        kept = {k: v for k, v in request.items() if k not in ("cookies", "data", "query_string", "env", "headers", "url")}
        headers = request.get("headers") or {}
        scrubbed_headers: dict[str, Any] = {}
        if isinstance(headers, Mapping):
            for key, value in headers.items():
                if is_sensitive_header(str(key)):
                    scrubbed_headers[key] = REDACTED
                elif str(key).lower() in URL_KEYS and isinstance(value, str):
                    scrubbed_headers[key] = _strip_query(value)
                else:
                    scrubbed_headers[key] = value
        if isinstance(request.get("url"), str):
            kept["url"] = _strip_query(request["url"])
        kept["headers"] = scrubbed_headers
        out["request"] = kept

    contexts = out.get("contexts")
    if isinstance(contexts, Mapping):
        out["contexts"] = {
            name: _scrub(ctx, SDK_PRODUCT_FIELDS, 1) if name.lower() in SDK_PRODUCT_CONTEXTS else _scrub({name: ctx})[name]
            for name, ctx in contexts.items()
            if name.lower() not in DROPPED_KEYS
        }
    for section in ("extra", "tags"):
        if isinstance(out.get(section), Mapping):
            out[section] = _scrub(out[section])

    crumbs = out.get("breadcrumbs")
    values = crumbs.get("values") if isinstance(crumbs, Mapping) else crumbs
    if isinstance(values, list):
        cleaned = [_scrub_crumb(c) for c in values if isinstance(c, Mapping) and not _is_free_text_crumb(c)]
        out["breadcrumbs"] = {**crumbs, "values": cleaned} if isinstance(crumbs, Mapping) else cleaned

    exception = out.get("exception")
    if isinstance(exception, Mapping) and isinstance(exception.get("values"), list):
        exc_values = []
        for raw in exception["values"]:
            exc = dict(raw)
            stack = exc.get("stacktrace")
            if isinstance(stack, Mapping) and isinstance(stack.get("frames"), list):
                # Local variables are raw runtime data.
                frames = [{k: v for k, v in f.items() if k != "vars"} for f in stack["frames"]]
                exc["stacktrace"] = {**stack, "frames": frames}
            exc_values.append(exc)
        out["exception"] = {**exception, "values": exc_values}

    if isinstance(out.get("spans"), list):
        out["spans"] = [{**s, "data": _scrub(s["data"])} if "data" in s else s for s in out["spans"]]

    return _scrub_strings(out)


def sentry_options(service: str, env: Mapping[str, str] | None = None) -> dict[str, Any] | None:
    """The keyword arguments ``init_sentry`` passes to ``sentry_sdk.init``, or None when off."""
    env = os.environ if env is None else env
    dsn = (env.get("SENTRY_DSN") or "").strip()
    if not dsn or not _DSN_RE.match(dsn):
        return None
    environment = (env.get("SENTRY_ENVIRONMENT") or env.get("AIVO_DEPLOY_ENV") or env.get("NODE_ENV") or "").strip()
    release = (env.get("SENTRY_RELEASE") or env.get("GIT_SHA") or env.get("GIT_COMMIT") or "").strip()
    options: dict[str, Any] = {
        "dsn": dsn,
        "send_default_pii": False,
        "max_request_body_size": "never",
        "include_local_variables": False,
        "max_breadcrumbs": 30,
        "attach_stacktrace": True,
        "before_send": scrub_event,
        "before_send_transaction": scrub_event,
        "before_breadcrumb": scrub_breadcrumb,
    }
    if environment:
        options["environment"] = environment
    if release and release != "unknown":
        options["release"] = release
    return options


_ACTIVE: dict[str, Any] = {}


def init_sentry(service: str, env: Mapping[str, str] | None = None, sdk: Any = None) -> bool:
    """Start Sentry once per process when SENTRY_DSN is set. Never raises."""
    if _ACTIVE:
        return True
    options = sentry_options(service, env)
    if options is None:
        return False
    try:
        if sdk is None:
            # Only loaded when a DSN is set.
            import sentry_sdk as sdk
        from sentry_sdk.integrations.logging import LoggingIntegration

        options["integrations"] = [LoggingIntegration(level=None, event_level=None)]
        sdk.init(**options)
        sdk.set_tag("service", service)
    except Exception:  # error tracking must never take a service down
        return False
    _ACTIVE["service"] = service
    return True
