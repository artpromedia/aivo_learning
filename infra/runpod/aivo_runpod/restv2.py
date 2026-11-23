"""RunPod REST v2 transport (C01).

The provider adapter the lifecycle / reconciler drive against the CURRENT
RunPod control plane (REST v2 — v1 retires 2026-11-15). Everything that
can drift with the provider's schema lives in ``restv2_schema.json`` (the
pinned contract): base URL, auth header, paths, success/not-found status
codes, list envelope keys, pagination parameter names, the problem+json
error envelope, retry policy, and the FIELD MAPS that turn v2's nested
request/response shapes into the flat records the rest of ``aivo_runpod``
consumes. A schema correction is a JSON edit plus a contract-test update,
not a rewrite.

Discipline, enforced here rather than in prose:

  * the API key is read from ``AIVO_RUNPOD_API_KEY`` at CALL time, never
    stored on the instance, never logged, never part of an error message;
  * every record that leaves this module is scrubbed of credential-shaped
    material and every secret-NAMED env value is redacted — a
    ``{{ RUNPOD_SECRET_name }}`` reference is kept verbatim (it is a name,
    not a value);
  * bounded retries (max 3, exponential backoff) on a connection that was
    never established (every method: nothing was sent — surfaced as
    :class:`RunPodNotSent` once exhausted); on a 429/5xx STATUS only for
    safe reads and for CONVERGENT writes (stop/start/terminate/delete —
    ``writeSafety: convergent`` in the contract: a duplicate cannot allocate
    anything); on a timeout/reset after the request may have been sent ONLY
    for safe reads — a write that times out (convergent or not) is raised
    at once as :class:`RunPodResponseLost` and its caller decides (a stop /
    delete is re-sent on the owner's next pass, never inside the call; see
    ``_handle_lost``). A create is
    ``writeSafety: not-idempotent`` and the provider documents no
    idempotency key for it (``providerIdempotency`` in the contract), so
    the transport NEVER re-sends it (P09 / F7 probe (a): a 503 used to
    produce a second POST). A 408/429/5xx answering a create, or a 2xx
    without a readable Pod record, raises :class:`RunPodCreateAmbiguous`;
    a lost response raises :class:`RunPodResponseLost`; both are
    POTENTIALLY APPLIED and the caller reconciles by the intent's name +
    tag first (:mod:`aivo_runpod.operations`). Only the statuses the
    contract lists in ``definitiveRefusalStatuses`` are a refusal;
  * pagination follows ``pagination.nextCursor`` (or ``next``) until
    exhausted, with a page cap and a repeated-cursor guard;
  * ``start_pod`` exists because RunPod has it; a DRAIN must never call it
    (the pre-C04 SDK client mapped drain to resume — that bug is why the
    method is explicit and separate here).

Stdlib only (``urllib``); the ``runpod`` SDK is not used.
"""

from __future__ import annotations

import json
import os
import re
import socket
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import UTC, datetime
from http.client import HTTPException
from pathlib import Path
from typing import Any

from aivo_runpod.client import (
    RUNPOD_API_KEY_ENV,
    RunPodCreateAmbiguous,
    RunPodNotSent,
    RunPodProviderError,
    RunPodResponseLost,
    RunPodUnavailable,
    normalize_pod_record,
)
from aivo_runpod.config import is_known_secret_name

CONTRACT_PATH = Path(__file__).with_name("restv2_schema.json")
REST_BASE_ENV = "AIVO_RUNPOD_REST_BASE"
REDACTED = "«redacted»"

#: Credential-shaped material (copied from client.scrub / redact, kept local
#: so this module's redaction never depends on another module's regex).
_CREDENTIAL_RE = re.compile(
    r"rpa_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|hf_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{16,}"
    r"|-----BEGIN[A-Z ]*PRIVATE KEY-----|(?i:bearer\s+[A-Za-z0-9._\-]{8,})"
)
_SECRET_REF_RE = re.compile(r"^\{\{\s*RUNPOD_SECRET_[A-Z0-9_]+\s*\}\}$")
_SECRET_NAMED_ENV_RE = re.compile(
    r"(_KEY|_SECRET|_TOKEN|PASSWORD|PASSWD|CREDENTIAL)(_V\d+)?$", re.I
)
#: Secret-NAMED env entries whose values are committed template content.
_BENIGN_SECRET_NAMED_ENV = frozenset({"AIVO_IDEMPOTENCY_KEY", "AIVO_MODEL_SNAPSHOT_OBJECT_KEY"})
_LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})
_PATH_TOKEN_RE = re.compile(r"([^.\[\]]+)(?:\[(\d+)\])?")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def load_contract(path: Path | str = CONTRACT_PATH) -> dict[str, Any]:
    """The pinned contract document (validated for the keys the transport needs)."""
    doc = json.loads(Path(path).read_text(encoding="utf-8"))
    for key in (
        "baseUrl",
        "auth",
        "operations",
        "createRequest",
        "podRecord",
        "retry",
        "pagination",
    ):
        if key not in doc:
            raise ValueError(f"restv2-contract-missing:{key}")
    return doc


