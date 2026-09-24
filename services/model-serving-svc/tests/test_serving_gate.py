"""P03 — the post-rollout serving gate's pure parts (DB-free).

The real-Postgres, real-route GO / HOLD path is proven in
test_dependency_readiness_realdb.py. This suite pins what must hold whatever
the gateway answers:

* identities are screened BEFORE anything is sent: exactly one audience
  (``model-serving:read`` for the gate read, ``model-serving:invoke`` for the
  canary), a short lifetime, not expired — an elevated, long-lived, expired
  or malformed assertion is never presented, and a missing one is
  BLOCKED_REAL_ENV, never a pass;
* the steps run in order and stop: not service-ready → no gate read; a
  refused pool → no canary; each identity goes only to its own step;
* a canary receipt must name the gate's deployment, digest and stage, be
  identity-verified on the traffic lane, carry a guardrail receipt and an
  output — and the evidence never records the output, a token or a raw
  reason text.
"""

from __future__ import annotations

import json
import time
from typing import Any

import pytest

from model_serving_svc import serving_gate as gate
from model_serving_svc.jws_verify import b64url_encode
from model_serving_svc.routes.serving_gate import closed_reason

DIGEST = "sha256:" + "d" * 64
OTHER = "sha256:" + "e" * 64
NOW = 1_790_000_000.0


def assertion(audience: Any, *, ttl: int = 600, issued: float = NOW, **extra: Any) -> str:
    claims = {"aud": audience, "iat": int(issued), "exp": int(issued) + ttl, "sub": "x", **extra}
    segment = b64url_encode(json.dumps(claims).encode("utf-8"))
    return f"eyJhbGciOiJSUzI1NiJ9.{segment}.c2ln"


READ = assertion(["model-serving:read"])
INVOKE = assertion(["model-serving:invoke"])


@pytest.mark.parametrize(
    ("token", "issues"),
    [
        (READ, []),
        (assertion("model-serving:read"), []),
        (None, ["identity-unconfigured"]),
        ("", ["identity-unconfigured"]),
        ("not-a-jwt", ["identity-malformed"]),
        ("a.%%%.c", ["identity-malformed"]),
        (assertion(["model-serving:read", "model-serving:promote"]), ["identity-audience-invalid"]),
        (assertion(["model-serving:program.govern"]), ["identity-audience-invalid"]),
        (assertion(["model-serving:read"], ttl=7200), ["identity-lifetime-too-long"]),
        (assertion(["model-serving:read"], issued=NOW - 700), ["identity-expired"]),
        (assertion(["model-serving:read"], exp="soon"), ["identity-malformed"]),
    ],
)
def test_identities_are_screened_before_they_are_sent(token, issues):
    assert (
        gate.assertion_issues(token, "model-serving:read", now=NOW + 1, max_lifetime=3600) == issues
    )


class FakeGateway:
    """Records every call; answers per path."""

    def __init__(self, *, ready=True, gate_doc=None, gate_status=200, invoke=None):
        self.calls: list[tuple[str, str, dict[str, str]]] = []
        self.ready = ready
        self.gate_doc = gate_doc
        self.gate_status = gate_status
        self.invoke = invoke or (lambda pool: (200, receipt()))

    class _Response:
        def __init__(self, status: int, body: Any):
            self.status_code = status
            self._body = body

        def json(self) -> Any:
            if isinstance(self._body, Exception):
                raise self._body
            return self._body

    def get(self, url: str, **kwargs: Any) -> Any:
        self.calls.append(("GET", url, dict(kwargs.get("headers") or {})))
        if url == gate.READYZ_PATH:
            status = "ready" if self.ready else "not-ready"
            return self._Response(
                200 if self.ready else 503,
                {
                    "kind": gate.READINESS_KIND,
                    "status": status,
                    "reasonCodes": [] if self.ready else ["registry-schema-missing"],
                },
            )
        return self._Response(self.gate_status, self.gate_doc)

    def post(self, url: str, **kwargs: Any) -> Any:
        self.calls.append(("POST", url, dict(kwargs.get("headers") or {})))
        model = url.split("/v1/", 1)[1].split("/", 1)[0]
        status, body = self.invoke(model)
        return self._Response(status, body)


