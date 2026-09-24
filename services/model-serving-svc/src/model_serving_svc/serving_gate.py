"""The post-rollout SERVING gate (P03).

Distinct from the dependency readiness probe (``/readyz``: can this replica
serve and be managed?) and from the read-only readiness audit
(scripts/ci/model-production-readiness.mjs), this gate answers the question
traffic activation needs: do the release's REQUIRED pools actually serve,
from the registered artifact, right now? It proves three things, in order,
and stops at the first that fails:

1. **service-ready** — ``GET /api/model-serving/readyz`` answers ``ready``;
2. **required pools + accepted runtime identities** —
   ``GET /api/model-serving/serving-gate?pools=…`` (``read`` scope) reports
   every required pool ``PASS``: an active traffic binding the scorecard
   authority serves, no signed ceiling below canary, neither kill-switch
   lever engaged, and the runtime's own identity claim equal to the
   binding's digest (and version);
3. **a synthetic canary transaction** — ONE request per required pool
   through the REAL invoke route (``POST /api/model-serving/v1/{model}/invoke``:
   admission, ceiling, guardrails, authority, runtime identity guard),
   carrying the authorized SYNTHETIC input of ``ml/runtime/smoke_inputs.json``
   (``tutor_explanation_smoke``: no learner, IEP, classroom or organization
   data) declared ``trafficDataClass: synthetic``. Its receipt must be
   identity-verified and name exactly the deployment and digest step 2
   reported — a transaction served by anything else is a HOLD. A pool that
   step 2 refused is never sent a canary.

Identities (never minted here): step 2 presents a ``model-serving:read``
workload assertion, step 3 a SEPARATE ``model-serving:invoke`` assertion
(e.g. the canary-verifier ServiceAccount's projected token), each read from
its own file per call. Each must carry exactly its one audience and a short
lifetime; an assertion with any other or additional audience is refused
before it is sent, so an elevated credential can never ride this gate. A
missing identity is ``BLOCKED_REAL_ENV``, never a pass.

Output: one ``aivo.model-serving.serving-gate-evidence/1`` document — ids,
digests, stages, status codes, closed reason codes and latencies only. The
model's OUTPUT is never recorded (only whether one came back), and no token
or header value is ever printed. Exit 0 = ``GO``; 2 = ``HOLD``;
3 = ``BLOCKED_REAL_ENV``.

``--environment`` and ``--candidate-sha`` (the post-rollout producer job in
model-production-readiness.yml passes both) are recorded as the document's
``subject`` — what the caller says it gated. They are the binding the P01
post-rollout verdict checks (this candidate, this environment); a value
outside its closed shape is refused before anything is sent.

STANDARD LIBRARY ONLY. The producer job
(.github/workflows/reusable-model-serving-gate.yml) holds the cluster
kubeconfig, both workload assertions and ``id-token: write``. So it installs
no package, and it runs this module as ``python -S -P -m …`` with only
``services/model-serving-svc/src`` on the path. The module imports nothing
but the standard library and ``model_serving_svc`` modules that do the same
(contracts, jws_verify, reason_codes). It reaches the gateway through
:class:`GatewayClient` (urllib), not httpx. That client sends an assertion
only to the named ``http(s)`` gateway, ignores environment proxies and never
follows a redirect. tests/test_serving_gate.py runs the whole CLI this way
against a real local HTTP server.

    PYTHONPATH=services/model-serving-svc/src python -S -P -m model_serving_svc.serving_gate \\
        --gateway-url http://model-serving-svc.aivo-prod.svc.cluster.local:3000 \\
        --pools aivo-educore \\
        --read-token-file /var/run/secrets/aivo/model-serving-read/token \\
        --canary-token-file /var/run/secrets/aivo/model-serving-invoke/token \\
        --environment production --candidate-sha <40-hex> \\
        --out serving-gate-evidence.json
"""

from __future__ import annotations

import argparse
import http.client
import json
import re
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from collections.abc import Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from model_serving_svc.contracts import AIVO_MODEL_FAMILY, TRAFFIC_STAGES
from model_serving_svc.jws_verify import b64url_decode
from model_serving_svc.reason_codes import closed_reason