# ── errors ────────────────────────────────────────────────────────────
#
# ONE exception hierarchy, defined in ``aivo_runpod.client``:
#   * ``RunPodUnavailable``   — no key / never sent / retries exhausted;
#   * ``RunPodProviderError`` — the provider answered 4xx/5xx (status, code,
#                               request id kept; message truncated + scrubbed);
#   * ``RunPodResponseLost``  — a mutating request may have been applied but
#                               no response was read; reconcile before retry.
#   * ``RunPodCreateAmbiguous`` — a create ANSWERED with a status that does
#                               not prove non-application (408/429/5xx, or a
#                               2xx without a Pod record); reconcile first.
#   * ``RunPodNotSent``       — provably never sent (no key / refused / DNS).


class _LookupBudgetExceeded(RunPodNotSent):
    """The bounded read before a create ran out of time; the create's POST
    was never sent (so the create call stays inside createCallMaxSeconds)."""


def _lost(operation: str, method: str, path: str, cause: str) -> RunPodResponseLost:
    return RunPodResponseLost(
        f"{operation}: {method} {path}: response lost ({cause}); the request body may have "
        "been applied — reconcile by idempotency key (list_pods/get_pod) before retrying"
    )


# ── scrubbing ─────────────────────────────────────────────────────────


def scrub_text(text: str) -> str:
    return _CREDENTIAL_RE.sub(REDACTED, text)


def scrub(record: Any) -> Any:
    """Remove credential-shaped strings from anything we return/persist."""
    if isinstance(record, str):
        return scrub_text(record)
    if isinstance(record, dict):
        return {k: scrub(v) for k, v in record.items()}
    if isinstance(record, list):
        return [scrub(v) for v in record]
    return record


def is_secret_reference(value: Any) -> bool:
    return isinstance(value, str) and bool(_SECRET_REF_RE.match(value.strip()))


def scrub_env(env: Any) -> dict[str, str]:
    """A Pod's env with NAMES intact and VALUES made safe: secret references
    are kept verbatim, secret-named values are redacted, credential-shaped
    substrings are scrubbed everywhere else."""
    if not isinstance(env, dict):
        return {}
    out: dict[str, str] = {}
    for raw_key, raw_value in env.items():
        key = str(raw_key)
        value = "" if raw_value is None else str(raw_value)
        if is_secret_reference(value):
            out[key] = value.strip()
        elif (
            value
            and key not in _BENIGN_SECRET_NAMED_ENV
            and (is_known_secret_name(key) or _SECRET_NAMED_ENV_RE.search(key))
        ):
            out[key] = REDACTED
        else:
            out[key] = scrub_text(value)
    return out


# ── dotted-path helpers (table-driven field maps) ─────────────────────


def get_path(record: Any, path: str) -> Any:
    """``mounts.network[0].volumeId`` → the value, or None when absent."""
    node = record
    for match in _PATH_TOKEN_RE.finditer(path):
        key, index = match.group(1), match.group(2)
        if not isinstance(node, dict) or key not in node:
            return None
        node = node[key]
        if index is not None:
            idx = int(index)
            if not isinstance(node, list) or idx >= len(node):
                return None
            node = node[idx]
    return node


def set_path(body: dict[str, Any], path: str, value: Any) -> None:
    """Create the nested containers ``mounts.network[0].volumeId`` names."""
    tokens = list(_PATH_TOKEN_RE.finditer(path))
    node: Any = body
    for i, match in enumerate(tokens):
        key, index = match.group(1), match.group(2)
        last = i == len(tokens) - 1
        if index is None:
            if last:
                node[key] = value
                return
            node = node.setdefault(key, {})
            continue
        idx = int(index)
        items = node.setdefault(key, [])
        while len(items) <= idx:
            items.append({})
        if last:
            items[idx] = value
            return
        node = items[idx]