def pool_doc(model="aivo-educore", *, decision="PASS", identity="accepted", reasons=()):
    return {
        "modelId": model,
        "decision": decision,
        "servable": decision == "PASS",
        "binding": {
            "deploymentId": f"dep_{model}",
            "modelVersion": "1.0.0",
            "stage": "production",
            "artifactDigest": DIGEST,
        },
        "killSwitch": "clear",
        "runtimeIdentity": {"status": identity},
        "reasonCodes": list(reasons),
    }


def gate_doc(*pools: dict[str, Any]) -> dict[str, Any]:
    return {
        "kind": gate.GATE_KIND,
        "requiredPools": [p["modelId"] for p in pools],
        "decision": "PASS",
        "pools": list(pools),
    }


def receipt(model="aivo-educore", **overrides: Any) -> dict[str, Any]:
    body = {
        "modelId": model,
        "deploymentId": f"dep_{model}",
        "modelVersion": "1.0.0",
        "artifactDigest": DIGEST,
        "runtimeArtifactDigest": DIGEST,
        "identityVerified": True,
        "stage": "production",
        "lane": "traffic",
        "latencyMs": 12,
        "output": {"text": "SYNTHETIC-OUTPUT-NEVER-RECORDED"},
        "guardrail": {"receipt": "x"},
    }
    body.update(overrides)
    return body


BODY = {"messages": [{"role": "user", "content": "x"}], "trafficDataClass": "synthetic"}


def run(fake: FakeGateway, pools=("aivo-educore",), read=READ, invoke=INVOKE) -> dict[str, Any]:
    return gate.run_gate(
        fake, pools=list(pools), read_token=read, invoke_token=invoke, body=BODY, now=NOW + 1
    )


def test_go_needs_all_three_steps_and_keeps_identities_apart():
    fake = FakeGateway(gate_doc=gate_doc(pool_doc()))
    evidence = run(fake)
    assert evidence["decision"] == "GO", evidence
    assert [c[:2] for c in fake.calls] == [
        ("GET", gate.READYZ_PATH),
        ("GET", gate.GATE_PATH),
        ("POST", "/api/model-serving/v1/aivo-educore/invoke"),
    ]
    readyz, read_call, invoke_call = (c[2] for c in fake.calls)
    assert "authorization" not in readyz
    assert read_call["authorization"] == f"Bearer {READ}"
    assert invoke_call["authorization"] == f"Bearer {INVOKE}"
    serialized = json.dumps(evidence)
    assert "SYNTHETIC-OUTPUT-NEVER-RECORDED" not in serialized
    assert READ not in serialized and INVOKE not in serialized
    assert evidence["transactions"][0]["outputReturned"] is True


def test_not_service_ready_stops_before_the_gate_read():
    fake = FakeGateway(ready=False, gate_doc=gate_doc(pool_doc()))
    evidence = run(fake)
    assert evidence["decision"] == "HOLD"
    assert evidence["reasonCodes"] == ["service-not-ready", "registry-schema-missing"]
    assert [c[:2] for c in fake.calls] == [("GET", gate.READYZ_PATH)]


@pytest.mark.parametrize(
    ("pool", "expected"),
    [
        (pool_doc(decision="HOLD", reasons=["kill-switch-engaged"]), "kill-switch-engaged"),
        (pool_doc(identity="mismatch"), "required-pool-hold:aivo-educore"),
        (pool_doc(identity="unverified"), "required-pool-hold:aivo-educore"),
    ],
)
def test_a_refused_pool_is_never_sent_a_canary(pool, expected):
    fake = FakeGateway(gate_doc=gate_doc(pool))
    evidence = run(fake)
    assert evidence["decision"] == "HOLD"
    assert expected in evidence["reasonCodes"]
    assert not any(method == "POST" for method, _, _ in fake.calls)


