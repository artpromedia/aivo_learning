"""acquire_corpus() — the one governed path from a signed plan to raw snapshots (CC-24).

Fail-closed orchestration of plan verification + source-card gate + URL
policy + connectors + archive guard + landing zone + receipt/ledger:

  0. NOTHING touches the network until the plan verifies (schema, pinned
     digest, HMAC signature, approvals, validity window) and the landing
     zone is authoritative (or ``fixture_mode`` is recorded on the receipt);
  1. per entry, the LIVE source-card ledger is consulted: current card,
     digest the plan was approved against, terms snapshot digests,
     :func:`raw_zone_download_blockers` (CC-11), purpose-admitted
     classification, chain-aware training gate for training purposes,
     landing-zone tombstones — a refusal is an exclusion-ledger row and the
     entry is never fetched;
  2. every request the connector emits goes through :class:`SafeFetcher`
     under the entry's NetworkPolicy (exact allowlists, per-hop DNS
     screening, pinned connections, bounded redirects, credential stripping,
     streamed byte cap), the entry's rate limit, its concurrency cap and the
     plan's byte / document / request / spend budgets: requests and
     documents are reserved BEFORE the request; the byte / spend budget is
     RESERVED atomically (entry meter, then plan meter) before any byte
     crosses the wire — the grant is the hard cap of that fetch — and
     settled afterwards to the bytes the wire actually carried, so
     concurrent workers share what remains instead of each seeing all of it
     and a refused or retried stream is charged too; bounded retries repeat
     only transient failures; cancellation is honoured between chunks;
  3. landed bytes are verified against the plan-declared checksum / sidecar
     / ed25519 signature when supplied, inspected by the archive guard; an
     API page is additionally PARSED (cursor + item count) and charged to the
     document budget BEFORE it lands, so landed material never exceeds the
     signed document budget; then written ONCE under
     ``raw/<source_id>/<version>/<sha256>``;
  4. changed bytes / terms / final URL / redirect host versus the reviewed
     evidence or the approved snapshot ⇒ a NEW snapshot id that re-enters
     review (``awaiting_review``, ``divergence`` recorded, previous approved
     snapshot never overwritten); the entry is ``landed_review_required`` and
     the run can at most be ``partial``;
  5. a checkpoint records every landed object (with its item count) and the
     budgets each entry consumed, so a cancelled or failed run RESUMES
     without re-fetching — a landed API page is read back from the
     content-addressed zone so the cursor chain continues exactly where it
     stopped — and an identical re-run is idempotent (same object keys, same
     snapshot id, no new bytes, every page ``resumed``);
  6. EVERY exit writes a signed receipt + the exclusion/failure ledger;
     ``completed`` is derivable only when every planned object of every
     entry landed and nothing was refused, failed or cancelled. A crafted
     upstream file or any unexpected error while an object or an entry is
     processed is a ``failed`` exclusion row (type name only, never the
     message), never an escaped exception: the run always reaches step 6.

Secrets never enter logs, receipts or the ledger: URLs are stored without
their query, credentials ride only by environment-variable NAME, refusal
metadata is redacted at the source, and the receipt is credential-scanned
before it is written.

``fixture_mode`` (accept the non-authoritative local store) and
``allow_unsigned`` are TEST relaxations: both are refused, before any
request, when ``NODE_ENV`` / ``ENV`` / ``AIVO_ENV`` names a production-like
environment — exactly like the fixture network seam.
"""

from __future__ import annotations

import hashlib
import json
import logging
import secrets
import shutil
import threading
import time
from collections.abc import Callable, Mapping
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib import robotparser
from urllib.parse import urlsplit, urlunsplit

from aivo_ml.acquisition.archive_guard import ARCHIVE_GUARD_VERSION, inspect_archive
from aivo_ml.acquisition.connectors import Connector, RequestSpec, connector_for
from aivo_ml.acquisition.landing_zone import (
    CC25_SNAPSHOT_MANIFEST_VERSION,
    RAW_SNAPSHOT_MANIFEST_VERSION,
    LandingZone,
    ObjectCorrupt,
    WriteOnceViolation,
    snapshot_identity,
)
from aivo_ml.acquisition.plan_verification import (
    AcquisitionPlan,
    PlanEntry,
    entry_card_blockers,
    verify_plan,
)
from aivo_ml.acquisition.receipts import SigningRequired
from aivo_ml.acquisition.receipts_corpus import (
    CorpusAcquisitionReceipt,
    ExclusionRow,
    ledger_lines,
    ledger_sha256,
    write_corpus_receipt,
)
from aivo_ml.acquisition.service import acquiring_build_sha, acquiring_container_digest
from aivo_ml.acquisition.url_policy import (
    ConnectionFactory,
    FetchOutcome,
    FetchRequest,
    FixtureOverrides,
    NetworkPolicy,
    RateLimiter,
    SafeFetcher,
    UrlRefused,
    is_production_like,
)
from aivo_ml.corpus.source_cards import SourceCardLedger, raw_zone_download_blockers
from aivo_ml.receipts import SigningKeyring

logger = logging.getLogger("aivo_ml.acquisition.corpus_downloader")

CAPTURED_BY = "ml/src/aivo_ml/acquisition/corpus_downloader.py"
DOWNLOADER_VERSION = "1.1.0"
CHECKPOINT_VERSION = "1.1.0"
_ROBOTS_MAX_BYTES = 512 * 1024
_SIDECAR_MAX_BYTES = 64 * 1024
_TERMS_MAX_BYTES = 4 * 1024 * 1024
_MIB = 1024 * 1024

#: The CC-11 gate this module routes EVERY fetch through (planted-defect guard).
RAW_ZONE_GATE = raw_zone_download_blockers


def _now_rfc3339() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _canonical(url: str | None) -> str | None:
    if not url:
        return None
    parts = urlsplit(url)
    return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), parts.path or "/", "", ""))


# ── Options / results ────────────────────────────────────────────────


@dataclass
class RunOptions:
    fixture_mode: bool = False
    allow_unsigned: bool = False
    fixture_overrides: FixtureOverrides | None = None
    connection_factory: ConnectionFactory | None = None
    sleep: Callable[[float], None] = time.sleep
    clock: Callable[[], float] = time.monotonic
    now: Callable[[], str] = _now_rfc3339
    cancel: threading.Event | None = None
    signer: str = CAPTURED_BY
    #: Exponential backoff base for transient retries (seconds).
    retry_base_delay_seconds: float = 1.0


@dataclass
class CorpusAcquisitionRun:
    receipt: CorpusAcquisitionReceipt
    exclusions: list[ExclusionRow]
    snapshots: dict[str, dict[str, Any]]
    run_dir: Path
    receipt_path: Path
    ledger_path: Path


class CorpusAcquisitionRefused(RuntimeError):
    """Fail-closed refusal BEFORE any network request; carries the failed receipt."""

    def __init__(self, issues: list[str], receipt: CorpusAcquisitionReceipt):
        super().__init__("corpus acquisition refused: " + "; ".join(issues))
        self.issues = issues
        self.receipt = receipt


# ── Budgets ──────────────────────────────────────────────────────────


