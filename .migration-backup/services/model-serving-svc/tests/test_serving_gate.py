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
  reason text;
* the CLI runs on the standard library alone (``python -S -P``, as the
  credential-holding producer job runs it, which installs no package). Its
  client sends an assertion only to the named http(s) gateway: never through
  an environment proxy, and never to a redirect's Location.
"""

from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import pytest

from model_serving_svc import serving_gate as gate
from model_serving_svc.jws_verify import b64url_encode
from model_serving_svc.reason_codes import closed_reason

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
    def never(*_args: Any, **_kwargs: Any) -> Any:
        raise AssertionError("no client may be created for a malformed subject")

    monkeypatch.setattr(gate, "GatewayClient", never)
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


# ── The CLI runs on the standard library alone (g2, round 2) ──────────────
# The producer job (.github/workflows/reusable-model-serving-gate.yml) holds
# id-token: write, the cluster kubeconfig and both assertions, and installs NO
# package. It runs this CLI as `python -S -P -m model_serving_svc.serving_gate`
# with only src on the path. Before this change the CLI needed
# `pip install -r requirements.txt` (open ranges, no hashes) in that job: it
# imported fastapi, sqlalchemy and starlette through routes/serving_gate.py,
# plus httpx. These tests fail if any third-party import comes back.

SRC = Path(__file__).resolve().parents[1] / "src"
SHA = "3f2a9c1d" * 5
#: The only model_serving_svc modules the CLI may load; each is stdlib-only.
STDLIB_ONLY_MODULES = {
    "model_serving_svc",
    "model_serving_svc.contracts",
    "model_serving_svc.jws_verify",
    "model_serving_svc.reason_codes",
    "model_serving_svc.serving_gate",
}


def _isolated_env(**extra: str) -> dict[str, str]:
    """Only PATH and the service's src; no inherited proxy or PYTHON* setting."""
    return {"PATH": os.environ.get("PATH", ""), "PYTHONPATH": str(SRC), **extra}


class LocalGateway:
    """A real HTTP server on 127.0.0.1. By default it answers the gate's three
    routes GO for aivo-educore. It records each request's method, path,
    authorization and JSON body."""

    def __init__(self, answer: Any = None) -> None:
        self.calls: list[dict[str, Any]] = []
        self.answer = answer or self.default_answer
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def _handle(self) -> None:
                length = int(self.headers.get("content-length") or 0)
                raw = self.rfile.read(length) if length else b""
                outer.calls.append(
                    {
                        "method": self.command,
                        "path": self.path,
                        "authorization": self.headers.get("authorization"),
                        "body": json.loads(raw) if raw else None,
                    }
                )
                status, headers, body = outer.answer(self.command, self.path)
                self.send_response(status)
                for name, value in headers.items():
                    self.send_header(name, value)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            do_GET = _handle
            do_POST = _handle

            def log_message(self, *_args: Any) -> None:
                return None

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)

    @staticmethod
    def default_answer(method: str, path: str) -> tuple[int, dict[str, str], bytes]:
        if path == gate.READYZ_PATH:
            ready = {"kind": gate.READINESS_KIND, "status": "ready", "reasonCodes": []}
            return 200, {}, json.dumps(ready).encode()
        if path.startswith(f"{gate.GATE_PATH}?"):
            return 200, {}, json.dumps(gate_doc(pool_doc())).encode()
        if method == "POST" and path == "/api/model-serving/v1/aivo-educore/invoke":
            return 200, {}, json.dumps(receipt()).encode()
        return 404, {}, b"{}"

    def __enter__(self) -> LocalGateway:
        self.thread.start()
        return self

    def __exit__(self, *_exc: Any) -> None:
        self.server.shutdown()
        self.server.server_close()


def _identity_files(tmp_path: Path) -> tuple[str, str]:
    issued = time.time()
    read = assertion(["model-serving:read"], issued=issued)
    invoke = assertion(["model-serving:invoke"], issued=issued)
    (tmp_path / "read.jwt").write_text(read, encoding="utf-8")
    (tmp_path / "invoke.jwt").write_text(invoke, encoding="utf-8")
    return read, invoke