@pytest.mark.parametrize(
    ("status", "doc", "reason"),
    [
        (401, {"detail": {"reason": "missing-credentials"}}, "serving-gate-read-failed:401"),
        (403, {"detail": {"reason": "scope-not-granted"}}, "serving-gate-read-failed:403"),
        (500, ValueError("not json"), "serving-gate-read-failed:500"),
        (200, {"kind": "something-else"}, "serving-gate-read-failed:200"),
    ],
)
def test_a_failed_gate_read_holds_with_a_named_reason(status, doc, reason):
    fake = FakeGateway(gate_doc=doc, gate_status=status)
    evidence = run(fake)
    assert evidence["decision"] == "HOLD"
    assert evidence["reasonCodes"] == [reason]
    assert not any(method == "POST" for method, _, _ in fake.calls)


def test_a_gate_answer_for_other_pools_is_invalid():
    fake = FakeGateway(
        gate_doc={**gate_doc(pool_doc("aivo-kt")), "requiredPools": ["aivo-educore"]}
    )
    evidence = run(fake)
    assert evidence["reasonCodes"] == ["serving-gate-response-invalid"]


@pytest.mark.parametrize(
    ("overrides", "issue"),
    [
        ({"deploymentId": "dep_other"}, "canary-deployment-mismatch"),
        ({"artifactDigest": OTHER}, "canary-digest-mismatch"),
        ({"runtimeArtifactDigest": OTHER}, "canary-digest-mismatch"),
        ({"identityVerified": False}, "canary-identity-unverified"),
        ({"stage": "canary"}, "canary-stage-mismatch"),
        ({"lane": "internal-eval"}, "canary-lane-not-traffic"),
        ({"guardrail": None}, "canary-guardrail-receipt-missing"),
        ({"output": None}, "canary-output-missing"),
    ],
)
def test_a_canary_receipt_must_bind_the_gate_pins(overrides, issue):
    fake = FakeGateway(
        gate_doc=gate_doc(pool_doc()), invoke=lambda model: (200, receipt(model, **overrides))
    )
    evidence = run(fake)
    assert evidence["decision"] == "HOLD"
    assert issue in evidence["reasonCodes"]


def test_a_refused_canary_keeps_only_closed_reason_codes():
    envelope = {
        "unavailable": {
            "reasonCodes": [
                "kill-switch",
                "egress-policy-denied:host not in AIVO_MODEL_EGRESS_ALLOWLIST",
                "runtime-unreachable:aivo-educore",
                "Traceback (most recent call last)",
            ]
        }
    }
    fake = FakeGateway(gate_doc=gate_doc(pool_doc()), invoke=lambda model: (503, envelope))
    evidence = run(fake)
    assert evidence["decision"] == "HOLD"
    assert evidence["reasonCodes"] == [
        "canary-transaction-refused:503",
        "kill-switch",
        "egress-policy-denied",
        "runtime-unreachable:aivo-educore",
        "reason-unrecognized",
    ]
    assert "AIVO_MODEL_EGRESS_ALLOWLIST" not in json.dumps(evidence)


def test_identity_screening_blocks_before_any_request():
    elevated = assertion(["model-serving:invoke", "model-serving:promote"])
    for kwargs, decision, reasons in (
        ({"invoke": None}, "BLOCKED_REAL_ENV", ["canary-identity-unconfigured"]),
        ({"read": None}, "BLOCKED_REAL_ENV", ["read-identity-unconfigured"]),
        ({"invoke": elevated}, "HOLD", ["canary-identity-audience-invalid"]),
        ({"read": INVOKE}, "HOLD", ["read-identity-audience-invalid"]),
    ):
        fake = FakeGateway(gate_doc=gate_doc(pool_doc()))
        evidence = run(fake, **kwargs)
        assert evidence["decision"] == decision
        assert evidence["reasonCodes"] == reasons
        assert fake.calls == []


def test_pools_must_be_explicit_known_and_unique():
    for pools in ((), ("gpt-4o",), ("aivo-kt", "aivo-kt")):
        fake = FakeGateway(gate_doc=gate_doc(pool_doc()))
        evidence = run(fake, pools=pools)
        assert evidence["decision"] == "HOLD"
        assert evidence["reasonCodes"] == ["serving-gate-pools-invalid"]
        assert fake.calls == []