class BudgetMeter:
    """Thread-safe byte / document / request / spend meter with hard limits.

    Bytes are RESERVED before a fetch (:meth:`reserve_bytes` grants at most
    what the byte AND the spend budget still allow, atomically) and SETTLED
    afterwards to what the wire carried (:meth:`settle_bytes` releases the
    unused part of the grant). The grant is the hard cap of the fetch, so N
    concurrent workers can never each see the whole remaining budget, and a
    refused or retried stream stays charged for the bytes it accepted.
    """

    def __init__(
        self,
        max_bytes: int,
        max_documents: int,
        max_requests: int,
        spend_max_units: float | None = None,
        units_per_request: float = 0.0,
        units_per_mebibyte: float = 0.0,
        consumed: Mapping[str, Any] | None = None,
    ) -> None:
        self.max_bytes = max_bytes
        self.max_documents = max_documents
        self.max_requests = max_requests
        self.spend_max_units = spend_max_units
        self.units_per_request = units_per_request
        self.units_per_mebibyte = units_per_mebibyte
        c = consumed or {}
        self.bytes = int(c.get("bytes", 0))
        self.documents = int(c.get("documents", 0))
        self.requests = int(c.get("requests", 0))
        self.spend_units = float(c.get("spendUnits", 0.0))
        self._lock = threading.Lock()

    def reserve_request(self) -> str | None:
        with self._lock:
            if self.requests + 1 > self.max_requests:
                return f"budget-exceeded:requests:{self.requests + 1}>{self.max_requests}"
            spend = self.spend_units + self.units_per_request
            if self.spend_max_units is not None and spend > self.spend_max_units:
                return f"budget-exceeded:spend:{spend:.3f}>{self.spend_max_units}"
            self.requests += 1
            self.spend_units = spend
            return None

    def reserve_bytes(self, requested: int) -> int:
        """Atomically reserve up to ``requested`` bytes of what the byte budget
        AND the spend budget still allow; returns the grant (0 = nothing
        left). The grant is charged immediately — it is the hard cap of the
        fetch it was taken for — and :meth:`settle_bytes` gives back what the
        wire did not use."""
        with self._lock:
            granted = min(int(requested), self.max_bytes - self.bytes)
            if self.spend_max_units is not None and self.units_per_mebibyte > 0:
                room = self.spend_max_units - self.spend_units
                granted = min(granted, int(room * _MIB / self.units_per_mebibyte))
            granted = max(granted, 0)
            self.bytes += granted
            self.spend_units += (granted / _MIB) * self.units_per_mebibyte
            return granted

    def settle_bytes(self, reserved: int, used: int) -> None:
        """Release the part of a reservation the wire did not carry. ``used``
        (bytes accepted into the sink — of a landed, refused OR retried
        stream) can never exceed the grant it was fetched under."""
        unused = max(reserved - max(min(used, reserved), 0), 0)
        with self._lock:
            self.bytes -= unused
            self.spend_units = max(
                self.spend_units - (unused / _MIB) * self.units_per_mebibyte, 0.0
            )

    def add_documents(self, n: int) -> str | None:
        with self._lock:
            if self.documents + n > self.max_documents:
                return f"budget-exceeded:documents:{self.documents + n}>{self.max_documents}"
            self.documents += n
            return None

    def release_unrequested(self, documents: int = 0) -> None:
        """Give back the request (and ``documents``) reserved for a fetch that
        was never sent because its byte grant was zero: the receipt counts
        what crossed the wire, not what a worker asked for."""
        with self._lock:
            self.requests = max(self.requests - 1, 0)
            self.spend_units = max(self.spend_units - self.units_per_request, 0.0)
            self.documents = max(self.documents - documents, 0)

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            return {
                "bytes": self.bytes,
                "documents": self.documents,
                "requests": self.requests,
                "spendUnits": round(self.spend_units, 6),
            }


# ── Checkpoint ───────────────────────────────────────────────────────


