"""Provider/routing decision receipts (Workstream A9, GL-A9-1).

Every served completion gets a receipt binding the generated output to the
routing decision that produced it: the attempted model chain with per-model
outcomes (safety-breaker skip, provider error, served), the system-prompt
template hash (the versioned artifact — user content is never stored, hashed
or otherwise), the output hash, token/cost figures, and the deployment
identifier. The route layer appends the quality-gate verdict afterwards via
`attach_gate_outcome`, completing the (model, prompt, gates, deployment)
binding the charter requires.

Durability is honest: with DATABASE_URL the receipt is a row in
``ai_routing_receipts`` (migration 0204); without it — or on any database
failure — the receipt still exists as the structured ``routing_receipt``
log line, flagged ``durable: false``. Serving never blocks on receipts.
"""

from __future__ import annotations

import collections
import hashlib
import hmac
import json
import logging
import os
import uuid
from typing import Any, Literal

logger = logging.getLogger("ai-svc.routing_receipts")

_state: dict[str, Any] = {"engine": None, "engine_url": None}

# In-process registry of the most recent receipts (CC-06). The gateway hands
# a route layer only the receipt id + served model; the ROUTE that produced
# the answer (self-hosted served vs. hosted fallback, and why) lives in the
# receipt. Callers building a provider-neutral attribution look it up here
# instead of re-deriving it from logs. Bounded (FIFO) so a busy replica
# never grows without limit; a miss is answered honestly, never invented.
_RECENT_MAX = 512
_recent: collections.OrderedDict[str, dict[str, Any]] = collections.OrderedDict()


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


# Keyed attribution hashes (CC-06 review fix). The provider-neutral attribution
# the web brain stores on the learner-facing decision trace carries hashes
# whose raw material is drawn from SMALL known sets (the vendor model ids in
# MODEL_PRIORITY, provider error class names). A plain SHA-256 over that
# material is reversible by dictionary, so "never exposes a vendor model id"
# would hold only nominally. Every hash that leaves this service through the
# attribution is therefore an HMAC-SHA256 under a server-side key: an operator
# WITH the key (and log access) can still match two identical chains; a reader
# of the trace cannot enumerate the material. The raw material stays only in
# the durable receipt row / log line inside this service.
#
# Key derivation (in order): RECEIPT_HASH_KEY (dedicated), else the shared
# INTERNAL_AI_TOKEN (already required in production by every internal route),
# else — ONLY when NODE_ENV is exactly ``development`` or ``test`` — the
# public dev token the routes default to. A hash keyed under that public
# token is dictionary-reversible in practice, so it is (a) never used in any
# other NODE_ENV (a staging namespace that forgot the token gets NO hash, not
# a fake-keyed one), (b) marked with its own ``hmac-sha256-devkey:`` prefix so
# an operator reading a trace can see it is not a secret-keyed digest, and
# (c) warned about once. With no key at all the helper returns None and the
# caller omits the hash: an unkeyed, reversible digest is never emitted.
# Non-secret dev default — the same literal every internal route falls back to
# outside production; never used when INTERNAL_AI_TOKEN / RECEIPT_HASH_KEY is set.
_DEV_INTERNAL_TOKEN = "dev-tutor-svc-internal"  # noqa: S105
_DEV_NODE_ENVS = ("development", "test")
_KEY_CONTEXT = b"aivo-routing-receipt-hash-key-v1"
KEYED_HASH_PREFIX = "hmac-sha256:"
DEVKEY_HASH_PREFIX = "hmac-sha256-devkey:"
KeySource = Literal["dedicated", "internal-token", "dev-token"]
_key_warned: dict[str, bool] = {"missing": False, "dev": False}


def _derive(secret: str) -> bytes:
    return hashlib.sha256(_KEY_CONTEXT + b"|" + secret.encode("utf-8")).digest()


def resolve_receipt_hash_key() -> tuple[bytes, KeySource] | None:
    """The server-side key for attribution hashes and WHERE it came from, or
    None when no key is configured (the caller then omits the hash)."""
    explicit = (os.environ.get("RECEIPT_HASH_KEY") or "").strip()
    if explicit:
        return _derive(explicit), "dedicated"
    token = (os.environ.get("INTERNAL_AI_TOKEN") or "").strip()
    if token:
        return _derive(token), "internal-token"
    if os.environ.get("NODE_ENV", "development") in _DEV_NODE_ENVS:
        return _derive(_DEV_INTERNAL_TOKEN), "dev-token"
    return None