# ── normalization (v2 nested → flat records) ──────────────────────────


def normalize_pod(raw: dict[str, Any], contract: dict[str, Any] | None = None) -> dict[str, Any]:
    """The flat Pod record the lifecycle/reconciler consume."""
    contract = contract or load_contract()
    spec = contract["podRecord"]
    out: dict[str, Any] = {}
    for key, source in spec["fields"].items():
        candidates = source if isinstance(source, list) else [source]
        value = None
        for candidate in candidates:
            value = get_path(raw, candidate)
            if value is not None:
                break
        out[key] = value
    env_value = raw.get("env")
    raw_env: dict[str, Any] = env_value if isinstance(env_value, dict) else {}
    out["idempotencyKey"] = raw_env.get(contract["createRequest"]["idempotencyEnv"])
    out["env"] = scrub_env(raw_env)
    ports = out.get("ports")
    if isinstance(ports, str):
        out["ports"] = [p.strip() for p in ports.split(",") if p.strip()]
    elif isinstance(ports, list):
        out["ports"] = [
            f"{p.get('private')}/{p.get('type', 'tcp')}" if isinstance(p, dict) else str(p)
            for p in ports
        ]
    else:
        out["ports"] = []
    status = out.get("status")
    out["desiredStatus"] = spec["desiredStatusByStatus"].get(str(status), status)
    if out.get("costPerHr") is not None:
        try:
            out["costPerHr"] = float(out["costPerHr"])
        except (TypeError, ValueError):
            out["costPerHr"] = None
    out["observedAt"] = _now()
    projected = normalize_pod_record(scrub(out))
    assert projected is not None
    return projected


def normalize_volume(raw: dict[str, Any], contract: dict[str, Any] | None = None) -> dict[str, Any]:
    contract = contract or load_contract()
    out = {key: get_path(raw, src) for key, src in contract["volumeRecord"]["fields"].items()}
    if out.get("sizeGb") is not None:
        try:
            out["sizeGb"] = int(out["sizeGb"])
        except (TypeError, ValueError):
            out["sizeGb"] = None
    out["observedAt"] = _now()
    out["source"] = "rest-v2"
    return scrub(out)


def normalize_registry(
    raw: dict[str, Any], contract: dict[str, Any] | None = None
) -> dict[str, Any]:
    """Names only — a registry-auth record never carries a credential here."""
    contract = contract or load_contract()
    return scrub(
        {key: get_path(raw, src) for key, src in contract["registryRecord"]["fields"].items()}
    )


def normalize_gpu_availability(
    raw: dict[str, Any] | None,
    data_center_id: str,
    cloud_type: str,
    contract: dict[str, Any] | None = None,
) -> dict[str, Any]:
    contract = contract or load_contract()
    spec = contract["gpuCatalogRecord"]
    cloud = contract["createRequest"]["cloudValues"].get(cloud_type, cloud_type).upper()
    out: dict[str, Any] = {
        "available": None,
        "priceUsdPerHour": None,
        "observedAt": _now(),
        "source": "rest-v2",
        "gpuTypeId": None,
        "dataCenterId": data_center_id,
        "cloudType": cloud,
        "availabilityLevel": None,
        "detail": "",
    }
    if not isinstance(raw, dict):
        out["detail"] = "gpu-type-not-found"
        return out
    out["gpuTypeId"] = get_path(raw, spec["fields"]["id"])
    price = get_path(raw, spec["fields"]["priceSecure" if cloud == "SECURE" else "priceCommunity"])
    if isinstance(price, (int, float)) and not isinstance(price, bool):
        out["priceUsdPerHour"] = float(price)
    offered = get_path(raw, spec["fields"]["secure" if cloud == "SECURE" else "community"])
    data_centers = get_path(raw, spec["fields"]["dataCenters"])
    if offered is False:
        out.update(available=False, availabilityLevel="NONE", detail=f"gpu-not-offered-on-{cloud}")
        return out
    if not isinstance(data_centers, list):
        out["detail"] = "availability-not-included-in-response"
        return out
    dc_fields = spec["dataCenterFields"]
    for entry in data_centers:
        if isinstance(entry, dict) and get_path(entry, dc_fields["id"]) == data_center_id:
            level = get_path(entry, dc_fields["availability"])
            out["availabilityLevel"] = level
            out["available"] = level in spec["availableValues"]
            return out
    out.update(available=False, availabilityLevel="NONE", detail="data-center-not-listed")
    return out


