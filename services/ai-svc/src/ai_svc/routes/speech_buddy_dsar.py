"""Internal DSAR endpoints for Speech Buddy transcript storage.

data-governance-svc's DSAR fan-out (see
services/data-governance-svc/src/orchestrator/subscribers.ts) drives these
during subject export / erasure:

  POST /internal/speech-buddy/transcripts/export → integrity-verified export manifest
  POST /internal/speech-buddy/transcripts/delete → verified-delete results

Internal-key guarded (``x-internal-key``), same convention as
``routes/speech_buddy.py``. Responses are versioned governance RECEIPTS
(``packages/enterprise-core/src/governance-subscriber.ts``): they carry an
explicit ``ok``, the ``receiptVersion``, and an echo of the subject / tenant
/ DSAR the orchestrator asked about, plus ``counts`` (+ ``bundle`` on
export). The orchestrator validates all of that, so an HTTP 200 with a
body-level refusal or a reply for a different subject can no longer be read
as a confirmed erasure. The fan-out sends its standard body, hence
``subjectId`` is accepted as an alias for ``learnerId``.
"""
from __future__ import annotations

import hmac
import os
from typing import Any

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from ..internal_secret import is_deployed_environment
from ..speech_buddy.s3_transcript_store import TranscriptIntegrityError, utc_now_iso
from ..speech_buddy.transcript_store import get_default_store

router = APIRouter(prefix="/internal/speech-buddy/transcripts", tags=["speech_buddy_dsar"])

# The orchestrator persists two objects per session: the final transcript
# under <session_id> and the encrypted session snapshot under
# <session_id>-state (orchestrator_impl._state_storage_id). Explicit
# session-id deletes must cover both.
_STATE_SUFFIX = "-state"

# Must track GOVERNANCE_RECEIPT_VERSION in
# packages/enterprise-core/src/governance-subscriber.ts — the orchestrator
# rejects an unsupported version rather than guessing.
GOVERNANCE_RECEIPT_VERSION = 1


def _receipt(
    operation: str,
    body: ExportBody | DeleteBody,
    *,
    ok: bool,
    counts: dict[str, int],
    bundle: Any | None = None,
    error: str | None = None,
) -> dict:
    """Build the versioned receipt envelope the orchestrator validates."""
    receipt: dict[str, Any] = {
        "receiptVersion": GOVERNANCE_RECEIPT_VERSION,
        "service": "ai-svc",
        "operation": operation,
        "ok": ok,
        "dataClass": "speech_transcripts",
        "subjectId": body.subjectId or body.learnerId,
        "subjectType": body.subjectType or "learner",
        "tenantId": body.tenantId,
        "dsarId": body.dsarId,
        "counts": counts,
        "completedAt": utc_now_iso(),
    }
    if bundle is not None:
        receipt["bundle"] = bundle
    if error is not None:
        receipt["error"] = error
    return receipt


def _internal_key() -> str | None:
    """Resolve the shared internal-service key.

    Fail-closed in production: if ``INTERNAL_SERVICE_KEY`` is not set
    when ``NODE_ENV=production`` we return ``None`` — every request
    is then rejected with 401 instead of accepting the predictable dev
    key. Same convention as ``routes/speech_buddy.py``."""
    explicit = os.environ.get("INTERNAL_SERVICE_KEY")
    if explicit:
        return explicit
    if is_deployed_environment():  # production or staging (X9)
        return None
    return "aivo-internal-dev-key"


def _check_internal(x_internal_key: str | None) -> None:
    expected = _internal_key()
    if (
        not expected
        or not x_internal_key
        or not hmac.compare_digest(x_internal_key.encode(), expected.encode())
    ):
        raise HTTPException(status_code=401, detail="Unauthorized")