def receipt_hash_key() -> bytes | None:
    """Server-side key for attribution hashes, or None when none is configured."""
    resolved = resolve_receipt_hash_key()
    return resolved[0] if resolved is not None else None


def keyed_hash(material: str) -> str | None:
    """``hmac-sha256:<hex>`` of ``material`` under the server-side receipt key
    (``hmac-sha256-devkey:<hex>`` when the key is the public dev token).

    Returns None (and warns once) when no key is configured — the caller
    then omits the field rather than emitting a dictionary-reversible digest.
    """
    resolved = resolve_receipt_hash_key()
    if resolved is None:
        if not _key_warned["missing"]:
            _key_warned["missing"] = True
            logger.warning(
                json.dumps(
                    {
                        "event": "routing_receipt_hash_key_missing",
                        "node_env": os.environ.get("NODE_ENV", "development"),
                        "detail": "set RECEIPT_HASH_KEY or INTERNAL_AI_TOKEN; "
                        "attribution hashes are omitted until then",
                    }
                )
            )
        return None
    key, source = resolved
    prefix = KEYED_HASH_PREFIX
    if source == "dev-token":
        prefix = DEVKEY_HASH_PREFIX
        if not _key_warned["dev"]:
            _key_warned["dev"] = True
            logger.warning(
                json.dumps(
                    {
                        "event": "routing_receipt_hash_key_is_dev_token",
                        "node_env": os.environ.get("NODE_ENV", "development"),
                        "detail": "attribution hashes are keyed under the PUBLIC dev token "
                        "(reversible by dictionary); set RECEIPT_HASH_KEY or INTERNAL_AI_TOKEN",
                    }
                )
            )
    return prefix + hmac.new(key, material.encode("utf-8"), hashlib.sha256).hexdigest()


def _engine():
    url = os.environ.get("DATABASE_URL", "")
    if not url:
        return None
    if _state["engine"] is not None and _state["engine_url"] == url:
        return _state["engine"]
    try:
        from sqlalchemy import create_engine
    except Exception:
        return None
    sa_url = url
    if sa_url.startswith("postgresql://"):
        sa_url = sa_url.replace("postgresql://", "postgresql+psycopg2://", 1)
    if sa_url.startswith("postgres://"):
        sa_url = sa_url.replace("postgres://", "postgresql+psycopg2://", 1)
    _state["engine"] = create_engine(sa_url, pool_pre_ping=True)
    _state["engine_url"] = url
    return _state["engine"]


