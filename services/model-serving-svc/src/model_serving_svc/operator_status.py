"""Operator status DTOs (C13) — pure, producer-validated builders.

The admin console and the CLI must render the SAME truth the registry
holds: actual progress or ``null``, a stale heartbeat as stale (never as 0 %),
a sanitized failure, references (keys + digests) to checkpoints, artifacts
and receipts, the pool/stage the family member sits at, the rollback target,
typed qualification state and the closed list of valid next actions. Every
builder here is a pure function over row dicts plus ``now``; the routes in
``routes/operator_status.py`` only fetch rows and call these.

Honesty rules the documents encode:

  * **unknown is not zero** — a heartbeat that cannot be dated reports
    ``fresh: null``; a stale one keeps the LAST MEASURED progress and sets
    ``staleHeartbeat: true`` so a consumer can never draw "0 %".
  * **qualification is typed** — ``qualificationState`` derives from the
    campaign state machine and the candidate's evaluation record, never from
    a label substring; base-model evaluation (registry rows) is a separate
    document kind from derivative qualification (campaign candidates).
  * **references, not content** — heldout answers, learner content, private
    training records and secret values never enter a DTO. Every document is
    passed through :func:`scrub_document` (content-shaped keys are dropped,
    credential-shaped tokens and machine paths are redacted) and
    :func:`scrub_issues` names what a scrub would change, so tests can plant
    secrets and prove they never survive.
  * **next actions are the single source** — ``nextActions`` is derived from
    the closed transition map plus the row's visible prerequisites; the CLI
    and the console render the list verbatim, so the two can never disagree
    about the blocked reason or the next step.
  * **schema tolerance** — the C07 columns (``job_kind``, ``progress``,
    ``candidate``) may not exist yet; a builder given a row without them
    reports the affected fields as ``null`` under ``schema:
    "pre-progress-columns"`` rather than inventing a phase.
"""

from __future__ import annotations

import base64
import json
import re
from collections.abc import Iterable, Mapping, Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from model_serving_svc import serving_ceiling
from model_serving_svc.contracts import AIVO_MODEL_FAMILY, DEPLOYMENT_STAGES, TRAFFIC_STAGES
from model_serving_svc.model_program import (
    BASE_MODEL_STATUSES,
    CAMPAIGN_RUNNER_STATES,
    RELEASE_CONTENT_KEYS,
    TRAINING_CAMPAIGN_STATES,
    TRAINING_CAMPAIGN_TRANSITIONS,
)

# ── Document kinds and closed vocabularies ────────────────────────────────

CAMPAIGN_SUMMARY_KIND = "aivo.operator-status.campaign-summary/1"
CAMPAIGN_DETAIL_KIND = "aivo.operator-status.campaign-detail/1"
CANDIDATE_KIND = "aivo.operator-status.candidate/1"
BASE_MODEL_KIND = "aivo.operator-status.base-model/1"
DEPLOYMENT_KIND = "aivo.operator-status.deployment/1"
READINESS_KIND = "aivo.operator-status.readiness/1"
PAGE_KIND = "aivo.operator-status.page/1"

DOCUMENT_KINDS: tuple[str, ...] = (
    CAMPAIGN_SUMMARY_KIND,
    CAMPAIGN_DETAIL_KIND,
    CANDIDATE_KIND,
    BASE_MODEL_KIND,
    DEPLOYMENT_KIND,
    READINESS_KIND,
)

#: C07 progress phases (``progress.phase``), closed.
PROGRESS_PHASES: tuple[str, ...] = (
    "admitted",
    "materializing",
    "running",
    "interrupted",
    "training-completed",
    "upload-pending",
    "evaluating",
    "evaluation-failed",
    "candidate-ready",
)

#: Typed derivative qualification (never a label substring).
QUALIFICATION_STATES: tuple[str, ...] = (
    "unevaluated",
    "evaluating",
    "qualified",
    "rejected",
    "not_applicable",
)

#: Where a qualification state came from.
QUALIFICATION_SOURCES: tuple[str, ...] = ("campaign-transition", "candidate-evaluation", "none")

#: Candidate lifecycle as the operator sees it.
CANDIDATE_STATES: tuple[str, ...] = (
    "none",
    "training-completed",
    "upload-pending",
    "evaluating",
    "evaluation-failed",
    "candidate-ready",
    "qualified",
    "rejected",
)

#: Evidence item states (measured vs synthetic vs missing vs stale).
EVIDENCE_STATES: tuple[str, ...] = ("measured", "synthetic", "missing", "stale")

NEXT_ACTION_KINDS: tuple[str, ...] = ("cli", "api", "human")

#: Readiness outcomes — the house vocabulary, never merged into one badge.
READINESS_OUTCOMES: tuple[str, ...] = ("PASS", "HOLD", "BLOCKED_REAL_ENV")
READINESS_RESULTS: tuple[str, ...] = (
    "sourceComplete",
    "realTrainingProven",
    "servingQualified",
    "productionAuthorized",
)

SCHEMA_STATES: tuple[str, ...] = ("progress-columns", "pre-progress-columns")

#: Closed blocked-reason prefixes (``reason`` or ``reason:detail``).
BLOCKED_REASONS: tuple[str, ...] = (
    "awaiting-approval",
    "awaiting-queue",
    "awaiting-runner",
    "heartbeat-stale",
    "heartbeat-unknown",
    "interrupted",
    "failed",
    "attempts-exhausted",
    "evaluation-pending",
    "evaluation-failed",
    "candidate-not-remote-verified",
    "awaiting-qualification",
    "no-deployment-binding",
    "ceiling",
    "base-model-not-approved",
    "manifest-digest-missing",
    "terminal",
    "not-a-traffic-stage",
    "binding-inactive",
    "scorecard-authority-refused",
    "scorecard-ledger-unavailable",
    "rollback-target-missing",
    "registry-database-unconfigured",
    "schema-pre-progress-columns",
)

#: ADR 0024 pools (twin of ml/runtime/pool_profiles).
POOL_BY_MODEL: dict[str, str] = {
    "aivo-tutor": "default-tutoring",
    "aivo-reasoner": "advanced-reasoning",
}

#: Campaign serving-ladder state -> binding stage that must exist (twin of
#: routes/model_program._LADDER_BINDING_STAGE — kept in step by tests).
LADDER_BINDING_STAGE: dict[str, str] = {
    "registered": "offline",
    "shadow": "shadow",
    "staging": "staging",
    "canary": "canary",
    "production": "production",
}

#: Runbooks the next actions point at (repo-relative; never machine paths).
RUNBOOK_TRAINING = "docs/aivo-model-program/TRAINING_AND_PROMOTION_RUNBOOK.md"
RUNBOOK_QLORA = "docs/aivo-model-program/QLORA_TRAINING_RUNBOOK.md"
RUNBOOK_RUNPOD = "docs/aivo-model-program/RUNPOD_DEPLOYMENT_RUNBOOK.md"
RUNBOOK_ROLLBACK = "docs/aivo-model-program/ROLLBACK_RUNBOOK.md"
RUNBOOK_SHADOW = "docs/aivo-model-program/SHADOW_CANARY_RUNBOOK.md"
CONTRACT_DOC = "docs/aivo-model-program/OPERATOR_STATUS_CONTRACT.md"

#: Operator commands (documented in the runbooks; placeholders in <…>, never
#: a secret value, never a machine-specific path).
CMD_LAUNCH_TRACK_B = "python -m aivo_ml.campaign --once --corpus-root=/corpora --work-dir=/work"
CMD_LAUNCH_TRAINING_POD = (
    # P09: a resident `deploy.py supervisor run --state-dir "$STATE"` (separate
    # host/process) must own the operation store; a watchdog lease never admits it
    "python3 infra/runpod/scripts/deploy.py create "
    "--config infra/runpod/deployments/aivo-ali-training-a100.json "
    '--state-dir "$STATE" --budget-ledger "$LEDGER"'
)
CMD_LAUNCH_QLORA = (
    "cd /workspace/repo/ml && python3 scripts/train_qlora.py --config <config.json> "
    "--run-config <run.json> --snapshot /models/current --release-id <releaseId> "
    "--release-dir <release-dir> --pod-qualification <qualification-summary.json> "
    "--release-authority-doc <authority.json> --stage bounded (see runbook step 4)"
)
CMD_RESUME_QLORA = CMD_LAUNCH_QLORA + " --resume-from <checkpoint>"
CMD_INSPECT_POD = (
    "python3 infra/runpod/scripts/deploy.py inspect "
    '--config infra/runpod/deployments/aivo-ali-training-a100.json --pod-id "$AIVO_POD_ID"'
)
CMD_READBACK = (
    'curl -sS "$GATEWAY/api/model-serving/deployments?modelId=<modelId>&active=true" '
    "-H 'authorization: Bearer <model-serving:read assertion>' -o registry-readback.json"
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_HEX_TOKEN_RE = re.compile(r"^(?:sha256:)?[0-9a-f]{40,64}$")

# ── Scrubber ──────────────────────────────────────────────────────────────

#: Keys whose VALUES are content, private data or secrets — never in a DTO.
FORBIDDEN_KEYS: frozenset[str] = RELEASE_CONTENT_KEYS | frozenset(
    {
        "heldout",
        "heldoutAnswers",
        "heldout_answers",
        "answerKey",
        "answer_key",
        "expected",
        "expectedAnswer",
        "expected_answer",
        "gold",
        "goldAnswer",
        "referenceAnswer",
        "reference_answer",
        "probes",
        "samples",
        "examples",
        "messages",
        "transcript",
        "conversation",
        "chat",
        "prompts",
        "outputs",
        "output",
        "secret",
        "secrets",
        "token",
        "apiKey",
        "api_key",
        "password",
        "credential",
        "credentials",
        "authorization",
        "privateKey",
        "private_key",
        "learnerId",
        "learner_id",
        "studentId",
        "student_id",
        "tenantId",
        "tenant_id",
        "email",
    }
)

#: Keys whose string values are authored by this module (commands, runbook
#: refs) — credential shapes are still redacted, machine paths are allowed
#: because the documented commands name container paths on purpose.
_PATH_EXEMPT_KEYS: frozenset[str] = frozenset({"command", "runbook"})

_CREDENTIAL_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    # JWT-shaped
    (re.compile(r"eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}"), "<redacted:jwt>"),
    # Worker credentials / bearer tokens
    (re.compile(r"(?i)\b(AivoWorker|Bearer)\s+(?!<)[A-Za-z0-9._~+/=-]{8,}"), r"\1 <redacted>"),
    # AWS access keys
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "<redacted:aws-key>"),
    # KEY=value / token: value assignments (env or prose)
    (
        re.compile(
            r"(?i)\b([A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD)[A-Z0-9_]*)\s*=\s*(?!<)\S+"
        ),
        r"\1=<redacted>",
    ),
    (
        re.compile(
            r"(?i)\b(api[_ -]?key|secret[_ -]?key|access[_ -]?key|secret|token|password|passwd|"
            r"authorization)\b(\s*[:=]\s*)(?!<)[\"']?[A-Za-z0-9._~+/=-]{6,}[\"']?"
        ),
        r"\1\2<redacted>",
    ),
    # URL userinfo
    (re.compile(r"([a-z][a-z0-9+.-]*://)[^/\s:@]+:[^@\s/]+@"), r"\1<redacted>@"),
    # RunPod secret placeholders keep their NAME; nothing to do. Long mixed
    # tokens (not hex digests) are blobs we never want in telemetry.
    (
        re.compile(
            r"(?<![A-Za-z0-9_+=-])(?=[A-Za-z0-9_+=-]*[A-Z])(?=[A-Za-z0-9_+=-]*[a-z])"
            r"(?=[A-Za-z0-9_+=-]*\d)[A-Za-z0-9_+=-]{32,}(?![A-Za-z0-9_+=-])"
        ),
        "<redacted:blob>",
    ),
)