def _dsar_store() -> Any:
    store = get_default_store()
    # Every shipped backend implements the DSAR surface; a custom
    # TranscriptStore injected without it gets a clear 501, not an
    # AttributeError mid-erasure.
    if not all(hasattr(store, m) for m in ("dsar_export", "verified_delete", "list_session_ids")):
        raise HTTPException(
            status_code=501,
            detail=f"{type(store).__name__} does not implement the DSAR transcript surface",
        )
    return store


class ExportBody(BaseModel):
    tenantId: str = Field(..., min_length=1, max_length=128)
    learnerId: str | None = Field(None, min_length=1, max_length=128)
    # Governance fan-out alias: data-governance-svc posts its standard
    # {subjectId, subjectType, tenantId, dsarId, ...} body. The last two are
    # echoed back in the receipt so the orchestrator can bind this reply to
    # the job it dispatched.
    subjectId: str | None = Field(None, min_length=1, max_length=128)
    subjectType: str | None = Field(None, min_length=1, max_length=32)
    dsarId: str | None = Field(None, min_length=1, max_length=128)
    sessionPrefix: str | None = Field(None, min_length=1, max_length=128)


class DeleteBody(BaseModel):
    tenantId: str = Field(..., min_length=1, max_length=128)
    sessionIds: list[str] | None = None
    learnerId: str | None = Field(None, min_length=1, max_length=128)
    subjectId: str | None = Field(None, min_length=1, max_length=128)
    subjectType: str | None = Field(None, min_length=1, max_length=32)
    dsarId: str | None = Field(None, min_length=1, max_length=128)


@router.post("/export")
async def export_transcripts(
    body: ExportBody,
    x_internal_key: str | None = Header(default=None, alias="x-internal-key"),
) -> dict:
    _check_internal(x_internal_key)
    store = _dsar_store()
    learner_id = body.learnerId or body.subjectId
    try:
        items = store.dsar_export(
            tenant_id=body.tenantId,
            learner_id=learner_id,
            session_prefix=body.sessionPrefix,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except TranscriptIntegrityError as exc:
        # A DSAR export must not silently omit tampered records — fail the
        # fan-out loudly so the request shows up as unfulfilled.
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return _receipt(
        "export",
        body,
        ok=True,
        counts={"speech_transcripts": len(items)},
        bundle={
            "tenantId": body.tenantId,
            "learnerId": learner_id,
            "generatedAt": utc_now_iso(),
            "transcripts": [
                {
                    "key": item["key"],
                    "sessionId": item["session_id"],
                    "sha256": item["sha256"],
                    "transcript": item["transcript"],
                }
                for item in items
            ],
        },
    )


@router.post("/delete")
async def delete_transcripts(
    body: DeleteBody,
    x_internal_key: str | None = Header(default=None, alias="x-internal-key"),
) -> dict:
    _check_internal(x_internal_key)
    store = _dsar_store()
    learner_id = body.learnerId or body.subjectId
    if not body.sessionIds and not learner_id:
        raise HTTPException(status_code=400, detail="sessionIds or learnerId required")
    try:
        if body.sessionIds:
            session_ids: list[str] = []
            for sid in body.sessionIds:
                session_ids.extend((sid, f"{sid}{_STATE_SUFFIX}"))
        else:
            session_ids = store.list_session_ids(tenant_id=body.tenantId, learner_id=learner_id)
        results = [
            store.verified_delete(tenant_id=body.tenantId, session_id=sid)
            for sid in session_ids
        ]
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    unverified = [r["key"] for r in results if not r["verified"]]
    if unverified:
        # Erasure MUST be attestable; a delete we cannot verify is a failed
        # fan-out, not a success with a footnote.
        raise HTTPException(
            status_code=500,
            detail=f"transcript deletion could not be verified for: {', '.join(unverified)}",
        )
    receipt = _receipt(
        "erase",
        body,
        ok=True,
        counts={"speech_transcripts": sum(1 for r in results if r["existed"])},
    )
    receipt["allVerified"] = True
    receipt["results"] = results
    return receipt
