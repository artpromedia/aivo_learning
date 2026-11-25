"""C09 — the real HTTP chain gateway → balancer → ingress → engine.

The gateway's own FastAPI app (TestClient, the registry replaced by a
verified fake binding exactly as test_overload_and_cancellation.py does,
the runtime call NOT faked) posts through the real
``infra/runpod/balancer/balancer.py`` process, which fronts the real
``ml/runtime/ingress.py`` process (live-verified through its own listener),
which calls the FakeEngine (``ml/tests/fake_engine.py``, a stdlib stand-in
for vLLM's OpenAI routes). Every hop carries the C09 token header; the
identity the gateway attests is the one the ingress VERIFIED.

Negative cases: wrong gateway token (401 at the balancer → honest
unavailable), a binding whose version / stage / digest disagree with the
served identity (refused by the gateway's identity guard), and the
capability registry's live/degraded verdict from the aligned DTO.

A fake transport proves contract behaviour only — never a GPU runtime
qualification receipt. DB-free; no network beyond loopback.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "ml" / "tests"))
import runtime_testkit as tk  # noqa: E402

from model_serving_svc.routes import invoke as invoke_module  # noqa: E402

TOKEN = {"x-service-token": "test-token"}
MODEL = "aivo-embed"  # an UNCAPPED family member: the tutor pools are held under a signed ceiling
VERSION = "1.0.0+chain"
INBOUND = "gateway-to-balancer-token-0001"
SIGNER = {"AIVO_TRAINING_RECEIPT_KEY_V1": "chain-test-key"}
RECEIPT_DIGEST = "sha256:" + "1" * 64


def verified_row(**overrides):
    row = {
        "deployment_id": "dep_chain",
        "model_id": MODEL,
        "model_version": VERSION,
        "artifact_digest": tk.WEIGHTS,
        "stage": "canary",
        "receipt_status": "verified",
        "receipt_digest": RECEIPT_DIGEST,
        "scorecard": {
            "scorecardId": "sc_chain",
            "modelId": MODEL,
            "modelVersion": VERSION,
            "evaluatedAt": "2026-07-01T00:00:00Z",
            "dataOrigin": "real",
            "datasetManifestIds": ["sha256:" + "a" * 64],
        },
        "sc_state": "verified",
        "sc_origin": "real",
        "sc_artifact": tk.WEIGHTS,
        "sc_model": MODEL,
        "sc_version": VERSION,
        "sc_passed": True,
        "sc_receipt": RECEIPT_DIGEST,
    }
    row.update(overrides)
    # Keep the ledger row consistent with the binding pins, so the scorecard
    # authority PASSES and the runtime identity guard is what refuses.
    row["scorecard"]["modelVersion"] = row["model_version"]
    row["sc_version"] = row["model_version"]
    row["sc_artifact"] = row["artifact_digest"]
    return row


@pytest.fixture(scope="module")
def chain(tmp_path_factory, request):
    """FakeEngine → ingress → balancer for the selected release stage."""
    stage = getattr(request, "param", "canary")
    tmp = tmp_path_factory.mktemp("chain")
    run_dir = tmp / "run"
    run_dir.mkdir()
    (run_dir / "snapshot").mkdir()
    target = tk.release_target_document(
        modelId=MODEL, modelVersion=VERSION, stage=stage, pool="embed-pool"
    )
    target_path = tmp / "release-target.json"
    target_path.write_text(json.dumps(target))
    static_path = run_dir / "startup-static.json"
    static_path.write_text(json.dumps(tk.static_report_document(target, "replica-a")))
    # Bind each listener before selecting a port for the next process.
    engine_port = tk.free_port()
    engine = tk.spawn_fake_engine(engine_port, MODEL)
    request.addfinalizer(lambda: tk.stop(engine))
    assert tk.wait_until(lambda: tk.http(f"http://127.0.0.1:{engine_port}/health")[0] == 200)

    ingress_port = tk.free_port()
    ingress = tk.spawn_ingress(
        target_path,
        static_path,
        run_dir,
        port=ingress_port,
        engine_port=engine_port,
        replica="replica-a",
        env_extra=SIGNER,
    )
    request.addfinalizer(lambda: tk.stop(ingress))
    assert tk.wait_until(lambda: tk.http(f"http://127.0.0.1:{ingress_port}/ping")[0] == 200)

    balancer_port = tk.free_port()
    balancer = tk.spawn(
        [sys.executable, str(tk.BALANCER)],
        tk.child_env(
            AIVO_BALANCER_PORT=str(balancer_port),
            AIVO_BALANCER_UPSTREAMS=f"a=http://127.0.0.1:{ingress_port}",
            AIVO_BALANCER_UPSTREAM_TOKEN=tk.TOKEN,
            AIVO_BALANCER_EXPECTED_MODEL_ID=MODEL,
            AIVO_BALANCER_EXPECTED_MODEL_VERSION=VERSION,
            AIVO_BALANCER_EXPECTED_ARTIFACT_DIGEST=tk.WEIGHTS,
            AIVO_BALANCER_EXPECTED_STAGE=stage,
            AIVO_BALANCER_EXPECTED_POOL="embed-pool",
            AIVO_BALANCER_INBOUND_TOKEN=INBOUND,
            AIVO_BALANCER_PROBE_INTERVAL_SECONDS="0.5",
            AIVO_BALANCER_TIMEOUT_SECONDS="20",
        ),
    )
    request.addfinalizer(lambda: tk.stop(balancer))
    url = f"http://127.0.0.1:{balancer_port}"
    ready = tk.wait_until(lambda: tk.http(url + "/healthz")[0] == 200, 90)
    assert ready, tk.http(
        f"http://127.0.0.1:{ingress_port}/healthz", headers={tk.TOKEN_HEADER: tk.TOKEN}
    )
    return {"url": url, "target": target, "stage": stage}


@pytest.fixture()
def gateway(monkeypatch, chain):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.delenv("AIVO_MODEL_KILL_SWITCH", raising=False)
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_EMBED_URL", chain["url"])
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_EMBED_TOKEN", INBOUND)
    state = {"row": verified_row(stage=chain["stage"])}
    monkeypatch.setattr(invoke_module, "_lookup_traffic_binding", lambda _m: ("ok", state["row"]))
    def baseline(_model):
        row = state["row"]
        return "ok", row if row["stage"] == "production" else None

    monkeypatch.setattr(invoke_module, "_lookup_baseline_binding", baseline)
    from model_serving_svc.main import app

    with TestClient(app) as client:
        yield client, state


def _invoke(client):
    return client.post(
        f"/api/model-serving/v1/{MODEL}/invoke",
        json={"messages": [{"role": "user", "content": "Explain fractions with a pizza."}]},
        headers=TOKEN,
    )


def test_real_synthetic_request_flows_end_to_end_with_exact_identity(gateway):
    client, _state = gateway
    res = _invoke(client)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["identityVerified"] is True
    assert body["artifactDigest"] == tk.WEIGHTS and body["runtimeArtifactDigest"] == tk.WEIGHTS
    assert body["modelVersion"] == VERSION and body["stage"] == "canary"
    output = body["output"]
    assert output["modelId"] == MODEL and output["modelVersion"] == VERSION
    assert output["artifactDigest"] == tk.WEIGHTS and output["bundleDigest"] is None
    assert (
        output["stage"] == "canary"
        and output["deploymentId"] == "dep-aivo-tutor-2026-09-22-shadow-01"
    )
    assert output["text"] and output["reasoningRedacted"] is False
    assert "<think>" not in json.dumps(output)
    assert output["usage"]["outputTokens"] > 0
    assert output["attribution"]["artifactDigest"] == tk.WEIGHTS


def test_wrong_gateway_token_is_refused_at_the_balancer(gateway, monkeypatch):
    client, _state = gateway
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_EMBED_TOKEN", "not-the-inbound-token")
    res = _invoke(client)
    assert res.status_code == 503
    assert "runtime-error:http_401" in res.json()["unavailable"]["reasonCodes"]
    monkeypatch.delenv("AIVO_MODEL_RUNTIME_AIVO_EMBED_TOKEN")
    res = _invoke(client)
    assert res.status_code == 503
    assert "runtime-error:http_401" in res.json()["unavailable"]["reasonCodes"]


@pytest.mark.parametrize(
    ("override", "marker"),
    [
        ({"model_version": "9.9.9"}, "runtime-version-mismatch:"),
        ({"stage": "production"}, "runtime-stage-below-binding:canary<production"),
        ({"artifact_digest": "sha256:" + "f" * 64}, "runtime-identity-mismatch:"),
        (
            {"bundle_digest": "sha256:" + "e" * 64},
            None,
        ),  # the runtime claims no bundle: not compared
    ],
)
def test_binding_that_disagrees_with_the_served_identity_is_refused(gateway, override, marker):
    client, state = gateway
    state["row"] = verified_row(**override)
    res = _invoke(client)
    if marker is None:
        assert res.status_code == 200, res.text
        return
    assert res.status_code == 503, res.text
    codes = res.json()["unavailable"]["reasonCodes"]
    assert any(code.startswith(marker) for code in codes), codes


@pytest.mark.parametrize("chain", ["production"], indirect=True)
def test_shadow_invoke_serves_through_the_same_chain(gateway, monkeypatch):
    client, _state = gateway
    monkeypatch.setattr(invoke_module, "_active_binding", lambda _m, _s: None)
    res = client.post(
        f"/api/model-serving/v1/{MODEL}/shadow-invoke",
        json={"prompt": "Explain fractions with a pizza."},
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    assert res.json()["output"]["artifactDigest"] == tk.WEIGHTS and res.json()["shadow"] is None


@pytest.mark.anyio()
async def test_identity_probe_reads_the_aligned_dto(chain, monkeypatch):
    from model_serving_svc.runtime_identity import probe_runtime_identity

    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_EMBED_URL", chain["url"])
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_EMBED_TOKEN", INBOUND)
    identity, error = await probe_runtime_identity(chain["url"])
    assert error is None and identity["artifactDigest"] == tk.WEIGHTS
    assert identity["status"] == "ok" and identity["readiness"] == {"ready": True}
    assert identity["modelVersion"] == VERSION and identity["stage"] == "canary"
    assert identity["upstreams"]["a"]["eligibility"] == "eligible"


@pytest.fixture()
def anyio_backend():
    return "asyncio"