_PATH_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"(?<![\w:/])(?:/(?:home|root|tmp|workspace|var|etc|opt|Users|mnt|srv|private|"
        r"runpod-volume|work|models|data)(?:/[^\s'\"`,;)\]]*)?)"
    ),
    re.compile(r"(?<![\w])[A-Za-z]:\\[^\s'\"`,;)]*"),
    re.compile(r"(?<![\w:/])~/[^\s'\"`,;)]*"),
)

FAILURE_TEXT_LIMIT = 400


def scrub_text(text: Any, *, allow_paths: bool = False, limit: int | None = None) -> str | None:
    """Redact credential-shaped tokens and (unless exempt) machine paths.
    Digests and code SHAs are kept: they are identities, not secrets."""
    if text is None:
        return None
    out = str(text)
    for pattern, replacement in _CREDENTIAL_PATTERNS:
        out = pattern.sub(replacement, out)
    if not allow_paths:
        for pattern in _PATH_PATTERNS:
            out = pattern.sub("<path>", out)
    if limit is not None and len(out) > limit:
        out = out[: limit - 1] + "…"
    return out


def _walk_scrub(node: Any, path: str, issues: list[str], parent_key: str | None) -> Any:
    if isinstance(node, Mapping):
        clean: dict[str, Any] = {}
        for key, value in node.items():
            child = f"{path}.{key}"
            if key in FORBIDDEN_KEYS:
                issues.append(f"content-key:{child}")
                continue
            clean[str(key)] = _walk_scrub(value, child, issues, str(key))
        return clean
    if isinstance(node, list):
        return [_walk_scrub(v, f"{path}[{i}]", issues, parent_key) for i, v in enumerate(node)]
    if isinstance(node, str):
        allow_paths = parent_key in _PATH_EXEMPT_KEYS
        redacted = scrub_text(node, allow_paths=allow_paths)
        if redacted != node:
            paths_only = scrub_text(node, allow_paths=True)
            issues.append(
                f"{'credential-shaped' if paths_only != node else 'absolute-path'}:{path}"
            )
        return redacted
    return node


def scrub_document(doc: Any) -> tuple[Any, list[str]]:
    """``(clean, issues)``: content-shaped keys dropped, strings redacted.
    ``issues`` names every change (``content-key:$.a.answers``,
    ``credential-shaped:$.failure.text``, ``absolute-path:$.checkpoint.key``)."""
    issues: list[str] = []
    clean = _walk_scrub(doc, "$", issues, None)
    return clean, issues


def scrub_issues(doc: Any) -> list[str]:
    """What :func:`scrub_document` WOULD change; empty = the document is clean."""
    return scrub_document(doc)[1]


# ── Time / cursor helpers ─────────────────────────────────────────────────


def parse_instant(value: Any) -> datetime | None:
    """RFC3339 string or datetime -> aware UTC datetime; anything else -> None."""
    if isinstance(value, datetime):
        return value if value.tzinfo is not None else value.replace(tzinfo=UTC)
    if isinstance(value, str) and value:
        text = value.strip()
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        try:
            parsed = datetime.fromisoformat(text)
        except ValueError:
            return None
        return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=UTC)
    return None