def emit_routing_receipt(
    *,
    tenant_id: str | None,
    requested_model: str | None,
    served_model: str,
    route: list[dict[str, Any]],
    system_prompt: str,
    response_content: str,
    prompt_tokens: int,
    completion_tokens: int,
    cost_cents: int,
    cache_hit: bool,
    prompt_version: str | None = None,
    routing: dict[str, Any] | None = None,
    served_pool: str | None = None,
    model_attribution: dict[str, Any] | None = None,
    validation: dict[str, Any] | None = None,
    escalation: dict[str, Any] | None = None,
) -> str:
    """Persist + log the receipt; returns the receipt id. Never raises.

    ADR 0024: ``routing`` / ``served_pool`` / ``model_attribution`` /
    ``validation`` / ``escalation`` are the dual-model attribution columns
    (migration 0264) — closed-key, content-free objects the database CHECKs
    enforce; ``None`` leaves them NULL (the pre-0264 row shape)."""
    receipt_id = str(uuid.uuid4())
    prompt_sha = sha256_hex(system_prompt)
    response_sha = sha256_hex(response_content or "")
    deployment = os.environ.get("AIVO_DEPLOYMENT_ID") or None

    durable = False
    engine = _engine()
    if engine is not None:
        try:
            from sqlalchemy import text as sql_text

            with engine.begin() as conn:
                conn.execute(
                    sql_text(
                        "INSERT INTO ai_routing_receipts "
                        "(receipt_id, tenant_id, requested_model, served_model, route, "
                        " prompt_sha256, prompt_version, response_sha256, prompt_tokens, "
                        " completion_tokens, cost_cents, cache_hit, deployment, "
                        " routing, served_pool, model_attribution, validation, escalation) "
                        "VALUES (:rid, :tenant, :req, :served, CAST(:route AS jsonb), "
                        " :psha, :pver, :rsha, :pt, :ct, :cost, :cache, :dep, "
                        " CAST(:routing AS jsonb), :pool, CAST(:attribution AS jsonb), "
                        " CAST(:validation AS jsonb), CAST(:escalation AS jsonb))"
                    ),
                    {
                        "rid": receipt_id,
                        "tenant": tenant_id,
                        "req": requested_model,
                        "served": served_model,
                        "route": json.dumps(route),
                        "psha": prompt_sha,
                        "pver": prompt_version,
                        "rsha": response_sha,
                        "pt": prompt_tokens,
                        "ct": completion_tokens,
                        "cost": cost_cents,
                        "cache": cache_hit,
                        "dep": deployment,
                        "routing": json.dumps(routing) if routing is not None else None,
                        "pool": served_pool,
                        "attribution": (
                            json.dumps(model_attribution) if model_attribution is not None else None
                        ),
                        "validation": json.dumps(validation) if validation is not None else None,
                        "escalation": json.dumps(escalation) if escalation is not None else None,
                    },
                )
            durable = True
        except Exception as exc:  # receipts must never take serving down
            logger.error(json.dumps({"event": "routing_receipt_persist_failed", "error": str(exc)}))

    logger.info(
        json.dumps(
            {
                "event": "routing_receipt",
                "receipt_id": receipt_id,
                "durable": durable,
                # The log line is routine telemetry: it carries a keyed
                # reference, never the tenant id itself (omitted when no
                # receipt key is configured). The ledger row keeps the id,
                # where tenancy scoping and access control apply.
                "tenant_ref": keyed_hash(tenant_id) if tenant_id else None,
                "requested_model": requested_model,
                "served_model": served_model,
                "route": route,
                "prompt_sha256": prompt_sha,
                "prompt_version": prompt_version,
                "response_sha256": response_sha,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "cost_cents": cost_cents,
                "cache_hit": cache_hit,
                "deployment": deployment,
                # ADR 0024 attribution (closed keys, no content).
                "routing": routing,
                "served_pool": served_pool,
                "model_attribution": model_attribution,
                "validation": validation,
                "escalation": escalation,
            }
        )
    )
    _remember(
        receipt_id,
        {
            "receipt_id": receipt_id,
            "tenant_id": tenant_id,
            "requested_model": requested_model,
            "served_model": served_model,
            "route": [dict(r) for r in route],
            "prompt_version": prompt_version,
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
            "cost_cents": cost_cents,
            "cache_hit": cache_hit,
            "durable": durable,
        },
    )
    return receipt_id


def attach_routing_outcome(
    receipt_id: str | None,
    *,
    routing: dict[str, Any],
    served_pool: str | None,
    model_attribution: dict[str, Any] | None = None,
    validation: dict[str, Any] | None = None,
    escalation: dict[str, Any] | None = None,
) -> bool:
    """ADR 0024: complete a receipt the legacy chain emitted with the routing
    decision that preceded it (a shadow decision, or a fallback after the
    pools could not serve). Same never-raises posture as ``attach_gate_outcome``."""
    if not receipt_id:
        return False
    payload = {
        "event": "routing_receipt_routing",
        "receipt_id": receipt_id,
        "routing": routing,
        "served_pool": served_pool,
        "escalation": escalation,
    }
    engine = _engine()
    if engine is None:
        logger.info(json.dumps({**payload, "durable": False}))
        return False
    try:
        from sqlalchemy import text as sql_text

        with engine.begin() as conn:
            result = conn.execute(
                sql_text(
                    "UPDATE ai_routing_receipts SET routing = CAST(:routing AS jsonb), "
                    "served_pool = :pool, model_attribution = CAST(:attribution AS jsonb), "
                    "validation = CAST(:validation AS jsonb), "
                    "escalation = CAST(:escalation AS jsonb) WHERE receipt_id = :rid RETURNING 1"
                ),
                {
                    "routing": json.dumps(routing),
                    "pool": served_pool,
                    "attribution": (
                        json.dumps(model_attribution) if model_attribution is not None else None
                    ),
                    "validation": json.dumps(validation) if validation is not None else None,
                    "escalation": json.dumps(escalation) if escalation is not None else None,
                    "rid": receipt_id,
                },
            )
            durable = result.first() is not None
    except Exception as exc:
        logger.error(
            json.dumps(
                {
                    "event": "routing_receipt_routing_persist_failed",
                    "receipt_id": receipt_id,
                    "error": type(exc).__name__,
                }
            )
        )
        durable = False
    logger.info(json.dumps({**payload, "durable": durable}))
    return durable