EVIDENCE_KIND = "aivo.model-serving.serving-gate-evidence/1"
GATE_KIND = "aivo.model-serving.serving-gate/1"
READINESS_KIND = "aivo.model-serving.dependency-readiness/1"
READ_AUDIENCE = "model-serving:read"
INVOKE_AUDIENCE = "model-serving:invoke"
#: Longest assertion lifetime (exp - iat) this gate will present: a projected
#: ServiceAccount token is minted for 600..3600 s (PRODUCTION_AUTH_MIGRATION.md
#: §6.3 recommends 600); anything longer is not a short-lived credential.
MAX_ASSERTION_LIFETIME_SECONDS = 3600
#: An assertion this close to expiry is not presented (it could lapse in flight).
EXPIRY_MARGIN_SECONDS = 15
CANARY_INPUT_NAME = "tutor_explanation_smoke"
SMOKE_INPUTS_KIND = "aivo.smoke-inputs/1"

READYZ_PATH = "/api/model-serving/readyz"
GATE_PATH = "/api/model-serving/serving-gate"
INVOKE_PATH = "/api/model-serving/v1/{model_id}/invoke"

_DIGEST = re.compile(r"^sha256:[0-9a-f]{64}$")
_TOKEN_SAFE = re.compile(r"^[A-Za-z0-9_.:-]{1,128}$")
_COMMIT = re.compile(r"^[0-9a-f]{40}$")
#: The environments a subject may name (the deploy registry's, ci/components.json).
SUBJECT_ENVIRONMENTS = ("staging", "production")


#: Anything with ``get(path, params=, headers=)`` and ``post(path, json=,
#: headers=)`` that returns an object with ``status_code`` and ``json()``: the
#: CLI's :class:`GatewayClient`, or a starlette TestClient in the real-route
#: tests.
HttpClient = Any

#: The most of one gateway answer the gate reads (its documents are a few KiB).
MAX_RESPONSE_BYTES = 1 << 20
GATEWAY_TIMEOUT_SECONDS = 30.0


# ── The gateway client (standard library only) ────────────────────────────


