"""F01 — the signed serving ceiling is machine-enforced state.

Three claims, each proven without a database:

  * every ceiling entry is PINNED to the signed verdict record it encodes
    (repo path + the payloadSha256 inside the record's signature block,
    recomputed here from the actual evidence file) — editing either side
    alone fails this suite;
  * the ceiling refuses at every surface with one verdict: registration
    (route-level, before any evidence), serve time / rollback / readiness
    (through traffic_binding_issues), and invocation (the traffic-class
    rule on /invoke and /shadow-invoke);
  * no environment variable or registry readiness label changes any of it.
"""

from __future__ import annotations

import ast
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from model_serving_svc import scorecard_authority as authority, serving_ceiling
from tests.test_scorecard_authority import _joined_row

REPO_ROOT = Path(__file__).resolve().parents[3]
TOKEN = {"x-service-token": "test-token"}


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


# ── The pins: code encodes exactly what the reviewers signed ──────────────


def test_every_ceiling_entry_is_pinned_to_its_signed_verdict_record():
    from aivo_ml.acquisition.receipts import payload_digest

    for ceiling in serving_ceiling.SIGNED_CEILINGS:
        assert ceiling.verdict_pins, ceiling.model_id
        for rel_path, pinned_digest in ceiling.verdict_pins:
            record_path = REPO_ROOT / rel_path
            assert record_path.exists(), rel_path
            record = json.loads(record_path.read_text(encoding="utf-8"))
            signature = record.pop("signature")
            # The record's own signature block names this payload digest,
            # and the file content still hashes to it — the entry encodes
            # THAT record, unedited.
            assert signature["payloadSha256"] == pinned_digest, rel_path
            assert payload_digest(record) == pinned_digest, rel_path


def test_the_tutor_ceiling_encodes_the_security_verdicts_own_words():
    ceiling = serving_ceiling.ceiling_for("aivo-tutor")
    assert ceiling is not None
    security_path, _ = ceiling.verdict_pins[0]
    record = json.loads((REPO_ROOT / security_path).read_text(encoding="utf-8"))
    cap = record["answers"]["cap"]["rationale"]
    assert "internal_eval" in cap and "synthetic" in cap
    assert "mirrored learner prompts" in cap  # what the cap explicitly excludes
    assert ceiling.name == "internal_eval"
    assert ceiling.max_stage == "shadow"
    assert ceiling.allowed_data_classes == ("synthetic",)


def test_both_adr_0024_pools_are_capped():
    assert serving_ceiling.ceiling_for("aivo-tutor") is not None
    assert serving_ceiling.ceiling_for("aivo-reasoner") is not None
    assert serving_ceiling.ceiling_for("aivo-embed") is None
    assert serving_ceiling.ceiling_for(None) is None


# ── Stage verdicts ─────────────────────────────────────────────────────────


@pytest.mark.parametrize("model_id", ["aivo-tutor", "aivo-reasoner"])
def test_stages_above_the_ceiling_are_refused_with_a_named_issue(model_id):
    for stage in ("offline", "shadow"):
        assert serving_ceiling.stage_issues(model_id, stage) == []
    for stage in ("staging", "canary", "production"):
        issues = serving_ceiling.stage_issues(model_id, stage)
        assert len(issues) == 1 and issues[0].startswith(
            f"ceiling:stage-above-signed-ceiling:{stage}>shadow:"
        ), issues
    # An unknown stage ranks above every real one — fail closed.
    assert serving_ceiling.stage_issues(model_id, "hyperdrive") != []
    assert serving_ceiling.stage_issues(model_id, None) != []


def test_uncapped_models_are_untouched():
    for stage in ("offline", "staging", "canary", "production"):
        assert serving_ceiling.stage_issues("aivo-embed", stage) == []
    assert serving_ceiling.invocation_issues("aivo-embed", {}) == []
    assert (
        serving_ceiling.invocation_issues("aivo-embed", {"trafficDataClass": "real_learner"}) == []
    )


def test_no_env_var_or_readiness_label_overrides_the_ceiling(monkeypatch):
    """The routing-side rollout flag, a permissive registry label directory,
    or an invented override variable change NOTHING here."""
    monkeypatch.setenv("AIVO_DUAL_MODEL_ROLLOUT_STAGE", "production")
    monkeypatch.setenv("AIVO_FEATURE_DUAL_MODEL_ROUTING", "true")
    monkeypatch.setenv("AIVO_SERVING_CEILING_OVERRIDE", "none")
    monkeypatch.setenv("AIVO_MODEL_REGISTRY_DIR", "/nonexistent")
    assert serving_ceiling.stage_issues("aivo-tutor", "production") != []
    assert (
        serving_ceiling.invocation_issues("aivo-tutor", {"trafficDataClass": "real_learner"}) != []
    )