def attach_gate_outcome(receipt_id: str | None, quality: dict[str, Any]) -> bool:
    """Append the quality-gate verdict to a receipt (gate names + verdicts
    only — never content). Returns True when the row was updated."""
    if not receipt_id:
        return False
    gates = {
        "passed": bool(quality.get("passed")),
        "gates": [
            {"gate": g.get("gate"), "passed": bool(g.get("passed"))}
            for g in quality.get("gates", [])
        ],
    }
    engine = _engine()
    if engine is None:
        logger.info(
            json.dumps({"event": "routing_receipt_gates", "receipt_id": receipt_id, **gates})
        )
        return False
    try:
        from sqlalchemy import text as sql_text

        with engine.begin() as conn:
            # Merge (not overwrite) so provenance already merged into `gates`
            # (curriculum grounding, the P04 instructional context) survives a
            # gate outcome attached afterwards. The `passed`/`gates` keys are
            # replaced; every other key is kept (four-area Discovery P04,
            # NEW-receipt-gates-overwrite).
            updated = conn.execute(
                sql_text(
                    "UPDATE ai_routing_receipts "
                    "SET gates = COALESCE(gates, '{}'::jsonb) || CAST(:gates AS jsonb) "
                    "WHERE receipt_id = :rid RETURNING 1"
                ),
                {"gates": json.dumps(gates), "rid": receipt_id},
            ).fetchone()
        return updated is not None
    except Exception as exc:
        logger.error(
            json.dumps(
                {
                    "event": "routing_receipt_gates_persist_failed",
                    "receipt_id": receipt_id,
                    "error": str(exc),
                }
            )
        )
        logger.info(
            json.dumps({"event": "routing_receipt_gates", "receipt_id": receipt_id, **gates})
        )
        return False


#: Closed vocabulary for the persisted curriculum-grounding status (F12-4).
#: Twin of curriculum_client.GROUNDING_STATUSES and the generate routes'
#: curriculum_grounding_status response field.
GROUNDING_STATUSES = frozenset({"grounded", "general", "unavailable"})


def attach_grounding_status(
    receipt_id: str | None,
    status: str,
    *,
    district_known: bool = False,
    subject_count: int = 0,
) -> bool:
    """Append the curriculum-grounding provenance to a receipt (closed enum
    plus content-free counts only — never a district id, never learner data).

    Merged into the unconstrained ``gates`` jsonb under the
    ``curriculumGrounding`` key so no migration is needed and a later
    ``attach_gate_outcome`` on other routes is not disturbed (those routes
    never carry grounding). Same never-raises posture as
    ``attach_gate_outcome``; returns True when the row was updated.
    """
    if status not in GROUNDING_STATUSES:
        # Fail closed: an unknown label is never persisted as provenance.
        status = "unavailable"
    grounding = {
        "curriculumGrounding": {
            "status": status,
            "districtKnown": bool(district_known),
            "subjectCount": int(subject_count),
        }
    }
    if not receipt_id:
        logger.info(
            json.dumps({"event": "routing_receipt_grounding", "receipt_id": None, **grounding})
        )
        return False
    engine = _engine()
    if engine is None:
        logger.info(
            json.dumps(
                {
                    "event": "routing_receipt_grounding",
                    "receipt_id": receipt_id,
                    "durable": False,
                    **grounding,
                }
            )
        )
        return False
    try:
        from sqlalchemy import text as sql_text

        with engine.begin() as conn:
            updated = conn.execute(
                sql_text(
                    "UPDATE ai_routing_receipts "
                    "SET gates = COALESCE(gates, '{}'::jsonb) || CAST(:grounding AS jsonb) "
                    "WHERE receipt_id = :rid RETURNING 1"
                ),
                {"grounding": json.dumps(grounding), "rid": receipt_id},
            ).fetchone()
        durable = updated is not None
    except Exception as exc:
        logger.error(
            json.dumps(
                {
                    "event": "routing_receipt_grounding_persist_failed",
                    "receipt_id": receipt_id,
                    "error": str(exc),
                }
            )
        )
        durable = False
    logger.info(
        json.dumps(
            {
                "event": "routing_receipt_grounding",
                "receipt_id": receipt_id,
                "durable": durable,
                **grounding,
            }
        )
    )
    return durable