class GatewayUnreachableError(Exception):
    """The gateway gave no HTTP answer. Only ``reason`` (an exception class
    name) is ever recorded."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


class GatewayResponse:
    """One gateway answer: its status and at most MAX_RESPONSE_BYTES of body."""

    def __init__(self, status_code: int, body: bytes | None) -> None:
        self.status_code = status_code
        self._body = body

    def json(self) -> Any:
        if self._body is None:
            raise ValueError("response-too-large")
        return json.loads(self._body)


def gateway_base_url(raw: str) -> str:
    """The gateway's base URL, or ``ValueError``. It must be http(s) with a
    host, and carry no credentials, query or fragment: an assertion is only
    ever sent to it."""
    if not raw or any(ch.isspace() or ord(ch) < 0x20 for ch in raw):
        raise ValueError("gateway-url-invalid")
    parts = urllib.parse.urlsplit(raw)
    try:
        port_ok = parts.port is None or parts.port > 0
    except ValueError:
        port_ok = False
    if (
        parts.scheme not in ("http", "https")
        or not parts.hostname
        or "@" in parts.netloc
        or parts.query
        or parts.fragment
        or not port_ok
    ):
        raise ValueError("gateway-url-invalid")
    return urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path.rstrip("/"), "", ""))


def _read_bounded(response: Any) -> bytes | None:
    data = response.read(MAX_RESPONSE_BYTES + 1)
    return None if len(data) > MAX_RESPONSE_BYTES else data


def _encode(document: Any) -> bytes:
    return json.dumps(document).encode("utf-8")


class GatewayClient:
    """The CLI's HTTP client: urllib with only what the gate needs.

    * ``http(s)`` only. No file, ftp or data handler is installed.
    * No proxy handler. ``HTTP(S)_PROXY`` in the environment is ignored, so an
      assertion goes only to the gateway named here.
    * No redirect handler. A 3xx is recorded as the answer and never followed,
      so an assertion is never re-sent anywhere else.
    * TLS is verified with the default context, and every read is bounded.
    """

    def __init__(self, base_url: str, *, timeout: float = GATEWAY_TIMEOUT_SECONDS) -> None:
        self.base_url = gateway_base_url(base_url)
        self.timeout = timeout
        opener = urllib.request.OpenerDirector()
        for handler in (
            urllib.request.UnknownHandler(),
            urllib.request.HTTPHandler(),
            urllib.request.HTTPSHandler(context=ssl.create_default_context()),
            urllib.request.HTTPDefaultErrorHandler(),
            urllib.request.HTTPErrorProcessor(),
        ):
            opener.add_handler(handler)
        self._opener = opener

    def get(
        self,
        path: str,
        *,
        params: Mapping[str, str] | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> GatewayResponse:
        query = f"?{urllib.parse.urlencode(dict(params))}" if params else ""
        return self._send("GET", path + query, None, headers)

    def post(
        self,
        path: str,
        *,
        json: Any = None,
        headers: Mapping[str, str] | None = None,
    ) -> GatewayResponse:
        return self._send("POST", path, None if json is None else _encode(json), headers)

    def _send(
        self, method: str, target: str, data: bytes | None, headers: Mapping[str, str] | None
    ) -> GatewayResponse:
        if not target.startswith("/api/model-serving/"):
            raise ValueError("gateway-path-invalid")
        # http(s) only: gateway_base_url checked the scheme.
        request = urllib.request.Request(  # noqa: S310
            self.base_url + target, data=data, method=method
        )
        request.add_header("Accept", "application/json")
        if data is not None:
            request.add_header("Content-Type", "application/json")
        for name, value in (headers or {}).items():
            request.add_header(name, value)
        try:
            try:
                response: Any = self._opener.open(request, timeout=self.timeout)
            except urllib.error.HTTPError as answer:
                response = answer  # a non-2xx answer, a redirect included (never followed)
            with response:
                return GatewayResponse(int(response.status), _read_bounded(response))
        except urllib.error.URLError as error:
            cause = error.reason
            name = type(cause).__name__ if isinstance(cause, BaseException) else "URLError"
            raise GatewayUnreachableError(name) from None
        except (http.client.HTTPException, OSError) as error:
            raise GatewayUnreachableError(type(error).__name__) from None


# ── Identities ────────────────────────────────────────────────────────────


def assertion_issues(
    token: str | None, audience: str, *, now: float, max_lifetime: int
) -> list[str]:
    """Client-side screening of a workload assertion BEFORE it is sent: the
    gateway verifies signatures and grants; this refuses to present anything
    that is not a short-lived assertion for exactly ``audience``."""
    if not token:
        return ["identity-unconfigured"]
    parts = token.split(".")
    if len(parts) != 3:
        return ["identity-malformed"]
    try:
        claims = json.loads(b64url_decode(parts[1]))
    except (ValueError, UnicodeDecodeError):
        return ["identity-malformed"]
    if not isinstance(claims, dict):
        return ["identity-malformed"]
    issues: list[str] = []
    aud = claims.get("aud")
    audiences = [aud] if isinstance(aud, str) else aud if isinstance(aud, list) else None
    if audiences != [audience]:
        issues.append("identity-audience-invalid")
    raw_exp, raw_iat = claims.get("exp"), claims.get("iat")
    if not all(isinstance(v, int | float) and not isinstance(v, bool) for v in (raw_exp, raw_iat)):
        return [*issues, "identity-malformed"]
    exp, iat = float(raw_exp or 0), float(raw_iat or 0)
    if exp - iat > max_lifetime:
        issues.append("identity-lifetime-too-long")
    if now >= exp - EXPIRY_MARGIN_SECONDS:
        issues.append("identity-expired")
    return issues


def read_token_file(path: str | None) -> str | None:
    """Re-read per call (kubelet rotation needs no restart); never logged."""
    if not path:
        return None
    try:
        token = Path(path).read_text(encoding="utf-8").strip()
    except OSError:
        return None
    return token or None


# ── Inputs ────────────────────────────────────────────────────────────────


def default_canary_inputs() -> Path | None:
    """``ml/runtime/smoke_inputs.json`` in the nearest ancestor holding it."""
    for ancestor in Path(__file__).resolve().parents:
        candidate = ancestor / "ml" / "runtime" / "smoke_inputs.json"
        if candidate.is_file():
            return candidate
    return None


def canary_body(path: Path | None) -> dict[str, Any]:
    """The authorized synthetic canary request (refuses anything else)."""
    if path is None:
        raise ValueError("canary-inputs-unavailable")
    document = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(document, dict) or document.get("kind") != SMOKE_INPUTS_KIND:
        raise ValueError("canary-inputs-invalid")
    spec = document.get(CANARY_INPUT_NAME)
    if not isinstance(spec, dict):
        raise ValueError("canary-inputs-invalid")
    body: dict[str, Any] = {
        key: spec[key] for key in ("messages", "prompt", "maxOutputTokens") if key in spec
    }
    if not body.get("messages") and not body.get("prompt"):
        raise ValueError("canary-inputs-invalid")
    body["temperature"] = 0.0
    # F01: the declaration the serving ceiling reads — synthetic, never learner.
    body["trafficDataClass"] = "synthetic"
    return body


# ── Response projections (closed shapes only) ─────────────────────────────


def _json(response: Any) -> Any:
    try:
        return response.json()
    except ValueError:
        return None


def _reasons(values: Any) -> list[str]:
    if not isinstance(values, list):
        return []
    return list(dict.fromkeys(closed_reason(v) for v in values if isinstance(v, str)))


def _digest(value: Any) -> str | None:
    return value if isinstance(value, str) and _DIGEST.match(value) else None


def _safe(value: Any) -> str | None:
    return value if isinstance(value, str) and _TOKEN_SAFE.match(value) else None


def project_readiness(status: int, body: Any) -> dict[str, Any]:
    doc = body if isinstance(body, dict) and body.get("kind") == READINESS_KIND else {}
    state = doc.get("status")
    return {
        "httpStatus": status,
        "status": state if state in ("ready", "not-ready") else "invalid",
        "reasonCodes": _reasons(doc.get("reasonCodes")),
    }


def project_pool(pool: Any) -> dict[str, Any] | None:
    if not isinstance(pool, dict) or pool.get("modelId") not in AIVO_MODEL_FAMILY:
        return None
    raw_binding = pool.get("binding")
    binding: dict[str, Any] = raw_binding if isinstance(raw_binding, dict) else {}
    raw_identity = pool.get("runtimeIdentity")
    identity: dict[str, Any] = raw_identity if isinstance(raw_identity, dict) else {}
    return {
        "modelId": pool["modelId"],
        "decision": pool.get("decision") if pool.get("decision") in ("PASS", "HOLD") else "HOLD",
        "deploymentId": _safe(binding.get("deploymentId")) if binding else None,
        "artifactDigest": _digest(binding.get("artifactDigest")) if binding else None,
        "modelVersion": _safe(binding.get("modelVersion")) if binding else None,
        "stage": binding.get("stage")
        if binding and binding.get("stage") in TRAFFIC_STAGES
        else None,
        "runtimeIdentity": identity.get("status")
        if identity.get("status") in ("accepted", "mismatch", "unverified", "not-probed")
        else "unverified",
        "killSwitch": pool.get("killSwitch")
        if pool.get("killSwitch") in ("clear", "engaged", "state-unavailable")
        else "state-unavailable",
        "reasonCodes": _reasons(pool.get("reasonCodes")),
    }


def verify_canary_receipt(
    pool: Mapping[str, Any], status: int, body: Any
) -> tuple[dict[str, Any], list[str]]:
    """The synthetic transaction's receipt against the gate's pins."""
    record: dict[str, Any] = {"modelId": pool["modelId"], "httpStatus": status}
    if status != 200 or not isinstance(body, dict):
        envelope = body.get("unavailable") if isinstance(body, dict) else None
        codes = _reasons(envelope.get("reasonCodes")) if isinstance(envelope, dict) else []
        record["reasonCodes"] = codes
        return record, [f"canary-transaction-refused:{status}", *codes]
    record.update(
        {
            "deploymentId": _safe(body.get("deploymentId")),
            "artifactDigest": _digest(body.get("artifactDigest")),
            "runtimeArtifactDigest": _digest(body.get("runtimeArtifactDigest")),
            "modelVersion": _safe(body.get("modelVersion")),
            "stage": body.get("stage") if body.get("stage") in TRAFFIC_STAGES else None,
            "lane": body.get("lane") if body.get("lane") in ("traffic", "internal-eval") else None,
            "identityVerified": body.get("identityVerified") is True,
            "latencyMs": body.get("latencyMs") if isinstance(body.get("latencyMs"), int) else None,
            "guardrailReceipt": isinstance(body.get("guardrail"), dict),
            # Whether an output came back — never the output itself.
            "outputReturned": body.get("output") not in (None, "", {}, []),
        }
    )
    issues: list[str] = []
    if not record["identityVerified"]:
        issues.append("canary-identity-unverified")
    if record["deploymentId"] is None or record["deploymentId"] != pool.get("deploymentId"):
        issues.append("canary-deployment-mismatch")
    pinned = pool.get("artifactDigest")
    if (
        pinned is None
        or record["artifactDigest"] != pinned
        or record["runtimeArtifactDigest"] != pinned
    ):
        issues.append("canary-digest-mismatch")
    if record["stage"] is None or record["stage"] != pool.get("stage"):
        issues.append("canary-stage-mismatch")
    if record["lane"] != "traffic":
        issues.append("canary-lane-not-traffic")
    if not record["guardrailReceipt"]:
        issues.append("canary-guardrail-receipt-missing")
    if not record["outputReturned"]:
        issues.append("canary-output-missing")
    return record, issues


# ── The gate ──────────────────────────────────────────────────────────────


def _now_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def run_gate(
    client: HttpClient,
    *,
    pools: list[str],
    read_token: str | None,
    invoke_token: str | None,
    body: dict[str, Any],
    now: float | None = None,
) -> dict[str, Any]:
    """Run the three steps; ``GO`` only when every one completed clean."""
    evidence: dict[str, Any] = {
        "kind": EVIDENCE_KIND,
        "observedAt": _now_iso(),
        "requiredPools": list(pools),
        "decision": "HOLD",
        "reasonCodes": [],
        "readiness": None,
        "pools": [],
        "transactions": [],
        "identities": {"read": READ_AUDIENCE, "invoke": INVOKE_AUDIENCE},
    }
    reasons: list[str] = []
    blocked = _gate_steps(
        client,
        evidence,
        reasons,
        pools=pools,
        read_token=read_token,
        invoke_token=invoke_token,
        body=body,
        now=time.time() if now is None else now,
    )
    evidence["reasonCodes"] = list(dict.fromkeys(reasons))
    complete = len(evidence["transactions"]) == len(pools) and bool(pools)
    if blocked:
        evidence["decision"] = "BLOCKED_REAL_ENV"
    elif complete and not evidence["reasonCodes"]:
        evidence["decision"] = "GO"
    else:
        evidence["decision"] = "HOLD"
    return evidence


def _gate_steps(
    client: HttpClient,
    evidence: dict[str, Any],
    reasons: list[str],
    *,
    pools: list[str],
    read_token: str | None,
    invoke_token: str | None,
    body: dict[str, Any],
    now: float,
) -> bool:
    """Mutates ``evidence``/``reasons``; returns True for BLOCKED_REAL_ENV.
    Every early return leaves at least one reason code behind."""
    if not pools or any(p not in AIVO_MODEL_FAMILY for p in pools) or len(set(pools)) != len(pools):
        reasons.append("serving-gate-pools-invalid")
        return False
    read_issues = assertion_issues(
        read_token, READ_AUDIENCE, now=now, max_lifetime=MAX_ASSERTION_LIFETIME_SECONDS
    )
    invoke_issues = assertion_issues(
        invoke_token, INVOKE_AUDIENCE, now=now, max_lifetime=MAX_ASSERTION_LIFETIME_SECONDS
    )
    reasons.extend(f"read-{issue}" for issue in read_issues)
    reasons.extend(f"canary-{issue}" for issue in invoke_issues)
    if read_issues or invoke_issues:
        # Nothing is sent with an identity that failed screening.
        return "identity-unconfigured" in (*read_issues, *invoke_issues)

    # 1. service-ready (anonymous, like the kubelet probe)
    response = client.get(READYZ_PATH)
    evidence["readiness"] = project_readiness(response.status_code, _json(response))
    if response.status_code != 200 or evidence["readiness"]["status"] != "ready":
        reasons.append("service-not-ready")
        reasons.extend(evidence["readiness"]["reasonCodes"])
        return False

    # 2. required pools + accepted runtime identities (read scope)
    response = client.get(
        GATE_PATH,
        params={"pools": ",".join(pools)},
        headers={"authorization": f"Bearer {read_token}"},
    )
    gate = _json(response)
    if (
        response.status_code != 200
        or not isinstance(gate, dict)
        or gate.get("kind") != GATE_KIND
        or gate.get("requiredPools") != pools
        or not isinstance(gate.get("pools"), list)
    ):
        reasons.append(f"serving-gate-read-failed:{response.status_code}")
        return False
    projected = [project_pool(pool) for pool in gate["pools"]]
    by_model = {p["modelId"]: p for p in projected if p is not None}
    if sorted(by_model) != sorted(pools) or len(projected) != len(pools):
        reasons.append("serving-gate-response-invalid")
        return False
    evidence["pools"] = [by_model[m] for m in pools]
    for pool in evidence["pools"]:
        if pool["decision"] != "PASS" or pool["runtimeIdentity"] != "accepted":
            reasons.append(f"required-pool-hold:{pool['modelId']}")
            reasons.extend(pool["reasonCodes"])
    if reasons:
        return False  # a refused pool is never sent a canary

    # 3. one synthetic canary transaction per required pool (invoke scope)
    for pool in evidence["pools"]:
        request_id = f"serving-gate-{uuid.uuid4().hex}"
        response = client.post(
            INVOKE_PATH.format(model_id=pool["modelId"]),
            json=body,
            headers={"authorization": f"Bearer {invoke_token}", "x-request-id": request_id},
        )
        record, issues = verify_canary_receipt(pool, response.status_code, _json(response))
        record["requestId"] = request_id
        evidence["transactions"].append(record)
        reasons.extend(issues)
    return False


EXIT_CODES = {"GO": 0, "HOLD": 2, "BLOCKED_REAL_ENV": 3}


def subject_of(environment: str | None, candidate_sha: str | None) -> dict[str, Any] | None:
    """The gated subject as the caller declared it, or None when a given
    value is outside its closed shape (then nothing is sent)."""
    if environment is not None and environment not in SUBJECT_ENVIRONMENTS:
        return None
    if candidate_sha is not None and not _COMMIT.match(candidate_sha):
        return None
    return {"environment": environment, "candidateSha": candidate_sha}


def _emit(document: dict[str, Any], out: str | None) -> None:
    text = json.dumps(document, indent=2, sort_keys=True)
    if out:
        Path(out).write_text(text + "\n", encoding="utf-8")
    print(text)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m model_serving_svc.serving_gate")
    parser.add_argument("--gateway-url", required=True)
    parser.add_argument("--pools", required=True, help="comma-separated required pools")
    parser.add_argument("--read-token-file", default=None)
    parser.add_argument("--canary-token-file", default=None)
    parser.add_argument("--canary-inputs", default=None)
    parser.add_argument("--environment", default=None)
    parser.add_argument("--candidate-sha", default=None)
    parser.add_argument("--out", default=None)
    args = parser.parse_args(argv)

    pools = [p.strip() for p in args.pools.split(",") if p.strip()]
    subject = subject_of(args.environment, args.candidate_sha)
    if subject is None:
        _emit(
            {
                "kind": EVIDENCE_KIND,
                "observedAt": _now_iso(),
                "requiredPools": pools,
                "decision": "HOLD",
                "reasonCodes": ["serving-gate-subject-invalid"],
            },
            args.out,
        )
        return EXIT_CODES["HOLD"]
    try:
        body = canary_body(
            Path(args.canary_inputs) if args.canary_inputs else default_canary_inputs()
        )
    except (OSError, ValueError):
        _emit(
            {
                "kind": EVIDENCE_KIND,
                "observedAt": _now_iso(),
                "subject": subject,
                "requiredPools": pools,
                "decision": "BLOCKED_REAL_ENV",
                "reasonCodes": ["canary-inputs-unavailable"],
            },
            args.out,
        )
        return EXIT_CODES["BLOCKED_REAL_ENV"]
    try:
        client = GatewayClient(args.gateway_url)
    except ValueError:
        _emit(
            {
                "kind": EVIDENCE_KIND,
                "observedAt": _now_iso(),
                "subject": subject,
                "requiredPools": pools,
                "decision": "HOLD",
                "reasonCodes": ["gateway-url-invalid"],
            },
            args.out,
        )
        return EXIT_CODES["HOLD"]
    try:
        evidence = run_gate(
            client,
            pools=pools,
            read_token=read_token_file(args.read_token_file),
            invoke_token=read_token_file(args.canary_token_file),
            body=body,
        )
    except GatewayUnreachableError as exc:
        evidence = {
            "kind": EVIDENCE_KIND,
            "observedAt": _now_iso(),
            "requiredPools": pools,
            "decision": "HOLD",
            "reasonCodes": [closed_reason(f"gateway-unreachable:{exc.reason}")],
        }
    evidence["subject"] = subject
    _emit(evidence, args.out)
    return EXIT_CODES.get(str(evidence.get("decision")), 2)


if __name__ == "__main__":
    sys.exit(main())