def _cli_args(url: str, tmp_path: Path, out: Path) -> list[str]:
    return [
        "--gateway-url",
        url,
        "--pools",
        "aivo-educore",
        "--read-token-file",
        str(tmp_path / "read.jwt"),
        "--canary-token-file",
        str(tmp_path / "invoke.jwt"),
        "--environment",
        "production",
        "--candidate-sha",
        SHA,
        "--out",
        str(out),
    ]


def test_the_gate_cli_imports_only_the_standard_library():
    """This interpreter HAS the service's third-party packages installed.
    Importing the CLI still loads nothing but the standard library and the
    listed stdlib-only modules."""
    probe = (
        "import json, sys\n"
        "before = set(sys.modules)\n"
        "import model_serving_svc.serving_gate\n"
        "print(json.dumps(sorted(set(sys.modules) - before)))\n"
    )
    result = subprocess.run(
        [sys.executable, "-c", probe],
        env=_isolated_env(),
        capture_output=True,
        text=True,
        check=False,
        timeout=60,
    )
    assert result.returncode == 0, result.stderr
    loaded = json.loads(result.stdout)
    tops = {name.split(".")[0] for name in loaded}
    assert sorted(tops - set(sys.stdlib_module_names) - {"model_serving_svc"}) == []
    assert {name for name in loaded if name.split(".")[0] == "model_serving_svc"} == (
        STDLIB_ONLY_MODULES
    )


def test_the_gate_cli_runs_with_no_site_packages_against_a_real_http_gateway(tmp_path):
    """The workflow's exact invocation (python -S -P -m, only src on the path)
    runs the whole gate over real HTTP. A proxy set in the environment is
    never used: the assertions go only to the gateway."""
    read, invoke = _identity_files(tmp_path)
    out = tmp_path / "evidence.json"
    with LocalGateway() as proxy, LocalGateway() as gateway:
        proxies = dict.fromkeys(("HTTP_PROXY", "http_proxy", "ALL_PROXY"), proxy.url)
        result = subprocess.run(
            [
                sys.executable,
                "-S",
                "-P",
                "-m",
                "model_serving_svc.serving_gate",
                *_cli_args(gateway.url, tmp_path, out),
            ],
            env=_isolated_env(**proxies),
            cwd=tmp_path,
            capture_output=True,
            text=True,
            check=False,
            timeout=60,
        )
    assert result.returncode == 0, result.stderr
    evidence = json.loads(out.read_text(encoding="utf-8"))
    assert evidence["decision"] == "GO", evidence
    assert evidence["subject"] == {"environment": "production", "candidateSha": SHA}
    assert [(c["method"], c["path"]) for c in gateway.calls] == [
        ("GET", gate.READYZ_PATH),
        ("GET", f"{gate.GATE_PATH}?pools=aivo-educore"),
        ("POST", "/api/model-serving/v1/aivo-educore/invoke"),
    ]
    assert [c["authorization"] for c in gateway.calls] == [
        None,
        f"Bearer {read}",
        f"Bearer {invoke}",
    ]
    assert gateway.calls[2]["body"]["trafficDataClass"] == "synthetic"
    assert proxy.calls == []
    for text in (result.stdout, result.stderr, out.read_text(encoding="utf-8")):
        assert read not in text and invoke not in text
        assert "SYNTHETIC-OUTPUT-NEVER-RECORDED" not in text


def test_the_gate_client_never_follows_a_redirect(tmp_path):
    """A 3xx is the gateway's answer (HOLD). The read assertion is never re-sent
    to the Location, and no canary is sent."""
    _identity_files(tmp_path)
    out = tmp_path / "evidence.json"
    with LocalGateway() as elsewhere:

        def answer(method: str, path: str) -> tuple[int, dict[str, str], bytes]:
            if path.startswith(gate.GATE_PATH):
                return 307, {"location": f"{elsewhere.url}{path}"}, b"{}"
            return LocalGateway.default_answer(method, path)

        with LocalGateway(answer) as gateway:
            code = gate.main(_cli_args(gateway.url, tmp_path, out))
    assert code == 2
    evidence = json.loads(out.read_text(encoding="utf-8"))
    assert evidence["decision"] == "HOLD"
    assert evidence["reasonCodes"] == ["serving-gate-read-failed:307"]
    assert elsewhere.calls == []
    assert not any(c["method"] == "POST" for c in gateway.calls)