def _remember(receipt_id: str, summary: dict[str, Any]) -> None:
    _recent[receipt_id] = summary
    _recent.move_to_end(receipt_id)
    while len(_recent) > _RECENT_MAX:
        _recent.popitem(last=False)


def lookup_receipt(receipt_id: str | None) -> dict[str, Any] | None:
    """The in-process summary of a receipt emitted by THIS replica, or None.

    A copy is returned so a caller can never mutate the registry. None means
    "not known here" (evicted, emitted elsewhere, or never emitted) — callers
    must treat that as unknown routing, not as a served self-hosted call.
    """
    if not receipt_id:
        return None
    entry = _recent.get(receipt_id)
    if entry is None:
        return None
    return {**entry, "route": [dict(r) for r in entry["route"]]}


AIVO_FAMILY_PREFIX = "aivo-"
HOSTED_FAMILY = "hosted"
SERVED_OUTCOMES = frozenset({"served", "served_self_hosted"})

# Coarse, provider-neutral fallback classes. Deliberately closed: the web
# brain stamps one of these on the learner-facing decision trace, so it may
# never carry a vendor name, an endpoint, or an error message.
FALLBACK_CLASSES = (
    "none",
    "self_hosted_unavailable",
    "self_hosted_unconfigured",
    "breaker",
    "provider_error",
    "unknown",
)


def model_family_for(served_model: str | None) -> str:
    """AIVO family id for a self-hosted model; the opaque ``hosted`` label
    for anything a vendor served. The served vendor model id is a provider
    internal and never leaves this service through the attribution."""
    model = (served_model or "").strip()
    return model if model.startswith(AIVO_FAMILY_PREFIX) else HOSTED_FAMILY


def route_summary(route: list[dict[str, Any]]) -> dict[str, Any]:
    """Pure: collapse a receipt's attempted chain into a provider-neutral
    routing summary (route kind, fallback class, fallback-reason hash).

    The hash is a KEYED digest (``keyed_hash``) over the ordered
    ``model:outcome[:error]`` events that preceded the serving attempt, so two
    identical fallback chains hash the same and an operator with the receipt
    key and log access can match them — while the attribution itself never
    names a vendor, a model id, or an error class, and a reader of the trace
    cannot recover them by dictionary (the material is drawn from small known
    sets). With no key configured the field is omitted (None), never emitted
    unkeyed.
    """
    served = next((r for r in route if r.get("outcome") in SERVED_OUTCOMES), None)
    served_self_hosted = bool(served and served.get("outcome") == "served_self_hosted")
    prior = [r for r in route if r is not served]
    events: list[str] = []
    for r in prior:
        event = f"{r.get('model', '')}:{r.get('outcome', '')}"
        if r.get("error"):
            event += f":{r['error']}"
        events.append(event)
    outcomes = {str(r.get("outcome", "")) for r in prior}
    if served_self_hosted:
        fallback_class = "none"
    elif "self_hosted_fell_back" in outcomes:
        fallback_class = "self_hosted_unavailable"
    elif "skipped_self_hosted_unconfigured" in outcomes:
        fallback_class = "self_hosted_unconfigured"
    elif "skipped_breaker" in outcomes:
        fallback_class = "breaker"
    elif "error" in outcomes:
        fallback_class = "provider_error"
    elif served is not None:
        # A hosted provider served first with no AIVO plane in the chain at
        # all: honest label — the self-hosted plane was not configured.
        fallback_class = "self_hosted_unconfigured"
    else:
        fallback_class = "unknown"
    assert fallback_class in FALLBACK_CLASSES
    return {
        "route": "self-hosted" if served_self_hosted else "hosted-fallback",
        "served": served is not None,
        "served_model": str(served.get("model", "")) if served else None,
        "fallback_class": fallback_class,
        "fallback_reason_hash": keyed_hash("|".join(events)) if events else None,
        "attempts": len(route),
    }