# ── request body (flat spec → v2 nested) ──────────────────────────────


def build_create_body(
    spec: dict[str, Any],
    idempotency_key: str,
    contract: dict[str, Any] | None = None,
    *,
    network_volume_id: str | None = None,
    registry_auth_id: str | None = None,
    docker_start_cmd: list[str] | None = None,
) -> dict[str, Any]:
    """The v2 ``POST /pods`` body for a ``lifecycle.render_spec`` output.

    Only the keys the contract's ``createRequest.fields`` map names are
    sent (v2 refuses unevaluated properties); posture-only spec keys
    (``volumeReadOnly``, ``spendControls``, ``principal``, ...) never reach
    the wire. A network volume wins over a persistent local disk.
    """
    contract = contract or load_contract()
    table = contract["createRequest"]
    flat: dict[str, Any] = dict(spec)
    flat["cloudType"] = table["cloudValues"].get(str(spec.get("cloudType", "SECURE")), None)
    if flat["cloudType"] is None:
        raise ValueError(f"unknown-cloud-type:{spec.get('cloudType')!r}")
    if network_volume_id:
        flat["networkVolumeId"] = network_volume_id
        flat.pop("volumeGb", None)
    else:
        flat.pop("networkVolumeId", None)
    if registry_auth_id:
        flat["registryAuthId"] = registry_auth_id
    if docker_start_cmd:
        flat["dockerStartCmd"] = list(docker_start_cmd)
    env = {str(k): ("" if v is None else str(v)) for k, v in (spec.get("env") or {}).items()}
    env[table["idempotencyEnv"]] = idempotency_key
    flat["env"] = env
    protocols: dict[int, str] = {}
    for policy in spec.get("portPolicies") or []:
        if isinstance(policy, dict) and policy.get("port") is not None:
            protocols[int(policy["port"])] = str(policy.get("protocol") or "tcp")
    ports = [
        str(p) if "/" in str(p) else f"{int(p)}/{protocols.get(int(p), 'tcp')}"
        for p in (spec.get("ports") or [])
    ]
    flat["ports"] = ports or None
    if not flat.get("dataCenterIds"):
        flat["dataCenterIds"] = None
    body: dict[str, Any] = {}
    for wire_path, spec_key in table["fields"].items():
        value = flat.get(spec_key)
        if value is None or value == "":
            continue
        # exactly one mount shape: the bound network volume, else a declared
        # persistent disk (size + path), else no mount at all
        if wire_path.startswith("mounts.persistent") and (
            flat.get("networkVolumeId") or not flat.get("volumeGb")
        ):
            continue
        if wire_path.startswith("mounts.network") and not flat.get("networkVolumeId"):
            continue
        set_path(body, wire_path, value)
    for required in ("name", "image"):
        if not body.get(required):
            raise ValueError(f"create-body-missing:{required}")
    if "gpu" not in body:
        raise ValueError("create-body-missing:gpu.id")
    body["gpu"].setdefault("count", 1)
    return body


# ── the client ────────────────────────────────────────────────────────


