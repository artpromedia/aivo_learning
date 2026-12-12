"""Production log redaction for ai-svc (CC-10, ledger P2-LEARNER-PAYLOAD-IN-LOGS).

The routing-receipt pattern is the model: logs carry **hashes, sizes, reason
codes and redacted correlation ids** — never raw prompts, concepts,
transcripts, event payloads, or stable learner/tenant/session identifiers.

This module enforces that at the ``logging`` layer so a single forgotten
``logger.info(..., extra={"payload": ...})`` cannot leak. It is installed
once per process by :func:`install_log_redaction` (called from
``_observability.add_observability``) and hooks record creation, so it
applies to every logger, every handler and every formatter — including
handlers attached later (uvicorn, JSON forwarders, pytest's ``caplog``).

Policy (closed vocabularies, fail-closed on the unknown)
--------------------------------------------------------
* **Content keys** (``payload``, ``prompt``, ``concept``, ``transcript``,
  ``text``, ``content``, ``body`` …) are replaced by
  ``redacted:sha256:<16 hex>:<n>b`` — a content digest and a byte count.
* **Identity keys** (``learner_id``, ``tenant_id``, ``session_id``,
  ``correlation_id``, ``email``, ``name`` …) are replaced by a keyed one-way
  pseudonym — ``uuid:<12 hex>`` when the value is UUID-shaped (the same
  marker the free-text mask produces, so a UUID correlates whether it was
  logged under a key or inside a message), ``id:<12 hex>`` otherwise,
  ``corr:<12 hex>`` for correlation ids. With ``AIVO_LOG_REDACTION_SECRET`` set the
  pseudonym is an HMAC and cannot be joined back to the database without
  the secret; without it a domain-separated sha256 is used (documented as
  a non-production posture).
* **Allowlisted keys** (reason codes, sizes, hashes, latencies, closed
  low-cardinality enums such as ``age_band``/``severity``/``skill``) pass
  through after free-text masking.
* **Unknown keys**: any string value is hashed — free text is never
  trusted (a regex cannot recognise a child's name or street).
* **Positional ``%``-arguments**: anything with whitespace (or longer than
  64 chars) is hashed. A single token is masked and then kept ONLY when it
  has a closed operational shape (:func:`is_operational_token`): a number,
  a marker one of the masks produced (``uuid:``/``redacted:``/``[EMAIL]``…),
  a URL path, an ALL-CAPS enum (HTTP method, role, status), a Python
  exception type name, a multi-segment code/model/version/host token
  (``restricted-concept``, ``gpt-4o``, ``ask_open_question``, ``1.1``,
  ``db.internal``) or a word from ``BARE_TOKEN_ALLOWLIST``. Every other
  bare word — a one-word concept, an utterance, a first name — is digested.
* **Exceptions** keep their type and lose their message — except the
  closed set of *operational* families (:data:`OPERATIONAL_EXCEPTION_TYPES`:
  ``OSError`` and its errno family, timeouts, socket/httpx transport errors,
  DB-API ``OperationalError``/``InterfaceError``), whose diagnosable head is
  kept after masking: ``[Errno N] <strerror>`` (the filename after it is
  digested), a transport sentence up to its first ``: `` / newline, or a
  DB-API message up to its ``[SQL:``/``[parameters:`` section (digested —
  it can carry a learner id or a prompt). On-call keeps *why* the
  infrastructure failed; nothing echoed from a request survives.
* **JSON-document messages** (``logger.warning(json.dumps(record))`` — a
  structured record whose whole message parses as a JSON object/array)
  are redacted by the key policy above and re-serialized: allowlisted
  keys survive, identity keys become pseudonyms, content and unknown keys
  become digests. That is the same contract as ``extra=`` — structure
  chosen by the producer is honoured, never hashed away.
* **Pre-formatted messages** (a record created WITHOUT positional
  arguments — an f-string such as ``logger.error(f"parse failed: {raw}")``
  is indistinguishable from a static string at the record level): the
  static prefix up to the first ``: `` is kept and the tail is digested when
  it reads as content — any JSON/list/quoted/multi-line structure from that
  point on, a tail of 40+ characters containing whitespace, or (digested
  whole) an unbounded message longer than 160 characters. This is a heuristic
  backstop, not the contract: producers must pass content via ``extra=``
  or ``%``-arguments (runbook §12 lists the remaining f-string producers).
* **Exception text** is rendered once with every exception message
  (including continuation lines of a multi-line message and chained
  exceptions) replaced per the rule above, cached on the record, and the
  live ``exc_info`` is dropped so no handler can re-render the raw message.
  Frames (``File "…", line N, in f`` + source line) are kept after masking.
* **Free-text masking** (applied to every formatted message, exception
  text and string value): URL query strings (``?concept=…`` in an access
  log line becomes ``?redacted:sha256:…``), non-loopback IPv4 addresses,
  emails, phone numbers, SSNs, Luhn-valid card numbers with a known
  issuer prefix (so 13/16-digit epoch timestamps stay intact), JWTs,
  bearer/API/HF tokens and UUID/long-hex identifiers are replaced by
  stable, non-reversible markers. Known, accepted false positive: a
  four-part version string such as ``2.14.0.1`` is IPv4-shaped and becomes
  ``ip:<pseudonym>`` (version strings are ``X.Y.Z`` in this codebase; a
  fourth component is rare and the cost of the miss is the reverse —
  a client address in a log).

Nothing here writes; the module is pure and stdlib-only.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import re
from collections.abc import Callable, Mapping
from typing import Any

REDACTED = "[REDACTED]"
MAX_FREE_TEXT_CHARS = 64
MAX_KEPT_CHARS = 256
MAX_DEPTH = 6
MAX_ITEMS = 64
#: Pre-formatted (args-less) messages: a tail after ``: `` of at least this
#: many characters that contains whitespace is content, not a reason code.
PREFORMATTED_TAIL_MIN_CHARS = 40
#: Pre-formatted messages longer than this keep their first
#: ``MAX_FREE_TEXT_CHARS`` characters and digest the rest.
PREFORMATTED_MAX_CHARS = 160
#: Characters that only appear in a message when structured content (JSON,
#: a list repr, a quoted string, a multi-line dump) was formatted into it.
_STRUCTURAL_CHARS: tuple[str, ...] = ("{", "[", '"', "\n", "\t")

_SECRET_ENV = "AIVO_LOG_REDACTION_SECRET"  # noqa: S105 — env var NAME, not a credential
_DOMAIN = b"aivo-log-redaction:"

#: Keys whose values are learner/prompt/model content. Never printed raw.
CONTENT_KEYS: frozenset[str] = frozenset(
    {
        "payload",
        "prompt",
        "prompts",
        "system_prompt",
        "user_prompt",
        "concept",
        "concepts",
        "transcript",
        "transcripts",
        "text",
        "content",
        "message_text",
        "messages",
        "body",
        "response",
        "response_text",
        "output",
        "completion",
        "answer",
        "question",
        "utterance",
        "audio",
        "image",
        "images",
        "turn",
        "turns",
        "context",
        "history",
        "notes",
        "summary",
        "raw",
        "data",
        "detail",
        "details",
    }
)

#: Keys whose values are stable identifiers or personal data. Pseudonymized.
IDENTITY_KEYS: frozenset[str] = frozenset(
    {
        "learner_id",
        "learnerid",
        "learner",
        "learner_id_hash",
        "learneridhash",
        "tenant_id",
        "tenantid",
        "tenant",
        "session_id",
        "sessionid",
        "user_id",
        "userid",
        "actor_user_id",
        "sub",
        "email",
        "name",
        "first_name",
        "last_name",
        "full_name",
        "display_name",
        "phone",
        "address",
        "guardian_email",
        "parent_email",
        "parent_id",
        "student_id",
        "external_id",
        "correlation_id",
        "correlationid",
        "to",
        "ip",
        "ip_address",
    }
)

#: Low-cardinality, content-free keys that may pass through (after masking).
ALLOWED_KEYS: frozenset[str] = frozenset(
    {
        "event",
        "event_type",
        "reason",
        "reason_code",
        "status",
        "status_code",
        "code",
        "level",
        "service",
        "node_env",
        "env",
        "environment",
        "method",
        "path",
        "route",
        "model",
        "model_used",
        "model_family",
        "provider",
        "duration_ms",
        "latency_ms",
        "elapsed_ms",
        "bytes",
        "size",
        "count",
        "n",
        "total",
        "request_id",
        "cache",
        "cached",
        "cost_cents",
        "key",
        "cache_key",
        "purpose",
        "age_band",
        "ageband",
        "locale",
        "severity",
        "category",
        "skill",
        "skills",
        "targeted_skills",
        "targetedskills",
        "skill_evidence_totals",
        "skillevidencetotals",
        "quest",
        "quest_assigned",
        "questassigned",
        "speaker",
        "turn_index",
        "turnindex",
        "turn_count",
        "turncount",
        "duration_seconds",
        "durationseconds",
        "safety_flag_count",
        "safetyflagcount",
        "ended_reason",
        "endedreason",
        "stop_reason",
        "stop_details_category",
        "served_by",
        "weight",
        "enforcement",
        "op",
        "step",
        "result",
        "outcome",
        "file",
        "attempts",
        "retry",
        "version",
        "err",
        "error",
        "error_type",
        "tenant_scope",
        "learner_scope",
        "session_scope",
        "correlation",
        "sha256",
        "digest",
        "hash",
        # ADR 0024 dual-model routing — every key below is a CLOSED vocabulary
        # (taxonomy.py literals, pinned again by the ai_routing_receipts CHECK
        # constraints in migration 0264): family ids, pools, task types,
        # reason codes, validation stages, thinking modes, rollout stages,
        # prompt/policy versions, tutor keys, grade bands, surfaces and tenancy
        # kinds, plus the operator-configured experiment id
        # (AIVO_DUAL_MODEL_EXPERIMENT_ID — deployment configuration, never a
        # request value). Digests and deployment ids still pass through the
        # free-text masks (``hex:``/``uuid:`` markers). Review ids and
        # receipt ids stay pseudonymized.
        "served_model",
        "requested_model",
        "served_pool",
        "servedpool",
        "selected_model",
        "selectedmodel",
        "model_id",
        "modelid",
        "model_version",
        "modelversion",
        "pool",
        "reason_codes",
        "reasoncodes",
        "validation_requirements",
        "validationrequirements",
        "requirements",
        "task_type",
        "tasktype",
        "thinking_mode",
        "thinkingmode",
        "tutor_key",
        "tutorkey",
        "grade_band",
        "gradeband",
        "surface",
        "tenancy_kind",
        "tenancykind",
        "rollout_stage",
        "rolloutstage",
        "mode",
        "stage",
        "stages",
        "verdict",
        "final_outcome",
        "finaloutcome",
        "serving_mode",
        "servingmode",
        "serving_stage",
        "servingstage",
        "precision",
        "revision",
        "artifact_digest",
        "artifactdigest",
        "deployment_id",
        "deploymentid",
        "prompt_template",
        "prompttemplate",
        "prompt_version",
        "promptversion",
        "policy_version",
        "policyversion",
        "pipeline_version",
        "pipelineversion",
        "experiment_id",
        "experimentid",
        # responsible_ai_denied (services/responsible_ai_client.log_denial):
        # every value is checked against DENIAL_CODE_RE (^[A-Za-z0-9_.:-]{1,64}$)
        # at the emission site, and context_type is the evaluator's closed
        # ContextType vocabulary. Free-text subjects/topics are omitted there,
        # never logged under these keys.
        "context_type",
        "contexttype",
        "subject_code",
        "subjectcode",
        "topic_code",
        "topiccode",
        "violation_codes",
        "violationcodes",
        "violation_severities",
        "violationseverities",
    }
)

_ALLOWED_SUFFIXES = ("_sha256", "_hash", "_digest", "_bytes", "_count", "_ms", "_scope")
_IDENTITY_SUFFIXES = ("_id", "_email", "_name", "_phone", "_address", "_sub")

_UUID_RE = re.compile(
    r"\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b"
)
#: A URL path (optionally with scheme+host) followed by a query string. The
#: query is where a concept/prompt travels in a GET (``?concept=cat``), and
#: uvicorn's access line carries the raw path+query as a single token.
_QUERY_STRING_RE = re.compile(r"((?:https?://[^\s/?#\"'<>]+)?/[^\s?#\"'<>]*)\?([^\s\"'<>#]+)")
#: Non-loopback IPv4 (a client address is personal data; ``127.x``/``0.0.0.0``
#: are operational and kept).
_IPV4_RE = re.compile(
    r"(?<![\w.])(?!127\.)(?!0\.0\.0\.0(?![\d]))"
    r"(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\w.])"
)
#: Card candidates: 13-19 digits optionally grouped by space/hyphen. Masked
#: only when Luhn-valid AND carrying a known issuer prefix, so epoch
#: timestamps (13 digits ms / 16 digits µs) under allowlisted keys survive.
_CARD_CANDIDATE_RE = re.compile(r"(?<![\d-])(?:\d[ -]?){12,18}\d(?![\d-])")
_CARD_IIN_RE = re.compile(
    r"^(?:4"  # Visa
    r"|5[1-5]|2(?:22[1-9]|2[3-9]\d|[3-6]\d\d|7[01]\d|720)"  # Mastercard
    r"|3[47]"  # American Express
    r"|6011|65|64[4-9]"  # Discover
    r"|3(?:0[0-5]|[68])"  # Diners Club
    r"|35(?:2[89]|[3-8]\d))"  # JCB
)


def _luhn_ok(digits: str) -> bool:
    total = 0
    for index, char in enumerate(reversed(digits)):
        value = ord(char) - 48
        if index % 2 == 1:
            value *= 2
            if value > 9:
                value -= 9
        total += value
    return total % 10 == 0


def _mask_card(match: re.Match[str]) -> str:
    digits = re.sub(r"[ -]", "", match.group(0))
    if 13 <= len(digits) <= 19 and _CARD_IIN_RE.match(digits) and _luhn_ok(digits):
        return "[CARD]"
    return match.group(0)


_FREE_TEXT_MASKS: tuple[tuple[re.Pattern[str], str | Callable[[re.Match[str]], str]], ...] = (
    # Query strings first: whatever they carry (a concept, a token, an id)
    # becomes one digest before any narrower rule could keep a fragment.
    (_QUERY_STRING_RE, lambda m: f"{m.group(1)}?{content_digest(m.group(2))}"),
    # Credentials next so a token is never partially matched by a later rule.
    (re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b"), "[JWT]"),
    (re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._~+/=-]{8,}"), "bearer [TOKEN]"),
    (re.compile(r"\bsk-[A-Za-z0-9_-]{8,}\b"), "[API-KEY]"),
    (re.compile(r"\bhf_[A-Za-z0-9]{16,}\b"), "[HF-TOKEN]"),
    (re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[EMAIL]"),
    (_IPV4_RE, lambda m: "ip:" + _pseudonym(m.group(0), 12)),
    (re.compile(r"\b\d{3}-\d{2}-\d{4}\b"), "[SSN]"),
    (_CARD_CANDIDATE_RE, _mask_card),
    (
        re.compile(r"\b(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}\b"),
        "[PHONE]",
    ),
    # Stable identifiers in free text: UUIDs and long hex runs become one-way
    # markers that stay correlatable (same input → same marker) but not
    # reversible or joinable to a database id without the secret.
    (_UUID_RE, lambda m: "uuid:" + _pseudonym(m.group(0), 12)),
    (re.compile(r"\b[0-9a-f]{32,}\b"), lambda m: "hex:" + _pseudonym(m.group(0), 12)),
)

#: Closed shapes a single ``%``-argument token may keep (after masking).
_NUMBER_RE = re.compile(r"^-?\d+(?:\.\d+)?$")
_PATH_RE = re.compile(r"^/[A-Za-z0-9._~:/-]*$")
_ENUM_RE = re.compile(r"^[A-Z][A-Z0-9_]{0,39}$")  # HTTP methods, roles, statuses
_TYPE_NAME_RE = re.compile(
    r"^[A-Z][A-Za-z0-9]*(?:Error|Exception|Warning|Timeout|Refused|Failed|Blocked|Exceeded"
    r"|Interrupt|Exit|Disabled|Unavailable|Denied|Cancelled)$"
)
#: reason codes, model names, versions, hosts — at least one separator or digit
_CODE_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:/-]{0,63}$")
_MARKER_PREFIXES: tuple[str, ...] = ("redacted:", "sha256:", "uuid:", "id:", "corr:", "hex:", "ip:")
_MARKER_RE = re.compile(
    r"\[(?:EMAIL|PHONE|SSN|CARD|JWT|API-KEY|HF-TOKEN|TOKEN)\]"
    r"|redacted:sha256:[0-9a-f]{16}:\d+b"
    r"|(?:uuid|id|corr|hex|ip):[0-9a-f]{12}"
)
_TOKEN_EDGE_CHARS = "-_.:/?=&()'\"[],;<>"  # noqa: S105 — punctuation set, not a credential
#: Bare words (letters only) a ``%``-argument may keep verbatim — closed,
#: reviewed vocabulary of operational states; a bare word outside it (a
#: concept, an utterance, a name) is digested.
BARE_TOKEN_ALLOWLIST: frozenset[str] = frozenset(
    {
        "true", "false", "none", "null", "nan", "ok", "okay", "yes", "no", "on", "off",
        "hit", "miss", "cached", "fresh", "stale", "completed", "complete", "done",
        "failed", "failure", "fail", "success", "succeeded", "error", "errors", "warning",
        "warnings", "info", "debug", "critical", "blocked", "allowed", "allow", "deny",
        "denied", "refused", "rejected", "accepted", "pending", "active", "inactive",
        "ended", "expired", "revoked", "suspended", "cancelled", "canceled", "timeout",
        "degraded", "enabled", "disabled", "skipped", "skip", "retry", "retrying",
        "fallback", "primary", "secondary", "unknown", "missing", "invalid", "valid",
        "production", "development", "staging", "test", "local", "remote", "hosted",
        "internal", "external", "public", "private", "get", "post", "put", "patch",
        "delete", "head", "options", "child", "adult", "buddy", "assistant", "user",
        "system", "tool", "up", "down", "start", "stop", "started", "stopped", "ready",
        "open", "closed", "healthy", "unhealthy", "available", "unavailable",
    }
)  # fmt: skip

#: Exception families whose MESSAGE is operational (OS / network / database
#: transport) and needed on-call. Matched by the class's bare name so the
#: traceback text (``sqlalchemy.exc.OperationalError: …``) and a live
#: exception object follow one rule. Everything else is digested.
OPERATIONAL_EXCEPTION_TYPES: frozenset[str] = frozenset(
    {
        # OSError family (errno-bearing) and timeouts
        "OSError", "IOError", "ConnectionError", "ConnectionRefusedError",
        "ConnectionResetError", "ConnectionAbortedError", "BrokenPipeError",
        "FileNotFoundError", "FileExistsError", "PermissionError", "IsADirectoryError",
        "NotADirectoryError", "InterruptedError", "BlockingIOError", "ChildProcessError",
        "ProcessLookupError", "TimeoutError", "CancelledError", "gaierror", "herror",
        "timeout",
        # httpx / httpcore transport errors (never HTTPStatusError: it carries the URL)
        "ConnectError", "ConnectTimeout", "ReadTimeout", "WriteTimeout", "PoolTimeout",
        "ReadError", "WriteError", "NetworkError", "RemoteProtocolError",
        "LocalProtocolError", "ProxyError", "CloseError", "UnsupportedProtocol",
        # DB-API / sqlalchemy transport (never DataError/IntegrityError: row values)
        "OperationalError", "InterfaceError", "DisconnectionError", "InvalidRequestError",
        # ai-svc's own fail-closed lookup wrapper: its message is a type NAME
        "RelationshipLookupUnavailable",
    }
)  # fmt: skip
_DBAPI_EXCEPTION_TYPES: frozenset[str] = frozenset(
    {"OperationalError", "InterfaceError", "DisconnectionError", "InvalidRequestError"}
)
_ERRNO_HEAD_RE = re.compile(r"^\[Errno -?\d+\] [^:\n]{1,80}")
_DBAPI_TAIL_RE = re.compile(r"\n|\[SQL:|\[parameters:")
_TRACEBACK_STRUCTURAL_RE = re.compile(
    r"^(?:Traceback \(most recent call last\)|During handling of the above exception"
    r"|The above exception was the direct cause|  File \"|    |\s*\^+\s*$|\s*$)"
)

_STANDARD_RECORD_ATTRS: frozenset[str] = frozenset(
    logging.LogRecord("x", logging.INFO, "x", 0, "x", (), None).__dict__
) | frozenset({"message", "asctime", "taskName", "aivo_redacted"})


# ── primitives ─────────────────────────────────────────────────────────────


def _pseudonym(value: str, length: int) -> str:
    """Keyed one-way pseudonym for a stable identifier."""
    secret = os.environ.get(_SECRET_ENV, "")
    material = value.encode("utf-8", "surrogatepass")
    if secret:
        digest = hmac.new(secret.encode("utf-8"), _DOMAIN + material, hashlib.sha256).hexdigest()
    else:
        digest = hashlib.sha256(_DOMAIN + material).hexdigest()
    return digest[:length]


def hash_stable_id(value: Any) -> str:
    """``uuid:<12 hex>`` (UUID-shaped) / ``id:<12 hex>`` — the only forms a
    learner/tenant/session id may take in a log. The hex is the same keyed
    pseudonym the free-text mask emits for the same UUID."""
    if value is None or value == "":
        return "id:-"
    text = str(value)
    prefix = "uuid:" if _UUID_RE.fullmatch(text.strip()) else "id:"
    return prefix + _pseudonym(text, 12)


def redact_correlation_id(value: Any) -> str:
    """``corr:<12 hex>`` — correlatable across log lines, never the raw id."""
    if value is None or value == "":
        return "corr:-"
    return "corr:" + _pseudonym(str(value), 12)


def content_digest(value: Any) -> str:
    """``redacted:sha256:<16 hex>:<n>b`` — digest + size, never the bytes."""
    if isinstance(value, bytes):
        raw = value
    elif isinstance(value, str):
        raw = value.encode("utf-8", "surrogatepass")
    else:
        raw = repr(value).encode("utf-8", "surrogatepass")
    return f"redacted:sha256:{hashlib.sha256(raw).hexdigest()[:16]}:{len(raw)}b"


def _sub_outside_markers(
    pattern: re.Pattern[str],
    replacement: str | Callable[[re.Match[str]], str],
    text: str,
) -> str:
    """Apply one mask to the stretches BETWEEN the markers already present.

    A marker an earlier mask produced (a digest, a pseudonym, a ``[TAG]``)
    is opaque: its hex can spell a Luhn-valid card number (about 1 in
    5,000 digests), and a ``[CARD]`` inside ``redacted:sha256:…`` would
    break the marker, defeat :data:`_MARKER_RE`, and downgrade a keepable
    ``path?digest`` token to a whole-token digest. The same holds for a
    marker that arrives in the input (an upstream-redacted line re-logged).
    """
    pieces: list[str] = []
    last = 0
    for marker in _MARKER_RE.finditer(text):
        pieces.append(pattern.sub(replacement, text[last : marker.start()]))
        pieces.append(marker.group(0))
        last = marker.end()
    if not pieces:
        return pattern.sub(replacement, text)
    pieces.append(pattern.sub(replacement, text[last:]))
    return "".join(pieces)


def mask_free_text(text: str) -> str:
    """Mask credentials, PII and stable identifiers inside free text."""
    out = text
    for pattern, replacement in _FREE_TEXT_MASKS:
        out = _sub_outside_markers(pattern, replacement, out)
    return out


def _normalize_key(key: Any) -> str:
    return str(key).strip().lower().replace("-", "_")


def classify_key(key: Any) -> str:
    """``content`` | ``identity`` | ``allowed`` | ``unknown`` for a structured log key."""
    norm = _normalize_key(key)
    if norm in CONTENT_KEYS:
        return "content"
    if norm in IDENTITY_KEYS:
        return "identity"
    if norm in ALLOWED_KEYS or norm.endswith(_ALLOWED_SUFFIXES):
        return "allowed"
    if norm.endswith(_IDENTITY_SUFFIXES):
        return "identity"
    return "unknown"


def redact_value(key: Any, value: Any, depth: int = 0) -> Any:
    """Apply the key policy to one structured value (recursively)."""
    kind = classify_key(key)
    if kind == "content":
        return content_digest(value)
    if kind == "identity":
        if value is None:
            return None  # "no id" is a fact, not an identifier to pseudonymize
        if isinstance(value, Mapping | list | tuple | set | frozenset):
            return content_digest(
                repr(sorted(map(str, value)) if not isinstance(value, Mapping) else value)
            )
        return hash_stable_id(value)
    if depth >= MAX_DEPTH:
        return content_digest(value)
    if isinstance(value, Mapping):
        items = list(value.items())[:MAX_ITEMS]
        return {str(k): redact_value(k, v, depth + 1) for k, v in items}
    if isinstance(value, list | tuple | set | frozenset):
        return [redact_value(key, v, depth + 1) for v in list(value)[:MAX_ITEMS]]
    if isinstance(value, bytes | bytearray):
        return content_digest(bytes(value))
    if isinstance(value, bool | int | float) or value is None:
        return value
    text = str(value)
    if kind == "unknown":
        # Free text under a key nobody allowlisted: a regex cannot recognise
        # a child's name or street, so the value is never printed — only
        # its digest and size. Legitimate low-cardinality fields belong in
        # ALLOWED_KEYS (a reviewed change).
        return content_digest(text)
    masked = mask_free_text(text)
    return masked if len(masked) <= MAX_KEPT_CHARS else content_digest(text)


def redact_mapping(payload: Mapping[str, Any]) -> dict[str, Any]:
    return {str(k): redact_value(k, v, 1) for k, v in list(payload.items())[:MAX_ITEMS]}


# ── record hook ────────────────────────────────────────────────────────────


def _is_uvicorn_access(record: logging.LogRecord) -> bool:
    args = record.args
    return (
        record.name == "uvicorn.access"
        and isinstance(args, tuple)
        and len(args) == 5
        and isinstance(args[4], int)
    )


def redact_record(record: logging.LogRecord) -> logging.LogRecord:
    """Redact one LogRecord in place: message, args, extras, exception text.

    Idempotent — a record is processed once even when both the creation
    hook and a handler filter see it.
    """
    if record.__dict__.get("aivo_redacted"):
        return record
    record.__dict__["aivo_redacted"] = True

    args = record.args
    if isinstance(args, Mapping):
        # ``logger.info("event", {...})`` — the JSON formatter reads the dict.
        record.args = redact_mapping(args)
        if isinstance(record.msg, str):
            record.msg = mask_free_text(record.msg)
        else:
            record.msg = mask_free_text(str(record.msg))
    elif _is_uvicorn_access(record):
        # uvicorn's AccessFormatter unpacks exactly these five arguments, so
        # redact them in place instead of collapsing them into the message.
        record.args = tuple(
            mask_free_text(a) if isinstance(a, str) else a
            for a in (_redact_arg(arg) for arg in record.args)  # type: ignore[union-attr]
        )
    else:
        preformatted = not args
        if args:
            record.args = (
                tuple(_redact_arg(a) for a in args)
                if isinstance(args, tuple)
                else (_redact_arg(args),)
            )
        try:
            formatted = record.getMessage()
        except Exception:  # a malformed format string must not kill logging
            formatted = f"{record.msg!s} {record.args!r}"
        if preformatted:
            # No ``%``-arguments: the producer either logged a static string
            # or pre-formatted content into it (an f-string). Digest any
            # tail that reads as content BEFORE masking, so the digest is
            # over the raw bytes and the masks' own ``[...]`` markers cannot
            # trip the structural rule.
            formatted = redact_preformatted_message(formatted)
        record.msg = mask_free_text(formatted)
        record.args = ()

    for key in list(record.__dict__):
        if key in _STANDARD_RECORD_ATTRS:
            continue
        record.__dict__[key] = redact_value(key, record.__dict__[key])

    if record.exc_info:
        # Render ONCE, redacted, into the formatter cache and drop the live
        # exception object: no handler can re-render the raw message.
        exc_type = record.exc_info[0] if isinstance(record.exc_info, tuple) else None
        try:
            record.exc_text = redact_traceback(logging.Formatter().formatException(record.exc_info))
        except Exception:  # never let redaction raise inside logging
            record.exc_text = REDACTED
        record.__dict__["exc_type"] = getattr(exc_type, "__name__", None)
        record.exc_info = None
    elif record.exc_text:
        record.exc_text = redact_traceback(record.exc_text)
    return record


_TRACEBACK_MESSAGE_RE = re.compile(
    r"^(?P<type>[A-Za-z_][\w.]*(?:Error|Exception|Warning|Exit|Interrupt|Refused|Failed|Blocked|Exceeded)\w*)"
    r"(?::\s?(?P<message>.*))?$"
)


def is_operational_token(token: str) -> bool:
    """True for a single token of a closed operational shape (see the
    module docstring): number, mask marker, URL path, ALL-CAPS enum, Python
    exception type name, multi-segment code/model/version/host token, or a
    word from ``BARE_TOKEN_ALLOWLIST``. A bare word outside the allowlist —
    the shape of a one-word concept, utterance or first name — is not."""
    if not token:
        return True
    if _NUMBER_RE.match(token) or token.startswith(_MARKER_PREFIXES):
        return True
    if _MARKER_RE.fullmatch(token) or token == "bearer [TOKEN]":  # noqa: S105 — mask marker
        return True
    if _PATH_RE.match(token) or _ENUM_RE.match(token) or _TYPE_NAME_RE.match(token):
        return True
    if _CODE_RE.match(token) and (
        any(ch in "-_.:/" for ch in token) or any(ch.isdigit() for ch in token)
    ):
        return True
    return token.lower() in BARE_TOKEN_ALLOWLIST


def redact_exception_message(type_name: str, message: str) -> str:
    """The text a log may carry for an exception of ``type_name``.

    Digest by default. For :data:`OPERATIONAL_EXCEPTION_TYPES` the
    diagnosable head is kept after masking — ``[Errno N] <strerror>``, a
    transport sentence up to its first ``: ``/newline, or a DB-API message
    up to its ``[SQL:``/``[parameters:`` section — and the remainder (a
    filename, a query, bound parameters, a server's advice text) is
    digested. The type name is always the caller's to print.
    """
    if not message:
        return ""
    short = type_name.rsplit(".", 1)[-1]
    if short not in OPERATIONAL_EXCEPTION_TYPES:
        return content_digest(message)
    if short in _DBAPI_EXCEPTION_TYPES:
        cut = _DBAPI_TAIL_RE.search(message)
        split = cut.start() if cut else len(message)
    else:
        errno = _ERRNO_HEAD_RE.match(message)
        if errno:
            split = errno.end()
        else:
            candidates = [i for i in (message.find(": "), message.find("\n")) if i >= 0]
            split = min(candidates) if candidates else len(message)
    head, tail = message[:split].strip(), message[split:]
    kept = mask_free_text(head)
    if len(kept) > MAX_KEPT_CHARS:
        kept = content_digest(head)
    if tail.strip():
        return f"{kept} {content_digest(tail)}".strip()
    return kept


def _redact_arg(value: Any) -> Any:
    """Policy for one positional ``%``-argument.

    Anything that reads as free text (whitespace or long) is a digest: a
    concept, a prompt, a transcript or a provider's echo of them can never
    reach the formatted message. A single token is masked and kept only
    when it has a closed operational shape (:func:`is_operational_token`)
    — once the masks' own markers are set aside — so a one-word concept or
    a first name under ``%r`` is digested too. Exceptions keep their type;
    their message follows :func:`redact_exception_message`.
    """
    if isinstance(value, BaseException):
        return (
            f"{type(value).__name__}:{redact_exception_message(type(value).__name__, str(value))}"
        )
    if isinstance(value, bytes | bytearray):
        return content_digest(bytes(value))
    if isinstance(value, Mapping):
        return redact_mapping(value)
    if isinstance(value, list | tuple | set | frozenset):
        return [_redact_arg(v) for v in list(value)[:MAX_ITEMS]]
    if isinstance(value, bool | int | float) or value is None:
        return value
    text = str(value)
    if any(ch.isspace() for ch in text):
        return content_digest(text)
    # Mask BEFORE the length rule: a path whose query string is long
    # (``/api/ai/baseline-image?concept=…``) collapses to ``path?digest`` and
    # keeps its route; any other long opaque token is digested whole.
    masked = mask_free_text(text)
    if len(masked) > MAX_FREE_TEXT_CHARS:
        return content_digest(text)
    if is_operational_token(masked):
        return masked
    # A mask fired inside the token (``path?query``, ``ip:…:port``): keep it
    # when what is left around the markers is itself operational.
    residual = _MARKER_RE.sub("", masked).strip(_TOKEN_EDGE_CHARS)
    return masked if masked != text and is_operational_token(residual) else content_digest(text)


def redact_preformatted_message(message: str) -> str:
    """Policy for a record created WITHOUT positional arguments.

    A static string and an f-string are indistinguishable once the record
    exists, so the rule is structural, fail-closed and prefix-preserving:

    0. a message that IS a JSON document (object or array from its first
       non-space character) is a structured record: it is redacted by the
       key policy (:func:`redact_json_document`) and re-serialized;
    1. a structural character (``{`` ``[`` ``"`` newline tab) marks
       formatted content — everything from the start of the tail that
       contains it (after the last ``: `` before it, else from the
       character itself) is replaced by its digest, e.g.
       ``Failed to parse IEP JSON: {"student": …}`` →
       ``Failed to parse IEP JSON: redacted:sha256:…:nb``;
    2. otherwise a tail after the first ``: `` that is at least
       ``PREFORMATTED_TAIL_MIN_CHARS`` long and contains whitespace, or
       longer than ``MAX_FREE_TEXT_CHARS``, is digested (a provider's
       error sentence, a transcript, a chapter);
    3. otherwise a message longer than ``PREFORMATTED_MAX_CHARS`` is
       digested whole — a static string that long does not exist in this
       service, and without a ``: `` prefix there is no static head to
       keep (``f"Transcript {t}"`` would otherwise leak its first words).

    Short free text without structure (``f"learner {name} joined"``) is NOT
    recognised — that is the producer rule's job (``extra=``/``%``-args),
    which is why the criterion stays HOLD until every producer complies.
    """
    structured = redact_json_document(message)
    if structured is not None:
        return structured
    positions = [message.find(char) for char in _STRUCTURAL_CHARS]
    first_structural = min((i for i in positions if i >= 0), default=-1)
    if first_structural >= 0:
        separator = message.rfind(": ", 0, first_structural)
        start = separator + 2 if separator >= 0 else first_structural
        prefix = message[:start]
        glue = "" if not prefix or prefix[-1].isspace() else " "
        return prefix + glue + content_digest(message[start:])
    separator = message.find(": ")
    if separator >= 0:
        tail = message[separator + 2 :]
        long_free_text = len(tail) >= PREFORMATTED_TAIL_MIN_CHARS and any(
            ch.isspace() for ch in tail
        )
        if long_free_text or len(tail) > MAX_FREE_TEXT_CHARS:
            return message[: separator + 2] + content_digest(tail)
    if len(message) > PREFORMATTED_MAX_CHARS:
        return content_digest(message)
    return message


def redact_json_document(message: str) -> str | None:
    """Key-policy redaction for a message that is a whole JSON document
    (``logger.warning(json.dumps(record))``); ``None`` when it is not one.

    Bounded like every other structured value (``MAX_DEPTH``/``MAX_ITEMS``);
    a document that fails to parse, or that is not an object/array, is not
    "structured" and falls through to the pre-formatted rules.
    """
    stripped = message.strip()
    if not stripped or stripped[0] not in "{[":
        return None
    if len(stripped) > 65536:
        return None  # not a log record; the length rule digests it
    try:
        parsed = json.loads(stripped)
    except ValueError:
        return None
    if isinstance(parsed, dict):
        redacted: Any = redact_mapping(parsed)
    elif isinstance(parsed, list):
        redacted = [redact_value("", item, 1) for item in parsed[:MAX_ITEMS]]
    else:
        return None
    return json.dumps(redacted, default=str, ensure_ascii=False)


def redact_traceback(text: str) -> str:
    """Keep frames and exception TYPES; every exception message (chained
    ones included) follows :func:`redact_exception_message`; the
    continuation lines of a multi-line message are digested one by one;
    structural lines (frames, source lines, chaining sentences) are masked."""
    lines: list[str] = []
    in_message = False
    for line in text.splitlines():
        if _TRACEBACK_STRUCTURAL_RE.match(line):
            in_message = False
            lines.append(mask_free_text(line))
            continue
        match = _TRACEBACK_MESSAGE_RE.match(line)
        if match:
            in_message = True
            message = match.group("message")
            if message:
                lines.append(
                    f"{match.group('type')}: "
                    + redact_exception_message(match.group("type"), message)
                )
            else:
                lines.append(line)
        elif in_message:
            lines.append(content_digest(line))
        else:
            lines.append(mask_free_text(line))
    return "\n".join(lines)


class RedactingFilter(logging.Filter):
    """Handler/logger-level filter: redacts and always keeps the record."""

    def filter(self, record: logging.LogRecord) -> bool:
        redact_record(record)
        return True


_STATE: dict[str, Any] = {"installed": False, "original_make_record": None}
_FILTER = RedactingFilter("aivo-log-redaction")


def _redacting_make_record(self: logging.Logger, *args: Any, **kwargs: Any) -> logging.LogRecord:
    original = _STATE["original_make_record"]
    record: logging.LogRecord = original(self, *args, **kwargs)
    return redact_record(record)


def install_log_redaction() -> None:
    """Hook LogRecord creation process-wide and filter existing root handlers.

    Safe to call repeatedly; the hook is installed once. Applies to every
    logger regardless of when its handlers are attached, because
    ``Logger.makeRecord`` is the single choke point where ``extra`` keys
    are merged into the record.
    """
    if not _STATE["installed"]:
        _STATE["original_make_record"] = logging.Logger.makeRecord
        logging.Logger.makeRecord = _redacting_make_record  # type: ignore[method-assign]
        _STATE["installed"] = True
    root = logging.getLogger()
    for handler in root.handlers:
        if _FILTER not in handler.filters:
            handler.addFilter(_FILTER)


def uninstall_log_redaction() -> None:
    """Restore the original record factory (tests / explicit administrative use)."""
    if _STATE["installed"]:
        logging.Logger.makeRecord = _STATE["original_make_record"]  # type: ignore[method-assign]
        _STATE["installed"] = False
        _STATE["original_make_record"] = None
    for handler in logging.getLogger().handlers:
        if _FILTER in handler.filters:
            handler.removeFilter(_FILTER)


def is_installed() -> bool:
    return bool(_STATE["installed"])


__all__ = [
    "ALLOWED_KEYS",
    "BARE_TOKEN_ALLOWLIST",
    "CONTENT_KEYS",
    "IDENTITY_KEYS",
    "MAX_FREE_TEXT_CHARS",
    "OPERATIONAL_EXCEPTION_TYPES",
    "PREFORMATTED_MAX_CHARS",
    "PREFORMATTED_TAIL_MIN_CHARS",
    "REDACTED",
    "RedactingFilter",
    "classify_key",
    "content_digest",
    "hash_stable_id",
    "install_log_redaction",
    "is_installed",
    "is_operational_token",
    "mask_free_text",
    "redact_correlation_id",
    "redact_exception_message",
    "redact_json_document",
    "redact_mapping",
    "redact_preformatted_message",
    "redact_record",
    "redact_traceback",
    "redact_value",
    "uninstall_log_redaction",
]