def test_closed_reason_drops_prose_suffixes():
    assert closed_reason("runtime-identity-unreachable:ConnectError") == (
        "runtime-identity-unreachable:ConnectError"
    )
    assert closed_reason("egress-policy-denied:no parseable host") == "egress-policy-denied"
    assert closed_reason(f"runtime-identity-mismatch:{OTHER}!={DIGEST}") == (
        "runtime-identity-mismatch"
    )
    assert closed_reason("SELECT * FROM secrets") == "reason-unrecognized"


def test_the_canary_is_the_committed_synthetic_input():
    body = gate.canary_body(gate.default_canary_inputs())
    assert body["trafficDataClass"] == "synthetic"
    assert set(body) <= {"messages", "prompt", "maxOutputTokens", "temperature", "trafficDataClass"}
    assert body["messages"][-1]["role"] == "user"


def test_the_canary_input_file_is_validated(tmp_path):
    bad = tmp_path / "inputs.json"
    for document in (
        [],
        {"kind": "other"},
        {"kind": gate.SMOKE_INPUTS_KIND},
        {"kind": gate.SMOKE_INPUTS_KIND, gate.CANARY_INPUT_NAME: {}},
    ):
        bad.write_text(json.dumps(document), encoding="utf-8")
        with pytest.raises(ValueError):
            gate.canary_body(bad)
    with pytest.raises(ValueError):
        gate.canary_body(None)


def test_the_cli_without_identities_is_blocked_and_prints_no_secret(tmp_path, capsys):
    out = tmp_path / "evidence.json"
    code = gate.main(
        [
            "--gateway-url",
            "http://127.0.0.1:9",
            "--pools",
            "aivo-educore",
            "--read-token-file",
            str(tmp_path / "absent-read"),
            "--canary-token-file",
            str(tmp_path / "absent-invoke"),
            "--out",
            str(out),
        ]
    )
    assert code == 3
    evidence = json.loads(out.read_text(encoding="utf-8"))
    assert evidence["decision"] == "BLOCKED_REAL_ENV"
    assert evidence["reasonCodes"] == [
        "read-identity-unconfigured",
        "canary-identity-unconfigured",
    ]
    assert json.loads(capsys.readouterr().out)["decision"] == "BLOCKED_REAL_ENV"


def test_the_cli_records_the_declared_subject(tmp_path, capsys):
    """g2: the post-rollout producer job passes --environment/--candidate-sha;
    the evidence carries them as its subject (what P01 binds to the candidate
    and environment) — on a BLOCKED run too, so no evidence is subject-less."""
    out = tmp_path / "evidence.json"
    sha = "3f2a9c1d" * 5
    code = gate.main(
        [
            "--gateway-url",
            "http://127.0.0.1:9",
            "--pools",
            "aivo-tutor",
            "--read-token-file",
            str(tmp_path / "absent-read"),
            "--canary-token-file",
            str(tmp_path / "absent-invoke"),
            "--environment",
            "production",
            "--candidate-sha",
            sha,
            "--out",
            str(out),
        ]
    )
    assert code == 3
    evidence = json.loads(out.read_text(encoding="utf-8"))
    assert evidence["subject"] == {"environment": "production", "candidateSha": sha}
    assert json.loads(capsys.readouterr().out)["subject"]["candidateSha"] == sha


@pytest.mark.parametrize(
    ("environment", "sha"),
    [
        ("prod", "3f2a9c1d" * 5),
        ("production", "3F2A9C1D" * 5),
        ("production", "3f2a9c1d"),
        ("production; rm -rf /", "3f2a9c1d" * 5),
    ],
)
def test_a_malformed_subject_is_refused_before_anything_is_sent(
    tmp_path, monkeypatch, environment, sha
):
    import httpx

    def never(*_args: Any, **_kwargs: Any) -> Any:
        raise AssertionError("no client may be created for a malformed subject")

    monkeypatch.setattr(httpx, "Client", never)
    out = tmp_path / "evidence.json"
    code = gate.main(
        [
            "--gateway-url",
            "http://127.0.0.1:9",
            "--pools",
            "aivo-tutor",
            "--environment",
            environment,
            "--candidate-sha",
            sha,
            "--out",
            str(out),
        ]
    )
    assert code == 2
    evidence = json.loads(out.read_text(encoding="utf-8"))
    assert evidence["decision"] == "HOLD"
    assert evidence["reasonCodes"] == ["serving-gate-subject-invalid"]
    assert "subject" not in evidence