# ── Serve-time / rollback / readiness inherit the verdict ──────────────────


def test_a_fully_verified_ledger_row_still_cannot_serve_above_the_ceiling():
    """All-pass evidence with a remaining restrictive ceiling: the row is
    verified, real, passed and pin-for-pin identical — and still refused,
    because the signed cap outranks every ledger row."""
    row = _joined_row(model_id="aivo-tutor", sc_model="aivo-tutor")
    issues = authority.traffic_binding_issues(row)
    assert issues == ["ceiling:stage-above-signed-ceiling:production>shadow:internal_eval"], issues


def test_readiness_posture_reports_the_ceiling_refusal():
    from model_serving_svc.routes.readiness import serve_posture

    servable, reasons = serve_posture(_joined_row(model_id="aivo-tutor", sc_model="aivo-tutor"))
    assert servable is False
    assert (
        "scorecard-authority-refused:ceiling:stage-above-signed-ceiling:"
        "production>shadow:internal_eval" in reasons
    )


# ── Registration route: refused before any evidence is examined ───────────


def test_registration_above_the_ceiling_is_refused_without_touching_the_registry(client):
    from tests.test_approved_stock import _stock_binding

    binding = _stock_binding("staging", model_id="aivo-tutor")
    res = client.post("/api/model-serving/internal/deployments", json=binding, headers=TOKEN)
    assert res.status_code == 422, res.text
    assert (
        "ceiling:stage-above-signed-ceiling:staging>shadow:internal_eval"
        in res.json()["detail"]["issues"]
    )


def test_registration_below_the_ceiling_reaches_the_ordinary_gates(client, monkeypatch):
    """shadow is inside the cap: the refusal (if any) must come from the
    ordinary registry path, not the ceiling."""
    from tests.test_approved_stock import _stock_binding

    monkeypatch.delenv("DATABASE_URL", raising=False)
    binding = _stock_binding("shadow", model_id="aivo-tutor")
    res = client.post("/api/model-serving/internal/deployments", json=binding, headers=TOKEN)
    if res.status_code == 422:
        # A registry-backed run answers the ladder rule instead — either
        # way, never a ceiling issue.
        issues = res.json()["detail"]["issues"]
        assert not any(i.startswith("ceiling:") for i in issues), issues
    else:
        assert res.status_code == 503  # registry unconfigured in DB-less runs


# ── Invocation: the traffic-class rule ─────────────────────────────────────


@pytest.fixture()
def lookup_recorder(monkeypatch):
    """Counts registry lookups — a ceiling refusal must never reach one."""
    from model_serving_svc.routes import invoke as invoke_module

    calls: list[str] = []

    def fake_lookup(model_id: str):
        calls.append(model_id)
        return "registry-database-unconfigured", None

    monkeypatch.setattr(invoke_module, "_lookup_traffic_binding", fake_lookup)
    monkeypatch.setattr(invoke_module, "_lookup_baseline_binding", fake_lookup)
    # C11: a synthetic declaration from a subject holding `internal-eval`
    # (the static test token holds every scope) resolves through the
    # evaluation lane — the recorder counts both, since the point of this
    # fixture is "did the request reach the registry at all".
    monkeypatch.setattr(invoke_module, "_lookup_internal_eval_binding", fake_lookup)
    return calls


@pytest.mark.parametrize("route", ["invoke", "shadow-invoke"])
def test_capped_model_refuses_undeclared_and_forbidden_traffic_classes(
    client, lookup_recorder, route
):
    url = f"/api/model-serving/v1/aivo-tutor/{route}"
    # Undeclared: could be a learner's words — fail closed.
    res = client.post(url, json={"prompt": "2+2?"}, headers=TOKEN)
    assert res.status_code == 503
    assert (
        "serving-ceiling-refused:ceiling:internal_eval:traffic-data-class-undeclared"
        in res.json()["unavailable"]["reasonCodes"]
    )
    # Mirrored learner prompts are exactly what the signed cap excludes.
    for forbidden in ("mirrored_learner", "real_learner"):
        res = client.post(
            url, json={"prompt": "2+2?", "trafficDataClass": forbidden}, headers=TOKEN
        )
        assert res.status_code == 503
        assert (
            f"serving-ceiling-refused:ceiling:internal_eval:traffic-data-class-forbidden:{forbidden}"
            in res.json()["unavailable"]["reasonCodes"]
        )
    assert lookup_recorder == []  # refused before the registry

    # Declared synthetic traffic passes the ceiling and proceeds to the
    # ordinary registry path.
    res = client.post(url, json={"prompt": "2+2?", "trafficDataClass": "synthetic"}, headers=TOKEN)
    assert res.status_code == 503
    assert "registry-database-unconfigured" in res.json()["unavailable"]["reasonCodes"]
    assert lookup_recorder == ["aivo-tutor"]