def iso(value: Any) -> str | None:
    parsed = parse_instant(value)
    if parsed is None:
        return None
    return parsed.astimezone(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


def age_seconds(now: datetime, then: Any) -> int | None:
    parsed = parse_instant(then)
    if parsed is None:
        return None
    return max(0, int((now - parsed).total_seconds()))


DEFAULT_PAGE_LIMIT = 50
MAX_PAGE_LIMIT = 200


def clamp_limit(
    limit: Any, default: int = DEFAULT_PAGE_LIMIT, maximum: int = MAX_PAGE_LIMIT
) -> int:
    try:
        value = int(limit) if limit is not None else default
    except (TypeError, ValueError):
        return default
    return max(1, min(maximum, value))


def encode_cursor(created_at: Any, row_id: Any) -> str:
    """Opaque keyset cursor over ``(created_at, id)`` — never an offset."""
    stamp = iso(created_at) or ""
    raw = f"{stamp}|{row_id}".encode()
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def decode_cursor(cursor: Any) -> tuple[datetime, str] | None:
    """``(created_at, id)`` or ``None`` when the cursor is malformed."""
    if not isinstance(cursor, str) or not cursor:
        return None
    padded = cursor + "=" * (-len(cursor) % 4)
    try:
        raw = base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8")
    except (ValueError, UnicodeDecodeError):
        return None
    stamp, sep, row_id = raw.partition("|")
    if not sep or not row_id:
        return None
    created = parse_instant(stamp)
    if created is None:
        return None
    return created, row_id


def page_document(
    kind: str,
    items: list[dict[str, Any]],
    *,
    limit: int,
    next_cursor: str | None,
    now: datetime,
    schema: str,
    extra: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """The page envelope: ``nextCursor`` is an opaque keyset cursor (``None``
    on the last page), never an offset or a total the backend cannot know."""
    doc: dict[str, Any] = {
        "kind": PAGE_KIND,
        "itemKind": kind,
        "observedAt": iso(now),
        "schema": schema,
        "limit": limit,
        "count": len(items),
        "nextCursor": next_cursor,
        "items": items,
    }
    if extra:
        doc.update(extra)
    return doc


def next_cursor_for(
    rows: Sequence[Mapping[str, Any]], limit: int, created_key: str, id_key: str
) -> str | None:
    """From a ``limit + 1`` fetch: the cursor after row ``limit - 1`` when more exist."""
    if len(rows) <= limit or not rows:
        return None
    last = rows[limit - 1]
    return encode_cursor(last.get(created_key), last.get(id_key))


# ── Shared row accessors ──────────────────────────────────────────────────


def _mapping(value: Any) -> dict[str, Any]:
    if isinstance(value, Mapping):
        return dict(value)
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
        except ValueError:
            return {}
        return dict(parsed) if isinstance(parsed, Mapping) else {}
    return {}


def _str_or_none(value: Any) -> str | None:
    return str(value) if value not in (None, "") else None


def _int_or_none(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return None


def _digest_or_none(value: Any) -> str | None:
    text = _str_or_none(value)
    return text if text and _DIGEST_RE.match(text) else None


def _ref(source: Mapping[str, Any], *keys: str) -> dict[str, Any] | None:
    """A reference object of ONLY the named keys (keys + digests, never content)."""
    if not source:
        return None
    out = {k: source.get(k) for k in keys if source.get(k) is not None}
    return out or None


def _evidence_item(
    item: str, state: str, provenance: str | None, as_of: Any, note: str | None = None
) -> dict[str, Any]:
    if state not in EVIDENCE_STATES:
        raise ValueError(f"evidence-state-unknown:{state}")
    doc: dict[str, Any] = {
        "name": item,
        "state": state,
        "provenance": provenance,
        "asOf": iso(as_of),
    }
    if note:
        doc["note"] = note
    return doc


def _action(
    action: str,
    kind: str,
    *,
    command: str | None = None,
    capability: str | None = None,
    allowed: bool | None = None,
    operation: str | None = None,
    runbook: str | None = None,
    reason: str | None = None,
) -> dict[str, Any]:
    if kind not in NEXT_ACTION_KINDS:
        raise ValueError(f"next-action-kind-unknown:{kind}")
    doc: dict[str, Any] = {
        "action": action,
        "kind": kind,
        "command": command,
        "capability": capability,
        "allowed": allowed,
    }
    if operation:
        doc["operation"] = operation
    if runbook:
        doc["runbook"] = runbook
    if reason:
        doc["reason"] = reason
    return doc


def _transition_api(
    campaign_id: Any, to_status: str, capability: str, allowed: bool | None
) -> dict[str, Any]:
    return _action(
        f"transition-{to_status}",
        "api",
        command=(
            f"POST /api/model-serving/internal/model-program/campaigns/{campaign_id}/transition "
            f'{{"toStatus":"{to_status}"}}'
        ),
        capability=capability,
        allowed=allowed,
        operation=f"model_program.campaign.transition.{to_status}",
        runbook=RUNBOOK_TRAINING,
    )


# ── Heartbeat / progress ──────────────────────────────────────────────────


def heartbeat_view(
    row: Mapping[str, Any],
    progress: Mapping[str, Any],
    *,
    now: datetime,
    lease_seconds: int,
    stale_after_seconds: int,
) -> dict[str, Any]:
    """``{lastAt, ageSeconds, fresh, source}`` — ``fresh`` is ``None`` when the
    heartbeat cannot be dated at all (unknown, never assumed fresh or dead)."""
    last = parse_instant(progress.get("lastHeartbeatAt"))
    source = "progress" if last is not None else None
    lease = parse_instant(row.get("lease_expires_at"))
    if last is None and lease is not None:
        last = lease - timedelta(seconds=lease_seconds)
        source = "lease-derived"
    if last is None:
        return {"lastAt": None, "ageSeconds": None, "fresh": None, "source": None}
    age = max(0, int((now - last).total_seconds()))
    fresh = age <= stale_after_seconds
    return {"lastAt": iso(last), "ageSeconds": age, "fresh": fresh, "source": source}


def progress_view(
    row: Mapping[str, Any], progress: Mapping[str, Any], *, schema: str
) -> dict[str, Any]:
    """Measured progress or ``null`` — ``percent`` only when both counts are known."""
    phase = progress.get("phase")
    if phase not in PROGRESS_PHASES:
        phase = None
    done = _int_or_none(progress.get("stepsDone"))
    planned = _int_or_none(progress.get("stepsPlanned"))
    percent = None
    if done is not None and planned is not None and planned > 0:
        percent = max(0, min(100, round(100 * done / planned)))
    return {
        "phase": phase,
        "stepsDone": done,
        "stepsPlanned": planned,
        "percent": percent,
        "attempt": _int_or_none(progress.get("attempt")) or _int_or_none(row.get("attempt")),
        "asOf": iso(progress.get("updatedAt") or progress.get("lastHeartbeatAt")),
        "measured": done is not None or planned is not None,
        "schema": schema,
    }


def failure_view(row: Mapping[str, Any], progress: Mapping[str, Any]) -> dict[str, Any] | None:
    """Sanitized ``{code, text}`` (≤ 400 chars), never the raw column."""
    typed = progress.get("failure")
    if isinstance(typed, Mapping) and (typed.get("code") or typed.get("sanitized")):
        return {
            "code": scrub_text(_str_or_none(typed.get("code")), limit=80) or "failure",
            "detail": scrub_text(_str_or_none(typed.get("sanitized")), limit=FAILURE_TEXT_LIMIT),
            "source": "progress",
        }
    raw = _str_or_none(row.get("failure_reason"))
    if raw is None:
        return None
    head = raw.split()[0] if raw.split() else ""
    code = head.split(":")[0] if re.match(r"^[a-z0-9][a-z0-9-]*(?::|$)", head) else "failure"
    return {
        "code": code[:80],
        "detail": scrub_text(raw, limit=FAILURE_TEXT_LIMIT),
        "source": "failure_reason",
    }


def checkpoint_ref(row: Mapping[str, Any], progress: Mapping[str, Any]) -> dict[str, Any] | None:
    typed = progress.get("checkpoint")
    if isinstance(typed, Mapping) and typed:
        return _ref(typed, "step", "sha256", "remoteKey", "manifestKey", "verifiedAt")
    legacy = _mapping(row.get("checkpoint"))
    if not legacy:
        return None
    out = _ref(legacy, "step", "sha256", "digest", "remoteKey", "manifestKey", "verifiedAt")
    return out


# ── Candidate / qualification ─────────────────────────────────────────────


def _evaluation_view(
    candidate: Mapping[str, Any], row: Mapping[str, Any], progress: Mapping[str, Any]
) -> dict[str, Any]:
    evaluation = _mapping(candidate.get("evaluation"))
    status = evaluation.get("status")
    if status not in ("ran", "not_run", "failed"):
        status = None
        if progress.get("phase") == "evaluation-failed":
            status = "failed"
        elif row.get("status") in (
            "qualified",
            "registered",
            "shadow",
            "staging",
            "canary",
            "production",
        ):
            status = "ran"
    failed = evaluation.get("failedCategories")
    blockers = evaluation.get("blockers")
    return {
        "status": status,
        "scorecardDigest": _digest_or_none(evaluation.get("scorecardDigest")),
        "suiteVersion": _str_or_none(evaluation.get("suiteVersion"))
        or _str_or_none(row.get("eval_suite_version")),
        "failedCategories": [str(c) for c in failed] if isinstance(failed, list) else [],
        "blockers": [scrub_text(str(b), limit=160) for b in blockers]
        if isinstance(blockers, list)
        else [],
    }


def qualification_state(
    row: Mapping[str, Any], candidate: Mapping[str, Any], progress: Mapping[str, Any]
) -> tuple[str, str]:
    """``(qualificationState, qualificationSource)`` — typed, from the state
    machine first, then the candidate's own evaluation record. A failed
    candidate evaluation is ``rejected`` (C07: it can never become qualified
    by retry); a label string is never consulted."""
    status = row.get("status")
    if status in ("qualified", "registered", "shadow", "staging", "canary", "production"):
        return "qualified", "campaign-transition"
    if status == "rejected":
        return "rejected", "campaign-transition"
    if status == "evaluating":
        return "evaluating", "campaign-transition"
    evaluation = _mapping(candidate.get("evaluation"))
    if evaluation.get("status") == "failed" or progress.get("phase") == "evaluation-failed":
        return "rejected", "candidate-evaluation"
    if status == "completed" or candidate:
        return "unevaluated", ("candidate-evaluation" if candidate else "none")
    return "not_applicable", "none"


def candidate_state(
    row: Mapping[str, Any], candidate: Mapping[str, Any], progress: Mapping[str, Any]
) -> str:
    status = row.get("status")
    if status in ("qualified", "registered", "shadow", "staging", "canary", "production"):
        return "qualified"
    if status == "rejected":
        return "rejected"
    if status == "evaluating":
        return "evaluating"
    phase = progress.get("phase")
    if (
        phase == "evaluation-failed"
        or _mapping(candidate.get("evaluation")).get("status") == "failed"
    ):
        return "evaluation-failed"
    if phase == "candidate-ready" or candidate.get("eligible") is True:
        return "candidate-ready"
    if phase == "upload-pending":
        return "upload-pending"
    if phase == "training-completed" or status == "completed":
        return "training-completed"
    return "none"


def candidate_summary(row: Mapping[str, Any], *, schema: str) -> dict[str, Any] | None:
    """The candidate block of a campaign summary (references only)."""
    candidate = _mapping(row.get("candidate")) if schema == "progress-columns" else {}
    progress = _mapping(row.get("progress")) if schema == "progress-columns" else {}
    state = candidate_state(row, candidate, progress)
    if state == "none" and not candidate:
        return None
    artifacts = _mapping(candidate.get("remoteKeys"))
    return {
        "state": state,
        "eligible": candidate.get("eligible") is True,
        "bundleDigest": _digest_or_none(candidate.get("bundleDigest")),
        "adapterDigest": _digest_or_none(candidate.get("adapterDigest")),
        "baseWeightsDigest": _digest_or_none(candidate.get("baseWeightsDigest")),
        "tokenizerDigest": _digest_or_none(candidate.get("tokenizerDigest")),
        "recipeId": _str_or_none(candidate.get("recipeId")),
        "recipeVersion": _str_or_none(candidate.get("recipeVersion")),
        "imageDigest": _digest_or_none(candidate.get("imageDigest")),
        "sourceSha": _str_or_none(candidate.get("sourceSha")),
        "gpuProfile": _str_or_none(candidate.get("gpuProfile")),
        "remoteKeys": {str(k): _str_or_none(v) for k, v in artifacts.items() if isinstance(v, str)}
        or None,
        "remoteVerifiedAt": iso(candidate.get("remoteVerifiedAt")),
        "evaluation": _evaluation_view(candidate, row, progress),
        "receipts": _ref(_mapping(candidate.get("receipts")), "run", "evaluation"),
    }


# ── Pool / stage / rollback ───────────────────────────────────────────────


def _stage_rank(stage: Any) -> int:
    return DEPLOYMENT_STAGES.index(stage) if stage in DEPLOYMENT_STAGES else -1


def _bindings_for(
    bindings: Iterable[Mapping[str, Any]], model_id: Any, model_version: Any
) -> list[dict[str, Any]]:
    out = []
    for b in bindings:
        if b.get("model_id") == model_id and b.get("model_version") == model_version:
            out.append(dict(b))
    return sorted(out, key=lambda b: (-_stage_rank(b.get("stage")), not b.get("active")))


def pool_stage_view(
    row: Mapping[str, Any], bindings: Iterable[Mapping[str, Any]]
) -> dict[str, Any]:
    model_id = row.get("family_member")
    mine = _bindings_for(bindings, model_id, row.get("model_version"))
    ceiling = serving_ceiling.ceiling_for(model_id)
    active = [b for b in mine if b.get("active")]
    highest = active[0] if active else (mine[0] if mine else None)
    return {
        "pool": POOL_BY_MODEL.get(str(model_id)),
        "ceiling": {
            "name": ceiling.name,
            "maxStage": ceiling.max_stage,
            "allowedDataClasses": list(ceiling.allowed_data_classes),
        }
        if ceiling
        else None,
        "highestStage": highest.get("stage") if highest else None,
        "bindings": [
            {
                "deploymentId": _str_or_none(b.get("deployment_id")),
                "stage": b.get("stage"),
                "active": bool(b.get("active")),
                "artifactDigest": _digest_or_none(b.get("artifact_digest")),
                "receiptStatus": _str_or_none(b.get("receipt_status")),
                "rollbackDeploymentId": _str_or_none(b.get("rollback_deployment_id")),
            }
            for b in mine
        ],
    }


def rollback_view(
    binding: Mapping[str, Any] | None, by_id: Mapping[str, Mapping[str, Any]]
) -> dict[str, Any]:
    """``{rollbackDeploymentId, rollbackAvailable, rollbackTarget, reason}``."""
    if not binding:
        return {
            "rollbackDeploymentId": None,
            "rollbackAvailable": False,
            "rollbackTarget": None,
            "reason": "no-binding",
        }
    target_id = _str_or_none(binding.get("rollback_deployment_id"))
    if target_id is None:
        return {
            "rollbackDeploymentId": None,
            "rollbackAvailable": False,
            "rollbackTarget": None,
            "reason": "no-rollback-target",
        }
    target = by_id.get(target_id)
    if target is None:
        return {
            "rollbackDeploymentId": target_id,
            "rollbackAvailable": False,
            "rollbackTarget": None,
            "reason": "rollback-target-missing",
        }
    same = target.get("model_id") == binding.get("model_id") and target.get("stage") == binding.get(
        "stage"
    )
    return {
        "rollbackDeploymentId": target_id,
        "rollbackAvailable": bool(same),
        "rollbackTarget": {
            "deploymentId": target_id,
            "modelId": _str_or_none(target.get("model_id")),
            "modelVersion": _str_or_none(target.get("model_version")),
            "stage": _str_or_none(target.get("stage")),
            "active": bool(target.get("active")),
            "artifactDigest": _digest_or_none(target.get("artifact_digest")),
        },
        "reason": None if same else "rollback-target-mismatch",
    }


# ── Next actions (the single source for CLI and console) ──────────────────


def campaign_posture(
    row: Mapping[str, Any],
    *,
    job_kind: str | None,
    heartbeat: Mapping[str, Any],
    progress: Mapping[str, Any],
    candidate: dict[str, Any] | None,
    base_status: str | None,
    manifests_ok: bool,
    pool: Mapping[str, Any],
    schema: str,
) -> tuple[str | None, list[dict[str, Any]]]:
    """``(blockedReason, nextActions)`` from the CLOSED state machine plus the
    row's visible prerequisites. ``allowed`` is True when the edge exists and
    every prerequisite visible here holds, False when a visible prerequisite
    fails (the route would refuse), None when it depends on the caller."""
    status = str(row.get("status") or "")
    cid = row.get("id")
    attempt = _int_or_none(row.get("attempt")) or 0
    max_attempts = _int_or_none(row.get("max_attempts")) or 0
    is_qlora = job_kind == "qlora-adaptation"
    launch_cmd = CMD_LAUNCH_QLORA if is_qlora else CMD_LAUNCH_TRACK_B
    resume_cmd = CMD_RESUME_QLORA if is_qlora else CMD_LAUNCH_TRACK_B
    runbook = RUNBOOK_QLORA if is_qlora else RUNBOOK_TRAINING
    actions: list[dict[str, Any]] = []
    blocked: str | None = None

    if row.get("track") == "track-a" and base_status != "approved":
        blocked = f"base-model-not-approved:{base_status or 'unknown'}"
    elif not manifests_ok:
        blocked = "manifest-digest-missing"

    if status == "draft":
        blocked = blocked or "awaiting-approval"
        actions.append(
            _transition_api(
                cid, "approved", "model_program.approve", blocked == "awaiting-approval" or None
            )
        )
        actions.append(_transition_api(cid, "cancelled", "model_program.operate", True))
    elif status == "approved":
        blocked = blocked or "awaiting-queue"
        actions.append(_transition_api(cid, "queued", "model_program.operate", True))
        actions.append(_transition_api(cid, "cancelled", "model_program.operate", True))
    elif status == "queued":
        blocked = blocked or "awaiting-runner"
        if is_qlora:
            actions.append(
                _action(
                    "launch-training-pod",
                    "cli",
                    command=CMD_LAUNCH_TRAINING_POD,
                    allowed=None,
                    runbook=RUNBOOK_RUNPOD,
                )
            )
        actions.append(
            _action("launch-runner", "cli", command=launch_cmd, allowed=None, runbook=runbook)
        )
        actions.append(_transition_api(cid, "cancelled", "model_program.operate", True))
    elif status == "running":
        fresh = heartbeat.get("fresh")
        if fresh is False:
            blocked = f"heartbeat-stale:{heartbeat.get('ageSeconds')}s"
            actions.append(
                _action(
                    "inspect-pod",
                    "cli",
                    command=CMD_INSPECT_POD,
                    allowed=None,
                    runbook=RUNBOOK_RUNPOD,
                )
            )
            actions.append(
                _action(
                    "reclaim-after-lease",
                    "cli",
                    command=resume_cmd,
                    allowed=None,
                    runbook=runbook,
                    reason="a runner may re-claim only after lease_expires_at",
                )
            )
        elif fresh is None:
            blocked = "heartbeat-unknown" + (
                ":schema-pre-progress-columns" if schema == "pre-progress-columns" else ""
            )
            actions.append(
                _action(
                    "inspect-pod",
                    "cli",
                    command=CMD_INSPECT_POD,
                    allowed=None,
                    runbook=RUNBOOK_RUNPOD,
                )
            )
        elif progress.get("phase") == "interrupted":
            blocked = "interrupted"
            actions.append(
                _action("resume-runner", "cli", command=resume_cmd, allowed=None, runbook=runbook)
            )
        actions.append(
            _action(
                "observe",
                "api",
                command=f"GET /api/model-serving/model-program/status/campaigns/{cid}",
                capability="model_program.read",
                allowed=True,
                runbook=CONTRACT_DOC,
            )
        )
        actions.append(_transition_api(cid, "cancelled", "model_program.operate", True))
    elif status == "checkpointed":
        blocked = blocked or "interrupted:checkpointed"
        actions.append(
            _action("resume-runner", "cli", command=resume_cmd, allowed=None, runbook=runbook)
        )
        actions.append(_transition_api(cid, "cancelled", "model_program.operate", True))
    elif status == "failed":
        exhausted = max_attempts and attempt >= max_attempts
        blocked = "attempts-exhausted" if exhausted else "failed"
        actions.append(
            _action(
                "review-failure",
                "human",
                capability="model_program.operate",
                allowed=None,
                runbook=runbook,
            )
        )
        if exhausted:
            actions.append(
                _action(
                    "new-campaign",
                    "human",
                    capability="model_program.author",
                    allowed=None,
                    runbook=RUNBOOK_TRAINING,
                    reason="max_attempts reached; a fresh campaign, never a re-roll",
                )
            )
        else:
            actions.append(_transition_api(cid, "queued", "model_program.operate", True))
        actions.append(_transition_api(cid, "cancelled", "model_program.operate", True))
    elif status == "completed":
        cstate = candidate.get("state") if candidate else "training-completed"
        evaluation = (candidate or {}).get("evaluation") or {}
        if cstate == "evaluation-failed":
            failed = ",".join(evaluation.get("failedCategories") or []) or "unspecified"
            blocked = f"evaluation-failed:{failed}"
            actions.append(
                _action(
                    "review-scorecard",
                    "human",
                    capability="model_program.qualify",
                    allowed=None,
                    runbook=RUNBOOK_TRAINING,
                )
            )
            actions.append(
                _action(
                    "new-campaign",
                    "human",
                    capability="model_program.author",
                    allowed=None,
                    runbook=RUNBOOK_TRAINING,
                    reason="a failed evaluation never becomes qualified by retry",
                )
            )
        elif cstate == "upload-pending":
            blocked = "candidate-not-remote-verified:upload-pending"
            actions.append(
                _action(
                    "resume-runner",
                    "cli",
                    command=resume_cmd,
                    allowed=None,
                    runbook=runbook,
                    reason="finish the idempotent upload / finalization",
                )
            )
        elif cstate == "candidate-ready" and candidate and candidate.get("eligible"):
            # The state machine still needs the human evaluating -> qualified
            # decision; the automated evaluation result only says whether
            # that decision can start now.
            blocked = (
                "awaiting-qualification"
                if evaluation.get("status") == "ran"
                else "evaluation-pending"
            )
            actions.append(_transition_api(cid, "evaluating", "model_program.operate", True))
            actions.append(
                _action(
                    "register-offline-binding",
                    "api",
                    command='POST /api/model-serving/internal/deployments {…stage:"offline"…}',
                    capability="model-serving:binding.register",
                    allowed=True,
                    runbook=RUNBOOK_SHADOW,
                )
            )
        else:
            blocked = "candidate-not-remote-verified" if candidate else "evaluation-pending"
            actions.append(
                _transition_api(
                    cid, "evaluating", "model_program.operate", None if candidate else True
                )
            )
    elif status == "evaluating":
        blocked = "awaiting-qualification"
        actions.append(_transition_api(cid, "qualified", "model_program.qualify", None))
        actions.append(_transition_api(cid, "rejected", "model_program.qualify", None))
    elif status in LADDER_BINDING_STAGE or status == "qualified":
        nxt = [s for s in TRAINING_CAMPAIGN_TRANSITIONS.get(status, ()) if s != "cancelled"]
        for target in nxt:
            stage = LADDER_BINDING_STAGE.get(target)
            demotion = stage is not None and _stage_rank(stage) < _stage_rank(
                LADDER_BINDING_STAGE.get(status)
            )
            if stage is None or demotion:
                actions.append(_transition_api(cid, target, "model_program.operate", None))
                continue
            ceiling_issues = serving_ceiling.stage_issues(row.get("family_member"), stage)
            has_binding = any(b.get("stage") == stage for b in pool.get("bindings", []))
            if ceiling_issues:
                blocked = blocked or ceiling_issues[0]
                actions.append(
                    _action(
                        "new-signed-verdict-set",
                        "human",
                        capability="model_program.approve",
                        allowed=False,
                        runbook=RUNBOOK_SHADOW,
                        reason=ceiling_issues[0],
                    )
                )
                continue
            if not has_binding:
                blocked = blocked or f"no-deployment-binding:{stage}"
                actions.append(
                    _action(
                        f"register-{stage}-binding",
                        "api",
                        command=f'POST /api/model-serving/internal/deployments {{…stage:"{stage}"…}}',
                        capability="model-serving:binding.register"
                        if stage not in TRAFFIC_STAGES
                        else "model-serving:promote",
                        allowed=True,
                        runbook=RUNBOOK_SHADOW,
                    )
                )
            capability = (
                "model_program.approve"
                if target in ("registered", "shadow", "production")
                else "model_program.operate"
            )
            actions.append(_transition_api(cid, target, capability, has_binding or False))
        actions.append(_transition_api(cid, "cancelled", "model_program.operate", True))
    elif status in ("rejected", "cancelled"):
        blocked = f"terminal:{status}"
        actions.append(
            _action(
                "new-campaign",
                "human",
                capability="model_program.author",
                allowed=None,
                runbook=RUNBOOK_TRAINING,
            )
        )
    return blocked, actions


# ── Campaign builders ─────────────────────────────────────────────────────


def _manifest_view(
    manifests: Iterable[Mapping[str, Any]], config: Mapping[str, Any]
) -> tuple[dict[str, Any], bool]:
    rows = [dict(m) for m in manifests]
    digests = [_digest_or_none(m.get("manifest_digest")) for m in rows]
    ok = bool(rows) and all(digests)
    release_id = _str_or_none(config.get("releaseId")) or _str_or_none(
        _mapping(config.get("dataset")).get("releaseId")
    )
    return (
        {
            "manifestIds": [_str_or_none(m.get("manifest_id")) for m in rows],
            "manifestDigests": [d for d in digests if d],
            "roles": sorted({str(m.get("role")) for m in rows if m.get("role")}),
            "dataOrigins": sorted(
                {str(m.get("data_origin")) for m in rows if m.get("data_origin")}
            ),
            "releaseId": release_id,
        },
        ok,
    )


def _evidence_for_campaign(
    row: Mapping[str, Any],
    *,
    now: datetime,
    heartbeat: Mapping[str, Any],
    checkpoint: Mapping[str, Any] | None,
    candidate: Mapping[str, Any] | None,
    scorecard: Mapping[str, Any],
) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    receipt_digest = _digest_or_none(row.get("receipt_digest"))
    items.append(
        _evidence_item(
            "training-receipt",
            "measured" if receipt_digest else "missing",
            receipt_digest,
            row.get("updated_at") if receipt_digest else None,
        )
    )
    if (
        checkpoint
        and checkpoint.get("remoteKey")
        and (checkpoint.get("sha256") or checkpoint.get("digest"))
    ):
        items.append(
            _evidence_item(
                "checkpoint",
                "measured",
                str(checkpoint.get("remoteKey")),
                checkpoint.get("verifiedAt"),
            )
        )
    else:
        items.append(_evidence_item("checkpoint", "missing", None, None))
    origin = scorecard.get("dataOrigin")
    if scorecard:
        state = "synthetic" if origin == "synthetic" else "measured"
        items.append(
            _evidence_item(
                "scorecard",
                state,
                _str_or_none(scorecard.get("scorecardId")),
                scorecard.get("evaluatedAt"),
            )
        )
    else:
        items.append(_evidence_item("scorecard", "missing", None, None))
    if candidate:
        evaluation = candidate.get("evaluation") or {}
        estate = {"ran": "measured", "failed": "measured", "not_run": "missing"}.get(
            str(evaluation.get("status")), "missing"
        )
        items.append(
            _evidence_item(
                "candidate-evaluation",
                estate,
                evaluation.get("scorecardDigest"),
                candidate.get("remoteVerifiedAt"),
                note=("failed" if evaluation.get("status") == "failed" else None),
            )
        )
        items.append(
            _evidence_item(
                "candidate-bundle",
                "measured"
                if candidate.get("bundleDigest") and candidate.get("remoteVerifiedAt")
                else "missing",
                candidate.get("bundleDigest"),
                candidate.get("remoteVerifiedAt"),
            )
        )
    hb_state = (
        "missing"
        if heartbeat.get("fresh") is None
        else ("measured" if heartbeat.get("fresh") else "stale")
    )
    items.append(
        _evidence_item("heartbeat", hb_state, heartbeat.get("source"), heartbeat.get("lastAt"))
    )
    return items


def build_campaign_summary(
    row: Mapping[str, Any],
    *,
    now: datetime,
    manifests: Iterable[Mapping[str, Any]] = (),
    base: Mapping[str, Any] | None = None,
    bindings: Iterable[Mapping[str, Any]] = (),
    binding_index: Mapping[str, Mapping[str, Any]] | None = None,
    lease_seconds: int = 900,
    stale_after_seconds: int | None = None,
    schema: str = "progress-columns",
) -> dict[str, Any]:
    """The ``campaign-summary/1`` document for one ``training_campaigns`` row."""
    if schema not in SCHEMA_STATES:
        raise ValueError(f"schema-unknown:{schema}")
    stale_after = stale_after_seconds if stale_after_seconds is not None else lease_seconds
    bindings = [dict(b) for b in bindings]
    manifest_rows = [dict(m) for m in manifests]
    index = (
        dict(binding_index)
        if binding_index is not None
        else {str(b.get("deployment_id")): b for b in bindings}
    )
    progress = _mapping(row.get("progress")) if schema == "progress-columns" else {}
    config = _mapping(row.get("config"))
    job_kind = _str_or_none(row.get("job_kind")) if schema == "progress-columns" else None
    job_kind = (
        job_kind
        or _str_or_none(progress.get("jobKind"))
        or ("track-b-pretrain" if row.get("track") == "track-b" else None)
    )
    heartbeat = heartbeat_view(
        row, progress, now=now, lease_seconds=lease_seconds, stale_after_seconds=stale_after
    )
    status = str(row.get("status") or "")
    stale = status == "running" and heartbeat["fresh"] is False
    dataset, manifests_ok = _manifest_view(manifest_rows, config)
    candidate = candidate_summary(row, schema=schema)
    pool = pool_stage_view(row, bindings)
    active = next(
        (
            b
            for b in _bindings_for(bindings, row.get("family_member"), row.get("model_version"))
            if b.get("active")
        ),
        None,
    )
    scorecard = _mapping(row.get("scorecard"))
    qstate, qsource = qualification_state(
        row, _mapping(row.get("candidate")) if schema == "progress-columns" else {}, progress
    )
    base_status = _str_or_none((base or {}).get("status"))
    checkpoint = checkpoint_ref(row, progress)
    blocked, actions = campaign_posture(
        row,
        job_kind=job_kind,
        heartbeat=heartbeat,
        progress=progress,
        candidate=candidate,
        base_status=base_status,
        manifests_ok=manifests_ok or not manifest_rows,
        pool=pool,
        schema=schema,
    )
    lease = parse_instant(row.get("lease_expires_at"))
    artifacts = _mapping(progress.get("artifacts"))
    doc: dict[str, Any] = {
        "kind": CAMPAIGN_SUMMARY_KIND,
        "schema": schema,
        "observedAt": iso(now),
        "id": _str_or_none(row.get("id")),
        "name": _str_or_none(row.get("campaign_name")),
        "jobKind": job_kind,
        "familyMember": _str_or_none(row.get("family_member")),
        "modelVersion": _str_or_none(row.get("model_version")),
        "track": _str_or_none(row.get("track")),
        "status": status if status in TRAINING_CAMPAIGN_STATES else None,
        "base": {
            "registryId": _str_or_none(row.get("base_model_id")),
            "modelRef": _str_or_none((base or {}).get("model_ref")),
            "approvalStatus": base_status,
            "approvalStatusKnown": base_status in BASE_MODEL_STATUSES,
        }
        if row.get("base_model_id") or base
        else None,
        "dataset": dataset,
        "approvals": {
            "createdBy": _str_or_none(row.get("created_by")),
            "approvedBy": _str_or_none(row.get("approved_by")),
            "approvedAt": iso(row.get("approved_at")),
            "cancelledBy": _str_or_none(row.get("cancelled_by")),
            "cancelledAt": iso(row.get("cancelled_at")),
            "qualifiedBy": None,
        },
        "attempt": _int_or_none(row.get("attempt")) or 0,
        "maxAttempts": _int_or_none(row.get("max_attempts")) or 0,
        "claim": {
            "claimedBy": scrub_text(_str_or_none(row.get("claimed_by")), limit=128),
            "leaseExpiresAt": iso(lease),
            "leaseActive": bool(lease and lease > now and status in CAMPAIGN_RUNNER_STATES),
        },
        "heartbeat": heartbeat,
        "staleHeartbeat": stale,
        "progress": progress_view(row, progress, schema=schema),
        "failure": failure_view(row, progress),
        "checkpoint": checkpoint,
        "artifact": {
            "artifactDigest": _digest_or_none(row.get("artifact_digest")),
            "receiptDigest": _digest_or_none(row.get("receipt_digest")),
            "receiptPresent": bool(row.get("receipt")),
            "peftAdapter": _ref(_mapping(artifacts.get("peftAdapter")), "remoteKey", "sha256"),
            "bundle": _ref(_mapping(artifacts.get("bundle")), "remoteKey", "bundleDigest"),
        },
        "receiptDigests": [d for d in (progress.get("receiptDigests") or []) if _digest_or_none(d)]
        if isinstance(progress.get("receiptDigests"), list)
        else [],
        "spend": _ref(
            _mapping(progress.get("spend")), "requestedUsd", "estimatedUsd", "measuredUsd"
        ),
        "candidate": candidate,
        "qualificationState": qstate,
        "qualificationSource": qsource,
        "candidateState": candidate["state"] if candidate else "none",
        "pool": pool,
        "rollback": rollback_view(active, index),
        "evidence": _evidence_for_campaign(
            row,
            now=now,
            heartbeat=heartbeat,
            checkpoint=checkpoint,
            candidate=candidate,
            scorecard=scorecard,
        ),
        "blockedReason": blocked,
        "nextActions": actions,
        "createdAt": iso(row.get("created_at")),
        "updatedAt": iso(row.get("updated_at")),
    }
    clean, _issues = scrub_document(doc)
    return clean


def _scorecard_summary(scorecard: Mapping[str, Any]) -> dict[str, Any] | None:
    if not scorecard:
        return None
    results = scorecard.get("results")
    categories = []
    if isinstance(results, list):
        for r in results:
            if isinstance(r, Mapping) and r.get("category"):
                categories.append(
                    {"category": str(r.get("category")), "status": _str_or_none(r.get("status"))}
                )
    return {
        "scorecardId": _str_or_none(scorecard.get("scorecardId")),
        "dataOrigin": _str_or_none(scorecard.get("dataOrigin")),
        "evaluatedAt": iso(scorecard.get("evaluatedAt")),
        "evalSuiteVersion": _str_or_none(scorecard.get("evalSuiteVersion")),
        "artifactDigest": _digest_or_none(scorecard.get("artifactDigest")),
        "receiptDigest": _digest_or_none(scorecard.get("receiptDigest")),
        "passed": scorecard.get("passed") if isinstance(scorecard.get("passed"), bool) else None,
        "categories": categories,
    }


def build_campaign_detail(
    row: Mapping[str, Any],
    *,
    now: datetime,
    events: Iterable[Mapping[str, Any]] = (),
    **kwargs: Any,
) -> dict[str, Any]:
    """Summary plus heavy evidence: config pins, manifests, events, scorecard
    summary and the full (scrubbed) candidate record."""
    manifests = [dict(m) for m in kwargs.pop("manifests", ())]
    summary = build_campaign_summary(row, now=now, manifests=manifests, **kwargs)
    schema = summary["schema"]
    config = _mapping(row.get("config"))
    qualified_by = None
    event_rows = []
    for e in events:
        details = _mapping(e.get("details"))
        if e.get("from_status") == "evaluating" and e.get("to_status") == "qualified":
            qualified_by = _str_or_none(
                details.get("actorId") or details.get("subject")
            ) or scrub_text(_str_or_none(e.get("actor")), limit=160)
        event_rows.append(
            {
                "fromStatus": _str_or_none(e.get("from_status")),
                "toStatus": _str_or_none(e.get("to_status")),
                "actor": scrub_text(_str_or_none(e.get("actor")), limit=160),
                "reason": scrub_text(_str_or_none(e.get("reason")), limit=FAILURE_TEXT_LIMIT),
                "details": _ref(
                    details,
                    "attempt",
                    "artifactDigest",
                    "receiptDigest",
                    "scorecardDigest",
                    "configDigest",
                    "kind",
                    "executingService",
                ),
                "createdAt": iso(e.get("created_at")),
            }
        )
    summary["approvals"]["qualifiedBy"] = qualified_by
    doc = dict(summary)
    doc["kind"] = CAMPAIGN_DETAIL_KIND
    doc["config"] = {
        "configDigest": _digest_or_none(row.get("config_digest")),
        "evalSuiteVersion": _str_or_none(row.get("eval_suite_version")),
        "codeSha": _str_or_none(row.get("code_sha")),
        "priority": _int_or_none(row.get("priority")),
        "keys": sorted(str(k) for k in config)[:64],
    }
    doc["manifests"] = [
        {
            "manifestId": _str_or_none(m.get("manifest_id")),
            "role": _str_or_none(m.get("role")),
            "datasetName": _str_or_none(m.get("dataset_name")),
            "version": _str_or_none(m.get("version")),
            "manifestDigest": _digest_or_none(m.get("manifest_digest")),
            "dataOrigin": _str_or_none(m.get("data_origin")),
        }
        for m in manifests
    ]
    doc["history"] = event_rows
    doc["scorecard"] = _scorecard_summary(_mapping(row.get("scorecard")))
    doc["candidateRecord"] = (
        scrub_document(_mapping(row.get("candidate")))[0]
        if schema == "progress-columns" and row.get("candidate")
        else None
    )
    clean, _issues = scrub_document(doc)
    return clean


def build_candidate(
    row: Mapping[str, Any], *, now: datetime, **kwargs: Any
) -> dict[str, Any] | None:
    """The ``candidate/1`` document, or ``None`` when the campaign has produced
    no candidate yet (lists filter on this)."""
    summary = build_campaign_summary(row, now=now, **kwargs)
    candidate = summary.get("candidate")
    if candidate is None:
        return None
    return {
        "kind": CANDIDATE_KIND,
        "schema": summary["schema"],
        "observedAt": summary["observedAt"],
        "campaignId": summary["id"],
        "name": summary["name"],
        "jobKind": summary["jobKind"],
        "familyMember": summary["familyMember"],
        "modelVersion": summary["modelVersion"],
        "track": summary["track"],
        "campaignStatus": summary["status"],
        "identityKind": "aivo_derivative",
        "base": summary["base"],
        "dataset": summary["dataset"],
        "artifact": summary["artifact"],
        "candidate": candidate,
        "candidateState": summary["candidateState"],
        "eligible": bool(candidate.get("eligible")),
        "evaluation": candidate.get("evaluation"),
        "qualificationState": summary["qualificationState"],
        "qualificationSource": summary["qualificationSource"],
        "pool": summary["pool"],
        "rollback": summary["rollback"],
        "evidence": summary["evidence"],
        "blockedReason": summary["blockedReason"],
        "nextActions": summary["nextActions"],
        "createdAt": summary["createdAt"],
        "updatedAt": summary["updatedAt"],
    }


def candidate_row_filter(row: Mapping[str, Any]) -> bool:
    """Rows that ARE (or carry) a candidate — the /candidates list predicate."""
    if row.get("status") in (
        "completed",
        "evaluating",
        "qualified",
        "rejected",
        "registered",
        "shadow",
        "staging",
        "canary",
        "production",
    ):
        return True
    if _mapping(row.get("candidate")):
        return True
    phase = _mapping(row.get("progress")).get("phase")
    return phase in (
        "training-completed",
        "upload-pending",
        "evaluating",
        "evaluation-failed",
        "candidate-ready",
    )


# ── Base models (registry evaluation — NOT derivative qualification) ──────


def build_base_model_status(row: Mapping[str, Any], *, now: datetime) -> dict[str, Any]:
    status = _str_or_none(row.get("status"))
    state = status if status in BASE_MODEL_STATUSES else None
    blocked = None
    actions: list[dict[str, Any]] = []
    rid = row.get("id")
    if state == "candidate":
        blocked = "evaluation-pending"
        actions.append(
            _action(
                "record-evaluation",
                "api",
                command=f"POST /api/model-serving/internal/model-program/base-models/{rid}/evaluation",
                capability="model_program.author",
                allowed=True,
                operation="model_program.base_model.evaluate",
                runbook=RUNBOOK_TRAINING,
            )
        )
    elif state == "evaluating":
        blocked = "awaiting-approval"
        actions.append(
            _action(
                "decide-base-model",
                "human",
                command=f"POST /api/model-serving/internal/model-program/base-models/{rid}/decision",
                capability="model_program.approve",
                allowed=None,
                operation="model_program.base_model.decide",
                runbook=RUNBOOK_TRAINING,
            )
        )
    elif state == "rejected":
        blocked = "terminal:rejected"
    report_digest = _digest_or_none(row.get("evaluation_report_digest"))
    doc = {
        "kind": BASE_MODEL_KIND,
        "observedAt": iso(now),
        "id": _str_or_none(rid),
        "modelRef": _str_or_none(row.get("model_ref")),
        "displayName": scrub_text(_str_or_none(row.get("display_name")), limit=160),
        "licenseIdentifier": _str_or_none(row.get("license_identifier")),
        "evaluationState": state,
        "weightsDigest": _digest_or_none(row.get("weights_digest")),
        "evaluationReportDigest": report_digest,
        "approval": {
            "approvedBy": _str_or_none(row.get("approved_by")),
            "approvedAt": iso(row.get("approved_at")),
            "createdBy": _str_or_none(row.get("created_by")),
        },
        "evidence": [
            _evidence_item(
                "evaluation-report",
                "measured" if report_digest else "missing",
                report_digest,
                row.get("updated_at") if report_digest else None,
            ),
            _evidence_item(
                "weights-digest",
                "measured" if _digest_or_none(row.get("weights_digest")) else "missing",
                _digest_or_none(row.get("weights_digest")),
                row.get("created_at"),
            ),
        ],
        "blockedReason": blocked,
        "nextActions": actions,
        "createdAt": iso(row.get("created_at")),
    }
    return scrub_document(doc)[0]


# ── Deployments ───────────────────────────────────────────────────────────


def build_deployment_status(
    row: Mapping[str, Any],
    *,
    now: datetime,
    by_id: Mapping[str, Mapping[str, Any]],
    ledger_row: Mapping[str, Any] | None = None,
    ledger_state: str = "ok",
    issues_fn: Any = None,
) -> dict[str, Any]:
    """The ``deployment/1`` document for one binding row. ``ledger_row`` is
    the TRAFFIC_BINDING_SQL row for this binding (None when it has none);
    ``issues_fn`` is ``scorecard_authority.traffic_binding_issues`` (injected
    so the builder stays pure)."""
    model_id = _str_or_none(row.get("model_id"))
    stage = _str_or_none(row.get("stage"))
    active = bool(row.get("active"))
    receipt = _mapping(row.get("receipt"))
    identity_kind = _str_or_none(receipt.get("identityKind")) or "aivo_derivative"
    ceiling = serving_ceiling.ceiling_for(model_id)
    ceiling_issues = serving_ceiling.stage_issues(model_id, stage)
    scorecard = _mapping(row.get("scorecard"))
    reason_codes: list[str] = []
    servable: bool | None
    if stage in TRAFFIC_STAGES and active:
        if ledger_state != "ok":
            servable, reason_codes = None, ["scorecard-ledger-unavailable"]
        elif ledger_row is None:
            servable, reason_codes = False, ["scorecard-authority-refused:no-ledger-row"]
        else:
            issues = list(issues_fn(ledger_row)) if issues_fn else []
            servable = not issues
            reason_codes = [f"scorecard-authority-refused:{i}" for i in issues]
    elif stage in TRAFFIC_STAGES:
        servable, reason_codes = False, ["binding-inactive"]
    else:
        servable, reason_codes = False, [f"not-a-traffic-stage:{stage}"]
    rollback = rollback_view(row, by_id)
    blocked: str | None = None
    actions: list[dict[str, Any]] = []
    did = _str_or_none(row.get("deployment_id"))
    if not active:
        blocked = "binding-inactive"
    elif servable is None:
        blocked = "scorecard-ledger-unavailable"
    elif stage in TRAFFIC_STAGES and not servable:
        blocked = reason_codes[0] if reason_codes else "scorecard-authority-refused"
    elif ceiling_issues:
        blocked = ceiling_issues[0]
    if active and stage in DEPLOYMENT_STAGES:
        idx = DEPLOYMENT_STAGES.index(stage)
        nxt = DEPLOYMENT_STAGES[idx + 1] if idx + 1 < len(DEPLOYMENT_STAGES) else None
        if nxt is not None:
            next_issues = serving_ceiling.stage_issues(model_id, nxt)
            if next_issues:
                blocked = blocked or next_issues[0]
                actions.append(
                    _action(
                        "new-signed-verdict-set",
                        "human",
                        capability="model_program.approve",
                        allowed=False,
                        runbook=RUNBOOK_SHADOW,
                        reason=next_issues[0],
                    )
                )
            else:
                actions.append(
                    _action(
                        f"register-{nxt}-binding",
                        "api",
                        command=f'POST /api/model-serving/internal/deployments {{…stage:"{nxt}"…}}',
                        capability="model-serving:promote"
                        if nxt in TRAFFIC_STAGES
                        else "model-serving:binding.register",
                        allowed=None,
                        runbook=RUNBOOK_SHADOW,
                    )
                )
    if active and rollback["rollbackAvailable"]:
        actions.append(
            _action(
                "rollback",
                "api",
                command=f"POST /api/model-serving/internal/deployments/{did}/rollback",
                capability="model-serving:rollback",
                allowed=True,
                runbook=RUNBOOK_ROLLBACK,
            )
        )
    elif active and stage in TRAFFIC_STAGES:
        blocked = blocked or "rollback-target-missing"
    actions.append(
        _action(
            "readback",
            "cli",
            command=CMD_READBACK.replace("<modelId>", model_id or "<modelId>"),
            allowed=None,
            runbook=RUNBOOK_RUNPOD,
        )
    )
    activated = row.get("activated_at")
    doc = {
        "kind": DEPLOYMENT_KIND,
        "observedAt": iso(now),
        "deploymentId": did,
        "modelId": model_id,
        "modelVersion": _str_or_none(row.get("model_version")),
        "artifactDigest": _digest_or_none(row.get("artifact_digest")),
        "stage": stage,
        "active": active,
        "identityKind": identity_kind,
        "pool": POOL_BY_MODEL.get(model_id or ""),
        "gatewayRoute": _str_or_none(row.get("gateway_route")),
        "activatedAt": iso(activated),
        "ageSeconds": age_seconds(now, activated),
        "receipt": {
            "status": _str_or_none(row.get("receipt_status")),
            "digest": _digest_or_none(row.get("receipt_digest")),
        },
        "scorecard": {
            "scorecardId": _str_or_none(scorecard.get("scorecardId")),
            "dataOrigin": _str_or_none(scorecard.get("dataOrigin")),
            "evaluatedAt": iso(scorecard.get("evaluatedAt")),
            "modelVersion": _str_or_none(scorecard.get("modelVersion")),
            "verificationState": _str_or_none((ledger_row or {}).get("sc_state")),
        }
        if scorecard
        else None,
        "certifiedTaskClasses": [str(c) for c in (receipt.get("certifiedTaskClasses") or [])]
        if isinstance(receipt.get("certifiedTaskClasses"), list)
        else [],
        "ceiling": {"name": ceiling.name, "maxStage": ceiling.max_stage, "issues": ceiling_issues}
        if ceiling
        else None,
        "rollback": rollback,
        "servable": servable,
        "reasonCodes": reason_codes,
        "evidence": [
            _evidence_item(
                "receipt",
                "measured" if row.get("receipt_status") == "verified" else "missing",
                _digest_or_none(row.get("receipt_digest")),
                activated,
                note=_str_or_none(row.get("receipt_status")),
            ),
            _evidence_item(
                "scorecard",
                ("synthetic" if scorecard.get("dataOrigin") == "synthetic" else "measured")
                if scorecard
                else "missing",
                _str_or_none(scorecard.get("scorecardId")),
                scorecard.get("evaluatedAt"),
            ),
            _evidence_item(
                "scorecard-ledger",
                "measured" if (ledger_row or {}).get("sc_state") == "verified" else "missing",
                _str_or_none((ledger_row or {}).get("sc_state")),
                None,
            ),
        ],
        "blockedReason": blocked,
        "nextActions": actions,
    }
    return scrub_document(doc)[0]


# ── Readiness (four separate results) ─────────────────────────────────────

EVIDENCE_FILES: dict[str, str] = {
    "truth": "docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json",
    "supplyChain": "infra/k8s/model-serving/supply-chain-record.json",
    "podQualification": "docs/aivo-model-program/evidence/cc-02/qualification-summary.json",
    "coverageMatrix": "ml/evals/coverage/supported-matrix.json",
    "releaseManifest": "ml/distill/releases/aivo-educore-sft-distill-0.2.2/release-manifest.json",
    "releaseReceipt": "ml/distill/releases/aivo-educore-sft-distill-0.2.2/release-receipt.json",
    "signingPolicy": "ml/approvals/signing-policy.json",
}

EVIDENCE_ROOT_ENV = "AIVO_MODEL_PROGRAM_EVIDENCE_ROOT"
DEFAULT_EVIDENCE_MAX_AGE_DAYS = 30


def _source_anchor() -> Path:
    """This module's own location — the anchor the evidence search walks up
    from. A function (not a module constant) so the container-layout
    regression tests can place it at the image's path depth."""
    return Path(__file__).resolve()


def evidence_root(env: Mapping[str, str] | None = None) -> Path | None:
    """Where the committed evidence lives: ``AIVO_MODEL_PROGRAM_EVIDENCE_ROOT``,
    else the nearest ancestor of this module that holds the truth record — the
    repository root in a checkout
    (``services/model-serving-svc/src/model_serving_svc/``), ``/app`` in the
    image (``/app/src/model_serving_svc/``; docker/Dockerfile.python-service
    packages the committed evidence there). ``None`` when no ancestor holds it
    (every item then reads ``missing``).

    Never a fixed ``parents[N]``: the image is shallower than the checkout, and
    ``parents[4]`` raised ``IndexError: 4`` on every
    ``GET /model-program/status/readiness`` in the deployed gateway (staging
    audit run 35845416553, operator readiness HTTP 500) — the same class of
    defect as the import-time ``IndexError: 5`` of staging deploy 35769424638."""
    import os

    env = os.environ if env is None else env
    configured = env.get(EVIDENCE_ROOT_ENV)
    candidates = [Path(configured)] if configured else []
    candidates.extend(_source_anchor().parents)
    for root in candidates:
        if (root / EVIDENCE_FILES["truth"]).is_file():
            return root
    return None


def load_committed_evidence(root: Path | None) -> dict[str, dict[str, Any] | None]:
    out: dict[str, dict[str, Any] | None] = {}
    for key, rel in EVIDENCE_FILES.items():
        doc = None
        if root is not None:
            try:
                parsed = json.loads((root / rel).read_text(encoding="utf-8"))
                doc = parsed if isinstance(parsed, dict) else None
            except (OSError, ValueError):
                doc = None
        out[key] = doc
    return out


def _worst(*outcomes: str | None) -> str:
    present = [o for o in outcomes if o]
    if "BLOCKED_REAL_ENV" in present:
        return "BLOCKED_REAL_ENV"
    if "HOLD" in present or "FAIL" in present:
        return "HOLD"
    return "PASS" if present and all(o == "PASS" for o in present) else "HOLD"


def _committed_result(truth: Mapping[str, Any] | None, name: str) -> dict[str, Any]:
    block = _mapping(_mapping((truth or {}).get("runpodExecutionPathStatus")).get(name))
    return block


#: Evidence dated further than this AFTER the observation is not current
#: evidence (clock skew aside): it is contradictory or tampered with.
EVIDENCE_FUTURE_SKEW = timedelta(minutes=5)


def _evidence_state(as_of: Any, now: datetime, max_age_days: int, present: bool) -> str:
    """Freshness is two-sided (P03 review): an item older than the maximum
    age is stale, and so is one dated in the future — otherwise a
    future-dated record would read "measured" and could never expire."""
    if not present:
        return "missing"
    parsed = parse_instant(as_of)
    if parsed is not None and (
        now - parsed > timedelta(days=max_age_days) or parsed - now > EVIDENCE_FUTURE_SKEW
    ):
        return "stale"
    return "measured"


def build_readiness(
    *,
    now: datetime,
    registry_configured: bool,
    bindings: Iterable[Mapping[str, Any]] | None,
    traffic_rows: Iterable[Mapping[str, Any]] | None,
    ledger_state: str,
    campaigns: Iterable[Mapping[str, Any]] | None,
    evidence: Mapping[str, Mapping[str, Any] | None],
    schema: str = "progress-columns",
    issues_fn: Any = None,
    evidence_max_age_days: int = DEFAULT_EVIDENCE_MAX_AGE_DAYS,
    registry_error: tuple[str, str] | None = None,
) -> dict[str, Any]:
    """FOUR separate results — source-complete / real-training-proven /
    serving-qualified / production-authorized — each with its own outcome,
    reason codes and evidence refs. Registry state is consulted when
    configured, committed evidence otherwise; the two are never merged into
    one badge and nothing here can produce PASS from committed prose alone.

    ``registry_error`` = ``(reasonCode, correlationId)`` when a CONFIGURED
    registry could not be read (db.classify_registry_error): the registry-
    derived parts answer BLOCKED_REAL_ENV under that code exactly as an
    unconfigured registry does under ``registry-database-unconfigured`` —
    never an empty-but-healthy registry, never a 500."""
    truth = evidence.get("truth")
    supply = evidence.get("supplyChain") or {}
    pod = evidence.get("podQualification") or {}
    coverage = evidence.get("coverageMatrix") or {}
    release = evidence.get("releaseManifest") or {}
    receipt = evidence.get("releaseReceipt") or {}
    if registry_error is not None:
        registry_configured = False
        bindings = traffic_rows = campaigns = None
    binding_rows = [dict(b) for b in (bindings or [])]
    by_id = {str(b.get("deployment_id")): b for b in binding_rows}
    campaign_rows = [dict(c) for c in (campaigns or [])]
    if registry_error is not None:
        registry_reason: str | None = registry_error[0]
    else:
        registry_reason = None if registry_configured else "registry-database-unconfigured"

    def result(
        name: str, derived: str, reasons: list[str], items: list[dict[str, Any]]
    ) -> dict[str, Any]:
        committed = _committed_result(truth, name)
        committed_status = _str_or_none(committed.get("status"))
        raw_gates = committed.get("gates")
        gates: list[Any] = list(raw_gates) if isinstance(raw_gates, list) else []
        for ref in committed.get("evidence") or []:
            if isinstance(ref, str):
                items.append(
                    _evidence_item(
                        "committed-record",
                        _evidence_state(
                            committed.get("evidenceAsOf"), now, evidence_max_age_days, True
                        ),
                        ref,
                        committed.get("evidenceAsOf"),
                    )
                )
        if truth is None:
            reasons = [*reasons, "truth-record-unavailable"]
        outcome = _worst(committed_status or "HOLD", derived)
        if outcome not in READINESS_OUTCOMES:
            outcome = "HOLD"
        return {
            "status": outcome,
            "derivedStatus": derived,
            "committedStatus": committed_status,
            "reasonCodes": reasons,
            "evidence": items,
            "gates": [g for g in gates if isinstance(g, Mapping)],
            "evidenceAsOf": iso(committed.get("evidenceAsOf")),
            "note": scrub_text(_str_or_none(committed.get("note")), limit=600),
        }

    # 1. source complete — committed truth + module presence; never PASS from prose alone.
    source_items: list[dict[str, Any]] = []
    for key in ("supplyChain", "signingPolicy", "coverageMatrix"):
        doc = evidence.get(key)
        source_items.append(
            _evidence_item(
                key,
                "measured" if doc else "missing",
                EVIDENCE_FILES[key],
                (doc or {}).get("adoptedAt") or (doc or {}).get("version"),
            )
        )
    source = result(
        "sourceComplete", "HOLD", [] if truth else ["truth-record-unavailable"], source_items
    )

    # 2. real training proven — registry campaigns + committed package/pod evidence.
    train_items: list[dict[str, Any]] = []
    train_reasons: list[str] = []
    if release:
        train_items.append(
            _evidence_item(
                "dataset-release-package",
                "measured",
                EVIDENCE_FILES["releaseManifest"],
                release.get("releasedAt"),
                note=f"{_str_or_none(release.get('releaseId'))}: {_mapping(_mapping(release.get('splits')).get('counts')).get('train')} train / {_mapping(_mapping(release.get('splits')).get('counts')).get('validation')} validation; store {_mapping(receipt.get('store')).get('kind') or 'unknown'} authoritative={_mapping(receipt.get('store')).get('authoritative')}",
            )
        )
    else:
        train_items.append(
            _evidence_item(
                "dataset-release-package", "missing", EVIDENCE_FILES["releaseManifest"], None
            )
        )
    if pod:
        train_items.append(
            _evidence_item(
                "pod-qualification",
                _evidence_state(pod.get("finishedAt"), now, evidence_max_age_days, True),
                EVIDENCE_FILES["podQualification"],
                pod.get("finishedAt"),
                note=f"decision {pod.get('decision')}",
            )
        )
    else:
        train_items.append(
            _evidence_item("pod-qualification", "missing", EVIDENCE_FILES["podQualification"], None)
        )
    completed = [
        c
        for c in campaign_rows
        if c.get("status")
        in (
            "completed",
            "evaluating",
            "qualified",
            "registered",
            "shadow",
            "staging",
            "canary",
            "production",
        )
        and _digest_or_none(c.get("receipt_digest"))
    ]
    eligible = [c for c in completed if _mapping(c.get("candidate")).get("eligible") is True]
    if registry_reason:
        train_derived = "BLOCKED_REAL_ENV"
        train_reasons.append(registry_reason)
    elif not completed:
        train_derived = "HOLD"
        train_reasons.append("no-completed-campaign-with-signed-receipt")
    elif not eligible:
        train_derived = "HOLD"
        train_reasons.append("no-remote-verified-candidate")
    else:
        train_derived = "HOLD"
        train_reasons.append("candidate-awaits-qualification")
    train_items.append(
        _evidence_item(
            "signed-training-receipt",
            "measured" if completed else "missing",
            _digest_or_none(completed[0].get("receipt_digest")) if completed else None,
            completed[0].get("updated_at") if completed else None,
        )
    )
    training = result("realTrainingProven", train_derived, train_reasons, train_items)

    # 3. serving qualified — measured serving evidence + registry stage + ceilings.
    serve_items: list[dict[str, Any]] = []
    serve_reasons: list[str] = []
    for key, raw_ev in _mapping(coverage.get("evidence")).items():
        ev = _mapping(raw_ev)
        serve_items.append(
            _evidence_item(
                f"serving-scorecard:{key}",
                _evidence_state(ev.get("evaluatedAt"), now, evidence_max_age_days, True),
                _str_or_none(ev.get("scorecardId")) or _str_or_none(ev.get("path")),
                ev.get("evaluatedAt"),
                note=f"{ev.get('categoriesPassed')}/{ev.get('categoriesTotal') or ev.get('categoriesRun')} passed"
                if ev.get("categoriesPassed") is not None
                else None,
            )
        )
    if not serve_items:
        serve_items.append(
            _evidence_item("serving-scorecard", "missing", EVIDENCE_FILES["coverageMatrix"], None)
        )
    for model_id in POOL_BY_MODEL:
        ceiling = serving_ceiling.ceiling_for(model_id)
        if ceiling:
            serve_reasons.append(f"ceiling:{model_id}:{ceiling.name}:max-stage:{ceiling.max_stage}")
    active_qualified = [
        b
        for b in binding_rows
        if b.get("active")
        and _stage_rank(b.get("stage")) >= _stage_rank("staging")
        and b.get("receipt_status") == "verified"
    ]
    if registry_reason:
        serve_derived = "BLOCKED_REAL_ENV"
        serve_reasons.append(registry_reason)
    elif not binding_rows:
        serve_derived = "HOLD"
        serve_reasons.append("no-registered-binding")
    elif not active_qualified:
        serve_derived = "HOLD"
        serve_reasons.append("no-active-binding-at-or-above-staging")
    else:
        serve_derived = "HOLD"
        serve_reasons.append("registry-binding-present:committed-record-decides")
    serving = result("servingQualified", serve_derived, serve_reasons, serve_items)

    # 4. production authorized — the invoke route's own verdict + image disposition.
    prod_items: list[dict[str, Any]] = []
    prod_reasons: list[str] = []
    review = _mapping(_mapping(supply.get("image")).get("securityReview"))
    if supply:
        prod_items.append(
            _evidence_item(
                "inference-image-security-review",
                _evidence_state(review.get("reviewedAt"), now, evidence_max_age_days, True),
                EVIDENCE_FILES["supplyChain"],
                review.get("reviewedAt"),
                note=f"status {review.get('status')}; high findings {_mapping(review.get('observed')).get('high')}",
            )
        )
        if review.get("status") == "HOLD":
            prod_reasons.append("inference-image-security-hold")
    else:
        prod_items.append(
            _evidence_item(
                "inference-image-security-review", "missing", EVIDENCE_FILES["supplyChain"], None
            )
        )
    traffic = [dict(t) for t in (traffic_rows or [])]
    authority: dict[str, dict[str, Any]] = {}
    for t in traffic:
        authority.setdefault(str(t.get("model_id")), t)
    models: list[dict[str, Any]] = []
    servable_any = False
    for model_id in AIVO_MODEL_FAMILY:
        mine = [b for b in binding_rows if b.get("model_id") == model_id]
        active_traffic = [b for b in mine if b.get("active") and b.get("stage") in TRAFFIC_STAGES]
        serving_row = (
            authority.get(model_id)
            if ledger_state == "ok"
            else (active_traffic[0] if active_traffic else None)
        )
        if serving_row is None:
            servable, codes = False, ["no-active-traffic-deployment"]
        elif ledger_state != "ok":
            servable, codes = False, ["scorecard-ledger-unavailable"]
        else:
            issues = list(issues_fn(serving_row)) if issues_fn else []
            servable, codes = not issues, [f"scorecard-authority-refused:{i}" for i in issues]
        servable_any = servable_any or servable
        display = (
            by_id.get(str(serving_row.get("deployment_id")), serving_row) if serving_row else None
        )
        ceiling = serving_ceiling.ceiling_for(model_id)
        models.append(
            {
                "modelId": model_id,
                "pool": POOL_BY_MODEL.get(model_id),
                "ceiling": {"name": ceiling.name, "maxStage": ceiling.max_stage}
                if ceiling
                else None,
                "totalBindings": len(mine),
                "highestStage": max((b.get("stage") for b in mine), key=_stage_rank, default=None),
                "activeTraffic": {
                    "deploymentId": _str_or_none(serving_row.get("deployment_id")),
                    "stage": _str_or_none(serving_row.get("stage")),
                    "modelVersion": _str_or_none(serving_row.get("model_version")),
                    "artifactDigest": _digest_or_none(serving_row.get("artifact_digest")),
                    "rollbackDeploymentId": _str_or_none(
                        (display or {}).get("rollback_deployment_id")
                    ),
                    "activatedAt": iso((display or {}).get("activated_at")),
                }
                if serving_row
                else None,
                "servable": servable,
                "reasonCodes": codes,
            }
            if registry_configured
            else {
                "modelId": model_id,
                "pool": POOL_BY_MODEL.get(model_id),
                "ceiling": {"name": ceiling.name, "maxStage": ceiling.max_stage}
                if ceiling
                else None,
                "totalBindings": None,
                "highestStage": None,
                "activeTraffic": None,
                "servable": None,
                "reasonCodes": [registry_reason],
            }
        )
    if registry_reason:
        prod_derived = "BLOCKED_REAL_ENV"
        prod_reasons.append(registry_reason)
    elif ledger_state != "ok":
        prod_derived = "HOLD"
        prod_reasons.append("scorecard-ledger-unavailable")
    elif not servable_any:
        prod_derived = "HOLD"
        prod_reasons.append("no-servable-traffic-binding")
    elif prod_reasons:
        prod_derived = "HOLD"
    else:
        prod_derived = "PASS"
    production = result("productionAuthorized", prod_derived, prod_reasons, prod_items)

    doc = {
        "kind": READINESS_KIND,
        "observedAt": iso(now),
        "schema": schema,
        "registry": "model-serving-svc.model_deployment_bindings"
        if registry_configured
        else ("unavailable" if registry_error is not None else "unconfigured"),
        "registryError": {"reasonCode": registry_error[0], "correlationId": registry_error[1]}
        if registry_error is not None
        else None,
        "ledgerState": "unavailable" if registry_error is not None else ledger_state,
        "evidenceRoot": "committed" if truth is not None else "unavailable",
        "results": {
            "sourceComplete": source,
            "realTrainingProven": training,
            "servingQualified": serving,
            "productionAuthorized": production,
        },
        "models": models,
        # Unknown is not zero: without a readable registry no campaign count
        # was observed, so none is reported (never a fabricated 0).
        "campaigns": {
            "total": len(campaign_rows) if campaigns is not None else None,
            "completedWithReceipt": len(completed) if campaigns is not None else None,
            "eligibleCandidates": len(eligible) if campaigns is not None else None,
        },
    }
    return scrub_document(doc)[0]