def test_unavailable_canary_inputs_still_write_the_evidence_file(tmp_path):
    out = tmp_path / "evidence.json"
    code = gate.main(
        [
            "--gateway-url",
            "http://127.0.0.1:9",
            "--pools",
            "aivo-tutor",
            "--canary-inputs",
            str(tmp_path / "missing.json"),
            "--environment",
            "staging",
            "--out",
            str(out),
        ]
    )
    assert code == 3
    evidence = json.loads(out.read_text(encoding="utf-8"))
    assert evidence["decision"] == "BLOCKED_REAL_ENV"
    assert evidence["reasonCodes"] == ["canary-inputs-unavailable"]
    assert evidence["subject"] == {"environment": "staging", "candidateSha": None}


def test_expiry_is_judged_at_run_time():
    soon = assertion(["model-serving:read"], issued=time.time() - 590, ttl=600)
    assert gate.assertion_issues(
        soon, "model-serving:read", now=time.time(), max_lifetime=3600
    ) == ["identity-expired"]


# ── The gate ROUTE's per-pool verdict (routes/serving_gate.evaluate_pool) ──
# P03 review: dropping the runtime-version-mismatch branch or the
# kill-switch-state-unavailable reason survived every test.

BINDING = {
    "deployment_id": "dep_educore",
    "model_version": "1.0.0",
    "stage": "production",
    "artifact_digest": DIGEST,
    "identity_kind": "aivo_derivative",
}


def _evaluate(monkeypatch, *, reported: dict[str, Any] | None, lever: str | None = None):
    import asyncio

    from model_serving_svc.routes import serving_gate as route

    async def probe(url: str, timeout_seconds: float | None = None):
        return reported, None

    monkeypatch.setattr(route, "runtime_url_for", lambda model_id: "http://runtime.invalid")
    monkeypatch.setattr(route, "probe_runtime_identity", probe)
    monkeypatch.setattr(route, "serve_posture", lambda binding: (True, []))
    monkeypatch.setattr(route, "ceiling_posture", lambda model_id: (None, []))
    return asyncio.run(route.evaluate_pool("aivo-educore", dict(BINDING), "ok", lever))


def test_a_clear_pool_with_the_bound_runtime_identity_passes(monkeypatch):
    pool = _evaluate(monkeypatch, reported={"artifactDigest": DIGEST, "modelVersion": "1.0.0"})
    assert pool["decision"] == "PASS"
    assert pool["runtimeIdentity"]["status"] == "accepted"
    assert pool["killSwitch"] == "clear"
    assert pool["reasonCodes"] == []


def test_a_runtime_reporting_another_model_version_is_a_mismatch(monkeypatch):
    """Same artifact digest, another model version: the runtime is not
    serving the bound release — HOLD, never accepted."""
    pool = _evaluate(monkeypatch, reported={"artifactDigest": DIGEST, "modelVersion": "9.9.9"})
    assert pool["decision"] == "HOLD"
    assert pool["runtimeIdentity"] == {
        "status": "mismatch",
        "reportedDigest": DIGEST,
        "reportedVersion": "9.9.9",
        "reason": "runtime-version-mismatch",
    }
    assert pool["reasonCodes"] == ["runtime-version-mismatch"]


@pytest.mark.parametrize(
    ("lever", "state", "reason"),
    [
        ("kill-switch", "engaged", "kill-switch-engaged"),
        # The shared lever could not be read: fail closed, named.
        ("kill-switch-state-unavailable", "state-unavailable", "kill-switch-state-unavailable"),
    ],
)
def test_a_kill_switch_that_is_engaged_or_unreadable_holds_the_pool(
    monkeypatch, lever, state, reason
):
    pool = _evaluate(
        monkeypatch, reported={"artifactDigest": DIGEST, "modelVersion": "1.0.0"}, lever=lever
    )
    assert pool["decision"] == "HOLD"
    assert pool["killSwitch"] == state
    assert pool["reasonCodes"] == [reason]