class Checkpoint:
    """Resumable run state: landed objects (with their item counts) and the
    budgets consumed PER ENTRY, plus the plan-level consumption. Written
    atomically after every landed object and at the end of every entry, so
    a resume restores every meter — the bytes a refused or retried stream
    consumed included — and never re-charges what it does not re-fetch."""

    def __init__(self, path: Path, run_id: str, plan_digest: str, started_at: str) -> None:
        self.path = path
        self.data: dict[str, Any] = {
            "checkpointVersion": CHECKPOINT_VERSION,
            "runId": run_id,
            "planDigest": plan_digest,
            "startedAt": started_at,
            "entries": {},
            "consumed": {"bytes": 0, "documents": 0, "requests": 0, "spendUnits": 0.0},
            "cancelled": False,
            "updatedAt": started_at,
        }
        self._lock = threading.Lock()
        self.resumed = False

    @classmethod
    def load_or_create(
        cls, path: Path, run_id: str, plan_digest: str, started_at: str
    ) -> Checkpoint:
        cp = cls(path, run_id, plan_digest, started_at)
        if path.is_file():
            raw = json.loads(path.read_text(encoding="utf-8"))
            issues: list[str] = []
            if raw.get("checkpointVersion") != CHECKPOINT_VERSION:
                issues.append("checkpoint-version-unsupported")
            if raw.get("runId") != run_id:
                issues.append("checkpoint-run-id-mismatch")
            if raw.get("planDigest") != plan_digest:
                issues.append(
                    "checkpoint-plan-digest-mismatch: a checkpoint never carries over to another plan"
                )
            if issues:
                raise ValueError("; ".join(issues))
            cp.data = raw
            cp.resumed = True
        return cp

    def landed(self, entry_id: str) -> dict[str, dict[str, Any]]:
        return dict((self.data["entries"].get(entry_id) or {}).get("landed") or {})

    def entry_consumed(self, entry_id: str) -> dict[str, Any] | None:
        consumed = (self.data["entries"].get(entry_id) or {}).get("consumed")
        return dict(consumed) if isinstance(consumed, Mapping) else None

    def record(
        self,
        entry_id: str,
        record: Mapping[str, Any],
        consumed: Mapping[str, Any],
        entry_consumed: Mapping[str, Any],
        now_iso: str,
    ) -> None:
        with self._lock:
            entry = self.data["entries"].setdefault(entry_id, {"landed": {}, "consumed": {}})
            entry["landed"][str(record["objectRef"])] = dict(record)
            entry["consumed"] = dict(entry_consumed)
            self.data["consumed"] = dict(consumed)
            self.data["updatedAt"] = now_iso
            self._save()

    def finish_entry(
        self,
        entry_id: str,
        consumed: Mapping[str, Any],
        entry_consumed: Mapping[str, Any],
        now_iso: str,
    ) -> None:
        with self._lock:
            entry = self.data["entries"].setdefault(entry_id, {"landed": {}, "consumed": {}})
            entry["consumed"] = dict(entry_consumed)
            self.data["consumed"] = dict(consumed)
            self.data["updatedAt"] = now_iso
            self._save()

    def finish(self, consumed: Mapping[str, Any], cancelled: bool, now_iso: str) -> None:
        with self._lock:
            self.data["consumed"] = dict(consumed)
            self.data["cancelled"] = cancelled
            self.data["updatedAt"] = now_iso
            self._save()

    def _save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_name(self.path.name + ".tmp")
        tmp.write_text(json.dumps(self.data, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        tmp.replace(self.path)

    def sha256(self) -> str:
        return hashlib.sha256(self.path.read_bytes()).hexdigest()


# ── Per-entry context ────────────────────────────────────────────────


@dataclass
class _EntryContext:
    entry: PlanEntry
    card: Mapping[str, Any]
    connector: Connector
    policy: NetworkPolicy
    fetcher: SafeFetcher
    limiter: RateLimiter
    meter: BudgetMeter
    plan_meter: BudgetMeter
    staging: Path
    options: RunOptions
    checkpoint: Checkpoint
    run_id: str
    zone: LandingZone
    stop: threading.Event = field(default_factory=threading.Event)
    lock: threading.Lock = field(default_factory=threading.Lock)
    landed: list[dict[str, Any]] = field(default_factory=list)
    rows: list[ExclusionRow] = field(default_factory=list)
    failures: int = 0
    consecutive_failures: int = 0
    robots: dict[str, tuple[robotparser.RobotFileParser | None, str | None, str]] = field(
        default_factory=dict
    )
    notes: list[str] = field(default_factory=list)
    robots_lock: threading.Lock = field(default_factory=threading.Lock)

    def cancelled(self) -> bool:
        return bool(self.options.cancel is not None and self.options.cancel.is_set())

    def exclude(
        self, kind: str, reason: str, object_ref: str | None = None, detail: str = ""
    ) -> None:
        row = ExclusionRow(
            run_id=self.run_id,
            entry_id=self.entry.entry_id,
            source_card_id=self.entry.source_card_id,
            source_card_version=self.entry.source_card_version,
            kind=kind,
            reason=reason,
            at_utc=self.options.now(),
            object_ref=object_ref,
            detail=detail[:400],
        )
        with self.lock:
            self.rows.append(row)
            if kind in ("failed", "refused"):
                self.failures += 1
                self.consecutive_failures += 1
                sc = self.entry.stop_conditions
                if (sc.max_failures and self.failures >= sc.max_failures) or (
                    sc.max_consecutive_failures
                    and self.consecutive_failures >= sc.max_consecutive_failures
                ):
                    self.stop.set()
                    self.notes.append(f"stopped:stop-condition:{reason}")
        logger.info(
            "acquisition.exclude entry=%s card=%s@%s kind=%s reason=%s",
            self.entry.entry_id,
            self.entry.source_card_id,
            self.entry.source_card_version,
            kind,
            reason.split(":", maxsplit=1)[0],
        )

    def landed_ok(self, record: dict[str, Any]) -> None:
        with self.lock:
            self.landed.append(record)
            self.consecutive_failures = 0
        self.checkpoint.record(
            self.entry.entry_id,
            record,
            self.plan_meter.snapshot(),
            self.meter.snapshot(),
            self.options.now(),
        )


def _redact_meta(exc: UrlRefused) -> str:
    return ",".join(
        f"{k}={v}"
        for k, v in sorted(exc.meta.items())
        if k
        in (
            "host",
            "status",
            "range",
            "hop",
            "cap",
            "reason",
            "max",
            "encoding",
            "mediaType",
            "declared",
            "envVar",
            "scheme",
            "method",
            "phase",
        )
    )


def _derived_policy(
    policy: NetworkPolicy, extra_prefixes: tuple[str, ...], extra_types: tuple[str, ...], cap: int
) -> NetworkPolicy:
    return NetworkPolicy(
        allowed_hosts=policy.allowed_hosts,
        allowed_path_prefixes=tuple(
            dict.fromkeys((*policy.allowed_path_prefixes, *extra_prefixes))
        ),
        allowed_content_types=tuple(dict.fromkeys((*policy.allowed_content_types, *extra_types))),
        allowed_schemes=policy.allowed_schemes,
        allowed_methods=("GET",),
        max_redirects=policy.max_redirects,
        max_object_bytes=cap,
        connect_timeout_seconds=policy.connect_timeout_seconds,
        read_timeout_seconds=policy.read_timeout_seconds,
        total_timeout_seconds=policy.total_timeout_seconds,
        user_agent=policy.user_agent,
        auth=None,  # sidecars / robots / terms never carry the credential
        fixture_overrides=policy.fixture_overrides,
    )


class _BudgetExhausted(RuntimeError):
    """The byte / spend reservation for a fetch could not be granted, or the
    body outgrew a grant that was already smaller than the object cap: a
    REFUSAL (``budget-exceeded:<dimension>``), never a transient failure —
    the entry stops before its next request."""

    def __init__(self, dimension: str, detail: str, requested: bool = True) -> None:
        super().__init__(f"budget-exceeded:{dimension}:{detail}")
        self.dimension = dimension
        self.detail = detail
        #: False when NO request was sent (the first attempt got no grant).
        self.requested = requested


def _release_unrequested(ctx: _EntryContext, exc: _BudgetExhausted, documents: int = 0) -> None:
    if not exc.requested:
        for meter in (ctx.meter, ctx.plan_meter):
            meter.release_unrequested(documents)


def _reserve_bytes(ctx: _EntryContext, requested: int) -> int:
    """One atomic grant from BOTH meters (entry first, then plan): the grant
    is the hard cap of the fetch and is taken before any byte crosses the
    wire, so concurrent workers share what remains."""
    granted = ctx.meter.reserve_bytes(requested)
    if granted <= 0:
        return 0
    plan_granted = ctx.plan_meter.reserve_bytes(granted)
    if plan_granted < granted:
        ctx.meter.settle_bytes(granted, plan_granted)
    return plan_granted


def _settle_bytes(ctx: _EntryContext, reserved: int, used: int) -> None:
    ctx.meter.settle_bytes(reserved, used)
    ctx.plan_meter.settle_bytes(reserved, used)


def _fetch_with_retries(
    ctx: _EntryContext,
    fetcher: SafeFetcher,
    request: FetchRequest,
    dest: Path,
    requested_cap: int,
) -> FetchOutcome:
    """Bounded retries for TRANSIENT refusals only; the staged file never
    survives a failed attempt. EVERY attempt runs under its own byte / spend
    reservation: granted before the request (``_BudgetExhausted`` when
    nothing is left, or when the body outgrows a grant smaller than
    ``requested_cap``), settled afterwards to the bytes the attempt accepted
    — a refused or retried stream is charged exactly what it pulled.
    Returns the FetchOutcome (attempts + history set)."""
    history: list[dict[str, Any]] = []
    attempts = 0
    max_retries = ctx.entry.budgets.max_retries
    while True:
        attempts += 1
        cap = _reserve_bytes(ctx, requested_cap)
        if cap <= 0:
            raise _BudgetExhausted("bytes", "0-remaining", requested=attempts > 1)
        dest.parent.mkdir(parents=True, exist_ok=True)
        try:
            with dest.open("wb") as sink:
                outcome = fetcher.fetch(request, sink, ctx.options.cancel, cap)
        except UrlRefused as exc:
            dest.unlink(missing_ok=True)
            _settle_bytes(ctx, cap, exc.transferred)
            if exc.code == "body_too_large" and cap < requested_cap:
                raise _BudgetExhausted("bytes", f"grant={cap}") from None
            if not exc.retryable or attempts > max_retries or ctx.cancelled():
                raise
            history.append(
                {
                    "attempt": attempts,
                    "code": exc.code,
                    "atUtc": ctx.options.now(),
                    "bytesTransferred": exc.transferred,
                }
            )
            delay = float(
                exc.meta.get("retryAfterSeconds") or 0.0
            ) or ctx.options.retry_base_delay_seconds * (2 ** (attempts - 1))
            ctx.options.sleep(delay)
        else:
            _settle_bytes(ctx, cap, outcome.byte_size)
            outcome.attempts = attempts
            outcome.retry_history = history
            return outcome


def _robots_for(
    ctx: _EntryContext, target_url: str
) -> tuple[robotparser.RobotFileParser | None, str | None, str]:
    """(parser|None, live sha256|None, status) for the URL's host — ONE fetch
    per host even under concurrency (the fetch is serialized per entry).
    status: allow-all-absent | parsed | unavailable"""
    parts = urlsplit(target_url)
    host = parts.netloc.lower()
    with ctx.robots_lock:
        cached = ctx.robots.get(host)
        if cached is not None:
            return cached
        result = _fetch_robots(ctx, parts.scheme, parts.netloc, host)
        ctx.robots[host] = result
        return result


def _fetch_robots(
    ctx: _EntryContext, scheme: str, netloc: str, host: str
) -> tuple[robotparser.RobotFileParser | None, str | None, str]:
    policy = _derived_policy(ctx.policy, ("/robots.txt",), ("text/plain",), _ROBOTS_MAX_BYTES)
    fetcher = SafeFetcher(policy, ctx.options.connection_factory, ctx.options.clock)
    url = urlunsplit((scheme, netloc, "/robots.txt", "", ""))
    dest = ctx.staging / f"robots-{hashlib.sha256(host.encode()).hexdigest()[:12]}.txt"
    result: tuple[robotparser.RobotFileParser | None, str | None, str]
    issue = ctx.meter.reserve_request() or ctx.plan_meter.reserve_request()
    if issue:
        result = (None, None, f"unavailable:{issue}")
    else:
        ctx.limiter.acquire()
        try:
            outcome = _fetch_with_retries(ctx, fetcher, FetchRequest(url), dest, _ROBOTS_MAX_BYTES)
        except _BudgetExhausted as exc:
            _release_unrequested(ctx, exc)
            result = (None, None, f"unavailable:budget-exceeded:{exc.dimension}")
        except UrlRefused as exc:
            if exc.code == "http_status" and exc.meta.get("status") in (404, 410):
                result = (None, None, "allow-all-absent")
            else:
                result = (None, None, f"unavailable:{exc.code}")
        else:
            parser = robotparser.RobotFileParser()
            parser.parse(dest.read_text(encoding="utf-8", errors="replace").splitlines())
            result = (parser, outcome.sha256, "parsed")
        finally:
            dest.unlink(missing_ok=True)
    return result


def _verify_ed25519(path: Path, public_key_hex: str, signature_hex: str) -> str:
    """verified | mismatch | unavailable — unavailable is a BLOCKER upstream."""
    try:
        from cryptography.exceptions import InvalidSignature
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
    except ImportError:
        return "unavailable"
    try:
        key = Ed25519PublicKey.from_public_bytes(bytes.fromhex(public_key_hex))
        key.verify(bytes.fromhex(signature_hex), path.read_bytes())
    except (InvalidSignature, ValueError):
        return "mismatch"
    return "verified"


def _sidecar_hex(text: str) -> str | None:
    for token in text.replace("\n", " ").split():
        cleaned = token.strip().lower().removeprefix("sha256:")
        if len(cleaned) == 64 and all(c in "0123456789abcdef" for c in cleaned):
            return cleaned
    return None


def _acquire_object(
    ctx: _EntryContext, spec: RequestSpec
) -> tuple[dict[str, Any] | None, RequestSpec | None]:
    """One object end to end. Returns (record|None, next request|None — an
    API connector's continuation, known only once the page was parsed).

    Last line of defence for the OBJECT: whatever a crafted upstream file, a
    parser or a store fault makes the pipeline raise becomes a ``failed``
    exclusion row carrying the exception TYPE only (a message could quote
    payload or URL fragments), so the run still reaches its receipt and
    ledger instead of dying after objects were already landed."""
    try:
        return _acquire_object_guarded(ctx, spec)
    except Exception as exc:
        ctx.exclude("failed", f"object-processing-error:{type(exc).__name__}", spec.object_ref)
        logger.warning(
            "acquisition.object-error entry=%s ref=%s type=%s",
            ctx.entry.entry_id,
            spec.object_ref,
            type(exc).__name__,
        )
        return None, None


def _page_index(spec: RequestSpec) -> int:
    try:
        return int(spec.parser_hints.get("pageIndex", 0))
    except (TypeError, ValueError):
        return 0


def _resume_object(
    ctx: _EntryContext, spec: RequestSpec, previous: Mapping[str, Any]
) -> tuple[dict[str, Any] | None, RequestSpec | None] | None:
    """A checkpointed object that is still in the zone is taken from there,
    never re-fetched and never re-charged (the entry meter was restored from
    the checkpoint). An API page is READ BACK — its key is content-addressed,
    so the bytes are verified on read — and parsed again, so the cursor
    chain continues exactly where the interrupted run stopped instead of
    ending at the first resumed page. Returns ``None`` when the object must
    be fetched again (missing or unreadable in the zone)."""
    ref = spec.object_ref
    key = str(previous.get("objectKey", ""))
    if not key or not ctx.zone.store.exists(key):
        ctx.notes.append(f"checkpoint-object-missing-in-zone:{ref}")
        return None
    next_spec: RequestSpec | None = None
    if ctx.entry.connector_kind == "api_json":
        try:
            payload = ctx.zone.store.get(key)
        except (ObjectCorrupt, OSError, ValueError):
            ctx.notes.append(f"checkpoint-object-unreadable-in-zone:{ref}")
            return None
        try:
            next_spec, _items = ctx.connector.follow_up(
                ctx.entry.connector_config, spec, payload, _page_index(spec)
            )
        except ValueError as exc:
            ctx.exclude("failed", f"parser:{exc}", ref)
            return None, None
    record: dict[str, Any] = {**previous, "resumed": True}
    with ctx.lock:
        ctx.landed.append(record)
    return record, next_spec


def _acquire_object_guarded(
    ctx: _EntryContext, spec: RequestSpec
) -> tuple[dict[str, Any] | None, RequestSpec | None]:
    entry = ctx.entry
    ref = spec.object_ref
    if ctx.cancelled():
        ctx.exclude("cancelled", "cancelled-before-request", ref)
        return None, None
    if ctx.stop.is_set():
        ctx.exclude("refused", "stopped:stop-condition", ref)
        return None, None
    previous = ctx.checkpoint.landed(entry.entry_id).get(ref)
    if previous is not None and ctx.checkpoint.resumed:
        resumed = _resume_object(ctx, spec, previous)
        if resumed is not None:
            return resumed
    # -- budgets BEFORE the request (requests; documents for bulk objects) --
    for meter in (ctx.meter, ctx.plan_meter):
        issue = meter.reserve_request()
        if issue:
            ctx.exclude("refused", issue, ref)
            ctx.stop.set()
            return None, None
    if entry.connector_kind == "http_bulk":
        for meter in (ctx.meter, ctx.plan_meter):
            issue = meter.add_documents(1)
            if issue:
                ctx.exclude("refused", issue, ref)
                ctx.stop.set()
                return None, None
    # -- robots (documented crawl terms), live -----------------------------
    parser, robots_sha, robots_status = _robots_for(ctx, spec.url)
    if robots_status.startswith("unavailable:budget-exceeded"):
        ctx.exclude("refused", robots_status.split(":", 1)[1], ref)
        ctx.stop.set()
        return None, None
    if robots_status.startswith("unavailable"):
        ctx.exclude("failed", f"robots-unavailable:{robots_status.split(':', 1)[1]}", ref)
        return None, None
    if parser is not None and not parser.can_fetch(ctx.policy.user_agent, spec.url):
        ctx.exclude("refused", "robots-disallows-live", ref)
        return None, None
    if entry.robots_snapshot_sha256 and robots_sha and robots_sha != entry.robots_snapshot_sha256:
        if entry.stop_conditions.stop_on_terms_change:
            ctx.exclude("refused", "terms-changed:robots-snapshot-sha256", ref)
            ctx.stop.set()
            return None, None
        ctx.notes.append("terms-changed:robots-snapshot-sha256:recorded")
    # -- fetch (streamed, hashed, capped by the byte / spend reservation) --
    dest = ctx.staging / f"{hashlib.sha256(ref.encode()).hexdigest()[:16]}.part"
    ctx.limiter.acquire()
    request = FetchRequest(
        url=spec.url, method=spec.method, body=spec.body, body_content_type=spec.body_content_type
    )
    next_spec: RequestSpec | None = None
    items = 1 if entry.connector_kind == "http_bulk" else 0
    try:
        try:
            outcome = _fetch_with_retries(
                ctx, ctx.fetcher, request, dest, entry.budgets.max_object_bytes
            )
        except _BudgetExhausted as exc:
            _release_unrequested(ctx, exc, documents=items)
            ctx.exclude("refused", f"budget-exceeded:{exc.dimension}", ref, exc.detail)
            ctx.stop.set()
            return None, None
        except UrlRefused as exc:
            if exc.code == "cancelled":
                ctx.exclude("cancelled", "cancelled-mid-stream", ref, _redact_meta(exc))
            else:
                ctx.exclude("failed", f"fetch:{exc.code}", ref, _redact_meta(exc))
            return None, None
        # -- declared checksum / sidecar / signature ---------------------------
        checksum: dict[str, Any] = {"method": "none", "status": "not-declared"}
        if spec.expected_sha256:
            checksum = {
                "method": "plan",
                "status": "verified"
                if outcome.sha256 == spec.expected_sha256.lower()
                else "mismatch",
            }
        elif spec.checksum_url:
            side_policy = _derived_policy(
                ctx.policy, (), ("text/plain", "application/octet-stream"), _SIDECAR_MAX_BYTES
            )
            side_fetcher = SafeFetcher(
                side_policy, ctx.options.connection_factory, ctx.options.clock
            )
            side_dest = ctx.staging / f"{dest.name}.sha256"
            issue = ctx.meter.reserve_request() or ctx.plan_meter.reserve_request()
            if issue:
                ctx.exclude("refused", issue, ref)
                return None, None
            ctx.limiter.acquire()
            try:
                _fetch_with_retries(
                    ctx,
                    side_fetcher,
                    FetchRequest(spec.checksum_url),
                    side_dest,
                    _SIDECAR_MAX_BYTES,
                )
                declared = _sidecar_hex(side_dest.read_text(encoding="utf-8", errors="replace"))
            except _BudgetExhausted as exc:
                _release_unrequested(ctx, exc)
                ctx.exclude("refused", f"budget-exceeded:{exc.dimension}", ref, exc.detail)
                ctx.stop.set()
                return None, None
            except UrlRefused as exc:
                ctx.exclude("failed", f"checksum-sidecar:{exc.code}", ref, _redact_meta(exc))
                return None, None
            finally:
                side_dest.unlink(missing_ok=True)
            if declared is None:
                checksum = {"method": "sidecar", "status": "unparseable"}
            else:
                checksum = {
                    "method": "sidecar",
                    "status": "verified" if declared == outcome.sha256 else "mismatch",
                }
        if checksum["status"] in ("mismatch", "unparseable"):
            ctx.exclude("failed", f"checksum-{checksum['status']}:{checksum['method']}", ref)
            if entry.stop_conditions.stop_on_checksum_mismatch:
                ctx.stop.set()
            return None, None
        signature: dict[str, Any] = {"status": "not-declared"}
        if spec.signature is not None:
            sig_hex = spec.signature.get("signatureHex")
            if not sig_hex and spec.signature.get("signatureUrl"):
                sig_policy = _derived_policy(
                    ctx.policy, (), ("text/plain", "application/octet-stream"), _SIDECAR_MAX_BYTES
                )
                sig_fetcher = SafeFetcher(
                    sig_policy, ctx.options.connection_factory, ctx.options.clock
                )
                sig_dest = ctx.staging / f"{dest.name}.sig"
                issue = ctx.meter.reserve_request() or ctx.plan_meter.reserve_request()
                if issue:
                    ctx.exclude("refused", issue, ref)
                    return None, None
                ctx.limiter.acquire()
                try:
                    _fetch_with_retries(
                        ctx,
                        sig_fetcher,
                        FetchRequest(str(spec.signature["signatureUrl"])),
                        sig_dest,
                        _SIDECAR_MAX_BYTES,
                    )
                    sig_hex = (
                        sig_dest.read_text(encoding="utf-8", errors="replace").strip().split()
                        or [""]
                    )[0]
                except _BudgetExhausted as exc:
                    _release_unrequested(ctx, exc)
                    ctx.exclude("refused", f"budget-exceeded:{exc.dimension}", ref, exc.detail)
                    ctx.stop.set()
                    return None, None
                except UrlRefused as exc:
                    ctx.exclude("failed", f"signature-sidecar:{exc.code}", ref, _redact_meta(exc))
                    return None, None
                finally:
                    sig_dest.unlink(missing_ok=True)
            status = _verify_ed25519(
                dest, str(spec.signature.get("publicKeyHex", "")), str(sig_hex or "")
            )
            signature = {"alg": "ed25519", "status": status}
            if status != "verified":
                ctx.exclude("failed", f"signature-{status}", ref)
                ctx.stop.set()
                return None, None
        # -- archive guard -----------------------------------------------------
        issues = inspect_archive(dest, entry.archive_bounds, label=ref)
        if issues:
            ctx.exclude("failed", f"archive-refused:{issues[0]}", ref)
            return None, None
        # -- API page: parsed and document-budgeted BEFORE it lands ------------
        if entry.connector_kind == "api_json":
            try:
                next_spec, items = ctx.connector.follow_up(
                    entry.connector_config, spec, dest.read_bytes(), _page_index(spec)
                )
            except ValueError as exc:
                ctx.exclude("failed", f"parser:{exc}", ref)
                return None, None
            for meter in (ctx.meter, ctx.plan_meter):
                issue = meter.add_documents(items)
                if issue:
                    # The page stays OUT of the zone and of the snapshot:
                    # landed material never exceeds the signed document budget.
                    ctx.exclude("refused", issue, ref)
                    ctx.stop.set()
                    return None, None
        # -- land (write-once, content-addressed) ------------------------------
        try:
            key = ctx.zone.put_raw_file(
                entry.source_card_id, entry.source_card_version, dest, outcome.sha256
            )
        except (WriteOnceViolation, ObjectCorrupt, OSError) as exc:
            # Digest-in-key makes a write-once clash unreachable; a corrupt
            # copy or a store fault is a failed object, never a crashed run.
            ctx.exclude("failed", f"landing-zone:{type(exc).__name__}", ref)
            return None, None
    finally:
        # The staged ``.part`` never survives the object, whatever happened.
        dest.unlink(missing_ok=True)
    record: dict[str, Any] = {
        "objectRef": ref,
        "objectKey": key,
        "path": key,
        **outcome.to_dict(),
        "checksumVerification": checksum,
        "signatureVerification": signature,
        "archiveInspection": {
            "guardVersion": ARCHIVE_GUARD_VERSION,
            "bounds": entry.archive_bounds.to_dict(),
        },
        "connectorVersion": ctx.connector.version,
        "parserVersion": getattr(ctx.connector, "parser_version", None),
        "kindHint": spec.kind_hint,
        "declaredLanguage": spec.declared_language,
        "structurallyImportant": spec.structurally_important,
        "parserHints": dict(spec.parser_hints),
        "isCardAsset": spec.is_card_asset,
        "resumed": False,
        "items": items,
    }
    ctx.landed_ok(record)
    logger.info(
        "acquisition.landed entry=%s card=%s@%s sha256=%s bytes=%d status=%d host=%s",
        entry.entry_id,
        entry.source_card_id,
        entry.source_card_version,
        outcome.sha256[:16],
        outcome.byte_size,
        outcome.status,
        urlsplit(outcome.final_url).netloc,
    )
    return record, next_spec


def _run_entry(
    ctx: _EntryContext, zone: LandingZone, keyring: SigningKeyring | None, plan: AcquisitionPlan
) -> dict[str, Any]:
    entry = ctx.entry
    card = ctx.card
    connector = ctx.connector
    config = entry.connector_config
    # -- live terms check (licence page) ---------------------------------
    terms_live: dict[str, Any] = {"checked": False}
    if entry.terms_check is not None:
        policy = _derived_policy(
            ctx.policy, (), ("text/html", "text/plain", "application/pdf"), _TERMS_MAX_BYTES
        )
        fetcher = SafeFetcher(policy, ctx.options.connection_factory, ctx.options.clock)
        dest = ctx.staging / "terms.part"
        issue = ctx.meter.reserve_request() or ctx.plan_meter.reserve_request()
        if issue:
            ctx.exclude("refused", issue)
        else:
            ctx.limiter.acquire()
            try:
                live = _fetch_with_retries(
                    ctx,
                    fetcher,
                    FetchRequest(str(entry.terms_check["url"])),
                    dest,
                    _TERMS_MAX_BYTES,
                )
                expected = str(entry.terms_check["expectedSha256"]).lower()
                terms_live = {
                    "checked": True,
                    "sha256": live.sha256,
                    "expectedSha256": expected,
                    "status": "verified" if live.sha256 == expected else "changed",
                }
                if live.sha256 != expected:
                    ctx.exclude(
                        "refused",
                        "terms-changed:licence-snapshot-sha256",
                        detail=f"live={live.sha256[:16]} expected={expected[:16]}",
                    )
                    if entry.stop_conditions.stop_on_terms_change:
                        ctx.stop.set()
            except _BudgetExhausted as exc:
                _release_unrequested(ctx, exc)
                terms_live = {"checked": True, "status": "unavailable:budget-exceeded"}
                ctx.exclude("refused", f"budget-exceeded:{exc.dimension}", detail=exc.detail)
                ctx.stop.set()
            except UrlRefused as exc:
                terms_live = {"checked": True, "status": f"unavailable:{exc.code}"}
                ctx.exclude("failed", f"terms-check:{exc.code}", detail=_redact_meta(exc))
                ctx.stop.set()
            finally:
                dest.unlink(missing_ok=True)
    # -- requests ---------------------------------------------------------
    planned = 0
    if not ctx.stop.is_set():
        requests = connector.initial_requests(config, card)
        if entry.connector_kind == "api_json":
            # One page at a time: the next request exists only once the landed
            # page was parsed (cursor + item count); a resumed page is read back
            # from the zone, so the chain continues without a request.
            spec: RequestSpec | None = requests[0]
            while spec is not None:
                planned += 1
                _record, spec = _acquire_object(ctx, spec)
        else:
            planned = len(requests)
            workers = max(1, min(entry.budgets.concurrency, len(requests)))
            if workers == 1:
                for spec in requests:
                    _acquire_object(ctx, spec)
            else:
                with ThreadPoolExecutor(max_workers=workers, thread_name_prefix="aivo-acq") as pool:
                    list(pool.map(lambda s: _acquire_object(ctx, s), requests))
    # -- snapshot + divergence ------------------------------------------------
    landed = sorted(ctx.landed, key=lambda r: str(r["objectRef"]))
    # Content-addressed: two requests that returned identical bytes are ONE
    # raw object. The receipt keeps every fetch; the snapshot lists each
    # object once (a duplicate page is noted, never a second key).
    unique_landed: list[dict[str, Any]] = []
    seen_keys: set[str] = set()
    for rec in landed:
        if rec["objectKey"] in seen_keys:
            ctx.notes.append(f"duplicate-content:{rec['objectRef']}")
            continue
        seen_keys.add(str(rec["objectKey"]))
        unique_landed.append(rec)
    divergence: list[str] = []
    evidence = card.get("retrievalEvidence") or {}
    for rec in landed:
        if not rec.get("isCardAsset"):
            continue
        ref = rec["objectRef"]
        if (
            evidence.get("contentSha256")
            and rec["sha256"] != str(evidence["contentSha256"]).lower()
        ):
            divergence.append(f"content-sha256-changed:{ref}")
        if evidence.get("etag") and rec.get("etag") and rec["etag"] != evidence["etag"]:
            divergence.append(f"etag-changed:{ref}")
        if evidence.get("finalUrl") and _canonical(str(evidence["finalUrl"])) != rec.get(
            "finalUrl"
        ):
            divergence.append(f"final-url-changed:{ref}")
        if (
            rec.get("redirectHosts")
            and evidence.get("finalUrl")
            and urlsplit(str(rec["finalUrl"])).netloc
            != urlsplit(str(evidence["finalUrl"])).netloc.lower()
        ):
            divergence.append(f"redirect-host-changed:{ref}")
    snapshot: dict[str, Any] | None = None
    snapshot_id: str | None = None
    review_state: str | None = None
    supersedes: str | None = None
    if landed:
        snapshot_id = snapshot_identity(
            entry.source_card_id,
            entry.source_card_version,
            [str(r["sha256"]) for r in unique_landed],
            entry.licence_snapshot_sha256,
            entry.robots_snapshot_sha256,
        )
        approved = zone.approved_snapshot_ids(
            entry.source_card_id, entry.source_card_version, keyring
        )
        if approved and snapshot_id not in approved:
            divergence.append("differs-from-approved-snapshot:" + ",".join(approved))
            supersedes = approved[-1]
        review_state = "approved" if snapshot_id in approved else "awaiting_review"
        objects = [
            {
                "objectKey": r["objectKey"],
                "path": r["path"],
                "sha256": r["sha256"],
                "mediaType": r["mediaType"],
                "sourceCardId": entry.source_card_id,
                "sourceCardVersion": entry.source_card_version,
                "authorityId": entry.authority_id,
                "authorityVersion": entry.authority_version,
                "declaredLanguage": r.get("declaredLanguage"),
                "kindHint": r.get("kindHint"),
                "parserHints": dict(r.get("parserHints") or {}),
                "structurallyImportant": bool(r.get("structurallyImportant", False)),
                "objectRef": r["objectRef"],
                "byteSize": r["byteSize"],
                "httpStatus": r["httpStatus"],
                "finalUrl": r["finalUrl"],
                "etag": r.get("etag"),
                "lastModified": r.get("lastModified"),
                "retrievedAtUtc": r["retrievedAtUtc"],
            }
            for r in unique_landed
        ]
        snapshot = {
            "snapshotManifestVersion": CC25_SNAPSHOT_MANIFEST_VERSION,
            "rawZoneManifestVersion": RAW_SNAPSHOT_MANIFEST_VERSION,
            "snapshotId": snapshot_id,
            "sourceCardId": entry.source_card_id,
            "sourceCardVersion": entry.source_card_version,
            "sourceCardDigest": entry.source_card_digest,
            "termsSnapshotSha256": entry.licence_snapshot_sha256,
            "robotsSnapshotSha256": entry.robots_snapshot_sha256,
            "purpose": entry.purpose,
            "modelFamilies": list(entry.model_families),
            "authorityId": entry.authority_id,
            "authorityVersion": entry.authority_version,
            "reviewState": review_state,
            "divergence": sorted(set(divergence)),
            "supersedesSnapshotId": supersedes,
            "objects": objects,
            "acquisitionPlanDigest": plan.digest,
            "acquisitionReceiptDigest": None,  # filled after the receipt is signed
            "createdAtUtc": ctx.options.now(),
            "connector": {"kind": connector.kind, "version": connector.version},
            "termsLiveCheck": terms_live,
        }
    # -- entry outcome ------------------------------------------------------
    kinds = [row.kind for row in ctx.rows]
    landed_count = len(landed)
    if ctx.cancelled() and landed_count < planned:
        outcome = "cancelled"
    elif (
        planned
        and landed_count == planned
        and not any(k in ("failed", "refused", "cancelled") for k in kinds)
    ):
        outcome = "landed_review_required" if divergence else "landed"
    elif landed_count:
        outcome = "partial"
    elif "cancelled" in kinds:
        outcome = "cancelled"
    elif "refused" in kinds and "failed" not in kinds:
        outcome = "refused"
    else:
        outcome = "failed"
    return {
        "entryId": entry.entry_id,
        "sourceCardId": entry.source_card_id,
        "sourceCardVersion": entry.source_card_version,
        "sourceCardDigest": entry.source_card_digest,
        "termsSnapshotSha256": entry.licence_snapshot_sha256,
        "robotsSnapshotSha256": entry.robots_snapshot_sha256,
        "purpose": entry.purpose,
        "modelFamilies": list(entry.model_families),
        "connector": {"kind": connector.kind, "version": connector.version},
        "network": ctx.policy.to_dict(),
        "budgets": entry.budgets.to_dict(),
        "budgetsConsumed": ctx.meter.snapshot(),
        "snapshotId": snapshot_id,
        "reviewState": review_state,
        "divergence": sorted(set(divergence)),
        "supersedesSnapshotId": supersedes,
        "termsLiveCheck": terms_live,
        "robots": {
            host: {"status": status, "sha256": sha}
            for host, (_p, sha, status) in sorted(ctx.robots.items())
        },
        "objects": landed,
        "counts": {"planned": planned, "landed": landed_count, "excluded": len(ctx.rows)},
        "exclusions": [row.to_dict() for row in ctx.rows],
        "notes": list(dict.fromkeys(ctx.notes)),
        "outcome": outcome,
        "_snapshot": snapshot,
    }


# ── The run ──────────────────────────────────────────────────────────


def acquire_corpus(
    plan_doc: Mapping[str, Any],
    expected_plan_digest: str | None,
    ledger: SourceCardLedger,
    zone: LandingZone,
    run_dir: str | Path,
    run_id: str | None = None,
    keyring: SigningKeyring | None = None,
    options: RunOptions | None = None,
) -> CorpusAcquisitionRun:
    """Run (or resume) one acquisition under a signed plan. Returns the
    signed receipt, the exclusion ledger and the snapshot manifests; raises
    :class:`CorpusAcquisitionRefused` when nothing may run at all."""
    opts = options or RunOptions()
    run_dir = Path(run_dir)
    run_dir.mkdir(parents=True, exist_ok=True)
    started_at = opts.now()
    from aivo_ml.acquisition.plan_verification import plan_digest as _plan_digest

    digest_now = _plan_digest(plan_doc) if isinstance(plan_doc, Mapping) else "sha256:" + "0" * 64
    # A fresh run id is unpredictable and unique; an explicit run id RESUMES
    # that run (its receipt/ledger attempts are kept side by side, append-only).
    rid = run_id or (
        "acqrun-"
        + hashlib.sha256(
            f"{digest_now}\n{started_at}\n{secrets.token_hex(16)}".encode()
        ).hexdigest()[:16]
    )
    receipt = CorpusAcquisitionReceipt(
        run_id=rid,
        plan_id=str(plan_doc.get("planId", "")) if isinstance(plan_doc, Mapping) else "",
        plan_digest=digest_now,
        started_at=started_at,
        fixture_mode=opts.fixture_mode,
        unsigned_allowed=opts.allow_unsigned,
        acquiring_commit=acquiring_build_sha(),
        container_digest=acquiring_container_digest(),
        landing_zone={k: v for k, v in zone.store.describe().items() if k != "root"},
    )

    def _refuse(issues: list[str]) -> CorpusAcquisitionRefused:
        receipt.outcome = "failed"
        receipt.issues = issues
        receipt.finished_at = opts.now()
        _sign_or_note(receipt, opts, keyring)
        write_corpus_receipt(run_dir / "receipt.json", receipt)
        return CorpusAcquisitionRefused(issues, receipt)

    # ── 0. Plan + store gates BEFORE any network request ──────────────
    issues = verify_plan(plan_doc, expected_plan_digest, started_at, keyring)
    if is_production_like():
        # Test relaxations never run where the environment says production /
        # staging — the same posture as the fixture network seam.
        if opts.fixture_mode:
            issues.append(
                "fixture-mode-forbidden-in-production-like-environment: the non-authoritative "
                "local store is a test double; open the authoritative store (s3)"
            )
        if opts.allow_unsigned:
            issues.append("unsigned-output-forbidden-in-production-like-environment")
        if opts.fixture_overrides is not None:
            issues.append("fixture-overrides-forbidden-in-production-like-environment")
    if not receipt.landing_zone.get("authoritative") and not opts.fixture_mode:
        issues.append(
            "landing-zone-not-authoritative: the local store is a test double; open the "
            "authoritative store (s3) or pass fixture_mode (recorded on the receipt)"
        )
    if issues:
        raise _refuse(issues)
    plan = AcquisitionPlan.from_document(plan_doc)
    try:
        checkpoint = Checkpoint.load_or_create(
            run_dir / "checkpoint.json", rid, plan.digest, started_at
        )
    except (ValueError, json.JSONDecodeError) as exc:
        raise _refuse([f"checkpoint:{exc}"]) from None
    receipt.resumed = checkpoint.resumed
    plan_meter = BudgetMeter(
        plan.budgets.max_total_bytes,
        plan.budgets.max_total_documents,
        plan.budgets.max_total_requests,
        plan.budgets.spend_max_units,
        plan.budgets.spend_units_per_request,
        plan.budgets.spend_units_per_mebibyte,
        consumed=checkpoint.data.get("consumed") if checkpoint.resumed else None,
    )
    receipt.budgets_planned = plan.budgets.to_dict()
    staging_root = run_dir / "staging"
    exclusions: list[ExclusionRow] = []
    snapshots: dict[str, dict[str, Any]] = {}
    entry_docs: list[dict[str, Any]] = []
    now = opts.now()

    # ── 1..5. Entries ──────────────────────────────────────────────────
    for entry in plan.entries:
        if opts.cancel is not None and opts.cancel.is_set():
            exclusions.append(
                ExclusionRow(
                    rid,
                    entry.entry_id,
                    entry.source_card_id,
                    entry.source_card_version,
                    "cancelled",
                    "cancelled-before-entry",
                    opts.now(),
                )
            )
            entry_docs.append(_skipped_entry_doc(entry, "cancelled", exclusions[-1]))
            continue
        blockers, card = entry_card_blockers(entry, ledger, now)
        if zone.tombstones(entry.source_card_id, entry.source_card_version):
            blockers.append(f"tombstoned:{entry.source_card_id}@{entry.source_card_version}")
        if blockers:
            row = ExclusionRow(
                rid,
                entry.entry_id,
                entry.source_card_id,
                entry.source_card_version,
                "refused",
                "source-card-gate:" + blockers[0],
                opts.now(),
                detail="; ".join(blockers)[:400],
            )
            exclusions.append(row)
            entry_docs.append(_skipped_entry_doc(entry, "refused", row, blockers))
            logger.info(
                "acquisition.refused entry=%s card=%s@%s blockers=%d first=%s",
                entry.entry_id,
                entry.source_card_id,
                entry.source_card_version,
                len(blockers),
                blockers[0].split(":")[0],
            )
            continue
        assert card is not None
        for excluded in entry.expected_exclusions:
            exclusions.append(
                ExclusionRow(
                    rid,
                    entry.entry_id,
                    entry.source_card_id,
                    entry.source_card_version,
                    "excluded",
                    f"expected-exclusion:{excluded}",
                    opts.now(),
                    detail="descendant excluded by id in the signed plan",
                )
            )
        try:
            policy = entry.network_policy(opts.fixture_overrides)
            fetcher = SafeFetcher(policy, opts.connection_factory, opts.clock)
        except (UrlRefused, ValueError) as exc:
            row = ExclusionRow(
                rid,
                entry.entry_id,
                entry.source_card_id,
                entry.source_card_version,
                "refused",
                f"network-policy:{getattr(exc, 'code', 'invalid')}",
                opts.now(),
            )
            exclusions.append(row)
            entry_docs.append(_skipped_entry_doc(entry, "refused", row))
            continue
        ctx = _EntryContext(
            entry=entry,
            card=card,
            connector=connector_for(entry.connector_kind),
            policy=policy,
            fetcher=fetcher,
            limiter=RateLimiter(entry.budgets.rate_limit_per_minute, opts.clock, opts.sleep),
            meter=BudgetMeter(
                entry.budgets.max_bytes,
                entry.budgets.max_documents,
                entry.budgets.max_requests,
                consumed=checkpoint.entry_consumed(entry.entry_id) if checkpoint.resumed else None,
            ),
            plan_meter=plan_meter,
            staging=staging_root / entry.entry_id,
            options=opts,
            checkpoint=checkpoint,
            run_id=rid,
            zone=zone,
        )
        ctx.staging.mkdir(parents=True, exist_ok=True)
        try:
            doc = _run_entry(ctx, zone, keyring, plan)
        except Exception as exc:
            # Last line of defence for the ENTRY (connector, snapshot assembly,
            # store): a failed row with the exception TYPE, never a crash
            # without receipt. Objects already landed stay in the checkpoint
            # and the zone; the entry is `failed`, the run at most `partial`.
            ctx.exclude("failed", f"entry-processing-error:{type(exc).__name__}")
            logger.warning(
                "acquisition.entry-error entry=%s type=%s", entry.entry_id, type(exc).__name__
            )
            doc = _errored_entry_doc(ctx)
        finally:
            shutil.rmtree(ctx.staging, ignore_errors=True)
            checkpoint.finish_entry(
                entry.entry_id, plan_meter.snapshot(), ctx.meter.snapshot(), opts.now()
            )
        snapshot = doc.pop("_snapshot")
        if snapshot is not None:
            snapshots[entry.entry_id] = snapshot
        exclusions.extend(ctx.rows)
        entry_docs.append(doc)

    # ── 6. Receipt + ledger + snapshots ────────────────────────────────
    cancelled = bool(opts.cancel is not None and opts.cancel.is_set())
    receipt.entries = entry_docs
    receipt.cancelled = cancelled
    receipt.budgets_consumed = plan_meter.snapshot()
    lines = ledger_lines(exclusions)
    receipt.exclusion_ledger_sha256 = ledger_sha256(lines)
    receipt.exclusion_count = len(exclusions)
    receipt.outcome = receipt.derived_outcome()
    receipt.finished_at = opts.now()
    checkpoint.finish(plan_meter.snapshot(), cancelled, receipt.finished_at)
    receipt.checkpoint_sha256 = checkpoint.sha256()
    if any(
        len(zone.approved_snapshot_ids(e.source_card_id, e.source_card_version, keyring))
        for e in plan.entries
    ) and any(s.get("reviewState") == "approved" for s in snapshots.values()):
        receipt.notes.append("idempotent-reacquisition-of-approved-snapshot")
    _sign_or_note(receipt, opts, keyring)
    receipt_path = write_corpus_receipt(run_dir / "receipt.json", receipt)
    ledger_path = run_dir / "exclusions.jsonl"
    ledger_path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")
    receipt_digest = receipt.digest()
    snapshot_dir = run_dir / "snapshots"
    for entry_id, snapshot in snapshots.items():
        snapshot["acquisitionReceiptDigest"] = receipt_digest
        zone.write_snapshot(snapshot)
        snapshot_dir.mkdir(parents=True, exist_ok=True)
        (snapshot_dir / f"{entry_id}.json").write_text(
            json.dumps(snapshot, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
    zone.write_receipt(rid, receipt.to_dict())
    zone.write_ledger(rid, lines)
    shutil.rmtree(staging_root, ignore_errors=True)
    logger.info(
        "acquisition.run run=%s outcome=%s entries=%d exclusions=%d",
        rid,
        receipt.outcome,
        len(entry_docs),
        len(exclusions),
    )
    return CorpusAcquisitionRun(receipt, exclusions, snapshots, run_dir, receipt_path, ledger_path)


def _sign_or_note(
    receipt: CorpusAcquisitionReceipt, opts: RunOptions, keyring: SigningKeyring | None
) -> None:
    try:
        receipt.sign(opts.signer, keyring)
    except SigningRequired:
        if not opts.allow_unsigned:
            receipt.signature = None
            receipt.outcome = "failed" if receipt.outcome == "failed" else receipt.outcome
            receipt.issues = [
                *receipt.issues,
                "signing-unavailable: no AIVO_TRAINING_RECEIPT_KEY_V<N> configured and unsigned output was not permitted",
            ]
            if receipt.outcome == "completed":
                # A completed run that cannot be signed is not a completed run.
                receipt.outcome = "partial"
                receipt.notes.append("outcome-downgraded:unsigned")
            return
        receipt.notes.append("unsigned-output-allowed-by-caller")


def _errored_entry_doc(ctx: _EntryContext) -> dict[str, Any]:
    """The entry document of an entry whose processing raised: what DID land
    (honestly, from the context), every exclusion row, outcome ``failed``."""
    entry = ctx.entry
    landed = sorted(ctx.landed, key=lambda r: str(r["objectRef"]))
    return {
        "entryId": entry.entry_id,
        "sourceCardId": entry.source_card_id,
        "sourceCardVersion": entry.source_card_version,
        "sourceCardDigest": entry.source_card_digest,
        "termsSnapshotSha256": entry.licence_snapshot_sha256,
        "robotsSnapshotSha256": entry.robots_snapshot_sha256,
        "purpose": entry.purpose,
        "modelFamilies": list(entry.model_families),
        "connector": {"kind": ctx.connector.kind, "version": ctx.connector.version},
        "network": ctx.policy.to_dict(),
        "budgets": entry.budgets.to_dict(),
        "budgetsConsumed": ctx.meter.snapshot(),
        "snapshotId": None,
        "reviewState": None,
        "divergence": [],
        "supersedesSnapshotId": None,
        "termsLiveCheck": {"checked": False},
        "robots": {
            host: {"status": status, "sha256": sha}
            for host, (_p, sha, status) in sorted(ctx.robots.items())
        },
        "objects": landed,
        "counts": {"planned": len(landed), "landed": len(landed), "excluded": len(ctx.rows)},
        "exclusions": [row.to_dict() for row in ctx.rows],
        "notes": list(dict.fromkeys(ctx.notes)),
        "outcome": "failed",
        "_snapshot": None,
    }


def _skipped_entry_doc(
    entry: PlanEntry, outcome: str, row: ExclusionRow, blockers: list[str] | None = None
) -> dict[str, Any]:
    return {
        "entryId": entry.entry_id,
        "sourceCardId": entry.source_card_id,
        "sourceCardVersion": entry.source_card_version,
        "sourceCardDigest": entry.source_card_digest,
        "termsSnapshotSha256": entry.licence_snapshot_sha256,
        "robotsSnapshotSha256": entry.robots_snapshot_sha256,
        "purpose": entry.purpose,
        "modelFamilies": list(entry.model_families),
        "connector": {"kind": entry.connector_kind, "version": entry.connector_version},
        "budgets": entry.budgets.to_dict(),
        "budgetsConsumed": {"bytes": 0, "documents": 0, "requests": 0, "spendUnits": 0.0},
        "snapshotId": None,
        "reviewState": None,
        "divergence": [],
        "supersedesSnapshotId": None,
        "blockers": list(blockers or []),
        "objects": [],
        "counts": {"planned": 0, "landed": 0, "excluded": 1},
        "exclusions": [row.to_dict()],
        "notes": [],
        "outcome": outcome,
    }