def test_uncapped_model_needs_no_declaration(client, lookup_recorder):
    res = client.post(
        "/api/model-serving/v1/aivo-embed/invoke", json={"prompt": "2+2?"}, headers=TOKEN
    )
    assert res.status_code == 503
    assert "registry-database-unconfigured" in res.json()["unavailable"]["reasonCodes"]
    assert lookup_recorder == ["aivo-embed"]


# ── Lane enumeration: no runtime-invocation path may skip the ceiling ──────
#
# The /shadow-compare gap (redteam finding, 2026-09-20) existed because the
# ceiling was wired lane by lane: /invoke and /shadow-invoke enforced it,
# the third lane forwarding caller prompts to a runtime did not. This test
# closes the CLASS of bug structurally: every module that resolves a
# runtime URL either consults serving_ceiling.invocation_issues or carries
# the documented no-prompt exemption — and an exempt module must not POST
# a request body to anything, so the exemption can never hide a prompt.

SRC_ROOT = Path(__file__).resolve().parents[1] / "src" / "model_serving_svc"

#: The only ways this service addresses a runtime: the env-key prefixes the
#: URL builders concatenate, and the resolver helpers themselves. A new
#: lane reusing either is caught below; one inventing a NEW resolution
#: scheme must be added here and enforced or exempted — that is the point.
RUNTIME_URL_ENV_PREFIXES = ("AIVO_MODEL_RUNTIME_", "AIVO_MODEL_SHADOW_RUNTIME_")
RUNTIME_URL_HELPERS = ("runtime_url_for", "_runtime_url", "_shadow_runtime_url")

#: The in-code marker for a lane where the ceiling is inapplicable — valid
#: ONLY when the lane never carries caller-supplied prompt content (today:
#: the bare GET /healthz identity probe and its readiness caller).
NO_PROMPT_EXEMPTION = "serving-ceiling-exempt: no caller-supplied prompt content"


def _lane_facts(path: Path) -> dict[str, bool]:
    source = path.read_text(encoding="utf-8")
    tree = ast.parse(source)
    facts = {
        "resolves_runtime_url": False,
        "consults_ceiling": False,
        "posts_a_body": False,
        "exempt": NO_PROMPT_EXEMPTION in source,
    }
    for node in ast.walk(tree):
        # Exact-equality on the bare prefix literals: a docstring MENTIONING
        # the full env-var pattern never matches, the code BUILDING a key
        # from the prefix always does.
        if (isinstance(node, ast.Constant) and node.value in RUNTIME_URL_ENV_PREFIXES) or (
            isinstance(node, ast.Name) and node.id in RUNTIME_URL_HELPERS
        ):
            facts["resolves_runtime_url"] = True
        elif (
            isinstance(node, ast.Attribute)
            and node.attr == "invocation_issues"
            and isinstance(node.value, ast.Name)
            and node.value.id == "serving_ceiling"
        ):
            facts["consults_ceiling"] = True
        elif (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Attribute)
            and node.func.attr == "post"
            and any(kw.arg == "json" for kw in node.keywords)
        ):
            # An httpx-style POST with a JSON body — a router decorator has
            # no json= kwarg, so route registration never matches.
            facts["posts_a_body"] = True
    return facts


def test_every_runtime_url_resolving_module_consults_the_ceiling_or_is_exempt():
    lanes = {
        path.relative_to(SRC_ROOT).as_posix(): facts
        for path in sorted(SRC_ROOT.rglob("*.py"))
        if (facts := _lane_facts(path))["resolves_runtime_url"]
    }
    # The detector must keep seeing today's lanes: renaming a helper or
    # moving a lane fails here and forces the new shape to take a side.
    assert {
        "routes/invoke.py",  # /invoke + /shadow-invoke — enforced
        "routes/shadow_evaluation.py",  # /shadow-compare — enforced
        "runtime_identity.py",  # GET /healthz probe — exempt, no prompt
        "routes/readiness.py",  # delegates to the probe — exempt, no prompt
    } <= set(lanes), sorted(lanes)
    # The two lanes that forward caller prompts consult the ceiling — an
    # exemption marker could never stand in for enforcement on them.
    assert lanes["routes/invoke.py"]["consults_ceiling"]
    assert lanes["routes/shadow_evaluation.py"]["consults_ceiling"]
    for name, facts in sorted(lanes.items()):
        if facts["consults_ceiling"]:
            continue
        assert facts["exempt"], (
            f"{name} resolves a runtime URL but neither consults "
            "serving_ceiling.invocation_issues nor documents the no-prompt "
            "exemption — a runtime-invocation lane may not skip the ceiling"
        )
        assert not facts["posts_a_body"], (
            f"{name} claims the no-prompt exemption but POSTs a JSON body — "
            "the exemption covers only prompt-free probes (GET /healthz)"
        )