def build_brain_attribution(
    *,
    result: dict[str, Any],
    request_id: str,
    schema_version: str,
    prompt_version: str | None,
) -> dict[str, Any]:
    """Provider-neutral routing receipt for a served gateway result (CC-06).

    ``result`` is the dict ``llm_gateway.generate_completion`` returns. The
    attribution carries: the central receipt id (None only when the gateway
    produced no receipt — the route refuses to serve such a result), the
    route kind, the AIVO model family (or the opaque ``hosted`` label), a
    KEYED version hash for a SELF-HOSTED answer binding the AIVO model id +
    deployment + artifact digest (so two answers from different artifacts
    never share a hash, while the ids themselves stay inside this service),
    the fallback class + keyed reason hash, cache hit, and the serving stage
    for self-hosted answers. A HOSTED answer carries NO version hash (None):
    its only material would be a vendor model id from a small known set, and
    even a keyed digest of it is a value the web must never hold. It never
    carries a vendor model id, a deployment id, an endpoint, or an error
    message.
    """
    served_model = str(result.get("model") or "")
    self_hosted = bool(result.get("self_hosted"))
    receipt_id = result.get("receipt_id")
    entry = lookup_receipt(receipt_id if isinstance(receipt_id, str) else None)
    if entry is not None:
        summary = route_summary(entry["route"])
    else:
        summary = {
            "route": "self-hosted" if self_hosted else "hosted-fallback",
            "fallback_class": "none" if self_hosted else "unknown",
            "fallback_reason_hash": None,
            "attempts": 0,
        }
    if summary["route"] == "self-hosted":
        version_material = "|".join(
            [
                served_model,
                str(result.get("deployment_id") or ""),
                str(result.get("artifact_digest") or ""),
            ]
        )
        model_version_hash = keyed_hash(version_material)
    else:
        model_version_hash = None
    return {
        "receipt_id": receipt_id if isinstance(receipt_id, str) and receipt_id else None,
        "request_id": request_id,
        "schema_version": schema_version,
        "prompt_version": prompt_version,
        "route": summary["route"],
        "model_family": model_family_for(served_model),
        "model_version_hash": model_version_hash,
        "fallback_class": summary["fallback_class"],
        "fallback_reason_hash": summary["fallback_reason_hash"],
        "attempts": summary["attempts"],
        "cache_hit": bool(result.get("cache_hit")),
        "serving_stage": (
            str(result.get("serving_stage"))
            if self_hosted and result.get("serving_stage")
            else None
        ),
    }


#: Closed vocabulary for the P04 instructional-context provenance state.
INSTRUCTIONAL_CONTEXT_STATES = frozenset({"present", "absent", "invalid"})


def attach_instructional_context(
    receipt_id: str | None,
    *,
    state: str,
    view: dict[str, Any] | None = None,
    ignored_top_level_delivery_level: bool = False,
) -> bool:
    """Append the four-area Discovery instructional-context provenance to a
    receipt (content-free: contract version, fingerprint, opaque revision id and
    the resolved bands/state only — never learner content). Merged into the
    unconstrained ``gates`` jsonb under ``instructionalContext`` so no migration
    is needed and the gate outcome (which now also merges) is not disturbed.

    ``state`` records whether a context was ``present``, ``absent`` (legacy path)
    or ``invalid`` (a producer bug). ``ignored_top_level_delivery_level`` flags
    that a conflicting top-level ``brain_context.delivery_level`` was ignored in
    favour of the context. Same never-raises posture as ``attach_gate_outcome``.
    """
    if state not in INSTRUCTIONAL_CONTEXT_STATES:
        state = "invalid"
    provenance: dict[str, Any] = {"state": state}
    if ignored_top_level_delivery_level:
        provenance["ignoredTopLevelDeliveryLevel"] = True
    if state == "present" and view is not None:
        provenance.update(view)
    payload = {"instructionalContext": provenance}

    if not receipt_id:
        logger.info(
            json.dumps({"event": "routing_receipt_instructional_context", "receipt_id": None, **payload})
        )
        return False
    engine = _engine()
    if engine is None:
        logger.info(
            json.dumps(
                {
                    "event": "routing_receipt_instructional_context",
                    "receipt_id": receipt_id,
                    "durable": False,
                    **payload,
                }
            )
        )
        return False
    try:
        from sqlalchemy import text as sql_text

        with engine.begin() as conn:
            updated = conn.execute(
                sql_text(
                    "UPDATE ai_routing_receipts "
                    "SET gates = COALESCE(gates, '{}'::jsonb) || CAST(:payload AS jsonb) "
                    "WHERE receipt_id = :rid RETURNING 1"
                ),
                {"payload": json.dumps(payload), "rid": receipt_id},
            ).fetchone()
        durable = updated is not None
    except Exception as exc:
        logger.error(
            json.dumps(
                {
                    "event": "routing_receipt_instructional_context_persist_failed",
                    "receipt_id": receipt_id,
                    "error": str(exc),
                }
            )
        )
        durable = False
    logger.info(
        json.dumps(
            {
                "event": "routing_receipt_instructional_context",
                "receipt_id": receipt_id,
                "durable": durable,
                **payload,
            }
        )
    )
    return durable