class RunPodRestV2Client:
    """Table-driven REST v2 client implementing the provider protocol."""

    def __init__(
        self,
        base_url: str | None = None,
        *,
        contract: dict[str, Any] | None = None,
        timeout: float | None = None,
        sleep: Any = time.sleep,
        environ: dict[str, str] | None = None,
        monotonic: Any = time.monotonic,
    ) -> None:
        self.contract = contract or load_contract()
        self._environ = environ
        env = os.environ if environ is None else environ
        chosen = (base_url or env.get(self.contract.get("baseUrlEnv", REST_BASE_ENV), "")).strip()
        self.base_url = self._validate_base(chosen or self.contract["baseUrl"])
        self._timeout = timeout
        self._sleep = sleep
        self._monotonic = monotonic

    # ── configuration ────────────────────────────────────────────────

    @staticmethod
    def _validate_base(url: str) -> str:
        parts = urllib.parse.urlsplit(url)
        host = (parts.hostname or "").lower()
        if parts.scheme == "https" and host:
            return url.rstrip("/")
        if parts.scheme == "http" and host in _LOOPBACK_HOSTS:
            return url.rstrip("/")
        raise ValueError(f"rest-base-not-https:{parts.scheme}://{host or '?'}")

    def _env(self) -> dict[str, str] | os._Environ[str]:
        return os.environ if self._environ is None else self._environ

    def _api_key(self) -> str:
        key = self._env().get(self.contract["auth"]["keyEnv"], "").strip()
        if not key:
            raise RunPodNotSent(
                f"{RUNPOD_API_KEY_ENV} is not configured; the RunPod control plane "
                "is unavailable in this environment"
            )
        return key

    def _timeout_for(self, op: dict[str, Any]) -> float:
        if self._timeout is not None:
            return self._timeout
        table = self.contract.get("timeoutSeconds") or {}
        return float(table.get(op.get("timeout", "default"), table.get("default", 60)))

    def _url(
        self, path: str, path_params: dict[str, str] | None, query: dict[str, Any] | None
    ) -> str:
        rendered = path
        for key, value in (path_params or {}).items():
            rendered = rendered.replace("{" + key + "}", urllib.parse.quote(str(value), safe=""))
        url = self.base_url + rendered
        items = [(k, str(v)) for k, v in (query or {}).items() if v is not None and v != ""]
        if items:
            url += "?" + urllib.parse.urlencode(items)
        return url

    # ── transport ────────────────────────────────────────────────────

    def _backoff(self, attempt: int, headers: dict[str, str] | None) -> float:
        retry = self.contract["retry"]
        schedule = retry.get("backoffSeconds") or [0.5, 1.0, 2.0]
        delay = float(schedule[min(attempt, len(schedule) - 1)])
        header = (headers or {}).get(str(retry.get("retryAfterHeader", "Retry-After")).lower())
        if header and str(header).strip().isdigit():
            delay = max(delay, min(float(header), float(retry.get("retryAfterCapSeconds", 5))))
        return delay

    def _request(
        self,
        op_name: str,
        *,
        path_params: dict[str, str] | None = None,
        query: dict[str, Any] | None = None,
        body: dict[str, Any] | None = None,
        deadline: float | None = None,
    ) -> tuple[int, dict[str, str], Any]:
        """One operation with bounded retries. Returns (status, headers, json)
        for a success or a not-found status; raises typed errors otherwise.

        A retryable STATUS is retried only for a safe method or a
        ``writeSafety: convergent`` write; a ``not-idempotent`` write (the
        create) is sent exactly once and any answer that does not prove
        non-application is :class:`RunPodCreateAmbiguous`. A ``deadline``
        (monotonic seconds; safe reads only) is checked before EVERY
        attempt: past it, :class:`_LookupBudgetExceeded` — nothing more is
        sent."""
        op = self.contract["operations"][op_name]
        method = op["method"]
        url = self._url(op["path"], path_params, query)
        data = json.dumps(body).encode("utf-8") if body is not None else None
        retry = self.contract["retry"]
        attempts = int(retry.get("maxAttempts", 3))
        safe = method in (retry.get("safeMethods") or ["GET"])
        write_safety = str(op.get("writeSafety") or ("safe" if safe else "not-idempotent"))
        retry_on_status = safe or write_safety == "convergent"
        timeout = self._timeout_for(op)
        if deadline is not None and not safe:
            raise ValueError(f"{op_name}: a lookup deadline applies to safe reads only")
        for attempt in range(attempts):
            if deadline is not None and self._monotonic() >= deadline:
                raise _LookupBudgetExceeded(
                    f"{op_name}: the pre-create lookup budget is spent; nothing was POSTed"
                )
            headers = {
                "Accept": "application/json, application/problem+json",
                "User-Agent": self.contract.get("userAgent", "aivo-runpod-restv2/1"),
                self.contract["auth"][
                    "header"
                ]: f"{self.contract['auth']['scheme']} {self._api_key()}",
            }
            if data is not None:
                headers["Content-Type"] = "application/json"
            request = urllib.request.Request(  # noqa: S310 — https or loopback only (validated in __init__)
                url, data=data, method=method, headers=headers
            )
            try:
                with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310 — see above
                    status = int(response.status)
                    resp_headers = {k.lower(): v for k, v in response.headers.items()}
                    raw = response.read()
            except urllib.error.HTTPError as exc:
                status = int(exc.code)
                resp_headers = {k.lower(): v for k, v in (exc.headers or {}).items()}
                try:
                    raw = exc.read()
                except OSError:
                    raw = b""
            except urllib.error.URLError as exc:
                reason = exc.reason
                if isinstance(reason, (ConnectionRefusedError, socket.gaierror)):
                    # never sent: safe to retry for every method
                    if attempt < attempts - 1:
                        self._sleep(self._backoff(attempt, None))
                        continue
                    raise RunPodNotSent(
                        f"{op_name}: control plane unreachable ({type(reason).__name__})"
                    ) from None
                self._handle_lost(op_name, method, op["path"], safe, attempt, attempts, reason)
                continue
            except (TimeoutError, ConnectionError, HTTPException, OSError) as exc:
                self._handle_lost(op_name, method, op["path"], safe, attempt, attempts, exc)
                continue
            if (
                retry_on_status
                and status in (retry.get("retryStatuses") or [])
                and attempt < attempts - 1
            ):
                self._sleep(self._backoff(attempt, resp_headers))
                continue
            parsed = self._parse(raw)
            if status in op.get("success", []):
                return status, resp_headers, parsed
            if status in op.get("notFound", []):
                return status, resp_headers, None
            error = self._provider_error(op_name, status, resp_headers, parsed, raw)
            if write_safety == "not-idempotent" and status not in (
                op.get("definitiveRefusalStatuses") or []
            ):
                # the provider answered, but not with a refusal that proves
                # the write was NOT applied: potentially applied, reconcile
                raise RunPodCreateAmbiguous(
                    f"{error.message}; potentially applied — reconcile by the intent's name + "
                    "tag before any further create",
                    status=error.status,
                    code=error.code,
                    request_id=error.request_id,
                )
            raise error
        raise RunPodUnavailable(
            f"{op_name}: retries exhausted"
        )  # pragma: no cover — loop exits above

    def _handle_lost(
        self,
        op_name: str,
        method: str,
        path: str,
        safe: bool,
        attempt: int,
        attempts: int,
        cause: Any,
    ) -> None:
        """Timeout/reset after the request may have been sent."""
        label = type(cause).__name__ if not isinstance(cause, str) else cause
        if not safe:
            raise _lost(op_name, method, path, label) from None
        if attempt < attempts - 1:
            self._sleep(self._backoff(attempt, None))
            return
        raise RunPodUnavailable(
            f"{op_name}: transport failure after {attempts} attempts ({label})"
        ) from None

    @staticmethod
    def _parse(raw: bytes) -> Any:
        if not raw:
            return None
        try:
            return json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            return {"_raw": raw[:300].decode("utf-8", errors="replace")}

    def _provider_error(
        self, op_name: str, status: int, headers: dict[str, str], parsed: Any, raw: bytes
    ) -> RunPodProviderError:
        problem = self.contract.get("problem") or {}
        limit = int(problem.get("messageMaxChars", 300))
        request_id = next(
            (headers[h] for h in (problem.get("requestIdHeaders") or []) if h in headers), None
        )
        code = f"http-{status}"
        message = ""
        if isinstance(parsed, dict):
            title = str(parsed.get("title") or "").strip()
            detail = str(parsed.get("detail") or parsed.get("message") or "").strip()
            errors = parsed.get("errors")
            if title:
                code = title
            message = detail or title
            if isinstance(errors, list) and errors:
                message += " (" + "; ".join(str(e) for e in errors[:5]) + ")"
            if not message and parsed.get("_raw"):
                message = str(parsed["_raw"])
        elif raw:
            message = raw[:limit].decode("utf-8", errors="replace")
        message = scrub_text(message)[:limit]
        return RunPodProviderError(
            f"{op_name}: HTTP {status} {code}: {message}",
            status=int(status),
            code=code,
            request_id=request_id,
        )

    def _list(
        self, op_name: str, query: dict[str, Any] | None = None, *, deadline: float | None = None
    ) -> list[dict[str, Any]]:
        op = self.contract["operations"][op_name]
        paging = self.contract["pagination"]
        items: list[dict[str, Any]] = []
        cursor: str | None = None
        seen: set[str] = set()
        pages = 0
        while True:
            q: dict[str, Any] = dict(op.get("query") or {})
            q.update(query or {})
            if op.get("paginated"):
                q[paging["limitParam"]] = int(paging.get("limit", 100))
                if cursor:
                    q[paging["cursorParam"]] = cursor
            status, _headers, doc = self._request(op_name, query=q, deadline=deadline)
            if not isinstance(doc, dict) or not isinstance(doc.get(op["listKey"]), list):
                raise RunPodProviderError(
                    f"{op_name}: unexpected list envelope; expected {{{op['listKey']}: [...]}}",
                    status=int(status),
                    code="unexpected-list-envelope",
                )
            items.extend(d for d in doc[op["listKey"]] if isinstance(d, dict))
            pages += 1
            if not op.get("paginated"):
                return items
            envelope = doc.get(paging["envelopeKey"]) or {}
            next_cursor = None
            for key in paging["nextCursorKeys"]:
                candidate = envelope.get(key) if isinstance(envelope, dict) else None
                if candidate is None:
                    candidate = doc.get(key)
                if isinstance(candidate, str) and candidate.strip():
                    next_cursor = candidate.strip()
                    break
            has_next = (
                bool(envelope.get(paging["hasNextPageKey"]))
                if isinstance(envelope, dict) and paging["hasNextPageKey"] in envelope
                else next_cursor is not None
            )
            if not has_next or next_cursor is None:
                return items
            if next_cursor in seen:
                raise RunPodUnavailable(f"{op_name}: pagination cursor repeated; refusing to loop")
            if pages >= int(paging.get("pageCap", 50)):
                raise RunPodUnavailable(
                    f"{op_name}: pagination page cap {paging.get('pageCap')} exceeded"
                )
            seen.add(next_cursor)
            cursor = next_cursor

    # ── provider protocol ────────────────────────────────────────────

    def create_pod(self, spec: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        """ONE ``POST /pods``, never re-sent by the transport.

        A live Pod already VISIBLE in the list and carrying the key is
        returned instead of posting (a read before the write). That lookup
        is not provider idempotency — a Pod accepted moments ago may not be
        listed yet — so every ambiguous outcome is raised typed
        (:class:`RunPodCreateAmbiguous` / :class:`RunPodResponseLost`) for
        the caller's durable reconciliation (:mod:`aivo_runpod.operations`).

        The lookup is BOUNDED (``createReconciliation.lookupBudgetSeconds``,
        checked before every page and every retry, and once more right
        before the POST): past it the call raises :class:`RunPodNotSent` —
        no POST left — so the whole call stays inside
        ``createCallMaxSeconds``, the bound the executor's durable record
        and the supervisor rely on (a POST is never sent later than that)."""
        if not str(idempotency_key or "").strip():
            raise ValueError("missing:idempotencyKey")
        self._api_key()  # fail closed before any lookup
        # The registry credential is a provider id the operator holds; the
        # spec wins, the env is a fallback. A private image without one is
        # refused BEFORE any request: RunPod would accept the create, bill the
        # GPU and then loop on IMAGE_AUTH_ERROR.
        table = self.contract["createRequest"]
        registry_auth = str(
            spec.get("registryAuthId")
            or self._env().get(table.get("registryAuthEnv", "RUNPOD_REGISTRY_AUTH_ID"), "")
        ).strip()
        image = str(spec.get("imageName") or "")
        private = [p for p in table.get("privateImagePrefixes") or [] if image.startswith(p)]
        if private and not registry_auth:
            raise RunPodNotSent(
                f"createPod: {private[0]}* is a private registry and no registry credential "
                f"resolved (spec.registryAuthId or {table.get('registryAuthEnv')}); the POST "
                "was NOT sent"
            )
        block = self.contract.get("createReconciliation") or {}
        deadline = self._monotonic() + float(block.get("lookupBudgetSeconds", 180))
        name = str(spec.get("name") or "")
        records = [
            normalize_pod(r, self.contract) for r in self._list("listPods", deadline=deadline)
        ]
        for pod in records:
            if (
                str(pod.get("name") or "").startswith(name)
                and pod.get("idempotencyKey") == idempotency_key
                and pod.get("desiredStatus") != "TERMINATED"
            ):
                return pod
        if self._monotonic() >= deadline:
            raise _LookupBudgetExceeded(
                "createPod: the pre-create lookup finished past its budget; the POST was NOT "
                "sent (it could no longer complete inside createCallMaxSeconds)"
            )
        # Storage identity is DECLARED (spec.networkVolumeId from the template's
        # storage bindings) — never an ambient RUNPOD_NETWORK_VOLUME_ID, never a
        # bucket, never volumeInGb (the C03 finding).
        network_volume = str(spec.get("networkVolumeId") or "").strip()
        start_cmd = spec.get("dockerStartCmd")
        body = build_create_body(
            spec,
            idempotency_key,
            self.contract,
            network_volume_id=network_volume or None,
            registry_auth_id=registry_auth or None,
            docker_start_cmd=list(start_cmd) if start_cmd else None,
        )
        _status, _headers, doc = self._request("createPod", body=body)
        if not isinstance(doc, dict) or not doc.get("id"):
            # a success status without a readable Pod: the create may exist
            raise RunPodCreateAmbiguous(
                "createPod: success status without a readable Pod record; potentially applied",
                status=int(_status),
                code="unexpected-create-response",
            )
        return normalize_pod(doc, self.contract)

    def get_pod(self, pod_id: str) -> dict[str, Any] | None:
        _status, _headers, doc = self._request("getPod", path_params={"id": pod_id})
        return normalize_pod(doc, self.contract) if isinstance(doc, dict) else None

    def list_pods(self, name_prefix: str = "") -> list[dict[str, Any]]:
        records = [normalize_pod(r, self.contract) for r in self._list("listPods")]
        return [r for r in records if str(r.get("name") or "").startswith(name_prefix)]

    def _action(self, pod_id: str, action: str) -> dict[str, Any]:
        op = self.contract["operations"]["podAction"]
        if action not in op["actions"]:
            raise ValueError(f"unknown-pod-action:{action}")
        status, _headers, doc = self._request(
            "podAction", path_params={"id": pod_id}, body={op["bodyKey"]: action}
        )
        if isinstance(doc, dict) and doc.get("id"):
            return normalize_pod(doc, self.contract)
        current = self.get_pod(pod_id)
        if current is not None:
            return current
        fallback = normalize_pod_record({"id": pod_id, "status": f"http-{status}"})
        assert fallback is not None
        return fallback

    def stop_pod(self, pod_id: str) -> dict[str, Any]:
        return self._action(pod_id, "stop")

    def start_pod(self, pod_id: str) -> dict[str, Any]:
        """EXPLICIT resume. A drain must NEVER call this — draining stops
        admission and then terminates; it never resumes a Pod."""
        return self._action(pod_id, "start")

    def delete_pod(self, pod_id: str) -> dict[str, Any]:
        status, _headers, doc = self._request("deletePod", path_params={"id": pod_id})
        if isinstance(doc, dict) and doc.get("id"):
            record = normalize_pod(doc, self.contract)
            record["desiredStatus"] = "TERMINATED"
            return record
        fallback = normalize_pod_record(
            {"id": pod_id, "status": "TERMINATED", "desiredStatus": "TERMINATED"}
        )
        assert fallback is not None
        fallback["httpStatus"] = status
        return fallback

    def get_network_volume(self, volume_id: str) -> dict[str, Any] | None:
        _status, _headers, doc = self._request("getNetworkVolume", path_params={"id": volume_id})
        return normalize_volume(doc, self.contract) if isinstance(doc, dict) else None

    def list_network_volumes(self) -> list[dict[str, Any]]:
        return [normalize_volume(r, self.contract) for r in self._list("listNetworkVolumes")]

    def gpu_availability(
        self, gpu_type_id: str, data_center_id: str, cloud_type: str = "SECURE"
    ) -> dict[str, Any]:
        op = self.contract["operations"]["gpuCatalog"]
        cloud = self.contract["createRequest"]["cloudValues"].get(cloud_type, cloud_type).upper()
        query = dict(op.get("query") or {})
        query[op.get("cloudParam", "cloud")] = cloud
        query[op.get("countParam", "count")] = 1
        _status, _headers, doc = self._request(
            "gpuCatalog", path_params={"id": gpu_type_id}, query=query
        )
        return normalize_gpu_availability(
            doc if isinstance(doc, dict) else None, data_center_id, cloud, self.contract
        )

    def get_registry_auth(self, auth_id: str) -> dict[str, Any] | None:
        _status, _headers, doc = self._request("getRegistry", path_params={"id": auth_id})
        return normalize_registry(doc, self.contract) if isinstance(doc, dict) else None