@pytest.mark.parametrize(
    "url",
    [
        "file:///etc/passwd",
        "ftp://127.0.0.1/",
        "gateway.internal:3000",
        "http://",
        "http://user:secret@127.0.0.1:3000",
        "http://user@127.0.0.1:3000",
        "http://127.0.0.1:3000/?pools=x",
        "http://127.0.0.1:3000/#x",
        "http://127.0.0.1:0",
        "http://127.0.0.1:99999",
        "http://127.0.0.1:3000\n",
        "http://127.0.0.1 :3000",
    ],
)
def test_the_gateway_url_is_http_with_nothing_else(tmp_path, monkeypatch, url):
    """Anything but a plain http(s) origin is refused before any request."""

    def never(*_args: Any, **_kwargs: Any) -> Any:
        raise AssertionError("nothing may be sent to a refused gateway URL")

    _identity_files(tmp_path)
    monkeypatch.setattr(gate, "run_gate", never)
    out = tmp_path / "evidence.json"
    assert gate.main(_cli_args(url, tmp_path, out)) == 2
    evidence = json.loads(out.read_text(encoding="utf-8"))
    assert evidence["decision"] == "HOLD"
    assert evidence["reasonCodes"] == ["gateway-url-invalid"]
    assert evidence["subject"] == {"environment": "production", "candidateSha": SHA}


def test_a_valid_gateway_url_is_kept_without_a_trailing_slash():
    assert gate.gateway_base_url("http://127.0.0.1:3000/") == "http://127.0.0.1:3000"
    assert gate.gateway_base_url("https://gw.example/base/") == "https://gw.example/base"
    assert gate.gateway_base_url("http://[::1]:8080") == "http://[::1]:8080"


@pytest.mark.parametrize(
    "target",
    ["@127.0.0.1:9/api/model-serving/readyz", "//127.0.0.1:9/api/model-serving/readyz", "/other"],
)
def test_the_client_only_sends_to_the_model_serving_api_of_its_gateway(target):
    """A path that could move the request to another host (``@host``,
    ``//host``), or leave the model-serving API, is refused unsent."""
    with LocalGateway() as gateway:
        client = gate.GatewayClient(gateway.url)
        with pytest.raises(ValueError, match="gateway-path-invalid"):
            client.get(target, headers={"authorization": "Bearer x"})
        with pytest.raises(ValueError, match="gateway-path-invalid"):
            client.post(target, json={}, headers={"authorization": "Bearer x"})
    assert gateway.calls == []


def test_an_unreachable_gateway_is_a_hold_named_by_its_error_class(tmp_path):
    _identity_files(tmp_path)
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    out = tmp_path / "evidence.json"
    assert gate.main(_cli_args(f"http://127.0.0.1:{port}", tmp_path, out)) == 2
    evidence = json.loads(out.read_text(encoding="utf-8"))
    assert evidence["decision"] == "HOLD"
    assert evidence["reasonCodes"] == ["gateway-unreachable:ConnectionRefusedError"]
    assert evidence["subject"] == {"environment": "production", "candidateSha": SHA}


def test_an_oversized_answer_is_never_parsed(tmp_path, monkeypatch):
    monkeypatch.setattr(gate, "MAX_RESPONSE_BYTES", 64)

    def answer(method: str, path: str) -> tuple[int, dict[str, str], bytes]:
        if path == gate.READYZ_PATH:
            padded = {
                "kind": gate.READINESS_KIND,
                "status": "ready",
                "reasonCodes": [],
                "x": "y" * 64,
            }
            return 200, {}, json.dumps(padded).encode()
        return LocalGateway.default_answer(method, path)

    _identity_files(tmp_path)
    out = tmp_path / "evidence.json"
    with LocalGateway(answer) as gateway:
        assert gate.main(_cli_args(gateway.url, tmp_path, out)) == 2
    evidence = json.loads(out.read_text(encoding="utf-8"))
    assert evidence["readiness"]["status"] == "invalid"
    assert evidence["reasonCodes"] == ["service-not-ready"]
    assert [c["path"] for c in gateway.calls] == [gate.READYZ_PATH]


def test_the_route_and_the_cli_share_one_closed_reason():
    from model_serving_svc.routes import serving_gate as route

    assert route.closed_reason is closed_reason
    assert gate.closed_reason is closed_reason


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