def attach_teaching_contract(receipt_id: str | None, view: dict[str, Any]) -> bool:
    """Append ``teaching-contract/1`` provenance to a receipt: which contract
    the turn used, at which exact grade, subject and locale, under which
    required supports, and what the output boundary enforced or could not
    verify — or that the turn ran on legacy loose fields.

    Content-free (``services.teaching_contract.receipt_view``): digests,
    opaque ids and closed values only. Merged into the unconstrained ``gates``
    jsonb under ``teachingContract``, beside ``instructionalContext``, so the
    closed-key ``routing`` / ``model_attribution`` columns are untouched and
    no migration is needed. Never raises.
    """
    payload = {"teachingContract": view}
    event = "routing_receipt_teaching_contract"
    engine = _engine() if receipt_id else None
    if engine is None:
        logger.info(json.dumps({"event": event, "receipt_id": receipt_id, "durable": False, **payload}))
        return False
    try:
        from sqlalchemy import text as sql_text

        with engine.begin() as conn:
            updated = conn.execute(
                sql_text(
                    "UPDATE ai_routing_receipts "
                    "SET gates = COALESCE(gates, '{}'::jsonb) || CAST(:payload AS jsonb) "
                    "WHERE receipt_id = :rid RETURNING 1"
                ),
                {"payload": json.dumps(payload), "rid": receipt_id},
            ).fetchone()
        durable = updated is not None
    except Exception as exc:
        logger.error(
            json.dumps({"event": f"{event}_persist_failed", "receipt_id": receipt_id, "error": str(exc)})
        )
        durable = False
    logger.info(json.dumps({"event": event, "receipt_id": receipt_id, "durable": durable, **payload}))
    return durable


def attach_lesson_studio(receipt_id: str | None, view: dict[str, Any]) -> bool:
    """Append the ``aivo.lesson.v1`` studio provenance to a receipt: the typed
    outcome of the request, the attempt and repair issue codes, how many
    model outputs were evaluated, the prompt version with the system and user
    message digests, the schema version and digest, and — for an accepted
    lesson — the content digests, step count and tools.

    Content-free: closed values, counts, schema paths, rule names and SHA-256
    digests only; never the context, a source excerpt or the reply. Merged
    into the unconstrained ``gates`` jsonb under ``lessonStudio``, beside
    ``teachingContract``, so no migration is needed. A request that produced
    no receipt (nothing could serve it) is still logged, with a null id.
    Never raises.
    """
    payload = {"lessonStudio": view}
    event = "routing_receipt_lesson_studio"
    engine = _engine() if receipt_id else None
    if engine is None:
        logger.info(json.dumps({"event": event, "receipt_id": receipt_id, "durable": False, **payload}))
        return False
    try:
        from sqlalchemy import text as sql_text

        with engine.begin() as conn:
            updated = conn.execute(
                sql_text(
                    "UPDATE ai_routing_receipts "
                    "SET gates = COALESCE(gates, '{}'::jsonb) || CAST(:payload AS jsonb) "
                    "WHERE receipt_id = :rid RETURNING 1"
                ),
                {"payload": json.dumps(payload), "rid": receipt_id},
            ).fetchone()
        durable = updated is not None
    except Exception as exc:
        logger.error(
            json.dumps({"event": f"{event}_persist_failed", "receipt_id": receipt_id, "error": str(exc)})
        )
        durable = False
    logger.info(json.dumps({"event": event, "receipt_id": receipt_id, "durable": durable, **payload}))
    return durable


def _reset_engine_for_tests() -> None:
    _state["engine"] = None
    _state["engine_url"] = None
    _recent.clear()
    _key_warned["missing"] = False
    _key_warned["dev"] = False
